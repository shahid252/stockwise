// Production server for the Stockwise web app (Clouzark Docker project, docker/Dockerfile.web).
//
// 1. Serves the built app from ./dist: hashed assets cached for a year, every other path falls
//    back to index.html so client-side routes work on reload.
// 2. Forwards /api/* to the API. The browser only ever talks to this origin, so the HttpOnly
//    refresh cookie stays first-party and CORS is not needed.
//
// No dependencies: Node's http, fs, zlib and fetch only.
//
// Environment:
//   PORT              port to listen on (default 8080)
//   API_ORIGIN        the API's origin, e.g. https://stockwise-api.clouzark.app (required)
//   WEB_PROXY_SECRET  same value as the API's WEB_PROXY_SECRET (optional, 32+ characters). Lets
//                     the API rate-limit per visitor instead of per this server's address.
//   TRUST_PROXY_HOPS  load balancers in front of this server (default 1): the client IP is read
//                     that many entries from the right of X-Forwarded-For.

import { createServer } from 'node:http';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlib, gzipSync } from 'node:zlib';

const PORT = Number(process.env.PORT ?? 8080);
const API_ORIGIN = (process.env.API_ORIGIN ?? '').replace(/\/+$/, '');
const PROXY_SECRET = process.env.WEB_PROXY_SECRET ?? '';
const TRUST_PROXY_HOPS = Number(process.env.TRUST_PROXY_HOPS ?? 1);
const API_TIMEOUT_MS = 60_000;

if (!/^https?:\/\/[^/]+$/.test(API_ORIGIN)) {
  console.error('API_ORIGIN must be an origin such as https://stockwise-api.clouzark.app');
  process.exit(1);
}
if (PROXY_SECRET && PROXY_SECRET.length < 32) {
  console.error('WEB_PROXY_SECRET must be empty or at least 32 characters');
  process.exit(1);
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.webmanifest']);

// ── Static files: loaded (and compressed) once at start-up; the build is a few MB ─────────────
const DIST = fileURLToPath(new URL('./dist/', import.meta.url));
const files = new Map();

function load(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      load(path);
      continue;
    }
    const ext = extname(name).toLowerCase();
    const body = readFileSync(path);
    const urlPath = '/' + relative(DIST, path).split(sep).join('/');
    const compress = COMPRESSIBLE.has(ext) && body.length > 1024;
    files.set(urlPath, {
      type: TYPES[ext] ?? 'application/octet-stream',
      // Vite fingerprints everything under /assets/, so those never change.
      cache: urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      identity: body,
      br: compress ? brotliCompressSync(body, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11 } }) : null,
      gzip: compress ? gzipSync(body, { level: 9 }) : null,
    });
  }
}
load(DIST);
if (!files.has('/index.html')) {
  console.error(`No index.html in ${DIST}: build the web app first`);
  process.exit(1);
}

function sendFile(req, res, file) {
  const accepts = String(req.headers['accept-encoding'] ?? '');
  let body = file.identity;
  const headers = { ...SECURITY_HEADERS, 'Content-Type': file.type, 'Cache-Control': file.cache };
  if (file.br && /\bbr\b/.test(accepts)) {
    body = file.br;
    headers['Content-Encoding'] = 'br';
  } else if (file.gzip && /\bgzip\b/.test(accepts)) {
    body = file.gzip;
    headers['Content-Encoding'] = 'gzip';
  }
  if (file.br) headers.Vary = 'Accept-Encoding';
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...SECURITY_HEADERS, Allow: 'GET, HEAD' }).end();
    return;
  }
  // Paths are looked up in the in-memory map, never joined onto the file system.
  const file = files.get(pathname);
  if (file) return sendFile(req, res, file);
  // A missing fingerprinted asset is a real 404 (a stale tab after a deploy), not a page.
  if (pathname.startsWith('/assets/')) {
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  sendFile(req, res, files.get('/index.html'));
}

// ── /api proxy ───────────────────────────────────────────────────────────────────────────────
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer',
  'transfer-encoding', 'upgrade', 'host', 'content-length', 'accept-encoding',
  'x-stockwise-proxy', 'x-stockwise-client-ip', 'x-forwarded-for', 'x-forwarded-host',
  'x-forwarded-proto', 'x-real-ip', 'forwarded',
]);

/** The visitor's IP: TRUST_PROXY_HOPS entries from the right of X-Forwarded-For. */
function clientIp(req) {
  const chain = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  chain.push(req.socket.remoteAddress ?? '');
  const ip = chain[Math.max(0, chain.length - 1 - TRUST_PROXY_HOPS)] ?? '';
  return ip.replace(/^::ffff:/, '');
}

function apiError(res, status, code, message) {
  if (res.headersSent) return res.destroy();
  const body = JSON.stringify({ error: { code, message } });
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

async function proxy(req, res) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (HOP_BY_HOP.has(name) || value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  const ip = clientIp(req);
  // Ask for an uncompressed body, so it can be streamed through unchanged.
  headers.set('accept-encoding', 'identity');
  headers.set('x-forwarded-proto', 'https');
  headers.set('x-forwarded-host', String(req.headers.host ?? ''));
  if (PROXY_SECRET && ip) {
    headers.set('x-stockwise-proxy', PROXY_SECRET);
    headers.set('x-stockwise-client-ip', ip);
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), API_TIMEOUT_MS);
  res.on('close', () => abort.abort()); // the visitor went away: stop the upstream request
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';

  try {
    const upstream = await fetch(API_ORIGIN + req.url, {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? 'half' : undefined,
      redirect: 'manual',
      signal: abort.signal,
    });

    const out = {};
    for (const [name, value] of upstream.headers) {
      if (name === 'set-cookie' || name === 'connection' || name === 'keep-alive' || name === 'transfer-encoding') continue;
      out[name] = value;
    }
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length > 0) out['set-cookie'] = cookies;
    res.writeHead(upstream.status, out);

    if (!upstream.body || req.method === 'HEAD') return void res.end();
    Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    if (abort.signal.aborted && res.destroyed) return; // visitor disconnected
    const timedOut = abort.signal.aborted;
    console.error(`proxy ${req.method} ${req.url} failed: ${timedOut ? 'timeout' : error?.cause?.code ?? error?.message}`);
    apiError(res, timedOut ? 504 : 502, 'BAD_GATEWAY', 'The server could not be reached. Try again in a moment.');
  } finally {
    clearTimeout(timer);
  }
}

// ── Server ───────────────────────────────────────────────────────────────────────────────────
const server = createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('ok');
    return;
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    void proxy(req, res);
    return;
  }
  serveStatic(req, res, pathname);
});

server.keepAliveTimeout = 65_000; // longer than typical load-balancer idle timeouts
server.listen(PORT, () => {
  // A start-up line on stderr, so the platform log shows the server came up.
  console.warn(`Stockwise web on :${PORT}, ${files.size} files, /api → ${API_ORIGIN}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
