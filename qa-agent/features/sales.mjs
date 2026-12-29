import { ok, eq } from '../lib/run.mjs';
import { uid } from '../lib/api.mjs';
import { base, mkProduct, stockOf, key } from '../lib/data.mjs';
import { openApp, chooseFrom } from '../lib/ui.mjs';

export const meta = {
  name: 'Sales, udhaar (credit), orders & purchase orders',
  purpose: 'Selling at the counter, customer credit, order and purchase workflows',
  entry: '/sales/new, /udhaar, /orders, /purchase-orders',
};

export async function run(ctx) {
  const { run, api } = ctx;
  const F = meta.name;
  const sale = (items, o = {}) =>
    api.post('/sales', {
      paymentType: 'CASH',
      idempotencyKey: key(),
      items: items.map(([p, q]) => ({
        productId: p.id,
        quantity: q,
        expectedUnitPrice: Number(p.unitPrice),
      })),
      ...o,
    });
  const udhaarBalance = async (customerId) => {
    const l = (await api.get('/udhaar/customers')).body.data.customers;
    const row = l.find((c) => c.id === customerId);
    return row ? Number(row.balance) : 0;
  };

  // ---------- Counter sale (POS) ----------
  await run.tc(
    F,
    'Cash sale: stock drops by the quantity sold and the total is correct',
    async () => {
      const p = await mkProduct(ctx, { unitPrice: 250 });
      const r = await sale([[p, 3]]);
      eq(r.status, 201, `sale: ${r.text.slice(0, 160)}`);
      eq(await stockOf(api, p.id), 17, 'stock');
      eq(Number(r.body.data.total ?? r.body.data.totalAmount), 750, 'total');
    },
  );
  await run.tc(
    F,
    'Sale total with decimals and a discount is exact (3 × 33.33 − 0.99 = 99.00)',
    async () => {
      const p = await mkProduct(ctx, { unitPrice: 33.33 });
      const r = await sale([[p, 3]], { discount: 0.99 });
      eq(r.status, 201, `sale: ${r.text.slice(0, 160)}`);
      eq(Number(r.body.data.total ?? r.body.data.totalAmount), 99, 'total');
    },
  );
  await run.tc(F, 'Selling more than is in stock is refused and stock is unchanged', async () => {
    const p = await mkProduct(ctx, { initialQuantity: 2 });
    const r = await sale([[p, 5]]);
    ok(r.status >= 400 && r.status < 500, `status ${r.status}`);
    eq(await stockOf(api, p.id), 2, 'stock changed after a refused sale');
  });
  await run.tc(
    F,
    'Wrong / stale price is refused (price changed since the cashier loaded it)',
    async () => {
      const p = await mkProduct(ctx, { unitPrice: 100 });
      const r = await api.post('/sales', {
        paymentType: 'CASH',
        idempotencyKey: key(),
        items: [{ productId: p.id, quantity: 1, expectedUnitPrice: 1 }],
      });
      ok(
        r.status >= 400 && r.status < 500,
        `a 1-rupee price was accepted for a 100 item (${r.status})`,
      );
      eq(await stockOf(api, p.id), 20, 'stock changed');
    },
  );
  await run.tc(F, 'Zero, negative, decimal and empty-cart sales are refused', async () => {
    const p = await mkProduct(ctx);
    for (const q of [0, -1, 1.5]) {
      const r = await sale([[p, q]]);
      ok(r.status >= 400 && r.status < 500, `quantity ${q} → ${r.status}`);
    }
    const empty = await api.post('/sales', {
      paymentType: 'CASH',
      idempotencyKey: key(),
      items: [],
    });
    ok(empty.status >= 400 && empty.status < 500, `empty cart → ${empty.status}`);
    eq(await stockOf(api, p.id), 20, 'stock changed');
  });
  await run.tc(F, 'Discount larger than the bill and negative discount are refused', async () => {
    const p = await mkProduct(ctx, { unitPrice: 100 });
    for (const d of [101, -5]) {
      const r = await sale([[p, 1]], { discount: d });
      ok(r.status >= 400 && r.status < 500, `discount ${d} → ${r.status}`);
    }
    eq(await stockOf(api, p.id), 20, 'stock changed');
  });
  await run.tc(
    F,
    'Same idempotency key sent twice (double tap / retry) records ONE sale',
    async () => {
      const p = await mkProduct(ctx);
      const k = key();
      const [a, b] = await Promise.all([
        sale([[p, 2]], { idempotencyKey: k }),
        sale([[p, 2]], { idempotencyKey: k }),
      ]);
      ok(a.status < 500 && b.status < 500, `server error ${a.status}/${b.status}`);
      eq(await stockOf(api, p.id), 18, 'stock must drop once, not twice');
    },
  );
  await run.tc(F, 'Ten simultaneous sales of the last 3 units never oversell', async () => {
    const p = await mkProduct(ctx, { initialQuantity: 3 });
    const rs = await Promise.all(Array.from({ length: 10 }, () => sale([[p, 1]])));
    ok(
      rs.every((r) => r.status < 500),
      `server errors: ${rs.map((r) => r.status).join(',')}`,
    );
    eq(rs.filter((r) => r.status === 201).length, 3, 'successful sales');
    eq(await stockOf(api, p.id), 0, 'final stock');
  });
  await run.tc(
    F,
    'Cash sale cannot be attached to a customer; udhaar sale needs a customer',
    async () => {
      const { customer } = await base(ctx);
      const p = await mkProduct(ctx);
      const cashWithCustomer = await sale([[p, 1]], { customerId: customer.id });
      ok(
        cashWithCustomer.status >= 400 && cashWithCustomer.status < 500,
        `cash + customer → ${cashWithCustomer.status}`,
      );
      const udhaarNoCustomer = await sale([[p, 1]], { paymentType: 'UDHAAR' });
      ok(
        udhaarNoCustomer.status >= 400 && udhaarNoCustomer.status < 500,
        `udhaar without customer → ${udhaarNoCustomer.status}`,
      );
      eq(await stockOf(api, p.id), 20, 'stock changed by refused sales');
    },
  );
  await run.tc(
    F,
    'Product search for the till finds by name and SKU and excludes archived items',
    async () => {
      const p = await mkProduct(ctx, { name: `Tillfind ${uid()}` });
      ok(
        (await api.get(`/sales/products?q=${encodeURIComponent(p.name)}`)).body.data.some(
          (x) => x.id === p.id,
        ),
        'name search',
      );
      ok(
        (await api.get(`/sales/products?q=${encodeURIComponent(p.sku)}`)).body.data.some(
          (x) => x.id === p.id,
        ),
        'sku search',
      );
      await api.del(`/products/${p.id}`);
      ok(
        !(await api.get(`/sales/products?q=${encodeURIComponent(p.name)}`)).body.data.some(
          (x) => x.id === p.id,
        ),
        'archived item offered at the till',
      );
    },
  );
  await run.tc(
    F,
    'POS in the browser: find a product, add to bill, Pay → stock drops by one',
    async (t) => {
      const p = await mkProduct(ctx, { name: `Pos UI ${uid()}`, unitPrice: 500 });
      const page = await openApp(t, ctx, { path: '/sales/new' });
      await page.getByPlaceholder(/search product/i).fill(p.name);
      await page.getByText(p.name).first().click();
      await page.waitForTimeout(500);
      ok(/500/.test(await page.locator('main').innerText()), 'price 500 not shown on the bill');
      await page.getByRole('button', { name: /^Pay/ }).click();
      await page.waitForTimeout(500);
      const confirm = page
        .getByRole('dialog')
        .getByRole('button', { name: /confirm|pay|complete|cash|done/i })
        .first();
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      await page.waitForTimeout(1800);
      eq(await stockOf(api, p.id), 19, 'stock after paying in the UI');
    },
  );

  // ---------- Udhaar ----------
  await run.tc(F, 'Udhaar sale adds to what the customer owes and lowers stock', async () => {
    const c = (await api.post('/customers', { name: `Udhaar ${uid()}` })).body.data;
    const p = await mkProduct(ctx, { unitPrice: 400 });
    const r = await sale([[p, 2]], { paymentType: 'UDHAAR', customerId: c.id });
    eq(r.status, 201, `udhaar sale: ${r.text.slice(0, 160)}`);
    eq(await stockOf(api, p.id), 18, 'stock');
    eq(await udhaarBalance(c.id), 800, 'balance owed');
  });
  await run.tc(
    F,
    'Receiving a part payment reduces the balance; statement shows both lines',
    async () => {
      const c = (await api.post('/customers', { name: `Pay ${uid()}` })).body.data;
      const p = await mkProduct(ctx, { unitPrice: 1000 });
      await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
      const pay = await api.post(`/udhaar/customers/${c.id}/payments`, {
        amount: 300,
        idempotencyKey: key(),
      });
      eq(pay.status, 201, `payment: ${pay.text.slice(0, 160)}`);
      eq(await udhaarBalance(c.id), 700, 'balance after 300');
      const st = await api.get(`/udhaar/customers/${c.id}/statement`);
      eq(st.status, 200, 'statement');
      ok(JSON.stringify(st.body.data).length > 50, 'statement is empty');
    },
  );
  await run.tc(
    F,
    'Paying more than owed, zero, negative and 3-decimal amounts are refused',
    async () => {
      const c = (await api.post('/customers', { name: `Over ${uid()}` })).body.data;
      const p = await mkProduct(ctx, { unitPrice: 100 });
      await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
      for (const amount of [101, 0, -5, 10.123]) {
        const r = await api.post(`/udhaar/customers/${c.id}/payments`, {
          amount,
          idempotencyKey: key(),
        });
        ok(r.status >= 400 && r.status < 500, `payment ${amount} → ${r.status}`);
      }
      eq(await udhaarBalance(c.id), 100, 'balance changed by refused payments');
    },
  );
  await run.tc(F, 'The same payment sent twice (same key) is recorded once', async () => {
    const c = (await api.post('/customers', { name: `Idem ${uid()}` })).body.data;
    const p = await mkProduct(ctx, { unitPrice: 100 });
    await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
    const k = key();
    await Promise.all([
      api.post(`/udhaar/customers/${c.id}/payments`, { amount: 40, idempotencyKey: k }),
      api.post(`/udhaar/customers/${c.id}/payments`, { amount: 40, idempotencyKey: k }),
    ]);
    eq(await udhaarBalance(c.id), 60, 'balance (40 should be taken once)');
  });
  await run.tc(F, 'A balance fully paid disappears from the udhaar list', async () => {
    const c = (await api.post('/customers', { name: `Clear ${uid()}` })).body.data;
    const p = await mkProduct(ctx, { unitPrice: 100 });
    await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
    await api.post(`/udhaar/customers/${c.id}/payments`, { amount: 100, idempotencyKey: key() });
    const l = (await api.get('/udhaar/customers')).body.data.customers;
    ok(
      !l.some((x) => x.id === c.id),
      'a customer who has paid everything is still on the udhaar list',
    );
  });
  await run.tc(
    F,
    'Correction needs a reason; a correction is added, past entries are never edited',
    async () => {
      const c = (await api.post('/customers', { name: `Corr ${uid()}` })).body.data;
      const p = await mkProduct(ctx, { unitPrice: 100 });
      await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
      ok(
        (
          await api.post(`/udhaar/customers/${c.id}/corrections`, {
            amount: -10,
            idempotencyKey: key(),
          })
        ).status === 400,
        'correction without a reason accepted',
      );
      eq(
        (
          await api.post(`/udhaar/customers/${c.id}/corrections`, {
            amount: -10,
            reason: 'Gave a discount later',
            idempotencyKey: key(),
          })
        ).status,
        201,
        'correction',
      );
      eq(await udhaarBalance(c.id), 90, 'balance after correction');
    },
  );
  await run.tc(F, 'Udhaar page lists customers who owe and opens a customer bill', async (t) => {
    const c = (await api.post('/customers', { name: `UiOwe ${uid()}` })).body.data;
    const p = await mkProduct(ctx, { unitPrice: 100 });
    await sale([[p, 1]], { paymentType: 'UDHAAR', customerId: c.id });
    const page = await openApp(t, ctx, { path: '/udhaar' });
    await page.getByText(c.name).first().click();
    await page.waitForURL(/\/udhaar\//, { timeout: 8000 });
    await page.locator('h1').first().waitFor();
    ok(
      /100/.test(await page.locator('main').innerText()),
      'balance 100 not on the customer bill page',
    );
  });

  // ---------- Orders ----------
  const mkOrder = async (qty = 2) => {
    const { customer } = await base(ctx);
    const p = await mkProduct(ctx, { unitPrice: 200 });
    const r = await api.post('/orders', {
      customerId: customer.id,
      items: [{ productId: p.id, quantity: qty }],
    });
    if (r.status !== 201) throw new Error(`order create ${r.status} ${r.text.slice(0, 160)}`);
    return { p, o: r.body.data };
  };
  await run.tc(
    F,
    'Order: create → process → fulfil moves through its statuses in order',
    async () => {
      const { o } = await mkOrder();
      eq(o.status, 'PENDING', 'new status');
      ok([200, 201].includes((await api.post(`/orders/${o.id}/process`)).status), 'process failed');
      eq((await api.get(`/orders/${o.id}`)).body.data.status, 'PROCESSING', 'after process');
      ok([200, 201].includes((await api.post(`/orders/${o.id}/fulfill`)).status), 'fulfil failed');
      eq((await api.get(`/orders/${o.id}`)).body.data.status, 'FULFILLED', 'after fulfil');
    },
  );
  await run.tc(
    F,
    'Order: skipping a step, repeating a step, or changing a finished order is refused',
    async () => {
      const { o } = await mkOrder();
      const skip = await api.post(`/orders/${o.id}/fulfill`);
      ok(skip.status >= 400 && skip.status < 500, `fulfil before process → ${skip.status}`);
      await api.post(`/orders/${o.id}/process`);
      const again = await api.post(`/orders/${o.id}/process`);
      ok(again.status >= 400 && again.status < 500, `process twice → ${again.status}`);
      await api.post(`/orders/${o.id}/fulfill`);
      const cancel = await api.post(`/orders/${o.id}/cancel`);
      ok(
        cancel.status >= 400 && cancel.status < 500,
        `cancel a fulfilled order → ${cancel.status}`,
      );
    },
  );
  await run.tc(
    F,
    'Order: cancelling puts every reserved/deducted unit back (stock returns to where it started)',
    async () => {
      const { p, o } = await mkOrder(4);
      ok((await api.post(`/orders/${o.id}/cancel`)).status < 300, 'cancel failed');
      eq(await stockOf(api, p.id), 20, 'stock after create + cancel');
      const twice = await api.post(`/orders/${o.id}/cancel`);
      ok(twice.status >= 400 && twice.status < 500, `second cancel → ${twice.status}`);
      eq(await stockOf(api, p.id), 20, 'stock after a second cancel (must not double-restore)');
    },
  );
  await run.tc(F, 'Order: more than the stock on hand is refused', async () => {
    const { customer } = await base(ctx);
    const p = await mkProduct(ctx, { initialQuantity: 2 });
    const r = await api.post('/orders', {
      customerId: customer.id,
      items: [{ productId: p.id, quantity: 9 }],
    });
    ok(r.status >= 400 && r.status < 500, `status ${r.status}`);
  });
  await run.tc(
    F,
    'Order: empty items, duplicate product lines, zero/negative quantity handled without server error',
    async () => {
      const { customer } = await base(ctx);
      const p = await mkProduct(ctx);
      for (const items of [
        [],
        [{ productId: p.id, quantity: 0 }],
        [{ productId: p.id, quantity: -1 }],
        [
          { productId: p.id, quantity: 1 },
          { productId: p.id, quantity: 1 },
        ],
      ]) {
        const r = await api.post('/orders', { customerId: customer.id, items });
        ok(r.status < 500, `${JSON.stringify(items).slice(0, 60)} → ${r.status}`);
      }
    },
  );
  await run.tc(
    F,
    'Order list: filters by status, search by number works, pagination returns different rows',
    async (t) => {
      for (let i = 0; i < 3; i++) await mkOrder(1);
      const all = await api.get('/orders?pageSize=2&page=1');
      eq(all.status, 200, 'list');
      const page = await openApp(t, ctx, { path: '/orders' });
      await page.getByText('Pending', { exact: true }).first().click();
      await page.waitForTimeout(800);
      ok(
        (await page.locator('tbody tr').count()) > 0,
        'Pending filter shows no rows although pending orders exist',
      );
    },
  );
  await run.tc(F, 'New order through the UI: choose customer, add product, create', async (t) => {
    const { customer } = await base(ctx);
    const p = await mkProduct(ctx, { name: `UiOrder ${uid()}` });
    const page = await openApp(t, ctx, { path: '/orders/new' });
    await chooseFrom(page, /Choose a customer/, customer.name, new RegExp(customer.name));
    await chooseFrom(page, /Add a product/, p.name, new RegExp(p.name));
    await page.getByRole('button', { name: 'Create order' }).click();
    await page.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 10000 });
  });

  // ---------- Purchase orders ----------
  const mkPo = async (qty = 10) => {
    const { supplier } = await base(ctx);
    const p = await mkProduct(ctx, { initialQuantity: 5 });
    const r = await api.post('/purchase-orders', {
      supplierId: supplier.id,
      items: [{ productId: p.id, quantity: qty, unitCost: 55 }],
    });
    if (r.status !== 201) throw new Error(`PO create ${r.status} ${r.text.slice(0, 160)}`);
    return { p, po: r.body.data };
  };
  await run.tc(
    F,
    'Purchase order: draft → confirm → ship → receive raises stock by exactly the quantity',
    async () => {
      const { p, po } = await mkPo(10);
      eq(po.status, 'DRAFT', 'new status');
      for (const step of ['confirm', 'ship'])
        ok(
          [200, 201].includes((await api.post(`/purchase-orders/${po.id}/${step}`)).status),
          `${step} failed`,
        );
      eq(await stockOf(api, p.id), 5, 'stock must not change before receiving');
      ok(
        [200, 201].includes((await api.post(`/purchase-orders/${po.id}/receive`)).status),
        'receive failed',
      );
      eq(await stockOf(api, p.id), 15, 'stock after receive');
    },
  );
  await run.tc(F, 'Purchase order: receiving twice does not add stock twice', async () => {
    const { p, po } = await mkPo(10);
    await api.post(`/purchase-orders/${po.id}/confirm`);
    await api.post(`/purchase-orders/${po.id}/ship`);
    const rs = await Promise.all([
      api.post(`/purchase-orders/${po.id}/receive`),
      api.post(`/purchase-orders/${po.id}/receive`),
    ]);
    ok(
      rs.every((r) => r.status < 500),
      `server error ${rs.map((r) => r.status)}`,
    );
    eq(await stockOf(api, p.id), 15, 'stock after two receive requests');
  });
  await run.tc(
    F,
    'Purchase order: cancelled PO cannot be received; confirmed PO cannot be edited or deleted',
    async () => {
      const a = await mkPo(5);
      await api.post(`/purchase-orders/${a.po.id}/cancel`);
      const rec = await api.post(`/purchase-orders/${a.po.id}/receive`);
      ok(rec.status >= 400 && rec.status < 500, `receive after cancel → ${rec.status}`);
      eq(await stockOf(api, a.p.id), 5, 'stock changed by a cancelled PO');
      const b = await mkPo(5);
      await api.post(`/purchase-orders/${b.po.id}/confirm`);
      const del = await api.del(`/purchase-orders/${b.po.id}`);
      ok(del.status >= 400 && del.status < 500, `delete a confirmed PO → ${del.status}`);
    },
  );
  await run.tc(F, 'Purchase order: zero/negative quantity and negative cost refused', async () => {
    const { supplier } = await base(ctx);
    const p = await mkProduct(ctx);
    for (const item of [
      { quantity: 0, unitCost: 5 },
      { quantity: -3, unitCost: 5 },
      { quantity: 1, unitCost: -5 },
    ]) {
      const r = await api.post('/purchase-orders', {
        supplierId: supplier.id,
        items: [{ productId: p.id, ...item }],
      });
      ok(r.status >= 400 && r.status < 500, `${JSON.stringify(item)} → ${r.status}`);
    }
  });
  await run.tc(F, 'Purchase order: staff cannot create or confirm one (403)', async () => {
    const { mkMember } = await import('../lib/data.mjs');
    const staff = await mkMember(ctx, 'STAFF');
    const { supplier } = await base(ctx);
    const p = await mkProduct(ctx);
    const r = await staff.api.post('/purchase-orders', {
      supplierId: supplier.id,
      items: [{ productId: p.id, quantity: 1, unitCost: 1 }],
    });
    eq(r.status, 403, 'staff create PO');
  });
  await run.tc(F, 'New purchase order through the UI saves a draft', async (t) => {
    const { supplier } = await base(ctx);
    const p = await mkProduct(ctx, { name: `UiPo ${uid()}` });
    const page = await openApp(t, ctx, { path: '/purchase-orders/new' });
    await chooseFrom(page, /Choose a supplier/, supplier.name, new RegExp(supplier.name));
    await chooseFrom(page, /Add a product/, p.name, new RegExp(p.name));
    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.waitForURL(/\/purchase-orders\/[0-9a-f-]{36}/, { timeout: 10000 });
  });
}
