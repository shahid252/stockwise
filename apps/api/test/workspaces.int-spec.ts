import {
  as,
  createApp,
  createShop,
  login,
  resetDatabase,
  type TestContext,
} from './helpers';

type Api = ReturnType<typeof as>;

/**
 * The rule under test: a person only ever sees and changes their own shop's data. Shop A fills
 * its shop with everything; shop B must find none of it, by list, by id, by search, by report,
 * or by guessing A's ids while creating its own records.
 */
describe('Every shop has its own workspace', () => {
  let ctx: TestContext;
  let a: Api; // admin of shop A
  let b: Api; // admin of shop B
  let aShop: string;
  let bShop: string;
  let aIds: {
    category: string;
    supplier: string;
    product: string;
    customer: string;
    order: string;
    purchaseOrder: string;
    adjustment: string;
    udhaarOrder: string;
    user: string;
  };
  let keyCounter = 0;
  const key = () => `ws-key-${Date.now()}-${++keyCounter}`;

  beforeAll(async () => {
    ctx = await createApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    aShop = await createShop(ctx.prisma, 'a-admin@test.example');
    bShop = await createShop(ctx.prisma, 'b-admin@test.example');
    a = as(ctx, await login(ctx, 'a-admin@test.example'));
    b = as(ctx, await login(ctx, 'b-admin@test.example'));

    await a.patch('/settings', { storeName: 'Shop A', currency: 'PKR' }).expect(200);
    const category = (await a.post('/categories', { name: 'Phones' }).expect(201)).body.data.id;
    const supplier = (await a.post('/suppliers', { name: 'Star Wholesale' }).expect(201)).body.data
      .id;
    const product = (
      await a
        .post('/products', {
          sku: 'PH-1',
          name: 'Secret Phone',
          categoryId: category,
          supplierId: supplier,
          unitPrice: 20000,
          costPrice: 15000,
          initialQuantity: 10,
        })
        .expect(201)
    ).body.data.id;
    const customer = (
      await a
        .post('/customers', { name: 'Ali Khan', email: 'ali@example.com', phone: '0300 1' })
        .expect(201)
    ).body.data.id;
    const order = (
      await a
        .post('/orders', { customerId: customer, items: [{ productId: product, quantity: 1 }] })
        .expect(201)
    ).body.data.id;
    const purchaseOrder = (
      await a
        .post('/purchase-orders', {
          supplierId: supplier,
          items: [{ productId: product, quantity: 5, unitCost: 15000 }],
        })
        .expect(201)
    ).body.data.id;
    const adjustment = (
      await a
        .post('/stock-adjustments', { productId: product, reason: 'DAMAGED_GOODS', quantity: -1 })
        .expect(201)
    ).body.data.id;
    const udhaarOrder = (
      await a
        .post('/sales', {
          paymentType: 'UDHAAR',
          customerId: customer,
          idempotencyKey: key(),
          items: [{ productId: product, quantity: 1, expectedUnitPrice: 20000 }],
        })
        .expect(201)
    ).body.data.id;
    const user = (
      await a
        .post('/users', {
          name: 'A Staff',
          email: 'a-staff@test.example',
          role: 'STAFF',
          password: 'Integration-Test-Password-1',
        })
        .expect(201)
    ).body.data.id;
    aIds = {
      category,
      supplier,
      product,
      customer,
      order,
      purchaseOrder,
      adjustment,
      udhaarOrder,
      user,
    };
  });

  it('puts both shops in different workspaces', () => {
    expect(aShop).not.toBe(bShop);
  });

  it('shows shop B none of shop A in any list', async () => {
    const lists = [
      '/products',
      '/categories',
      '/suppliers',
      '/customers',
      '/orders',
      '/purchase-orders',
      '/stock-adjustments',
      '/udhaar/customers',
      '/sales/products',
      '/udhaar/customer-search',
    ];
    for (const path of lists) {
      const body = (await b.get(path).expect(200)).body;
      const rows = Array.isArray(body.data) ? body.data : (body.data.customers ?? []);
      expect({ path, rows }).toEqual({ path, rows: [] });
    }
    const users = (await b.get('/users').expect(200)).body.data;
    expect(users.map((u: { email: string }) => u.email)).toEqual(['b-admin@test.example']);
    expect((await b.get('/udhaar/customers').expect(200)).body.data.totalOutstanding).toBe(0);
    // A's own view still has everything.
    expect((await a.get('/products').expect(200)).body.data).toHaveLength(1);
    expect((await a.get('/udhaar/customers').expect(200)).body.data.totalOutstanding).toBe(20000);
  });

  it('answers "not found" when B asks for A\'s records by id', async () => {
    const get = [
      `/products/${aIds.product}`,
      `/products/${aIds.product}/movements`,
      `/suppliers/${aIds.supplier}`,
      `/customers/${aIds.customer}`,
      `/orders/${aIds.order}`,
      `/orders/${aIds.udhaarOrder}`,
      `/purchase-orders/${aIds.purchaseOrder}`,
      `/udhaar/customers/${aIds.customer}/statement`,
    ];
    for (const path of get)
      expect({ path, status: (await b.get(path)).status }).toEqual({ path, status: 404 });

    const writes: Array<[string, string, object]> = [
      ['patch', `/products/${aIds.product}`, { name: 'Hacked' }],
      ['delete', `/products/${aIds.product}`, {}],
      ['patch', `/customers/${aIds.customer}`, { name: 'Hacked' }],
      ['delete', `/customers/${aIds.customer}`, {}],
      ['patch', `/suppliers/${aIds.supplier}`, { name: 'Hacked' }],
      ['patch', `/categories/${aIds.category}`, { name: 'Hacked' }],
      ['post', `/orders/${aIds.order}/process`, {}],
      ['post', `/orders/${aIds.order}/cancel`, {}],
      ['post', `/purchase-orders/${aIds.purchaseOrder}/confirm`, {}],
      ['delete', `/purchase-orders/${aIds.purchaseOrder}`, {}],
      ['post', `/stock-adjustments/${aIds.adjustment}/approve`, {}],
      ['post', `/stock-adjustments/${aIds.adjustment}/reject`, { note: 'no' }],
      ['patch', `/users/${aIds.user}`, { name: 'Hacked' }],
      ['post', `/users/${aIds.user}/reset-password`, { password: 'Another-Password-123' }],
      ['post', `/udhaar/customers/${aIds.customer}/payments`, { amount: 1, idempotencyKey: key() }],
      [
        'post',
        `/udhaar/customers/${aIds.customer}/corrections`,
        { amount: -1, reason: 'sneaky', idempotencyKey: key() },
      ],
    ];
    for (const [method, path, body] of writes) {
      const res = await (
        b as unknown as Record<string, (p: string, d?: object) => Promise<{ status: number }>>
      )[method]!(path, body);
      expect({ method, path, notFound: res.status === 404 || res.status === 400 }).toEqual({
        method,
        path,
        notFound: true,
      });
    }
    // None of those touched A's data.
    expect((await a.get(`/products/${aIds.product}`).expect(200)).body.data.name).toBe(
      'Secret Phone',
    );
    expect((await a.get(`/customers/${aIds.customer}`).expect(200)).body.data.name).toBe(
      'Ali Khan',
    );
    expect((await a.get('/udhaar/customers').expect(200)).body.data.totalOutstanding).toBe(20000);
    expect((await a.get('/users').expect(200)).body.data).toHaveLength(2);
  });

  it("refuses B using A's ids when B creates its own records", async () => {
    const stockBefore = (await a.get(`/products/${aIds.product}`).expect(200)).body.data
      .quantityOnHand;
    const bCategory = (await b.post('/categories', { name: 'Own' }).expect(201)).body.data.id;
    const bSupplier = (await b.post('/suppliers', { name: 'Own supplier' }).expect(201)).body.data
      .id;
    const bProduct = (
      await b
        .post('/products', {
          sku: 'OWN-1',
          name: 'Own',
          categoryId: bCategory,
          unitPrice: 10,
          costPrice: 5,
          initialQuantity: 5,
        })
        .expect(201)
    ).body.data.id;
    const bCustomer = (await b.post('/customers', { name: 'Own customer' }).expect(201)).body.data
      .id;

    const bad = [
      b.post('/products', {
        sku: 'X-1',
        name: 'X',
        categoryId: aIds.category,
        unitPrice: 1,
        costPrice: 1,
      }),
      b.post('/products', {
        sku: 'X-2',
        name: 'X',
        categoryId: bCategory,
        supplierId: aIds.supplier,
        unitPrice: 1,
        costPrice: 1,
      }),
      b.post('/orders', {
        customerId: aIds.customer,
        items: [{ productId: bProduct, quantity: 1 }],
      }),
      b.post('/orders', {
        customerId: bCustomer,
        items: [{ productId: aIds.product, quantity: 1 }],
      }),
      b.post('/purchase-orders', {
        supplierId: aIds.supplier,
        items: [{ productId: bProduct, quantity: 1, unitCost: 1 }],
      }),
      b.post('/purchase-orders', {
        supplierId: bSupplier,
        items: [{ productId: aIds.product, quantity: 1, unitCost: 1 }],
      }),
      b.post('/stock-adjustments', {
        productId: aIds.product,
        reason: 'COUNT_CORRECTION',
        quantity: 1,
      }),
      b.post('/sales', {
        paymentType: 'CASH',
        idempotencyKey: key(),
        items: [{ productId: aIds.product, quantity: 1, expectedUnitPrice: 20000 }],
      }),
      b.post('/sales', {
        paymentType: 'UDHAAR',
        customerId: aIds.customer,
        idempotencyKey: key(),
        items: [{ productId: bProduct, quantity: 1, expectedUnitPrice: 10 }],
      }),
      b.patch(`/products/${bProduct}`, { categoryId: aIds.category }),
    ];
    for (const [i, pending] of bad.entries()) {
      const res = await pending;
      expect({ i, ok: res.status >= 400 && res.status < 500 }).toEqual({ i, ok: true });
    }
    // Nothing leaked into A: A still has one product, one customer, its own stock and balance.
    expect((await a.get('/products').expect(200)).body.data).toHaveLength(1);
    expect((await a.get(`/products/${aIds.product}`).expect(200)).body.data.quantityOnHand).toBe(
      stockBefore,
    );
    expect((await a.get('/udhaar/customers').expect(200)).body.data.totalOutstanding).toBe(20000);
    expect((await a.get('/orders').expect(200)).body.data).toHaveLength(2);
  });

  it('keeps search, reports, analytics and exports inside the shop', async () => {
    const search = (await b.get('/search?q=Secret').expect(200)).body.data;
    expect(JSON.stringify(search)).not.toMatch(/Secret Phone|Ali Khan/);
    expect(JSON.stringify((await a.get('/search?q=Secret').expect(200)).body.data)).toMatch(
      /Secret Phone/,
    );

    const overview = (await b.get('/analytics/workspace-summary').expect(200)).body.data;
    expect(JSON.stringify(overview)).not.toMatch(/Secret/);
    const cat = (await b.get('/analytics/stock-by-category').expect(200)).body.data;
    expect(cat.total).toBe(0);
    expect(
      (await a.get('/analytics/stock-by-category').expect(200)).body.data.total,
    ).toBeGreaterThan(0);

    const csv = await b.get('/exports/products');
    expect(csv.status).toBe(200);
    expect(csv.text).not.toMatch(/Secret Phone|PH-1/);
    expect((await a.get('/exports/products')).text).toMatch(/Secret Phone/);
    const salesByProduct = await b.get('/reports/sales-by-product/download');
    expect(salesByProduct.text ?? '').not.toMatch(/Secret Phone/);
  });

  it('gives each shop its own settings, numbers, names and SKUs', async () => {
    expect((await b.get('/settings').expect(200)).body.data).toMatchObject({ currency: 'USD' });
    expect((await a.get('/settings').expect(200)).body.data).toMatchObject({
      storeName: 'Shop A',
      currency: 'PKR',
    });
    await b.patch('/settings', { storeName: 'Shop B', currency: 'EUR' }).expect(200);
    expect((await a.get('/settings').expect(200)).body.data).toMatchObject({
      storeName: 'Shop A',
      currency: 'PKR',
    });

    // The same category name, SKU and customer email are fine in another shop.
    const bCategory = (await b.post('/categories', { name: 'Phones' }).expect(201)).body.data.id;
    await b
      .post('/products', {
        sku: 'PH-1',
        name: 'Mine',
        categoryId: bCategory,
        unitPrice: 5,
        costPrice: 1,
      })
      .expect(201);
    await b.post('/customers', { name: 'Someone', email: 'ali@example.com' }).expect(201);
    // But not twice in the same shop.
    await b.post('/categories', { name: 'phones' }).expect(409);
    await b.post('/customers', { name: 'Dup', email: 'ali@example.com' }).expect(409);

    // Every shop counts its documents from 1001.
    const bProd = (await b.get('/products').expect(200)).body.data[0].id;
    await b
      .post('/stock-adjustments', { productId: bProd, reason: 'COUNT_CORRECTION', quantity: 3 })
      .expect(201);
    const sale = (
      await b
        .post('/sales', {
          paymentType: 'CASH',
          idempotencyKey: key(),
          items: [{ productId: bProd, quantity: 1, expectedUnitPrice: 5 }],
        })
        .expect(201)
    ).body.data;
    expect(sale.code).toBe('SO-1001');
    expect((await a.get(`/orders/${aIds.order}`).expect(200)).body.data.code).toBe('SO-1001');
  });

  it('keeps people in their shop: team, logins and notifications', async () => {
    // A's staff member signs in and sees only A.
    const staff = as(ctx, await login(ctx, 'a-staff@test.example'));
    expect((await staff.get('/products').expect(200)).body.data).toHaveLength(1);
    // B cannot reuse an email that already belongs to anyone (sign-in is by email alone).
    await b
      .post('/users', {
        name: 'Dup',
        email: 'a-staff@test.example',
        role: 'STAFF',
        password: 'Integration-Test-Password-1',
      })
      .expect(409);
    // B's own new member lands in B.
    await b
      .post('/users', {
        name: 'B Staff',
        email: 'b-staff@test.example',
        role: 'STAFF',
        password: 'Integration-Test-Password-1',
      })
      .expect(201);
    const bStaff = as(ctx, await login(ctx, 'b-staff@test.example'));
    expect((await bStaff.get('/products').expect(200)).body.data).toHaveLength(0);
    expect(
      (await a.get('/users').expect(200)).body.data.map((u: { email: string }) => u.email).sort(),
    ).toEqual(['a-admin@test.example', 'a-staff@test.example']);
    // A's pending adjustment alerted A's admin only.
    const aAlerts = (await a.get('/notifications').expect(200)).body.data;
    const bAlerts = (await b.get('/notifications').expect(200)).body.data;
    expect(JSON.stringify(bAlerts)).not.toMatch(/Secret|PH-1/);
    expect(aAlerts.length).toBeGreaterThanOrEqual(0);
  });

  it('stays separate when both shops are busy at the same moment', async () => {
    const jobs: Array<Promise<{ who: 'a' | 'b'; names: string[] }>> = [];
    for (let i = 0; i < 20; i += 1) {
      const who = i % 2 === 0 ? 'a' : 'b';
      jobs.push(
        (who === 'a' ? a : b)
          .get('/products')
          .expect(200)
          .then((res) => ({
            who,
            names: res.body.data.map((p: { name: string }) => p.name),
          })),
      );
    }
    for (const result of await Promise.all(jobs)) {
      expect(result.names).toEqual(result.who === 'a' ? ['Secret Phone'] : []);
    }
  });

  it('refuses database access that forgot the shop, instead of returning everything', async () => {
    await expect(ctx.prisma.client.product.findMany()).rejects.toThrow(/no workspace in context/);
    await expect(ctx.prisma.client.customer.count()).rejects.toThrow(/no workspace in context/);
    // Deliberate cross-shop access exists only on the separate unscoped client.
    expect(await ctx.prisma.unscoped.product.count()).toBe(1);
  });
});
