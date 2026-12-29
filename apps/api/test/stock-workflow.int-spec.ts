import { as, createApp, createUser, login, resetDatabase, type TestContext } from './helpers';

type Client = ReturnType<typeof as>;

/**
 * The core promise of the product: stock is only ever changed through the ledger, never goes
 * below zero, and every screen's figures agree with it.
 */
describe('Stock workflow: purchase → receive → sell → fulfil → adjust → report', () => {
  let ctx: TestContext;
  let admin: Client;
  let manager: Client;
  let staff: Client;
  let categoryId: string;
  let supplierId: string;
  let customerId: string;

  const product = async (overrides: Record<string, unknown> = {}) =>
    (
      await manager
        .post('/products', {
          sku: `SKU-${Math.random().toString(36).slice(2, 8)}`,
          name: 'Linen shirt',
          categoryId,
          supplierId,
          unitPrice: 10,
          costPrice: 4,
          reorderLevel: 10,
          initialQuantity: 10,
          ...overrides,
        })
        .expect(201)
    ).body.data;

  const stockOf = async (id: string) =>
    (await manager.get(`/products/${id}`).expect(200)).body.data;

  beforeAll(async () => {
    ctx = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'ADMIN', 'admin@test.example', 'Ada Admin');
    await createUser(ctx.prisma, 'MANAGER', 'manager@test.example', 'Max Manager');
    await createUser(ctx.prisma, 'STAFF', 'staff@test.example', 'Sky Staff');
    admin = as(ctx, await login(ctx, 'admin@test.example'));
    manager = as(ctx, await login(ctx, 'manager@test.example'));
    staff = as(ctx, await login(ctx, 'staff@test.example'));
    categoryId = (await manager.post('/categories', { name: 'Apparel' }).expect(201)).body.data.id;
    supplierId = (
      await manager.post('/suppliers', { name: 'Alder Textile Mills', leadTimeDays: 5 }).expect(201)
    ).body.data.id;
    customerId = (
      await staff
        .post('/customers', { name: 'Avery Thompson', email: 'avery@example.com' })
        .expect(201)
    ).body.data.id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('runs the whole cycle with consistent stock, cost, ledger and totals', async () => {
    const shirt = await product();
    expect(shirt).toMatchObject({
      quantityOnHand: 10,
      stockStatus: 'LOW_STOCK',
      effectiveReorderLevel: 10,
    });

    // Purchase 30 at 6.00 and receive them: 10 × 4.00 + 30 × 6.00 = 220 / 40 = 5.50.
    const po = (
      await manager
        .post('/purchase-orders', {
          supplierId,
          expectedAt: '2027-01-05',
          items: [{ productId: shirt.id, quantity: 30, unitCost: 6 }],
        })
        .expect(201)
    ).body.data;
    expect(po).toMatchObject({
      status: 'DRAFT',
      itemCount: 30,
      total: 180,
      expectedAt: '2027-01-05',
    });
    expect(po.code).toMatch(/^PO-\d+$/);
    await manager.post(`/purchase-orders/${po.id}/receive`, {}).expect(409); // drafts cannot be received
    await manager.post(`/purchase-orders/${po.id}/confirm`).expect(200);
    expect((await stockOf(shirt.id)).onOrderQuantity).toBe(30);
    await manager.post(`/purchase-orders/${po.id}/ship`).expect(200);
    const received = (
      await manager
        .post(`/purchase-orders/${po.id}/receive`, {
          items: [{ itemId: po.items[0].id, receivedQuantity: 30 }],
        })
        .expect(200)
    ).body.data;
    expect(received.status).toBe('RECEIVED');
    expect(await stockOf(shirt.id)).toMatchObject({
      quantityOnHand: 40,
      costPrice: 5.5,
      stockStatus: 'IN_STOCK',
      onOrderQuantity: 0,
    });
    await manager
      .patch(`/purchase-orders/${po.id}`, {
        supplierId,
        items: [{ productId: shirt.id, quantity: 1, unitCost: 1 }],
      })
      .expect(409);

    // Sell 35 of the 40. The order claims stock; fulfilment deducts it.
    const order = (
      await staff
        .post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 35 }] })
        .expect(201)
    ).body.data;
    expect(order).toMatchObject({ status: 'PENDING', itemCount: 35, total: 350 });
    expect(await stockOf(shirt.id)).toMatchObject({
      quantityOnHand: 40,
      committedQuantity: 35,
      availableQuantity: 5,
    });

    // Only 5 are still available to other orders.
    const oversold = await staff
      .post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 6 }] })
      .expect(409);
    expect(oversold.body.error).toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(oversold.body.error.details[0]).toMatchObject({
      productId: shirt.id,
      available: 5,
      requested: 6,
    });

    await staff.post(`/orders/${order.id}/fulfill`).expect(409); // must be processed first
    await staff.post(`/orders/${order.id}/process`).expect(200);
    await staff.post(`/orders/${order.id}/fulfill`).expect(200);
    expect(await stockOf(shirt.id)).toMatchObject({
      quantityOnHand: 5,
      committedQuantity: 0,
      stockStatus: 'LOW_STOCK',
    });
    await manager.post(`/orders/${order.id}/cancel`).expect(409); // fulfilled orders stay fulfilled

    // Crossing into low stock alerted the team.
    const alerts = (await manager.get('/notifications').expect(200)).body.data;
    expect(alerts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'LOW_STOCK', link: `/inventory/${shirt.id}` }),
      ]),
    );

    // Customer totals follow non-cancelled orders.
    const customer = (await staff.get(`/customers/${customerId}`).expect(200)).body.data;
    expect(customer).toMatchObject({ orderCount: 1, totalSpent: 350, type: 'NEW' });

    // A staff adjustment waits for review and changes nothing until approved.
    const pending = (
      await staff
        .post('/stock-adjustments', {
          productId: shirt.id,
          reason: 'DAMAGED_GOODS',
          quantity: -2,
          note: 'Torn seam',
        })
        .expect(201)
    ).body.data;
    expect(pending).toMatchObject({ status: 'PENDING', code: expect.stringMatching(/^ADJ-\d+$/) });
    expect((await stockOf(shirt.id)).quantityOnHand).toBe(5);
    const reviewAlert = (await manager.get('/notifications').expect(200)).body.data;
    expect(reviewAlert).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'ADJUSTMENT_REVIEW' })]),
    );
    await staff.post(`/stock-adjustments/${pending.id}/approve`).expect(403);
    await manager.post(`/stock-adjustments/${pending.id}/approve`).expect(200);
    await manager.post(`/stock-adjustments/${pending.id}/approve`).expect(409);
    expect((await stockOf(shirt.id)).quantityOnHand).toBe(3);

    // A manager's adjustment applies at once.
    const correction = (
      await manager
        .post('/stock-adjustments', {
          productId: shirt.id,
          reason: 'COUNT_CORRECTION',
          quantity: 1,
        })
        .expect(201)
    ).body.data;
    expect(correction.status).toBe('APPROVED');
    expect((await stockOf(shirt.id)).quantityOnHand).toBe(4);

    // The ledger tells the whole story, newest first, with running balances.
    const ledger = (await manager.get(`/products/${shirt.id}/movements?pageSize=10`).expect(200))
      .body.data;
    expect(
      ledger.map((m: { type: string; quantity: number; balanceAfter: number }) => [
        m.type,
        m.quantity,
        m.balanceAfter,
      ]),
    ).toEqual([
      ['ADJUSTMENT', 1, 4],
      ['ADJUSTMENT', -2, 3],
      ['SALE', -35, 5],
      ['PURCHASE_RECEIPT', 30, 40],
      ['OPENING_BALANCE', 10, 10],
    ]);
    expect(ledger[2].reference).toMatchObject({ kind: 'ORDER', code: order.code });
    expect(ledger[3].reference).toMatchObject({ kind: 'PURCHASE_ORDER', code: po.code });

    // Analytics agree with the ledger: 4 units × 5.50 = 22.00.
    const trend = (await manager.get('/analytics/inventory-value-trend').expect(200)).body.data;
    expect(trend.current).toBe(22);
    expect(trend.points).toHaveLength(7);
    expect(trend.points.at(-1).value).toBe(22);
    const byCategory = (await manager.get('/analytics/stock-by-category').expect(200)).body.data;
    expect(byCategory).toMatchObject({
      total: 22,
      categories: [{ name: 'Apparel', units: 4, pct: 100 }],
    });
    const movement = (await manager.get('/analytics/stock-movement').expect(200)).body.data;
    expect(movement.totals).toEqual({ received: 31, shipped: 37 });

    // And so do the reports.
    const csv = await admin.get('/reports/inventory-valuation/download?format=csv').expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(shirt.sku);
    const pdf = await admin
      .get('/reports/stock-ledger/download?format=pdf')
      .buffer(true)
      .expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });

  it('never lets stock go below zero — not through the API and not in the database', async () => {
    const shirt = await product({ initialQuantity: 3 });

    const tooMany = await staff
      .post('/stock-adjustments', { productId: shirt.id, reason: 'THEFT_OR_LOSS', quantity: -4 })
      .expect(409);
    expect(tooMany.body.error.code).toBe('INSUFFICIENT_STOCK');

    // A pending removal that stock no longer covers is refused at approval.
    const pending = (
      await staff
        .post('/stock-adjustments', { productId: shirt.id, reason: 'DAMAGED_GOODS', quantity: -3 })
        .expect(201)
    ).body.data;
    await manager
      .post('/stock-adjustments', { productId: shirt.id, reason: 'DAMAGED_GOODS', quantity: -1 })
      .expect(201);
    const refused = await manager.post(`/stock-adjustments/${pending.id}/approve`).expect(409);
    expect(refused.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await stockOf(shirt.id)).quantityOnHand).toBe(2);
    expect(
      (await manager.get(`/stock-adjustments?status=PENDING`).expect(200)).body.data,
    ).toHaveLength(1);

    // The database refuses it too, whatever the code does.
    await expect(
      ctx.prisma.unscoped.product.update({ where: { id: shirt.id }, data: { quantityOnHand: -1 } }),
    ).rejects.toThrow();
  });

  it('lets only one of two simultaneous orders claim the last units', async () => {
    const shirt = await product({ initialQuantity: 5 });
    const attempts = await Promise.all([
      staff.post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 4 }] }),
      staff.post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 4 }] }),
    ]);
    expect(attempts.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await stockOf(shirt.id)).toMatchObject({ committedQuantity: 4, availableQuantity: 1 });
  });

  it('cancelling an order releases its claim and leaves stock untouched', async () => {
    const shirt = await product({ initialQuantity: 8 });
    const order = (
      await staff
        .post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 5 }] })
        .expect(201)
    ).body.data;
    await staff.post(`/orders/${order.id}/cancel`).expect(403);
    await manager.post(`/orders/${order.id}/cancel`).expect(200);
    expect(await stockOf(shirt.id)).toMatchObject({
      quantityOnHand: 8,
      committedQuantity: 0,
      availableQuantity: 8,
    });
    expect((await staff.get(`/customers/${customerId}`).expect(200)).body.data).toMatchObject({
      orderCount: 0,
      totalSpent: 0,
    });
  });

  it('records a short delivery and checks reason and direction', async () => {
    const shirt = await product({ initialQuantity: 0 });
    const po = (
      await manager
        .post('/purchase-orders', {
          supplierId,
          items: [{ productId: shirt.id, quantity: 10, unitCost: 3 }],
        })
        .expect(201)
    ).body.data;
    await manager.post(`/purchase-orders/${po.id}/confirm`).expect(200);
    await manager
      .post(`/purchase-orders/${po.id}/receive`, {
        items: [{ itemId: po.items[0].id, receivedQuantity: 11 }],
      })
      .expect(400);
    await manager
      .post(`/purchase-orders/${po.id}/receive`, {
        items: [{ itemId: po.items[0].id, receivedQuantity: 0 }],
      })
      .expect(400);
    const done = (
      await manager
        .post(`/purchase-orders/${po.id}/receive`, {
          items: [{ itemId: po.items[0].id, receivedQuantity: 7 }],
        })
        .expect(200)
    ).body.data;
    expect(done.items[0]).toMatchObject({ quantity: 10, receivedQuantity: 7 });
    expect(await stockOf(shirt.id)).toMatchObject({ quantityOnHand: 7, costPrice: 3 });

    const wrongWay = await manager
      .post('/stock-adjustments', { productId: shirt.id, reason: 'CUSTOMER_RETURN', quantity: -1 })
      .expect(400);
    expect(wrongWay.body.error.details[0].field).toBe('reason');
  });

  it('keeps records that carry history', async () => {
    const shirt = await product();
    const order = (
      await staff
        .post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 1 }] })
        .expect(201)
    ).body.data;
    const po = (
      await manager
        .post('/purchase-orders', {
          supplierId,
          items: [{ productId: shirt.id, quantity: 1, unitCost: 1 }],
        })
        .expect(201)
    ).body.data;
    await manager.post(`/purchase-orders/${po.id}/confirm`).expect(200);

    await manager.delete(`/categories/${categoryId}`).expect(409);
    await manager.delete(`/products/${shirt.id}`).expect(409);
    await manager.delete(`/suppliers/${supplierId}`).expect(409);
    await staff.delete(`/customers/${customerId}`).expect(409);
    await manager.delete(`/purchase-orders/${po.id}`).expect(409);

    // Archiving is the way out for a product; it then cannot be ordered.
    await manager.patch(`/products/${shirt.id}`, { status: 'ARCHIVED' }).expect(200);
    await staff
      .post('/orders', { customerId, items: [{ productId: shirt.id, quantity: 1 }] })
      .expect(400);
    expect(order.code).toMatch(/^SO-\d+$/);

    // A product without history can be deleted, along with its opening balance.
    const spare = await product({ sku: 'SPARE-1' });
    await manager.delete(`/products/${spare.id}`).expect(204);
  });

  it('enforces unique SKUs and names case-insensitively where people would expect it', async () => {
    await product({ sku: 'TEE-01' });
    const dupe = await manager
      .post('/products', { sku: 'tee-01', name: 'Copy', categoryId, unitPrice: 1, costPrice: 1 })
      .expect(409);
    expect(dupe.body.error.details[0].field).toBe('sku');
    await manager.post('/categories', { name: 'apparel' }).expect(409);
    await manager.post('/suppliers', { name: 'ALDER TEXTILE MILLS' }).expect(409);
  });

  it('answers 400, not 500, when required product fields are missing', async () => {
    for (const body of [
      {},
      { name: 'No SKU', categoryId, unitPrice: 1, costPrice: 1 },
      { sku: 'NO-NAME', categoryId, unitPrice: 1, costPrice: 1 },
      { sku: 'NO-CAT', name: 'No category', unitPrice: 1, costPrice: 1 },
      { sku: 'NO-PRICE', name: 'No price', categoryId },
    ]) {
      await manager.post('/products', body).expect(400);
    }
  });

  it('filters the catalog by stock status the same way the badges read', async () => {
    const low = await product({ sku: 'LOW-1', initialQuantity: 5 });
    const out = await product({ sku: 'OUT-1', initialQuantity: 0 });
    const fine = await product({ sku: 'OK-1', initialQuantity: 50 });
    const usesDefault = await product({ sku: 'DEF-1', initialQuantity: 10, reorderLevel: null });

    const ids = async (query: string) =>
      (await manager.get(`/products?${query}`).expect(200)).body.data
        .map((p: { id: string }) => p.id)
        .sort();
    expect(await ids('stock=LOW_STOCK')).toEqual([low.id, usesDefault.id].sort());
    expect(await ids('stock=OUT_OF_STOCK')).toEqual([out.id]);
    expect(await ids('stock=IN_STOCK')).toEqual([fine.id]);
    expect(await ids('stock=ATTENTION')).toEqual([low.id, out.id, usesDefault.id].sort());

    const stats = (await manager.get('/products/stats').expect(200)).body.data;
    expect(stats).toMatchObject({ products: 4, lowStock: 2, outOfStock: 1, notOnOrder: 3 });
  });
});
