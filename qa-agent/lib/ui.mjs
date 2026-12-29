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
    .click({ timeout: 400 })
    .catch(() => {});
  // The guide can open its big panel by itself when a step completes; it covers the right side of the page.
  await page
    .getByRole('button', { name: 'Minimize' })
    .click({ timeout: 300 })
    .catch(() => {});
}

/** Open a searchable dropdown by its placeholder text, type to narrow it, and pick the matching option. */
export async function chooseFrom(page, trigger, search, option) {
  // The trigger is a combobox button; clicking its inner text does not open it.
  const combo = page.getByRole('combobox').filter({ hasText: trigger }).first();
  if (await combo.count()) await combo.click();
  else await page.getByText(trigger).first().click();
  const box = page
    .locator(
      '[role=dialog] input[placeholder*="earch"], [data-radix-popper-content-wrapper] input, [cmdk-input]',
    )
    .last();
  if (await box.isVisible({ timeout: 800 }).catch(() => false)) {
    await box.fill(search);
    await page.waitForTimeout(500);
  }
  await page.getByRole('option', { name: option }).first().click();
}

/**
 * Open a new browser context with its own real sign-in through the login form.
 * (The refresh cookie is single-use, so sessions must never be copied between contexts.)
 */
export async function openApp(
  t,
  ctx,
  { viewport = 'laptop', path = '/dashboard', user = ctx.owner, wait = true } = {},
) {
  const context = await ctx.browser.newContext({
    viewport: VIEWPORTS[viewport] || viewport,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  monitor(page, t);
  t.page = page;
  t.context = context;
  t.close = () => context.close();
  await uiLogin(page, ctx.stack.webUrl, user.email, user.password);
  await page.waitForURL(/\/(dashboard|sales|inventory|orders)/, { timeout: 15000 });
  if (path !== '/dashboard') await page.goto(ctx.stack.webUrl + path, { waitUntil: 'load' });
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
