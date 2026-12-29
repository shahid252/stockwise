#!/usr/bin/env node
/* eslint-disable no-console -- this is a command-line tool; console is its output */
// One command:   node cli.mjs "Test the entire application" [--minutes 15]
// Talk to it:    node cli.mjs          (no command → interactive prompt; type a command, "help" or "exit")
import { createInterface } from 'node:readline/promises';
import { resolveScope, runScope } from './lib/agent.mjs';
import { chromePath } from './lib/browser.mjs';

const HELP = `Type a command in plain words, for example:
  Test the entire application
  Test authentication            (login, sign-up, access control)
  Test product management        (categories, suppliers, customers, products)
  Test stock adjustments
  Test sales / udhaar / orders / purchase orders
  Test the dashboard / reports / settings / search
  Test responsive layout / offline behaviour
Other: "doctor" (check this machine), "help", "exit".
Add "--minutes N" to change the time budget (default 15).`;

function parse(line) {
  const parts = line.trim().split(/\s+/);
  const i = parts.indexOf('--minutes');
  let minutes = 15;
  if (i >= 0) {
    minutes = Number(parts.splice(i, 2)[1]) || 15;
  }
  return { command: parts.join(' ').trim(), minutes };
}

function doctor() {
  console.log(`Node ${process.version}`);
  console.log(`Google Chrome: ${chromePath()}`);
  console.log(
    'Ready. The agent only ever runs against its own throwaway database and localhost servers.',
  );
}

async function handle(line) {
  const { command, minutes } = parse(line);
  if (!command) return null;
  if (command === 'doctor') return (doctor(), null);
  if (command === 'help') return (console.log(HELP), null);
  const modules = resolveScope(command);
  if (!modules.length) {
    console.log(`I could not map "${command}" to a feature area.\n${HELP}`);
    return null;
  }
  const { run } = await runScope({ command, modules, budgetMin: minutes });
  const c = (s) => run.results.filter((r) => r.status === s).length;
  console.log(
    `\nPASS ${c('PASS')} · FAIL ${c('FAIL')} · BLOCKED ${c('BLOCKED')} · total ${run.results.length}`,
  );
  return c('FAIL');
}

const argLine = process.argv.slice(2).join(' ').trim();
if (argLine) {
  const failed = await handle(argLine);
  process.exit(failed ? 1 : 0);
}

console.log('StockWise QA agent. Tell me what to test.\n' + HELP + '\n');
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: 'qa> ' });
rl.prompt();
for await (const line of rl) {
  if (/^(exit|quit|bye)$/i.test(line.trim())) break;
  try {
    await handle(line);
  } catch (e) {
    console.log(`That run stopped with an error: ${e.message}`);
  }
  rl.prompt();
}
rl.close();
