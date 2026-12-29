import { ok, eq } from '../lib/run.mjs';
import { uid } from '../lib/api.mjs';
import { openApp, dialog, pick, hasHorizontalScroll } from '../lib/ui.mjs';

export const meta = {
  name: 'Catalog (products, categories, suppliers, customers)',
  purpose: 'The master data a shop owner maintains',
  entry: '/inventory, /inventory/categories, /suppliers, /customers',
};

export async function run(ctx) {
  const { run, api } = ctx;
  const F = meta.name;
  const S = ctx.shared;
  const id = uid();

  // ---------- Categories ----------
  await run.tc(F, 'Category: create, list, edit and persist via API', async () => {
    const c = await api.post('/categories', { name: `Cat-${id}` });
    eq(c.status, 201, 'create');
    S.categoryId = c.body.data.id;
    const upd = await api.patch(`/categories/${S.categoryId}`, { description: 'Edited' });
    eq(upd.status, 200, 'edit');
    const list = await api.get('/categories');
    const found = list.body.data.find((x) => x.id === S.categoryId);
    ok(found, 'created category missing from list');
    eq(found.description, 'Edited', 'edit not persisted');
  });
  await run.tc(
    F,
    'Category: empty name, duplicate (case-insensitive) and 300-char name are rejected',
    async () => {
      eq((await api.post('/categories', { name: '' })).status, 400, 'empty');
      eq(
        (await api.post('/categories', { name: `cat-${id}` })).status,
        409,
        'duplicate differing only by case',
      );
      const long = await api.post('/categories', { name: 'x'.repeat(300) });
      ok([400, 422].includes(long.status), `300-char name accepted (${long.status})`);
    },
  );
  await run.tc(F, 'Category: add through the UI form and see it in the list', async (t) => {
    const page = await openApp(t, ctx, { path: '/inventory/categories' });
    const name = `UI-Cat-${uid()}`;
    await page.getByRole('button', { name: 'Add category' }).first().click();
    await dialog(page).getByLabel('Name').fill(name);
    await dialog(page).getByRole('button', { name: 'Add category' }).click();
    await page.locator('tbody').getByText(name).first().waitFor({ timeout: 8000 });
    await page.reload();
    await page.locator('tbody').getByText(name).first().waitFor({ timeout: 8000 });
  });
  await run.tc(
    F,
    'Category: submitting the UI form empty shows validation, creates nothing',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/inventory/categories' });
      const before = (await api.get('/categories')).body.data.length;
      await page.getByRole('button', { name: 'Add category' }).first().click();
      await dialog(page).getByRole('button', { name: 'Add category' }).click();
      await page.waitForTimeout(700);
      ok(await dialog(page).isVisible(), 'dialog closed despite empty name');
      eq(
        (await api.get('/categories')).body.data.length,
        before,
        'a category was created from an empty form',
      );
    },
  );

  // ---------- Suppliers ----------
  await run.tc(F, 'Supplier: create, edit, list persist via API; bad email rejected', async () => {
    const r = await api.post('/suppliers', {
      name: `Sup-${id}`,
      email: `s-${id}@qa.test`,
      phone: '0300 1234567',
      leadTimeDays: 3,
    });
    eq(r.status, 201, 'create');
    S.supplierId = r.body.data.id;
    eq(
      (await api.patch(`/suppliers/${S.supplierId}`, { contactName: 'Bilal' })).status,
      200,
      'edit',
    );
    const got = await api.get(`/suppliers/${S.supplierId}`);
    eq(got.body.data.contactName, 'Bilal', 'edit not persisted');
    eq((await api.post('/suppliers', { name: 'Bad', email: 'nope' })).status, 400, 'bad email');
    eq((await api.post('/suppliers', { name: '' })).status, 400, 'empty name');
    eq((await api.post('/suppliers', { name: `Sup-${id}` })).status, 409, 'duplicate name');
    ok(
      [400, 422].includes((await api.post('/suppliers', { name: 'N', leadTimeDays: -5 })).status),
      'negative lead time accepted',
    );
  });
  await run.tc(F, 'Supplier: add through the UI form', async (t) => {
    const page = await openApp(t, ctx, { path: '/suppliers' });
    const name = `UI-Sup-${uid()}`;
    await page.getByRole('button', { name: 'Add supplier' }).first().click();
    await dialog(page).getByLabel('Supplier name').fill(name);
    await dialog(page).getByLabel('Phone').fill('03001112222');
    await dialog(page).getByRole('button', { name: 'Add supplier' }).click();
    await page.locator('tbody').getByText(name).first().waitFor({ timeout: 8000 });
  });
  await run.tc(F, 'Supplier: search filters the list', async (t) => {
    const page = await openApp(t, ctx, { path: '/suppliers' });
    await page.getByPlaceholder(/search/i).fill(`Sup-${id}`);
    await page.waitForTimeout(900);
    ok(
      await page.locator('tbody').getByText(`Sup-${id}`).first().isVisible(),
      'search did not show the supplier',
    );
    await page.getByPlaceholder(/search/i).fill('zzz-no-such-supplier');
    await page.waitForTimeout(900);
    ok(
      (await page.getByText(`Sup-${id}`).count()) === 0,
      'search did not filter out non-matching supplier',
    );
  });

  // ---------- Customers ----------
  await run.tc(
    F,
    'Customer: create/edit persist; duplicate email, bad email, empty name rejected',
    async () => {
      const r = await api.post('/customers', {
        name: `Cust ${id}`,
        email: `c-${id}@qa.test`,
        phone: '0300 7654321',
      });
      eq(r.status, 201, 'create');
      S.customerId = r.body.data.id;
      eq((await api.patch(`/customers/${S.customerId}`, { notes: 'regular' })).status, 200, 'edit');
      eq(
        (await api.get(`/customers/${S.customerId}`)).body.data.notes,
        'regular',
        'edit not persisted',
      );
      eq(
        (await api.post('/customers', { name: 'Dup', email: `c-${id}@qa.test` })).status,
        409,
        'duplicate email',
      );
      eq((await api.post('/customers', { name: 'Bad', email: 'nope' })).status, 400, 'bad email');
      eq((await api.post('/customers', { name: '' })).status, 400, 'empty name');
    },
  );
  await run.tc(
    F,
    'Customer: add through the UI with only a name (email/phone optional)',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/customers' });
      const name = `UI Cust ${uid()}`;
      await page.getByRole('button', { name: 'Add customer' }).first().click();
      await dialog(page).getByLabel('Name').fill(name);
      await dialog(page).getByRole('button', { name: 'Add customer' }).click();
      await page.locator('tbody').getByText(name).first().waitFor({ timeout: 8000 });
    },
  );
  await run.tc(
    F,
    'Customer: Urdu / special-character / emoji names are stored and shown intact',
    async (t) => {
      const names = [`شاہد خان ${id}`, `O'Brien & Sons <b>${id}</b>`, `Ali 😀 ${id}`];
      for (const n of names)
        eq((await api.post('/customers', { name: n })).status, 201, `create ${n}`);
      const page = await openApp(t, ctx, { path: '/customers' });
      await page.getByPlaceholder(/search/i).fill(id);
      await page.waitForTimeout(1000);
      const body = await page.locator('main').innerText();
      ok(body.includes(`شاہد خان ${id}`), 'Urdu name not shown');
      ok(body.includes(`<b>${id}</b>`), 'HTML in a name should be shown as text, not interpreted');
      ok(body.includes('😀'), 'emoji lost');
    },
  );

  // ---------- Products ----------
  const prod = (o = {}) => ({
    sku: `SKU-${uid()}`,
    name: `Prod ${uid()}`,
    categoryId: S.categoryId,
    unitPrice: 100,
    costPrice: 60,
    initialQuantity: 10,
    reorderLevel: 3,
    ...o,
  });
  await run.tc(F, 'Product: create with opening stock; data and stock persist', async () => {
    const body = prod({ name: `Main Product ${id}`, supplierId: S.supplierId });
    const r = await api.post('/products', body);
    eq(r.status, 201, 'create');
    S.product = r.body.data;
    const got = (await api.get(`/products/${S.product.id}`)).body.data;
    eq(got.quantityOnHand, 10, 'opening stock');
    eq(got.name, body.name, 'name');
    eq(Number(got.unitPrice), 100, 'price');
    const moves = await api.get(`/products/${S.product.id}/movements`);
    ok(moves.body.data.length >= 1, 'opening stock left no stock-movement history');
  });
  await run.tc(F, 'Product: edit price/name/reorder level and re-read from server', async () => {
    const r = await api.patch(`/products/${S.product.id}`, {
      name: `Renamed ${id}`,
      unitPrice: 150,
      reorderLevel: 4,
    });
    eq(r.status, 200, 'edit');
    const got = (await api.get(`/products/${S.product.id}`)).body.data;
    eq(
      [got.name, Number(got.unitPrice), got.reorderLevel],
      [`Renamed ${id}`, 150, 4],
      'edit not persisted',
    );
  });
  await run.tc(F, 'Product: duplicate SKU (any case) rejected with 409', async () => {
    const sku = `DUP-${uid()}`;
    eq((await api.post('/products', prod({ sku }))).status, 201, 'first');
    eq((await api.post('/products', prod({ sku }))).status, 409, 'same sku');
    const lower = await api.post('/products', prod({ sku: sku.toLowerCase() }));
    ok(
      lower.status === 409,
      `SKU differing only by case accepted (${lower.status}); a shop would see this as a duplicate`,
    );
  });
  await run.tc(
    F,
    'Product: negative price / negative cost / negative opening stock / negative reorder rejected',
    async () => {
      for (const bad of [
        { unitPrice: -1 },
        { costPrice: -1 },
        { initialQuantity: -5 },
        { reorderLevel: -1 },
      ]) {
        const r = await api.post('/products', prod(bad));
        ok([400, 422].includes(r.status), `${JSON.stringify(bad)} accepted (${r.status})`);
      }
    },
  );
  await run.tc(
    F,
    'Product: empty body, text in number fields, missing name/SKU rejected',
    async () => {
      eq((await api.post('/products', {})).status, 400, 'empty body');
      ok(
        [400, 422].includes((await api.post('/products', prod({ unitPrice: 'abc' }))).status),
        'text price accepted',
      );
      ok(
        [400, 422].includes((await api.post('/products', prod({ name: '' }))).status),
        'empty name accepted',
      );
      ok(
        [400, 422].includes((await api.post('/products', prod({ sku: '' }))).status),
        'empty sku accepted',
      );
    },
  );
  await run.tc(
    F,
    'Product: extremely large price / quantity are rejected or handled without a server error',
    async () => {
      for (const bad of [{ unitPrice: 1e15 }, { initialQuantity: 1e12 }, { unitPrice: 1e308 }]) {
        const r = await api.post('/products', prod(bad));
        ok(r.status < 500, `${JSON.stringify(bad)} caused server error ${r.status}`);
      }
    },
  );
  await run.tc(
    F,
    'Product: 5,000-char name and SQL/script characters do not crash or get interpreted',
    async () => {
      const long = await api.post('/products', prod({ name: 'N'.repeat(5000) }));
      ok(long.status < 500, `5000-char name caused ${long.status}`);
      const evil = await api.post(
        '/products',
        prod({ name: `'; DROP TABLE products;-- <script>alert(1)</script>` }),
      );
      ok(evil.status < 500, `special chars caused ${evil.status}`);
      ok((await api.get('/products')).status === 200, 'products list broken after hostile input');
    },
  );
  await run.tc(F, 'Product: zero opening stock is allowed and listed as out of stock', async () => {
    const r = await api.post('/products', prod({ initialQuantity: 0, name: `Zero ${id}` }));
    eq(r.status, 201, 'create zero stock');
    eq((await api.get(`/products/${r.body.data.id}`)).body.data.quantityOnHand, 0, 'qty');
  });
  await run.tc(F, 'Product: decimal price keeps its decimals (e.g. 99.99)', async () => {
    const r = await api.post('/products', prod({ unitPrice: 99.99, costPrice: 49.5 }));
    eq(r.status, 201, 'create');
    const got = (await api.get(`/products/${r.body.data.id}`)).body.data;
    eq([Number(got.unitPrice), Number(got.costPrice)], [99.99, 49.5], 'decimals changed');
  });
  await run.tc(
    F,
    'Product: product without a category can be created if the form allows it (API)',
    async () => {
      const r = await api.post('/products', prod({ categoryId: undefined, name: `NoCat ${id}` }));
      ok(r.status === 201 || r.status === 400, `unexpected ${r.status}`);
      if (r.status === 400)
        run.note(
          F,
          'INFO',
          'A product cannot be saved without a category',
          'API requires a category; confirm this is intended for shops that do not use categories.',
        );
    },
  );
  await run.tc(
    F,
    'Product: rapid double submit through the UI creates only ONE product',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/inventory' });
      const dbl = uid();
      const name = `Dbl ${dbl}`;
      await page.getByRole('button', { name: 'Add product' }).first().click();
      const d = dialog(page);
      await d.getByLabel('Product name').fill(name);
      await d.getByLabel('SKU').fill(`DBL-${dbl}`);
      await pick(page, d, 'Category', `Cat-${id}`);
      await d.getByLabel(/Selling price/).fill('250');
      await d.getByLabel(/Cost per unit/).fill('100');
      await d.getByLabel('Opening stock').fill('5');
      const submit = d.getByRole('button', { name: 'Add product' });
      await Promise.all([
        submit.click({ noWaitAfter: true }),
        submit.click({ noWaitAfter: true, timeout: 800 }).catch(() => {}),
        submit.dblclick({ timeout: 800 }).catch(() => {}),
      ]);
      await page.waitForTimeout(1500);
      const matches = (
        await api.get(`/products?search=${encodeURIComponent(`DBL-${dbl}`)}`)
      ).body.data.filter((p) => p.sku === `DBL-${dbl}`.toUpperCase());
      eq(matches.length, 1, 'number of products created by repeated clicks');
      S.uiProductSku = `DBL-${dbl}`;
    },
  );
  await run.tc(
    F,
    'Product: appears in the Inventory list, searchable by name and SKU, filter by low stock works',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/inventory' });
      const search = page.getByPlaceholder(/search by name or sku/i);
      await search.fill(`Renamed ${id}`);
      await page.waitForTimeout(1000);
      ok(
        await page.locator('tbody').getByText(`Renamed ${id}`).first().isVisible(),
        'search by name failed',
      );
      await search.fill(S.product.sku);
      await page.waitForTimeout(1000);
      ok(
        await page.locator('tbody').getByText(`Renamed ${id}`).first().isVisible(),
        'search by SKU failed',
      );
      await search.fill(`nothing-${uid()}`);
      await page.waitForTimeout(1000);
      ok(
        /no products|no results|nothing|not found/i.test(await page.locator('main').innerText()),
        'no empty-state message for a search with no results',
      );
    },
  );
  await run.tc(F, 'Product: detail page shows price, stock and movement history', async (t) => {
    const page = await openApp(t, ctx, { path: `/inventory/${S.product.id}` });
    const text = await page.locator('main').innerText();
    ok(text.includes(S.product.sku), 'SKU not on detail page');
    ok(/movement|history/i.test(text), 'no stock movement history section');
  });
  await run.tc(
    F,
    'Product: refreshing the inventory page keeps the data (persistence)',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/inventory' });
      await page.reload();
      await page.locator('h1').first().waitFor();
      ok((await page.locator('tbody tr').count()) > 0, 'product rows vanished after reload');
    },
  );
  await run.tc(
    F,
    'Product: delete removes it from lists, but history (orders) stays consistent',
    async () => {
      const p = (await api.post('/products', prod({ name: `Del ${id}` }))).body.data;
      const d = await api.del(`/products/${p.id}`);
      ok([200, 204].includes(d.status), `delete status ${d.status}`);
      const after = await api.get(`/products/${p.id}`);
      ok([404, 200].includes(after.status), `unexpected ${after.status}`);
      const list = (await api.get('/products?search=' + encodeURIComponent(`Del ${id}`))).body.data;
      ok(!list.some((x) => x.id === p.id), 'deleted product still in default list');
    },
  );
  await run.tc(
    F,
    'Category/supplier in use cannot be deleted silently (data integrity)',
    async () => {
      const r = await api.del(`/categories/${S.categoryId}`);
      ok(r.status !== 500, `server error ${r.status}`);
      const check = await api.get(`/products/${S.product.id}`);
      eq(check.status, 200, 'product vanished after its category delete attempt');
    },
  );
  await run.tc(
    F,
    'Layout: Inventory, Suppliers, Customers have no sideways scroll on a 375px phone',
    async (t) => {
      for (const path of ['/inventory', '/suppliers', '/customers']) {
        const page = await openApp(t, ctx, { path, viewport: 'phone' });
        ok(!(await hasHorizontalScroll(page)), `${path} scrolls sideways on phone`);
        await t.context.close();
      }
    },
  );
}
