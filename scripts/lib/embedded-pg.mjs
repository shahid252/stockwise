// Local PostgreSQL without Docker, using real PostgreSQL binaries (embedded-postgres).
// Used for local development (`pnpm dev:db`) and for the API integration tests when no
// TEST_DATABASE_URL is supplied. CI and production use a regular PostgreSQL server.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';

export const DB_USER = 'stockwise';

/** Start PostgreSQL and make sure the database exists. Returns its connection string. */
export async function startPostgres({
  dataDir,
  port,
  database = 'stockwise',
  password = 'stockwise_local_dev',
  persistent = true,
  quiet = true,
}) {
  mkdirSync(dataDir, { recursive: true });
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: DB_USER,
    password,
    port,
    persistent,
    // Always UTF-8. On Windows initdb otherwise takes the system code page (WIN1252).
    initdbFlags: ['--encoding=UTF8'],
    onLog: quiet ? () => {} : (message) => process.stdout.write(String(message)),
    onError: (message) => {
      const text = String(message?.message ?? message);
      if (!quiet || /FATAL|PANIC/.test(text)) process.stderr.write(text + '\n');
    },
  });

  if (!existsSync(join(dataDir, 'PG_VERSION'))) await server.initialise();
  await server.start();

  const admin = new pg.Client({ host: '127.0.0.1', port, user: DB_USER, password, database: 'postgres' });
  await admin.connect();
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    // The name is a fixed argument of this script, not user input.
    if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${database}"`);
  } finally {
    await admin.end();
  }

  return {
    url: `postgresql://${DB_USER}:${encodeURIComponent(password)}@127.0.0.1:${port}/${database}`,
    stop: () => server.stop(),
  };
}
