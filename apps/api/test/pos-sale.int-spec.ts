import { as, createApp, createUser, login, resetDatabase, type TestContext } from './helpers';

type Api = ReturnType<typeof as>;

describe('Counter sale (POS)', () => {
  let ctx: TestContext;
  let manager: Api;
  let staff: Api;
  let phone: { id: string; unitPrice: number };
  let charger: { id: string; unitPrice: number };
  let keyCounter = 0;
  const key = () => `test-key-${Date.now()}-${++keyCounter}`;

  const makeProduct = async (
    sku: string,
    name: string,
    unitPrice: number,
    initialQuantity: number,
    categoryId: string,
  ) =>
    (
      await manager
        .post('/products', {
          sku,
          name,
          categoryId,
          unitPrice,
          costPrice: unitPrice / 2,
          reorderLevel: 2,
          initialQuantity,
        })
        .expect(201)
    ).body.data;
  const sale = (body: object) =>
    staff.post('/sales', { paymentType: 'CASH', idempotencyKey: key(), ...body });
  const stockOf = async (id: string) =>
    (await manager.get(`/products/${id}`).expect(200)).body.data.quantityOnHand;

  beforeAll(async () => {
    ctx = await createApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'MANAGER', 'manager@test.example');
    await createUser(ctx.prisma, 'STAFF', 'staff@test.example');
    manager = as(ctx, await login(ctx, 'manager@test.example'));
    staff = as(ctx, await login(ctx, 'staff@test.example'));
    const categoryId = (await manager.post('/categories', { name: 'Mobile' }).expect(201)).body.data
      .id;
    phone = await makeProduct('PH-1', 'Phone X', 20000, 5, categoryId);
    charger = await makeProduct('CH-1', '20W Charger', 1500, 10, categoryId);
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('finds products by name or SKU, exact SKU first, with what is available', async () => {
    const byName = (await staff.get('/sales/products?q=charg').expect(200)).body.data;
    expect(byName).toEqual([
      expect.objectContaining({ sku: 'CH-1', unitPrice: 1500, available: 10 }),
    ]);
    const bySku = (await staff.get('/sales/products?q=ph-1').expect(200)).body.data;
    expect(bySku[0]).toMatchObject({ sku: 'PH-1', name: 'Phone X' });
    expect(JSON.stringify(byName)).not.toMatch(/costPrice/);
  });

  it('sells several products as a walk-in: fulfilled at once, stock down, ledger written', async () => {
    const res = await sale({
      items: [
        { productId: phone.id, quantity: 1, expectedUnitPrice: 20000, note: 'IMEI 3569 0000' },
        { productId: charger.id, quantity: 2, expectedUnitPrice: 1500 },
      ],
    }).expect(201);
    expect(res.body.data).toMatchObject({
      status: 'FULFILLED',
      customer: null,
      paymentType: 'CASH',
      subtotal: 23000,
      discount: 0,
      total: 23000,
      itemCount: 3,
    });
    expect(res.body.data.items.find((i: { note: string | null }) => i.note)?.note).toBe(
      'IMEI 3569 0000',
    );
    expect(await stockOf(phone.id)).toBe(4);
    expect(await stockOf(charger.id)).toBe(8);

    const ledger = (await manager.get(`/products/${charger.id}/movements`).expect(200)).body.data;
    const list = Array.isArray(ledger) ? ledger : ledger.items;
    expect(
      list.some((m: { type: string; quantity: number }) => m.type === 'SALE' && m.quantity === -2),
    ).toBe(true);

    // It is an ordinary order: visible in Orders, with no customer.
    const orders = (await manager.get('/orders').expect(200)).body.data;
    expect((Array.isArray(orders) ? orders : orders.items)[0]).toMatchObject({
      status: 'FULFILLED',
      customer: null,
    });
  });

  it('applies a bill discount and spreads it over the lines to the cent', async () => {
    const res = await sale({
      discount: 1000,
      items: [
        { productId: phone.id, quantity: 1, expectedUnitPrice: 20000 },
        { productId: charger.id, quantity: 2, expectedUnitPrice: 1500 },
      ],
    }).expect(201);
    expect(res.body.data).toMatchObject({ subtotal: 23000, discount: 1000, total: 22000 });
    const shares = res.body.data.items.map((i: { discount: number }) => i.discount);
    expect(Math.round(shares.reduce((a: number, b: number) => a + b, 0) * 100)).toBe(100000);

    await sale({
      discount: 99999,
      items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
    }).expect(400);
    await sale({
      discount: -5,
      items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
    }).expect(400);
  });

  it('shows revenue after discount in the sales-by-product report', async () => {
    await sale({
      discount: 500,
      items: [{ productId: charger.id, quantity: 2, expectedUnitPrice: 1500 }],
    }).expect(201);
    const csv = (await manager.get('/reports/sales-by-product/download?format=csv').expect(200))
      .text as string;
    expect(csv).toContain('2500'); // 2 x 1500 - 500
  });

  it('saves nothing when stock is short', async () => {
    const res = await sale({
      items: [
        { productId: charger.id, quantity: 1, expectedUnitPrice: 1500 },
        { productId: phone.id, quantity: 6, expectedUnitPrice: 20000 },
      ],
    }).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(res.body.error.details[0]).toMatchObject({
      productId: phone.id,
      available: 5,
      requested: 6,
    });
    expect(await stockOf(charger.id)).toBe(10);
    expect(await stockOf(phone.id)).toBe(5);
    expect(await ctx.prisma.unscoped.salesOrder.count()).toBe(0);
  });

  it('refuses a sale when the price changed since it was shown', async () => {
    await manager.patch(`/products/${charger.id}`, { unitPrice: 1600 }).expect(200);
    const res = await sale({
      items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
    }).expect(409);
    expect(res.body.error.code).toBe('PRICE_CHANGED');
    expect(res.body.error.details[0]).toMatchObject({ expectedPrice: 1500, currentPrice: 1600 });
    expect(await stockOf(charger.id)).toBe(10);
  });

  it('never makes the same sale twice for the same key', async () => {
    const body = {
      idempotencyKey: 'one-sale-one-key',
      items: [{ productId: charger.id, quantity: 3, expectedUnitPrice: 1500 }],
    };
    const first = await sale(body).expect(201);
    const again = await sale(body).expect(201);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect(await stockOf(charger.id)).toBe(7);
    expect(await ctx.prisma.unscoped.salesOrder.count()).toBe(1);

    // Two at the same moment: still one sale.
    const racing = {
      idempotencyKey: 'racing-key-12345',
      items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
    };
    const [a, b] = await Promise.all([sale(racing), sale(racing)]);
    expect(a.body.data.id).toBe(b.body.data.id);
    expect(await stockOf(charger.id)).toBe(6);
  });

  it('lets only one of two simultaneous sales take the last unit', async () => {
    const last = await makeProduct(
      'LAST-1',
      'Last One',
      100,
      1,
      (await manager.get('/categories').expect(200)).body.data[0].id,
    );
    const body = (k: string) => ({
      idempotencyKey: k,
      items: [{ productId: last.id, quantity: 1, expectedUnitPrice: 100 }],
    });
    const results = await Promise.all([
      sale(body('last-unit-key-1')),
      sale(body('last-unit-key-2')),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(last.id)).toBe(0);
  });

  it('does not sell units that open orders have already claimed', async () => {
    const customerId = (await staff.post('/customers', { name: 'Avery' }).expect(201)).body.data.id;
    await staff
      .post('/orders', { customerId, items: [{ productId: phone.id, quantity: 4 }] })
      .expect(201);
    const res = await sale({
      items: [{ productId: phone.id, quantity: 2, expectedUnitPrice: 20000 }],
    }).expect(409);
    expect(res.body.error.details[0]).toMatchObject({ available: 1, requested: 2 });
  });

  it('validates the request and an unknown customer', async () => {
    await sale({ items: [] }).expect(400);
    await sale({ items: [{ productId: charger.id, quantity: 0, expectedUnitPrice: 1500 }] }).expect(
      400,
    );
    await sale({
      items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
      customerId: '018f0000-0000-7000-8000-000000000000',
    }).expect(400);
    await staff
      .post('/sales', {
        paymentType: 'CASH',
        items: [{ productId: charger.id, quantity: 1, expectedUnitPrice: 1500 }],
      })
      .expect(400); // no idempotency key
    await ctx.http().post('/api/v1/sales').send({}).expect(401);
  });

  it('counts an udhaar sale for a known customer in their totals', async () => {
    const customerId = (await staff.post('/customers', { name: 'Bilal Traders' }).expect(201)).body
      .data.id;
    await sale({
      paymentType: 'UDHAAR',
      customerId,
      items: [{ productId: charger.id, quantity: 2, expectedUnitPrice: 1500 }],
    }).expect(201);
    const customer = (await staff.get(`/customers/${customerId}`).expect(200)).body.data;
    expect(customer).toMatchObject({ orderCount: 1, totalSpent: 3000 });
  });
});
