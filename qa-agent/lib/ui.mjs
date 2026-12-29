/* global document -- used inside page.evaluate(), which runs in the browser */
// Real-browser helpers: signed-in contexts, console/network monitoring, common widgets.
import { VIEWPORTS } from './browser.mjs';

export const OWNER = {
  name: 'QA Owner',
  email: 'qa.owner@qa.test',
  password: 'Qa-Owner-Pass-123',
  companyName: 'QA Test Shop',
};

/** Attach monitoring: uncaught JS errors and HTTP 5xx are "hard" (fail the test). 4xx are recorded as soft. */
export function monitor(page, t) {
  page.on('pageerror', (e) => t.issues.push({ hard: true, text: `JS error: ${e.message}` }));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
      t.issues.push({ hard: true, text: `console.error: ${m.text().slice(0, 160)}` });
  });
  page.on('response', (r) => {
    if (r.status() >= 500)
      t.issues.push({
        hard: true,
        text: `HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`,
      });
    else if (r.status() >= 400)
      t.issues.push({
        hard: false,
        text: `HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`,
      });
  });
}

export async function dismissGuide(page) {
  await page
    .getByRole('button', { name: 'Maybe later' })
    .click({ timeout: 1200 })
    .catch(() => {});
}

/** Open a new signed-in browser context (own session) for one test. */
export async function openApp(
  t,
  ctx,
  { viewport = 'laptop', path = '/dashboard', storage = ctx.storage, wait = true } = {},
) {
  const context = await ctx.browser.newContext({
    viewport: VIEWPORTS[viewport] || viewport,
    storageState: storage,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  monitor(page, t);
  t.page = page;
  t.context = context;
  t.close = () => context.close();
  await page.goto(ctx.stack.webUrl + path, { waitUntil: 'load' });
  if (wait) {
    await page.locator('h1').first().waitFor({ timeout: 10000 });
    await dismissGuide(page);
  }
  return page;
}

export async function uiLogin(page, webUrl, email, password) {
  await page.goto(webUrl + '/login', { waitUntil: 'load' });
  await page.locator('input[type=password]').waitFor({ timeout: 10000 });
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', password);
  await page.click('button[type=submit]');
}

export const dialog = (page) => page.getByRole('dialog');

export async function pick(page, scope, label, option) {
  await scope.getByLabel(label).first().click();
  await page.getByRole('option', { name: option }).first().click();
}

export const toast = (page) => page.locator('[data-sonner-toast], [role=status], [role=alert]');

export async function hasHorizontalScroll(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
}
