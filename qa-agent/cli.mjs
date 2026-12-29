#!/usr/bin/env node
/* eslint-disable no-console -- this is a command-line tool; console is its output */
// Usage:  node cli.mjs "<command in plain words>"      e.g.  node cli.mjs "Test the entire application"
//         node cli.mjs doctor | smoke
import { resolveScope, runScope } from './lib/agent.mjs';
import { chromePath } from './lib/browser.mjs';

const args = process.argv.slice(2);
const budgetFlag = args.findIndex((a) => a === '--minutes');
const budgetMin = budgetFlag >= 0 ? Number(args.splice(budgetFlag, 2)[1]) : 15;
const command = args.join(' ').trim();
if (!command) {
  console.error('Give a command, e.g.  npm run qa -- "Test Product Management"');
  process.exit(2);
}
if (command === 'doctor') {
  // Checks the machine is ready. Starts nothing and touches no data.
  console.log(`Node ${process.version}`);
  console.log(`Google Chrome: ${chromePath()}`);
  console.log(
    'Ready. The agent only ever runs against its own throwaway database and localhost servers.',
  );
  process.exit(0);
}
const modules = resolveScope(command);
if (!modules.length) {
  console.error(
    `I could not map "${command}" to any feature area. Try: entire application, products, inventory, stock adjustments, sales, udhaar, orders, dashboard, settings, security, responsive.`,
  );
  process.exit(2);
}
const { run } = await runScope({ command, modules, budgetMin });
const c = (s) => run.results.filter((r) => r.status === s).length;
console.log(
  `\nPASS ${c('PASS')} · FAIL ${c('FAIL')} · BLOCKED ${c('BLOCKED')} · total ${run.results.length}`,
);
process.exit(c('FAIL') ? 1 : 0);
