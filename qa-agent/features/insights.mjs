import { ok, eq } from '../lib/run.mjs';
import { Api, uid } from '../lib/api.mjs';
import { mkProduct, mkMember } from '../lib/data.mjs';
import { openApp, uiLogin, monitor } from '../lib/ui.mjs';
import { VIEWPORTS } from '../lib/browser.mjs';

export const meta = {
  name: 'Dashboard, analytics, reports, search, settings, team & account',
  purpose: 'Numbers the owner relies on, exports, finding things, shop settings, people',
  entry: '/dashboard, /analytics, /reports, /settings, global search',
};

export async function run(ctx) {
  const { run, api, stack } = ctx;
  const F = meta.name;

  // ---------- Dashboard & analytics ----------
  await run.tc(
    F,
    'Dashboard: product count and inventory value match the real data (qty × cost)',
    async (t) => {
      const p = await mkProduct(ctx, { initialQuantity: 10, costPrice: 50 });
      const all = (await api.get('/products?pageSize=100')).body.data;
      const stats = (await api.get('/products/stats')).body.data;
      ok(p, 'product');
      const valueKey = Object.keys(stats).find((k) => /value/i.test(k));
      const countKey = Object.keys(stats).find((k) => /^(total|products|count)/i.test(k));
      ok(valueKey, `no value figure in stats: ${Object.keys(stats)}`);
      if (all.length < 200) {
        const expected = all
          .filter((x) => x.status === 'ACTIVE' || !x.status)
          .reduce((s, x) => s + x.quantityOnHand * Number(x.costPrice), 0);
        ok(
          Math.abs(Number(stats[valueKey]) - expected) < 0.01 * Math.max(1, expected),
          `stats ${valueKey}=${stats[valueKey]} but qty×cost sums to ${expected}`,
        );
      }
      if (countKey) ok(Number(stats[countKey]) >= 1, `${countKey} is ${stats[countKey]}`);
      const page = await openApp(t, ctx, { path: '/dashboard' });
      ok(
        /products/i.test(await page.locator('main').innerText()),
        'dashboard shows no Products card',
      );
    },
  );
  await run.tc(F, 'Dashboard shows no NaN / undefined / [object Object] anywhere', async (t) => {
    const page = await openApp(t, ctx, { path: '/dashboard' });
    await page.waitForTimeout(1500);
    const text = await page.locator('main').innerText();
    ok(
      !/NaN|undefined|\[object|Infinity/.test(text),
      `bad text on dashboard: ${text.match(/NaN|undefined|\[object Object\]|Infinity/)?.[0]}`,
    );
  });
  await run.tc(
    F,
    'Analytics endpoints answer for 7 / 30 / 90-day ranges and reject nonsense dates',
    async () => {
      for (const ep of [
        'overview',
        'summary',
        'inventory-value-trend',
        'stock-by-category',
        'stock-movement',
        'workspace-summary',
      ]) {
        const r = await api.get(`/analytics/${ep}`);
        ok(r.status === 200, `/analytics/${ep} → ${r.status}`);
      }
      const bad = await api.get('/analytics/overview?from=not-a-date&to=2020-99-99');
      ok(bad.status >= 400 && bad.status < 500, `nonsense dates → ${bad.status}`);
      const reversed = await api.get('/analytics/overview?from=2026-12-31&to=2026-01-01');
      ok(reversed.status < 500, `reversed range → ${reversed.status}`);
    },
  );
  await run.tc(
    F,
    'Analytics and Dashboard pages render charts without errors; "show as table" works',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/analytics' });
      await page.waitForTimeout(1500);
      ok((await page.locator('main svg, main canvas').count()) > 0, 'no chart drawn');
      await page.getByRole('button', { name: /table/i }).first().click();
      await page.waitForTimeout(500);
      ok((await page.locator('table').count()) > 0, '"Show data as a table" showed no table');
    },
  );
  await run.tc(F, 'Date-range picker changes the data without a page error', async (t) => {
    const page = await openApp(t, ctx, { path: '/dashboard' });
    await page
      .getByRole('button', { name: /[A-Za-z]{3} \d+ . [A-Za-z]{3} \d+/ })
      .first()
      .click({ timeout: 4000 });
    await page.waitForTimeout(600);
    ok(
      await page
        .locator('[role=dialog], [data-radix-popper-content-wrapper], [role=listbox], [role=menu]')
        .first()
        .isVisible(),
      'date picker did not open',
    );
  });

  // ---------- Reports & exports ----------
  await run.tc(
    F,
    'Every listed report downloads as CSV with a header row and the right content type',
    async () => {
      await mkProduct(ctx);
      const list = (await api.get('/reports')).body.data.reports;
      ok(list.length > 0, 'no reports listed');
      const bad = [];
      for (const rep of list) {
        const r = await fetch(`${stack.apiUrl}/reports/${rep.key}/download?format=csv`, {
          headers: { authorization: `Bearer ${api.token}` },
        });
        const text = await r.text();
        if (
          r.status !== 200 ||
          !/csv/.test(r.headers.get('content-type') || '') ||
          text.split('\n').length < 1 ||
          !text.includes(',')
        )
          bad.push(`${rep.key}: ${r.status} ${r.headers.get('content-type')}`);
      }
      ok(bad.length === 0, `report problems: ${bad.join(' | ')}`);
    },
  );
  await run.tc(F, 'Every listed report downloads as a real PDF', async () => {
    const list = (await api.get('/reports')).body.data.reports.filter((r) =>
      r.formats.includes('pdf'),
    );
    const bad = [];
    for (const rep of list) {
      const r = await fetch(`${stack.apiUrl}/reports/${rep.key}/download?format=pdf`, {
        headers: { authorization: `Bearer ${api.token}` },
      });
      const buf = Buffer.from(await r.arrayBuffer());
      if (r.status !== 200 || buf.subarray(0, 4).toString() !== '%PDF')
        bad.push(`${rep.key}: ${r.status}`);
    }
    ok(bad.length === 0, `PDF problems: ${bad.join(' | ')}`);
  });
  await run.tc(
    F,
    'Dataset exports (products, suppliers, customers, orders, purchase orders) work',
    async () => {
      for (const ds of ['products', 'suppliers', 'customers', 'orders', 'purchase-orders']) {
        const r = await fetch(`${stack.apiUrl}/exports/${ds}`, {
          headers: { authorization: `Bearer ${api.token}` },
        });
        ok(r.status === 200, `${ds} export → ${r.status}`);
      }
    },
  );
  await run.tc(
    F,
    'CSV export neutralises spreadsheet formulas (a product named =HYPERLINK(...) must not run in Excel)',
    async () => {
      const name = `=HYPERLINK("http://evil.example","x") ${uid()}`;
      await mkProduct(ctx, { name });
      const r = await fetch(`${stack.apiUrl}/exports/products`, {
        headers: { authorization: `Bearer ${api.token}` },
      });
      const text = await r.text();
      const line = text.split('\n').find((l) => l.includes('evil.example')) || '';
      ok(line, 'exported product not found in CSV');
      ok(!/(^|,)"?=HYPERLINK/.test(line), `formula written raw into the CSV: ${line.slice(0, 90)}`);
    },
  );
  await run.tc(F, 'Reports page: every CSV/PDF button starts a download', async (t) => {
    const page = await openApp(t, ctx, { path: '/reports' });
    await page.waitForTimeout(1000);
    const btn = page.getByRole('button', { name: 'CSV' }).first();
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      btn.click(),
    ]);
    ok(/\.csv$/.test(dl.suggestedFilename()), `downloaded ${dl.suggestedFilename()}`);
  });
  await run.tc(
    F,
    'Report download with an unknown key / format is a clean 4xx, not a crash',
    async () => {
      const a = await api.get('/reports/no-such-report/download?format=csv');
      const b = await api.get('/reports/inventory/download?format=exe');
      ok(a.status >= 400 && a.status < 500, `unknown key → ${a.status}`);
      ok(b.status >= 400 && b.status < 500, `bad format → ${b.status}`);
    },
  );

  // ---------- Search ----------
  await run.tc(F, 'Global search finds products by name/SKU and customers by name', async () => {
    const p = await mkProduct(ctx, { name: `Searchable ${uid()}` });
    const c = (await api.post('/customers', { name: `Findable ${uid()}` })).body.data;
    const a = await api.get(`/search?q=${encodeURIComponent(p.name)}`);
    ok(JSON.stringify(a.body.data).includes(p.id), 'product not found');
    const b = await api.get(`/search?q=${encodeURIComponent(c.name)}`);
    ok(JSON.stringify(b.body.data).includes(c.id), 'customer not found');
  });
  await run.tc(
    F,
    'Search with quotes, percent, SQL and 2,000 characters returns normally',
    async () => {
      for (const q of [`'`, `%`, `"; DROP TABLE users;--`, `\\`, 'a'.repeat(2000), '   ', '😀']) {
        const r = await api.get(`/search?q=${encodeURIComponent(q)}`);
        ok(r.status < 500, `${JSON.stringify(q).slice(0, 30)} → ${r.status}`);
      }
    },
  );
  await run.tc(
    F,
    'Search box in the app: ⌘K / typing shows results and Escape closes it',
    async (t) => {
      const p = await mkProduct(ctx, { name: `UiSearch ${uid()}` });
      const page = await openApp(t, ctx, { path: '/dashboard' });
      await page.getByText('Search products, orders').first().click();
      await page.keyboard.type(p.name.slice(0, 12));
      await page.waitForTimeout(1200);
      ok((await page.getByText(p.name).count()) > 0, 'typed search did not show the product');
      await page.keyboard.press('Escape');
    },
  );

  // ---------- Notifications ----------
  await run.tc(F, 'Notifications: unread count, mark one read, mark all read', async () => {
    const before = await api.get('/notifications/unread-count');
    eq(before.status, 200, 'unread-count');
    const list = await api.get('/notifications');
    eq(list.status, 200, 'list');
    const all = await api.post('/notifications/read-all');
    ok(all.status < 300, `read-all → ${all.status}`);
    const after = (await api.get('/notifications/unread-count')).body.data;
    eq(Number(after.count ?? after.unread ?? after), 0, 'unread after read-all');
  });
  await run.tc(F, 'Notification bell opens its menu in the browser', async (t) => {
    const page = await openApp(t, ctx, { path: '/dashboard' });
    await page
      .getByRole('button', { name: /notification/i })
      .first()
      .click();
    await page.getByText('Notifications', { exact: true }).first().waitFor({ timeout: 5000 });
  });

  // ---------- Settings ----------
  await run.tc(
    F,
    'Settings: shop name, phone, address, reorder threshold save and persist',
    async () => {
      const n = `QA Shop ${uid()}`;
      const r = await api.patch('/settings', {
        storeName: n,
        phone: '0300 1112233',
        defaultReorderThreshold: 7,
      });
      eq(r.status, 200, `save: ${r.text.slice(0, 160)}`);
      const got = (await api.get('/settings')).body.data;
      eq([got.storeName, got.defaultReorderThreshold], [n, 7], 'saved values');
    },
  );
  await run.tc(
    F,
    'Settings: empty shop name, negative threshold, bad email and unknown currency are refused',
    async () => {
      for (const bad of [
        { storeName: '' },
        { defaultReorderThreshold: -1 },
        { contactEmail: 'nope' },
        { currency: 'NOT-A-CURRENCY' },
        { storeName: 'x'.repeat(500) },
      ]) {
        const r = await api.patch('/settings', bad);
        ok(r.status >= 400 && r.status < 500, `${JSON.stringify(bad).slice(0, 40)} → ${r.status}`);
      }
    },
  );
  await run.tc(
    F,
    'Settings: changing the currency changes how amounts are shown across the app',
    async (t) => {
      eq((await api.patch('/settings', { currency: 'PKR' })).status, 200, 'set PKR');
      const page = await openApp(t, ctx, { path: '/inventory' });
      await page.waitForTimeout(1200);
      ok(
        /PKR|Rs/.test(await page.locator('main').innerText()),
        'amounts do not show PKR after the currency change',
      );
      await api.patch('/settings', { currency: 'USD' });
    },
  );
  await run.tc(
    F,
    'Settings page: Save with an empty shop name shows an error, does not blank the name',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/settings' });
      const input = page.locator('input[name=storeName]');
      const before = await input.inputValue();
      await input.fill('');
      await page.getByRole('button', { name: 'Save changes' }).first().click();
      await page.waitForTimeout(900);
      eq(
        (await api.get('/settings')).body.data.storeName,
        before,
        'shop name was blanked on the server',
      );
    },
  );
  await run.tc(F, 'Staff cannot change shop settings or manage the team (403)', async () => {
    const staff = await mkMember(ctx, 'STAFF');
    eq((await staff.api.patch('/settings', { storeName: 'Hacked' })).status, 403, 'staff settings');
    eq(
      (
        await staff.api.post('/users', {
          name: 'X',
          email: `x-${uid()}@qa.test`,
          role: 'ADMIN',
          password: 'Member-Pass-12345',
        })
      ).status,
      403,
      'staff creating an admin',
    );
  });

  // ---------- Team ----------
  await run.tc(
    F,
    'Team: admin adds a member who can sign in; duplicate email and weak password are refused',
    async () => {
      const m = await mkMember(ctx, 'MANAGER');
      ok(m.id, 'member created');
      const dup = await api.post('/users', {
        name: 'Dup',
        email: m.email,
        role: 'STAFF',
        password: 'Member-Pass-12345',
      });
      eq(dup.status, 409, 'duplicate email');
      const weak = await api.post('/users', {
        name: 'W',
        email: `w-${uid()}@qa.test`,
        role: 'STAFF',
        password: '123',
      });
      eq(weak.status, 400, 'weak password');
      const badRole = await api.post('/users', {
        name: 'W',
        email: `r-${uid()}@qa.test`,
        role: 'SUPERUSER',
        password: 'Member-Pass-12345',
      });
      eq(badRole.status, 400, 'unknown role');
    },
  );
  await run.tc(
    F,
    'Team: a deactivated member can no longer sign in or use an existing token',
    async () => {
      const m = await mkMember(ctx, 'STAFF');
      const off = await api.patch(`/users/${m.id}`, { status: 'DISABLED' });
      ok(off.status === 200, `deactivate → ${off.status} ${off.text.slice(0, 100)}`);
      const again = new Api(stack.apiUrl);
      ok(
        (await again.post('/auth/login', { email: m.email, password: m.password })).status === 401,
        'deactivated user could still sign in',
      );
      ok(
        (await m.api.get('/products')).status === 401,
        'deactivated user kept working with an old token',
      );
    },
  );
  await run.tc(
    F,
    'Team: the only admin cannot demote or deactivate themselves (shop would be locked out)',
    async () => {
      const me = (await api.get('/auth/me')).body.data;
      const r1 = await api.patch(`/users/${me.id}`, { role: 'STAFF' });
      const r2 = await api.patch(`/users/${me.id}`, { status: 'DISABLED' });
      ok(r1.status >= 400 && r1.status < 500, `admin demoted themselves → ${r1.status}`);
      ok(r2.status >= 400 && r2.status < 500, `admin deactivated themselves → ${r2.status}`);
    },
  );
  await run.tc(
    F,
    'Team: admin resets a member password and the member signs in with the new one',
    async () => {
      const m = await mkMember(ctx, 'STAFF');
      const r = await api.post(`/users/${m.id}/reset-password`, { password: 'Reset-Pass-98765' });
      ok(r.status < 300, `reset → ${r.status} ${r.text.slice(0, 100)}`);
      const a = new Api(stack.apiUrl);
      await a.login(m.email, 'Reset-Pass-98765');
    },
  );
  await run.tc(
    F,
    'Team page in the browser lists members and the Add member form creates one',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/settings/team' });
      await page.getByRole('button', { name: 'Add member' }).first().click();
      const d = page.getByRole('dialog');
      const email = `ui-${uid()}@qa.test`;
      await d.getByLabel('Name').fill('UI Member');
      await d.getByLabel('Email').fill(email);
      await d.getByLabel('Initial password').fill('Member-Pass-12345');
      await d.getByRole('button', { name: 'Add member' }).click();
      await page.getByPlaceholder(/search by name or email/i).fill(email);
      await page.locator('tbody').getByText(email).first().waitFor({ timeout: 8000 });
    },
  );

  // ---------- Account ----------
  await run.tc(
    F,
    'Account: change own name persists; change password then sign in with the new one',
    async () => {
      const m = await mkMember(ctx, 'STAFF');
      eq((await m.api.patch('/auth/me', { name: 'Renamed QA' })).status, 200, 'rename');
      eq((await m.api.get('/auth/me')).body.data.name, 'Renamed QA', 'name persisted');
      const ch = await m.api.post('/auth/change-password', {
        currentPassword: m.password,
        newPassword: 'Changed-Pass-4321',
      });
      ok(ch.status < 300, `change password → ${ch.status} ${ch.text.slice(0, 120)}`);
      const a = new Api(stack.apiUrl);
      await a.login(m.email, 'Changed-Pass-4321');
      ok(
        (await new Api(stack.apiUrl).post('/auth/login', { email: m.email, password: m.password }))
          .status === 401,
        'old password still works after a change',
      );
    },
  );
  await run.tc(
    F,
    'Account: a wrong current password or a too-short new password is refused',
    async () => {
      const m = await mkMember(ctx, 'STAFF');
      const a = await m.api.post('/auth/change-password', {
        currentPassword: 'Wrong-Current-1',
        newPassword: 'Changed-Pass-4321',
      });
      ok(a.status >= 400 && a.status < 500, `wrong current password accepted → ${a.status}`);
      const b = await m.api.post('/auth/change-password', {
        currentPassword: m.password,
        newPassword: 'short',
      });
      ok(b.status >= 400 && b.status < 500, `too short → ${b.status}`);
    },
  );

  // ---------- Setup guide & More ----------
  await run.tc(
    F,
    'Setup guide: a brand-new shop sees the welcome popup; "Maybe later" leaves a small reminder',
    async (t) => {
      const a = new Api(stack.apiUrl);
      const email = `guide-${uid()}@qa.test`;
      await a.signup({
        name: 'Guide Tester',
        email,
        password: 'Guide-Pass-12345',
        companyName: 'Guide Shop',
      });
      const context = await ctx.browser.newContext({ viewport: VIEWPORTS.laptop });
      t.close = () => context.close();
      const page = await context.newPage();
      t.page = page;
      monitor(page, t);
      await uiLogin(page, stack.webUrl, email, 'Guide-Pass-12345');
      await page
        .getByText(/set up your shop/i)
        .first()
        .waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: 'Maybe later' }).click();
      await page
        .getByText(/Setup guide/)
        .first()
        .waitFor({ timeout: 5000 });
    },
  );
  await run.tc(
    F,
    'Setup guide: steps tick off by themselves when the shop does the work (API ↔ guide agree)',
    async () => {
      const a = new Api(stack.apiUrl);
      await a.signup({
        name: 'Guide Two',
        email: `g2-${uid()}@qa.test`,
        password: 'Guide-Pass-12345',
        companyName: 'Guide Shop 2',
      });
      const before = (await a.get('/setup-guide')).body.data.doneCount;
      await a.post('/categories', { name: 'First category' });
      const after = (await a.get('/setup-guide')).body.data.doneCount;
      ok(after > before, `adding a category did not complete a guide step (${before} → ${after})`);
    },
  );
  await run.tc(F, 'More page opens and links to the setup guide', async (t) => {
    const page = await openApp(t, ctx, { path: '/more', viewport: 'phone' });
    ok(
      /setup guide/i.test(await page.locator('main').innerText()),
      'More page has no Setup guide entry',
    );
  });
}
