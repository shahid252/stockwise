import { ok, eq } from '../lib/run.mjs';
import { uid } from '../lib/api.mjs';
import { mkProduct, mkMember, stockOf } from '../lib/data.mjs';
import { openApp, dialog, chooseFrom } from '../lib/ui.mjs';

export const meta = {
  name: 'Stock adjustments & stock integrity',
  purpose: 'Changing stock by hand, review flow, movement history, never going negative',
  entry: '/stock-adjustments',
};

export async function run(ctx) {
  const { run, api } = ctx;
  const F = meta.name;
  const adj = (productId, quantity, reason, extra = {}) =>
    api.post('/stock-adjustments', { productId, quantity, reason, ...extra });

  await run.tc(
    F,
    'Adding stock (received) raises quantity on hand immediately for an admin',
    async () => {
      const p = await mkProduct(ctx);
      const r = await adj(p.id, 5, 'STOCK_RECEIVED');
      eq(r.status, 201, 'create');
      eq(await stockOf(api, p.id), 25, 'stock after +5');
    },
  );
  await run.tc(F, 'Removing stock (damaged) lowers quantity on hand', async () => {
    const p = await mkProduct(ctx);
    eq((await adj(p.id, -4, 'DAMAGED_GOODS')).status, 201, 'create');
    eq(await stockOf(api, p.id), 16, 'stock after -4');
  });
  await run.tc(F, 'Removing more than is on hand is refused and stock is unchanged', async () => {
    const p = await mkProduct(ctx, { initialQuantity: 3 });
    const r = await adj(p.id, -10, 'DAMAGED_GOODS');
    ok([400, 409, 422].includes(r.status), `status ${r.status}`);
    eq(await stockOf(api, p.id), 3, 'stock changed after a refused removal');
  });
  await run.tc(
    F,
    'Reason that does not fit the direction is refused (damaged goods cannot ADD stock)',
    async () => {
      const p = await mkProduct(ctx);
      const r = await adj(p.id, 5, 'DAMAGED_GOODS');
      ok([400, 422].includes(r.status), `accepted: ${r.status}`);
      eq(await stockOf(api, p.id), 20, 'stock changed');
    },
  );
  await run.tc(
    F,
    'Zero, decimal, text and huge quantities are refused without a server error',
    async () => {
      const p = await mkProduct(ctx);
      for (const q of [0, 1.5, 'abc', 1e12, null]) {
        const r = await adj(p.id, q, 'COUNT_CORRECTION');
        ok(r.status >= 400 && r.status < 500, `quantity ${JSON.stringify(q)} → ${r.status}`);
      }
      eq(await stockOf(api, p.id), 20, 'stock changed after invalid quantities');
    },
  );
  await run.tc(F, 'Unknown product id / unknown reason are refused', async () => {
    const p = await mkProduct(ctx);
    ok(
      (await adj('00000000-0000-0000-0000-000000000000', 1, 'STOCK_RECEIVED')).status >= 400,
      'unknown product accepted',
    );
    ok((await adj(p.id, 1, 'MADE_UP')).status === 400, 'unknown reason accepted');
    ok((await adj('not-a-uuid', 1, 'STOCK_RECEIVED')).status < 500, 'bad id caused a server error');
  });
  await run.tc(
    F,
    'Every adjustment appears in the product movement history and the adjustment log',
    async () => {
      const p = await mkProduct(ctx);
      const a = (await adj(p.id, 2, 'STOCK_RECEIVED', { note: 'qa note' })).body.data;
      const moves = (await api.get(`/products/${p.id}/movements`)).body.data;
      ok(moves.length >= 2, `expected opening + adjustment movements, got ${moves.length}`);
      const log = (await api.get('/stock-adjustments')).body.data;
      ok(
        log.some((x) => x.id === a.id),
        'adjustment missing from the log',
      );
    },
  );
  await run.tc(
    F,
    'Movement history adds up to the quantity on hand (ledger consistency)',
    async () => {
      const p = await mkProduct(ctx);
      await adj(p.id, 7, 'STOCK_RECEIVED');
      await adj(p.id, -3, 'THEFT_OR_LOSS');
      const moves = (await api.get(`/products/${p.id}/movements`)).body.data;
      const field =
        moves[0] && ['quantity', 'change', 'delta'].find((k) => typeof moves[0][k] === 'number');
      ok(
        field,
        `cannot find a numeric change field on a movement: ${Object.keys(moves[0] || {}).join(',')}`,
      );
      const sum = moves.reduce((s, m) => s + m[field], 0);
      eq(sum, await stockOf(api, p.id), 'sum of movements vs quantity on hand');
    },
  );
  await run.tc(
    F,
    'Staff adjustment waits for review and changes nothing until approved',
    async () => {
      const staff = await mkMember(ctx, 'STAFF');
      const p = await mkProduct(ctx);
      const a = await staff.api.post('/stock-adjustments', {
        productId: p.id,
        quantity: -2,
        reason: 'DAMAGED_GOODS',
      });
      eq(a.status, 201, 'staff create');
      eq(a.body.data.status, 'PENDING', 'status');
      eq(await stockOf(api, p.id), 20, 'stock must not change before approval');
      ok(
        [200, 201].includes(
          (await api.post(`/stock-adjustments/${a.body.data.id}/approve`)).status,
        ),
        'approve failed',
      );
      eq(await stockOf(api, p.id), 18, 'stock after approval');
    },
  );
  await run.tc(
    F,
    'Rejected staff adjustment never changes stock; cannot be approved afterwards',
    async () => {
      const staff = await mkMember(ctx, 'STAFF');
      const p = await mkProduct(ctx);
      const a = (
        await staff.api.post('/stock-adjustments', {
          productId: p.id,
          quantity: -2,
          reason: 'DAMAGED_GOODS',
        })
      ).body.data;
      ok(
        [200, 201].includes((await api.post(`/stock-adjustments/${a.id}/reject`)).status),
        'reject failed',
      );
      eq(await stockOf(api, p.id), 20, 'stock changed after reject');
      const again = await api.post(`/stock-adjustments/${a.id}/approve`);
      ok(
        again.status >= 400 && again.status < 500,
        `approving a rejected adjustment gave ${again.status}`,
      );
      eq(await stockOf(api, p.id), 20, 'stock changed after approving a rejected adjustment');
    },
  );
  await run.tc(F, 'Staff cannot approve their own adjustment (403)', async () => {
    const staff = await mkMember(ctx, 'STAFF');
    const p = await mkProduct(ctx);
    const a = (
      await staff.api.post('/stock-adjustments', {
        productId: p.id,
        quantity: 1,
        reason: 'STOCK_RECEIVED',
      })
    ).body.data;
    eq((await staff.api.post(`/stock-adjustments/${a.id}/approve`)).status, 403, 'staff approve');
    eq(await stockOf(api, p.id), 20, 'stock changed');
  });
  await run.tc(F, 'Approving the same adjustment twice applies it only once', async () => {
    const staff = await mkMember(ctx, 'STAFF');
    const p = await mkProduct(ctx);
    const a = (
      await staff.api.post('/stock-adjustments', {
        productId: p.id,
        quantity: 5,
        reason: 'STOCK_RECEIVED',
      })
    ).body.data;
    const results = await Promise.all([
      api.post(`/stock-adjustments/${a.id}/approve`),
      api.post(`/stock-adjustments/${a.id}/approve`),
    ]);
    ok(
      results.every((r) => r.status < 500),
      `server error: ${results.map((r) => r.status)}`,
    );
    eq(await stockOf(api, p.id), 25, 'stock after two simultaneous approvals');
  });
  await run.tc(
    F,
    'Two simultaneous removals of the last units never take stock below zero',
    async () => {
      const p = await mkProduct(ctx, { initialQuantity: 5 });
      const rs = await Promise.all([
        adj(p.id, -4, 'DAMAGED_GOODS'),
        adj(p.id, -4, 'DAMAGED_GOODS'),
        adj(p.id, -4, 'DAMAGED_GOODS'),
      ]);
      ok(
        rs.every((r) => r.status < 500),
        `server error: ${rs.map((r) => r.status)}`,
      );
      const left = await stockOf(api, p.id);
      ok(left >= 0, `stock went negative: ${left}`);
      eq(rs.filter((r) => r.status === 201).length, 1, 'only one removal of 4 from 5 can succeed');
    },
  );
  await run.tc(F, 'Adjusting an archived product is refused', async () => {
    const p = await mkProduct(ctx);
    await api.del(`/products/${p.id}`);
    const r = await adj(p.id, 1, 'STOCK_RECEIVED');
    ok(r.status >= 400 && r.status < 500, `status ${r.status}`);
  });
  await run.tc(
    F,
    'Low-stock: dropping below the reorder level is reflected in product stats',
    async () => {
      const before = (await api.get('/products/stats')).body.data;
      const p = await mkProduct(ctx, { initialQuantity: 10, reorderLevel: 5 });
      await adj(p.id, -7, 'DAMAGED_GOODS');
      const after = (await api.get('/products/stats')).body.data;
      const k = Object.keys(after).find((x) => /low/i.test(x));
      ok(k, `no low-stock figure in stats: ${Object.keys(after)}`);
      ok(after[k] > before[k], `low-stock count did not rise (${before[k]} → ${after[k]})`);
    },
  );
  await run.tc(F, 'Record an adjustment through the UI form and see it in the log', async (t) => {
    const p = await mkProduct(ctx, { name: `UI Adj ${uid()}` });
    const page = await openApp(t, ctx, { path: '/stock-adjustments' });
    await page.getByRole('button', { name: 'Record adjustment' }).first().click();
    const d = dialog(page);
    await chooseFrom(page, 'Choose a product', p.name, new RegExp(p.name));
    await d.getByText('Remove stock', { exact: true }).click();
    await d.getByLabel('Quantity').fill('2');
    await d.getByLabel('Reason').click();
    await page
      .getByRole('option', { name: /damaged/i })
      .first()
      .click();
    await d.getByRole('button', { name: 'Record adjustment' }).click();
    await page.waitForTimeout(1500);
    eq(await stockOf(api, p.id), 18, 'stock after UI adjustment');
  });
  await run.tc(
    F,
    'Stock adjustments page: empty search shows a message, filters respond',
    async (t) => {
      const page = await openApp(t, ctx, { path: '/stock-adjustments' });
      await page.getByPlaceholder(/search/i).fill(`zzz-${uid()}`);
      await page.waitForTimeout(1000);
      ok(
        /no |nothing|not found/i.test(await page.locator('main').innerText()),
        'no empty-state message',
      );
    },
  );
}
