#!/usr/bin/env node
// Development runner for the API: recompile on change, restart on recompile.
//
// `nest start --watch` is not used because it launches the app through a shell without quoting
// the path, which fails when a parent folder name contains a space. Here both processes are
// started with argument arrays, so any path works.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const entry = resolve(root, 'dist/main.js');
const children = [];

// The compiler deletes dist/ when it starts. A dist/ left by an earlier run would let the server
// start on old code and then lose its files, so remove it first.
rmSync(resolve(root, 'dist'), { recursive: true, force: true });

const stop = () => {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const build = spawn('pnpm', ['exec', 'nest', 'build', '--watch', '--preserveWatchOutput'], {
  cwd: root,
  stdio: 'inherit',
  // On Windows pnpm is a .cmd file, which Node only runs through a shell. The arguments are the
  // fixed list above and `cwd` is an option, so the path is never part of a command line.
  shell: process.platform === 'win32',
});
children.push(build);
build.on('exit', (code) => process.exit(code ?? 1));

const waitForEntry = setInterval(() => {
  if (!existsSync(entry)) return;
  clearInterval(waitForEntry);
  setTimeout(() => {
    const server = spawn(process.execPath, ['--watch', '--enable-source-maps', entry], { cwd: root, stdio: 'inherit' });
    children.push(server);
  }, 1500);
}, 250);
