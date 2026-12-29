/* global document, location -- used inside page.evaluate(), which runs in the browser */
// Application discovery: visits real routes in the real UI and records what is actually on screen.
// Output is an app map built from observation (not from reading source and assuming).
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { ROOT } from './paths.mjs';

export const ROUTES = [
  ['/dashboard', 'Overview (dashboard)'],
  ['/sales/new', 'New sale (counter POS)'],
  ['/udhaar', 'Installments (customer credit)'],
  ['/inventory', 'Inventory › Products'],
  ['/inventory/categories', 'Inventory › Categories'],
  ['/orders', 'Orders'],
  ['/orders/new', 'Orders › New order'],
  ['/purchase-orders', 'Purchase orders'],
  ['/purchase-orders/new', 'Purchase orders › New'],
  ['/suppliers', 'Suppliers'],
  ['/customers', 'Customers'],
  ['/stock-adjustments', 'Stock adjustments'],
  ['/analytics', 'Analytics'],
  ['/reports', 'Reports'],
  ['/settings', 'Settings › Workspace'],
  ['/settings/team', 'Settings › Team'],
  ['/settings/account', 'Settings › Account'],
  ['/more', 'More'],
];

export async function discover(page, baseUrl, log = () => {}) {
  const map = [];
  for (const [path, name] of ROUTES) {
    const apiCalls = new Set();
    const onReq = (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/api/'))
        apiCalls.add(`${r.method()} ${u.pathname.replace(/[0-9a-f-]{36}/g, ':id')}`);
    };
    page.on('request', onReq);
    const t0 = Date.now();
    await page.goto(baseUrl + path, { waitUntil: 'load' });
    await page
      .locator('main h1, h1')
      .first()
      .waitFor({ timeout: 8000 })
      .catch(() => {});
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => {
      const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      const txt = (e) =>
        (e.innerText || e.getAttribute('aria-label') || e.placeholder || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 40);
      const main = document.querySelector('main') || document.body;
      return {
        title: document.querySelector('h1')?.innerText?.trim() || null,
        headings: [...main.querySelectorAll('h2,h3')].filter(vis).map(txt).slice(0, 12),
        buttons: [...main.querySelectorAll('button,[role=button]')]
          .filter(vis)
          .map(txt)
          .filter(Boolean)
          .slice(0, 40),
        inputs: [...main.querySelectorAll('input,select,textarea')]
          .filter(vis)
          .map((e) => `${e.tagName.toLowerCase()}:${e.type || ''}:${e.name || e.id || txt(e)}`)
          .slice(0, 30),
        links: [...main.querySelectorAll('a[href]')]
          .filter(vis)
          .map((a) => a.getAttribute('href'))
          .filter((h) => h?.startsWith('/'))
          .slice(0, 25),
        tables: main.querySelectorAll('table').length,
        rows: main.querySelectorAll('tbody tr').length,
        text: main.innerText.length,
        url: location.pathname,
      };
    });
    page.off('request', onReq);
    const entry = { path, name, loadMs: Date.now() - t0, apis: [...apiCalls].sort(), ...info };
    map.push(entry);
    log(
      `  discovered ${path} — "${info.title}" ${info.buttons.length} buttons, ${info.inputs.length} fields, ${apiCalls.size} API calls`,
    );
  }
  writeFileSync(
    join(ROOT, 'knowledge', 'app-map.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), screens: map }, null, 2),
  );
  return map;
}
