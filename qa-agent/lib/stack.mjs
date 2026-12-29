/* eslint-disable no-console -- this is a command-line tool; console is its output */
// Isolated QA stack: throwaway PostgreSQL (migrated), its own API and web server on separate ports.
// Everything started here is stopped here. The developer's DB (54330), API (4010) and web (5173) are never used.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const REPO = resolve(import.meta.dirname, '..', '..');
export const QA_API_PORT = Number(process.env.QA_API_PORT) || 4110;
export const QA_WEB_PORT = Number(process.env.QA_WEB_PORT) || 5174;
export const QA_WEB = `http://localhost:${QA_WEB_PORT}`;
export const QA_API = `http://localhost:${QA_API_PORT}/api/v1`;
const FORBIDDEN_PORTS = [54330, 4010, 5173, 4000, 54329];

const children = [];
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => stopAll().finally(() => process.exit(130)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function start(cmd, args, opts) {
  const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
  child.log = '';
  child.stdout.on('data', (d) => (child.log += d));
  child.stderr.on('data', (d) => (child.log += d));
  children.push(child);
  return child;
}

async function until(fn, label, ms = 120000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try {
      if (await fn()) return;
    } catch {
      /* not ready */
    }
    await wait(500);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

let stopping = false;
export async function stopAll() {
  stopping = true;
  for (const c of [...children].reverse()) if (c.exitCode === null) c.kill('SIGTERM');
  await wait(1500);
}

export async function startStack(opts = {}) {
  try {
    return await startStackInner(opts);
  } catch (e) {
    await stopAll();
    throw e;
  }
}

async function startStackInner({ log = console.log } = {}) {
  if (FORBIDDEN_PORTS.includes(QA_API_PORT) || FORBIDDEN_PORTS.includes(QA_WEB_PORT)) {
    throw new Error('QA ports collide with the developer stack.');
  }
  for (const [name, port] of [
    ['API', QA_API_PORT],
    ['web', QA_WEB_PORT],
  ]) {
    const busy = await fetch(`http://localhost:${port}`).then(
      () => true,
      () => false,
    );
    if (busy) throw new Error(`QA ${name} port ${port} is already in use; refusing to reuse it.`);
  }

  log('QA stack: starting throwaway PostgreSQL and applying migrations (throwaway DB only)…');
  const db = start(process.execPath, [resolve(REPO, 'scripts/test-db.mjs')], { cwd: REPO });
  let dbUrl;
  await until(
    () => {
      const m = /STOCKWISE_TEST_DB (\{.*\})/.exec(db.log);
      if (m) dbUrl = JSON.parse(m[1]).url;
      if (db.exitCode !== null) throw new Error(`Test DB exited early:\n${db.log}`);
      return Boolean(dbUrl);
    },
    'test database',
    180000,
  );
  if (!/127\.0\.0\.1|localhost/.test(dbUrl) || /:54330\//.test(dbUrl)) {
    throw new Error('Test database URL looks unsafe; aborting.');
  }

  // Run in an empty cwd so the developer's apps/api/.env is never loaded.
  const cwd = mkdtempSync(resolve(tmpdir(), 'stockwise-qa-api-'));
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'development',
    PORT: String(QA_API_PORT),
    DATABASE_URL: dbUrl,
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
    COOKIE_SECURE: 'false',
    ALLOW_SIGNUP: 'true',
    RATE_LIMIT_ENABLED: 'false', // so rapid test traffic is not mistaken for a bug; rate limits are not under test here
    SWAGGER_ENABLED: 'true',
    LOG_LEVEL: 'warn',
    PUBLIC_APP_URL: QA_WEB,
  };
  log('QA stack: starting API…');
  const api = start(process.execPath, [resolve(REPO, 'apps/api/dist/main.js')], { cwd, env });
  // If the API dies mid-run that is itself a finding: keep what it printed and when it happened.
  api.on('exit', (code, signal) => {
    if (!stopping) {
      globalThis.__QA_API_EXIT = {
        code,
        signal,
        during: globalThis.__QA_CURRENT ?? null,
        log: api.log.slice(-3000),
        at: new Date().toISOString(),
      };
    }
  });
  await until(async () => (await fetch(`${QA_API}/health`)).ok, 'API health', 60000).catch((e) => {
    throw new Error(`${e.message}\n${api.log.slice(-1500)}`);
  });

  log('QA stack: starting web…');
  const web = start(
    'pnpm',
    [
      'exec',
      'vite',
      '--port',
      String(QA_WEB_PORT),
      '--strictPort',
      '--bypass-lock',
      '--host',
      'localhost',
    ],
    {
      cwd: resolve(REPO, 'apps/web'),
      env: { ...process.env, API_PROXY_TARGET: `http://localhost:${QA_API_PORT}` },
    },
  );
  await until(async () => (await fetch(QA_WEB)).ok, 'web server', 60000).catch((e) => {
    throw new Error(`${e.message}\n${web.log.slice(-1500)}`);
  });

  return {
    webUrl: QA_WEB,
    apiUrl: QA_API,
    dbUrl,
    async stop() {
      await stopAll();
      rmSync(cwd, { recursive: true, force: true });
    },
  };
}
