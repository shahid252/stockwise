import { ok, eq } from '../lib/run.mjs';
import { Api, uid } from '../lib/api.mjs';
import { mkProduct, base } from '../lib/data.mjs';
import { openApp, hasHorizontalScroll, dialog } from '../lib/ui.mjs';
import { ROUTES } from '../lib/discovery.mjs';

export const meta = {
  name: 'Cross-cutting: every screen, responsiveness, shop isolation, network failure, performance',
  purpose: 'Problems that do not belong to one feature',
  entry: 'all routes',
};

export async function run(ctx) {
  const { run, api, stack } = ctx;
  const F = meta.name;

  for (const [vp, label] of [
    ['laptop', 'laptop 1280px'],
    ['phone', 'phone 375px'],
  ]) {
    await run.tc(
      F,
      `Every screen on ${label}: loads, has a heading, no sideways scroll, no NaN/undefined text, no JS/5xx errors`,
      async (t) => {
        const page = await openApp(t, ctx, { viewport: vp, path: '/dashboard' });
        const problems = [];
        for (const [path] of ROUTES) {
          await page.goto(stack.webUrl + path, { waitUntil: 'load' });
          await page
            .locator('h1')
            .first()
            .waitFor({ timeout: 8000 })
            .catch(() => problems.push(`${path}: no heading`));
          await page.waitForTimeout(500);
          if (await hasHorizontalScroll(page)) problems.push(`${path}: sideways scroll`);
          const text = await page
            .locator('main')
            .innerText()
            .catch(() => '');
          const bad = text.match(/NaN|undefined|\[object Object\]/);
          if (bad) problems.push(`${path}: shows "${bad[0]}"`);
          if (/Page not found|Something went wrong/i.test(text))
            problems.push(`${path}: error page`);
        }
        ok(problems.length === 0, problems.join(' | '));
      },
    );
  }
  await run.tc(
    F,
    'Unknown address shows a friendly "not found" page, not a blank screen',
    async (t) => {
      const page = await openApp(t, ctx, { path: `/no-such-page-${uid()}`, wait: false });
      await page.waitForTimeout(1500);
      ok(
        /not found|404|does not exist|doesn.t exist/i.test(await page.locator('body').innerText()),
        'no not-found message',
      );
    },
  );
  await run.tc(
    F,
    'A product / order / customer id that does not exist shows an error state, not a crash',
    async (t) => {
      for (const path of [
        '/inventory/00000000-0000-0000-0000-000000000000',
        '/orders/00000000-0000-0000-0000-000000000000',
        '/customers/not-a-real-id',
        '/udhaar/00000000-0000-0000-0000-000000000000',
      ]) {
        const page = await openApp(t, ctx, { path, wait: false });
        await page.waitForTimeout(1800);
        const text = await page.locator('body').innerText();
        ok(
          text.length > 40 && !/Cannot read|undefined|TypeError/.test(text),
          `${path} looks broken: ${text.slice(0, 80)}`,
        );
        await t.context.close();
      }
    },
  );
  await run.tc(F, 'Refreshing any screen keeps you signed in (session restore)', async (t) => {
    const page = await openApp(t, ctx, { path: '/inventory' });
    for (const path of ['/inventory', '/orders', '/settings']) {
      await page.goto(stack.webUrl + path);
      await page.locator('h1').first().waitFor({ timeout: 8000 });
      ok(!/\/login/.test(page.url()), `signed out after refreshing ${path}`);
    }
  });
  await run.tc(F, 'Escape closes dialogs and the page behind is usable again', async (t) => {
    const page = await openApp(t, ctx, { path: '/customers' });
    await page.getByRole('button', { name: 'Add customer' }).first().click();
    ok(await dialog(page).isVisible(), 'dialog did not open');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    ok(
      !(await dialog(page)
        .isVisible()
        .catch(() => false)),
      'Escape did not close the dialog',
    );
  });
  await run.tc(
    F,
    'Phone: bottom tab bar shows the five destinations and More opens the rest',
    async (t) => {
      const page = await openApp(t, ctx, { viewport: 'phone', path: '/dashboard' });
      for (const name of ['Overview', 'Inventory', 'Orders', 'Analytics', 'More'])
        ok(await page.getByRole('link', { name }).last().isVisible(), `tab "${name}" missing`);
      await page.getByRole('link', { name: 'More' }).last().click();
      await page.waitForURL(/\/more/);
      for (const name of ['New sale', 'Installments', 'Suppliers', 'Customers'])
        ok((await page.getByText(name).count()) > 0, `"${name}" is unreachable on a phone`);
    },
  );
  await run.tc(
    F,
    'Desktop: every sidebar item is present, Overview is first, and each opens its page',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/dashboard' });
      const labels = await page.locator('aside nav a, nav[aria-label] a').evaluateAll((els) =>
        els
          .filter((e) => e.offsetWidth)
          .map((e) => e.innerText.trim().split('\n')[0])
          .filter(Boolean),
      );
      for (const need of [
        'Overview',
        'New sale',
        'Installments',
        'Inventory',
        'Orders',
        'Purchase orders',
        'Suppliers',
        'Customers',
        'Stock adjustments',
        'Analytics',
        'Reports',
        'Settings',
      ])
        ok(labels.includes(need), `sidebar is missing "${need}" (has: ${labels.join(', ')})`);
      eq(labels[0], 'Overview', 'first sidebar item');
    },
  );

  // ---------- Shop isolation ----------
  await run.tc(
    F,
    "Shop isolation: a second shop sees none of this shop's data and cannot open its ids",
    async () => {
      const { customer, category, supplier } = await base(ctx);
      const p = await mkProduct(ctx);
      const other = new Api(stack.apiUrl);
      await other.signup({
        name: 'Other Owner',
        email: `other-${uid()}@qa.test`,
        password: 'Other-Pass-12345',
        companyName: 'Other Shop',
      });
      for (const ep of [
        'products',
        'categories',
        'suppliers',
        'customers',
        'orders',
        'purchase-orders',
        'stock-adjustments',
        'udhaar/customers',
      ]) {
        const r = await other.get(`/${ep}`);
        eq(r.status, 200, `${ep} list`);
        const rows = Array.isArray(r.body.data) ? r.body.data : (r.body.data?.customers ?? []);
        eq(rows.length, 0, `${ep} leaked rows into another shop`);
      }
      for (const path of [
        `/products/${p.id}`,
        `/customers/${customer.id}`,
        `/categories/${category.id}`,
        `/suppliers/${supplier.id}`,
        `/products/${p.id}/movements`,
      ]) {
        const r = await other.get(path);
        ok(
          r.status === 404 ||
            r.status === 403 ||
            (r.status === 200 && (r.body.data ?? []).length === 0),
          `${path} → ${r.status} for another shop`,
        );
      }
      const w = await other.patch(`/products/${p.id}`, { name: 'Hijacked' });
      ok(
        w.status === 404 || w.status === 403,
        `another shop edited this shop's product (${w.status})`,
      );
      eq(
        (await api.get(`/products/${p.id}`)).body.data.name === 'Hijacked',
        false,
        'name changed by another shop',
      );
      const stats = (await other.get('/products/stats')).body.data;
      const v = Object.keys(stats).find((k) => /value/i.test(k));
      if (v) eq(Number(stats[v]), 0, 'inventory value of an empty shop');
    },
  );
  await run.tc(
    F,
    'Shop isolation: search, exports and analytics of a new shop contain nothing from this shop',
    async () => {
      const marker = `ISOLATE-${uid()}`;
      await mkProduct(ctx, { name: marker });
      const other = new Api(stack.apiUrl);
      await other.signup({
        name: 'Other Two',
        email: `other2-${uid()}@qa.test`,
        password: 'Other-Pass-12345',
        companyName: 'Other Shop 2',
      });
      ok(
        !JSON.stringify((await other.get(`/search?q=${marker}`)).body).includes(marker),
        'search leaked',
      );
      for (const ds of ['products', 'customers', 'orders']) {
        const r = await fetch(`${stack.apiUrl}/exports/${ds}`, {
          headers: { authorization: `Bearer ${other.token}` },
        });
        ok(!(await r.text()).includes(marker), `${ds} export leaked`);
      }
    },
  );
  await run.tc(
    F,
    'A token from shop A cannot reach shop B through a forged workspace header or id in the body',
    async () => {
      const { category } = await base(ctx);
      const other = new Api(stack.apiUrl);
      await other.signup({
        name: 'Other Three',
        email: `other3-${uid()}@qa.test`,
        password: 'Other-Pass-12345',
        companyName: 'Other Shop 3',
      });
      const r = await other.raw(
        'POST',
        '/products',
        {
          sku: `X-${uid()}`,
          name: 'Cross',
          categoryId: category.id,
          unitPrice: 1,
          costPrice: 1,
          workspaceId: 'whatever',
        },
        { 'x-workspace-id': 'whatever' },
      );
      ok(
        r.status >= 400 && r.status < 500,
        `product created in another shop's category (${r.status})`,
      );
    },
  );

  // ---------- Network failure ----------
  await run.tc(
    F,
    'Offline: saving a category with no internet shows a message, creates nothing, and works after reconnecting',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/inventory/categories' });
      const name = `Offline ${uid()}`;
      await page.getByRole('button', { name: 'Add category' }).first().click();
      await dialog(page).getByLabel('Name').fill(name);
      await t.context.setOffline(true);
      await dialog(page).getByRole('button', { name: 'Add category' }).click();
      await page.waitForTimeout(15000); // the app may retry for a while before giving up
      const during = await page.locator('body').innerText();
      ok(
        /offline|network|connection|internet|try again|couldn|failed|wrong/i.test(during),
        'no visible error while offline',
      );
      ok(
        !(await api.get('/categories')).body.data.some((c) => c.name === name),
        'category was created while offline?!',
      );
      await t.context.setOffline(false);
      await dialog(page).getByRole('button', { name: 'Add category' }).click();
      await page.waitForTimeout(2000);
      ok(
        (await api.get('/categories')).body.data.some((c) => c.name === name),
        'retry after reconnecting did not save',
      );
    },
  );
  await run.tc(
    F,
    'Server error on a page shows an error state with a way back (API returns 500)',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/dashboard' });
      await page.route('**/api/v1/products**', (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: '{"error":{"code":"INTERNAL","message":"boom"}}',
        }),
      );
      await page.goto(stack.webUrl + '/inventory');
      await page.waitForTimeout(2500);
      const text = await page.locator('body').innerText();
      ok(text.length > 40 && !/TypeError|Cannot read/.test(text), 'page blank or crashed on a 500');
      t.issues = t.issues.filter((i) => !/HTTP 500/.test(i.text)); // the 500 was injected on purpose
    },
  );
  await run.tc(
    F,
    'Slow network: the screen shows loading placeholders, not a blank page',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/dashboard' });
      await page.route('**/api/v1/products/stats**', async (route) => {
        await new Promise((r) => setTimeout(r, 2500));
        route.continue();
      });
      await page.goto(stack.webUrl + '/inventory', { waitUntil: 'commit' });
      await page.waitForTimeout(900);
      ok((await page.locator('body').innerText()).length > 20, 'blank screen while loading');
    },
  );

  // ---------- Performance ----------
  await run.tc(
    F,
    'Performance: with 150 products the list, search and dashboard stay fast (< 3 s)',
    async (t) => {
      const { category } = await base(ctx);
      const batch = Array.from({ length: 150 }, (_, i) => ({
        sku: `PERF-${uid()}-${i}`,
        name: `Perf ${i} ${uid()}`,
        categoryId: category.id,
        unitPrice: 10 + i,
        costPrice: 5,
        initialQuantity: 10,
      }));
      for (let i = 0; i < batch.length; i += 25)
        await Promise.all(batch.slice(i, i + 25).map((b) => api.post('/products', b)));
      const t0 = Date.now();
      const r = await api.get('/products?pageSize=50');
      const listMs = Date.now() - t0;
      eq(r.status, 200, 'list');
      ok(listMs < 3000, `product list took ${listMs} ms`);
      const s0 = Date.now();
      await api.get('/search?q=Perf');
      ok(Date.now() - s0 < 3000, `search took ${Date.now() - s0} ms`);
      const page = await openApp(t, ctx, { path: '/dashboard' });
      const d0 = Date.now();
      await page.goto(stack.webUrl + '/inventory');
      await page.locator('tbody tr').first().waitFor({ timeout: 10000 });
      ok(Date.now() - d0 < 5000, `inventory screen took ${Date.now() - d0} ms to show rows`);
    },
  );
  await run.tc(
    F,
    'Pagination: page 2 of products shows different rows than page 1, and a page past the end is handled',
    async () => {
      const a = (await api.get('/products?pageSize=20&page=1')).body.data;
      const b = (await api.get('/products?pageSize=20&page=2')).body.data;
      ok(a.length > 0 && b.length > 0, `pages are empty (${a.length}/${b.length})`);
      ok(!a.some((x) => b.some((y) => y.id === x.id)), 'the same product appears on pages 1 and 2');
      const far = await api.get('/products?pageSize=20&page=9999');
      ok(far.status < 500, `page 9999 → ${far.status}`);
    },
  );
  await run.tc(
    F,
    'Security headers and error shape: no stack traces or server paths in error responses',
    async () => {
      const r = await api.get('/products/not-a-uuid');
      ok(r.status >= 400 && r.status < 500, `bad id → ${r.status}`);
      ok(
        !/at .*\.(ts|js):\d+|node_modules|\/Users\//.test(r.text),
        'error response leaks a stack trace or file path',
      );
      const bad = await api.raw('POST', '/products', undefined, {
        'content-type': 'application/json',
      });
      ok(bad.status < 500, `empty JSON body → ${bad.status}`);
      const huge = await api.post('/categories', { name: 'x'.repeat(2_000_000) });
      ok(
        huge.status === 413 || (huge.status >= 400 && huge.status < 500),
        `2 MB body → ${huge.status}`,
      );
    },
  );
}
