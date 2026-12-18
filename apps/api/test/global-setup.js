// Jest global setup: make a PostgreSQL database available to the integration tests.
// - CI: TEST_DATABASE_URL points at a migrated, empty database.
// - Local: start a throwaway embedded PostgreSQL (scripts/test-db.mjs), deleted afterwards.
const { spawn } = require('node:child_process');
const { resolve } = require('node:path');

module.exports = async function globalSetup() {
  if (process.env.TEST_DATABASE_URL) return;

  const script = resolve(__dirname, '../../../scripts/test-db.mjs');
  const child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'] });
  globalThis.__STOCKWISE_TEST_DB__ = child;

  const url = await new Promise((resolveUrl, reject) => {
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Test database did not start in time.\n${stderr}`)), 180_000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = /STOCKWISE_TEST_DB (\{.*\})/.exec(stdout);
      if (match) {
        clearTimeout(timer);
        resolveUrl(JSON.parse(match[1]).url);
      }
    });
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Test database exited early (code ${code}).\n${stderr}`));
    });
  });
  process.env.TEST_DATABASE_URL = url;
};
