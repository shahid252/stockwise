/* eslint-disable no-console -- this is a command-line tool; console is its output */
// Agent controller: understands a scope, boots the isolated stack, runs the chosen feature modules, reports.
import { Run } from './run.mjs';
import { startStack } from './stack.mjs';
import { Api } from './api.mjs';
import { launchBrowser } from './browser.mjs';
import { OWNER, uiLogin, dismissGuide } from './ui.mjs';
import { ensureDirs, stamp } from './paths.mjs';
import { writeReports } from './report.mjs';
import { discover } from './discovery.mjs';

// Order matters a little: catalog data is created first, later features reuse it.
export const FEATURES = {
  auth: () => import('../features/auth.mjs'),
  catalog: () => import('../features/catalog.mjs'),
  stock: () => import('../features/stock.mjs'),
  sales: () => import('../features/sales.mjs'),
  insights: () => import('../features/insights.mjs'),
  cross: () => import('../features/cross.mjs'),
};

// Plain-language aliases → feature modules (filters by test-title keyword inside a module when given).
export const ALIASES = [
  [/entire|whole|full|everything|all features|complete/i, Object.keys(FEATURES)],
  [/auth|login|sign ?in|sign ?up|password|security|access/i, ['auth']],
  [/product|inventory|categor|supplier|customer|catalog/i, ['catalog']],
  [/stock|adjust|movement|low.?stock/i, ['stock']],
  [/sale|pos|udhaar|order|purchase|credit/i, ['sales']],
  [/dashboard|analytic|report|search|setting|team|notification|guide|export/i, ['insights']],
  [/responsive|phone|mobile|ui|offline|network|internet|isolation|cross/i, ['cross']],
];

export function resolveScope(command) {
  const picked = new Set();
  for (const [re, mods] of ALIASES) if (re.test(command)) mods.forEach((m) => picked.add(m));
  return Object.keys(FEATURES).filter((m) => picked.has(m));
}

export async function runScope({ command, modules, budgetMin = 15 }) {
  ensureDirs();
  const id = `QA-RUN-${stamp()}`;
  const run = new Run({ id, scope: command, budgetMs: budgetMin * 60_000 });
  console.log(
    `\n${id}\nCommand: "${command}"\nModules: ${modules.join(', ')} · time budget ${budgetMin} min\n`,
  );
  const stack = await startStack({ log: (m) => console.log(m) });
  let browser;
  try {
    const api = new Api(stack.apiUrl);
    await api.signup(OWNER);
    browser = await launchBrowser();
    // Real UI sign-in once; the session is reused by later tests.
    const lc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const lp = await lc.newPage();
    await uiLogin(lp, stack.webUrl, OWNER.email, OWNER.password);
    await lp.waitForURL(/dashboard/, { timeout: 15000 });
    await dismissGuide(lp);
    const storage = await lc.storageState();
    const ctx = { run, stack, api, browser, storage, owner: OWNER, shared: {} };
    run.discovery = await discover(lp, stack.webUrl, (m) => console.log(m));
    await lc.close();
    run.discoveredAt = new Date().toISOString();
    for (const m of modules) {
      const mod = await FEATURES[m]();
      run.features = run.features || [];
      run.features.push({ key: m, ...mod.meta });
      console.log(`\n▶ ${mod.meta.name}`);
      run.currentFeature = mod.meta.name;
      await mod.run(ctx);
    }
  } finally {
    run.finishedAt = Date.now();
    await browser?.close().catch(() => {});
    await stack.stop();
  }
  const files = writeReports(run);
  return { run, files };
}
