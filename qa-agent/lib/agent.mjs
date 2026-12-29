/* global document -- used inside the page-side watching banner script */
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
    // Keep the first-time welcome popup out of the way for ordinary tests (the popup itself is tested separately).
    await api.patch('/setup-guide', { panel: 'minimized' });
    browser = await launchBrowser();
    if (process.env.QA_HEADED === '1') {
      // Watching mode: every window shows, in a corner banner, which test the agent is performing right now.
      const original = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await original(options);
        await context.addInitScript((title) => {
          const put = () => {
            if (document.getElementById('qa-banner') || !document.body) return;
            const b = document.createElement('div');
            b.id = 'qa-banner';
            b.textContent = `QA agent testing: ${title}`;
            b.style.cssText =
              'position:fixed;left:8px;bottom:8px;z-index:2147483647;max-width:70vw;background:#111;color:#fff;font:12px system-ui;padding:6px 10px;border-radius:8px;opacity:.88;pointer-events:none';
            document.body.appendChild(b);
          };
          document.addEventListener('DOMContentLoaded', put);
          setInterval(put, 500);
        }, globalThis.__QA_CURRENT ?? '');
        return context;
      };
    }
    // Real UI sign-in once; the session is reused by later tests.
    const lc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const lp = await lc.newPage();
    await uiLogin(lp, stack.webUrl, OWNER.email, OWNER.password);
    await lp.waitForURL(/dashboard/, { timeout: 15000 });
    await dismissGuide(lp);
    const ctx = { run, stack, api, browser, owner: OWNER, shared: {} };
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
    const crash = globalThis.__QA_API_EXIT;
    if (crash) {
      run.results.push({
        feature: 'Server stability',
        title: 'The API process stays alive for the whole test run',
        status: 'FAIL',
        confirmed: true,
        frequency: '1/1',
        ms: 0,
        detail: `API process exited (code ${crash.code}, signal ${crash.signal}) while running: ${crash.during}. Last output: ${String(crash.log).replace(/\s+/g, ' ').slice(-700)}`,
      });
    }
    run.finishedAt = Date.now();
    await browser?.close().catch(() => {});
    await stack.stop();
  }
  const files = writeReports(run);
  console.log(`\nReport: ${files.markdown}\n        ${files.html}`);
  return { run, files };
}
