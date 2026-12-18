#!/usr/bin/env node
// Throwaway PostgreSQL for the API integration tests.
// Starts a fresh server in a temp directory, applies the migrations, prints
//   STOCKWISE_TEST_DB {"url": "..."}
// and keeps running until it receives SIGTERM / SIGINT, then stops and deletes its data.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startPostgres } from './lib/embedded-pg.mjs';

const root = resolve(import.meta.dirname, '..');

const freePort = () =>
  new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });

const port = Number(process.env.TEST_DB_PORT) || (await freePort());
const dataDir = mkdtempSync(join(tmpdir(), 'stockwise-test-pg-'));
const db = await startPostgres({ dataDir, port, persistent: false });

let stopping = false;
const shutdown = async (code = 0) => {
  if (stopping) return;
  stopping = true;
  try {
    await db.stop();
  } catch {
    /* already stopped */
  }
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(code);
};
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

// On Windows pnpm is a .cmd file, which Node only runs through a shell. The arguments are fixed.
const result = spawnSync('pnpm', ['db:deploy'], {
  cwd: root,
  env: { ...process.env, DATABASE_URL: db.url },
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
if (result.status !== 0) {
  process.stderr.write(`${result.stdout}\n${result.stderr}\n`);
  await shutdown(1);
}

console.log(`STOCKWISE_TEST_DB ${JSON.stringify({ url: db.url })}`);
setInterval(() => {}, 1 << 30);
