#!/usr/bin/env node
// Start a persistent local PostgreSQL for development. Data lives in .data/postgres.
//   pnpm dev:db            start and keep running (Ctrl+C to stop)
//   pnpm dev:db --setup    also apply migrations and seed, then keep running
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { startPostgres } from './lib/embedded-pg.mjs';

const port = Number(process.env.DEV_DB_PORT ?? 54330);
const root = resolve(import.meta.dirname, '..');
const db = await startPostgres({ dataDir: resolve(root, '.data/postgres'), port });

console.log('\nStockwise local PostgreSQL is running.\n');
console.log(`  DATABASE_URL=${db.url}\n`);

if (process.argv.includes('--setup')) {
  const env = { ...process.env, DATABASE_URL: db.url };
  for (const args of [['db:deploy'], ['db:seed']]) {
    // On Windows pnpm is a .cmd file, which Node only runs through a shell. The arguments are
    // the fixed lists above, never user input.
    const result = spawnSync('pnpm', args, { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' });
    if (result.status !== 0) {
      await db.stop();
      process.exit(result.status ?? 1);
    }
  }
  console.log('\nDatabase migrated and seeded.\n');
}

const shutdown = async () => {
  await db.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
setInterval(() => {}, 1 << 30);
