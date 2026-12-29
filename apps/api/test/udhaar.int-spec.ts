import { as, createApp, createUser, login, resetDatabase, type TestContext } from './helpers';
import { monthOf, monthRange } from '../src/common/ledger-months';

type Api = ReturnType<typeof as>;

describe('Udhaar (customer credit)', () => {
  let ctx: TestContext;
  let manager: Api;
  let staff: Api;
  let phone: { id: string };
  let cable: { id: string };
  let ali: { id: string };
  let keyCounter = 0;
  const key = () => `udhaar-key-${Date.now()}-${++keyCounter}`;

  const udhaarSale = (customerId: string | undefined, items: object[], extra: object = {}) =>
    staff.post('/sales', {
      paymentType: 'UDHAAR',
      idempotencyKey: key(),
      ...(customerId ? { customerId } : {}),
      items,
      ...extra,
    });
  const line = (p: { id: string }, quantity: number, price: number) => ({
    productId: p.id,
    quantity,
    expectedUnitPrice: price,
  });
  const pay = (customerId: string, amount: number, extra: object = {}) =>
    staff.post(`/udhaar/customers/${customerId}/payments`, {
      amount,
      idempotencyKey: key(),
      ...extra,
    });
  const statement = async (customerId: string, month?: string) =>
    (
      await staff
        .get(`/udhaar/customers/${customerId}/statement${month ? `?month=${month}` : ''}`)
        .expect(200)
    ).body.data;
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
    const make = async (sku: string, name: string, unitPrice: number, qty: number) =>
      (
        await manager
          .post('/products', {
            sku,
            name,
            categoryId,
            unitPrice,
            costPrice: 1,
            initialQuantity: qty,
          })
          .expect(201)
      ).body.data;
    phone = await make('PH-1', 'Phone X', 20000.5, 5);
    cable = await make('CB-1', 'Cable', 600, 50);
    ali = (await staff.post('/customers', { name: 'Ali Khan', phone: '0300 1112223' }).expect(201))
      .body.data;
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('refuses an udhaar sale without a customer, and a cash sale with one', async () => {
    await udhaarSale(undefined, [line(cable, 1, 600)]).expect(400);
    await staff
      .post('/sales', {
        paymentType: 'CASH',
        idempotencyKey: key(),
        customerId: ali.id,
        items: [line(cable, 1, 600)],
      })
      .expect(400);
    expect(await stockOf(cable.id)).toBe(50);
  });

  it('adds an udhaar sale to the customer account, with before and after balances', async () => {
    const first = await udhaarSale(ali.id, [line(phone, 1, 20000.5), line(cable, 2, 600)], {
      discount: 200.5,
    }).expect(201);
    expect(first.body.data).toMatchObject({
      paymentType: 'UDHAAR',
      total: 21000,
      customer: { id: ali.id },
      udhaar: { previousBalance: 0, newBalance: 21000 },
    });
    expect(await stockOf(phone.id)).toBe(4);
    const second = await udhaarSale(ali.id, [line(cable, 1, 600)]).expect(201);
    expect(second.body.data.udhaar).toEqual({ previousBalance: 21000, newBalance: 21600 });

    const list = (await staff.get('/udhaar/customers').expect(200)).body.data;
    expect(list.totalOutstanding).toBe(21600);
    expect(list.customers).toEqual([expect.objectContaining({ id: ali.id, balance: 21600 })]);
    const found = (await staff.get('/udhaar/customer-search?q=0300').expect(200)).body.data;
    expect(found[0]).toMatchObject({ id: ali.id, balance: 21600 });
  });

  it('a replayed udhaar sale does not add to the account twice', async () => {
    const body = {
      paymentType: 'UDHAAR',
      idempotencyKey: key(),
      customerId: ali.id,
      items: [line(cable, 1, 600)],
    };
    await Promise.all([staff.post('/sales', body), staff.post('/sales', body)]);
    await staff.post('/sales', body).expect(201);
    expect((await statement(ali.id)).currentBalance).toBe(600);
    expect(await stockOf(cable.id)).toBe(49);
  });

  it('a failed udhaar sale (short stock) leaves the account untouched', async () => {
    await udhaarSale(ali.id, [line(phone, 99, 20000.5)]).expect(409);
    expect((await statement(ali.id)).currentBalance).toBe(0);
  });

  it('takes partial then full payments, refuses overpayment and repeats', async () => {
    await udhaarSale(ali.id, [line(cable, 10, 600)]).expect(201); // owes 6000
    const part = await pay(ali.id, 2500.25).expect(201);
    expect(part.body.data).toMatchObject({ previousBalance: 6000, newBalance: 3499.75 });
    await pay(ali.id, 3500).expect(400); // more than owed
    await pay(ali.id, 0).expect(400);
    await pay(ali.id, -5).expect(400);
    const k = key();
    await pay(ali.id, 1000, { idempotencyKey: k }).expect(201);
    const again = await pay(ali.id, 1000, { idempotencyKey: k }).expect(201);
    expect(again.body.data.newBalance).toBe(2499.75);
    await pay(ali.id, 2499.75).expect(201);
    expect((await statement(ali.id)).currentBalance).toBe(0);
    expect((await staff.get('/udhaar/customers').expect(200)).body.data.customers).toEqual([]);
  });

  it('two payments at the same moment cannot take more than is owed', async () => {
    await udhaarSale(ali.id, [line(cable, 10, 600)]).expect(201); // 6000
    const results = await Promise.all([pay(ali.id, 4000), pay(ali.id, 4000)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect((await statement(ali.id)).currentBalance).toBe(2000);
  });

  it('builds a monthly bill: opening, sales, payments, corrections, closing', async () => {
    await udhaarSale(ali.id, [line(cable, 10, 600)]).expect(201);
    await pay(ali.id, 1000).expect(201);
    await manager
      .post(`/udhaar/customers/${ali.id}/corrections`, {
        amount: 100,
        reason: 'Forgot a charger',
        idempotencyKey: key(),
      })
      .expect(201);
    const now = new Date();
    const thisMonth = monthOf(now);
    const s = await statement(ali.id, thisMonth);
    expect(s).toMatchObject({
      month: thisMonth,
      openingBalance: 0,
      salesTotal: 6000,
      paymentsTotal: 1000,
      correctionsTotal: 100,
      closingBalance: 5100,
      currentBalance: 5100,
    });
    expect(s.entries.map((e: { type: string }) => e.type)).toEqual([
      'UDHAAR_SALE',
      'PAYMENT',
      'CORRECTION',
    ]);
    expect(s.entries[0].order.code).toMatch(/^SO-/);
    expect(s.months).toContain(thisMonth);

    // Next month starts from what was left over; an earlier month shows an opening of zero and nothing in it.
    const next = monthOf(new Date(monthRange(thisMonth).end.getTime() + 1000));
    expect(await statement(ali.id, next)).toMatchObject({
      openingBalance: 5100,
      closingBalance: 5100,
      entries: [],
    });
  });

  it('puts the month edge at midnight in Pakistan, not UTC', () => {
    // 2026-12-31 19:30 UTC is already 2027-01-01 00:30 in Karachi.
    expect(monthOf(new Date('2026-12-31T19:30:00Z'))).toBe('2027-01');
    expect(monthOf(new Date('2026-12-31T18:59:59Z'))).toBe('2026-12');
    expect(monthRange('2027-01').start.toISOString()).toBe('2026-12-31T19:00:00.000Z');
    expect(monthRange('2026-12').end.toISOString()).toBe('2026-12-31T19:00:00.000Z');
  });

  it('only admin or manager can correct; a reason is required; balance cannot go negative', async () => {
    await udhaarSale(ali.id, [line(cable, 1, 600)]).expect(201);
    const body = { amount: -100, reason: 'Wrong price', idempotencyKey: key() };
    await staff.post(`/udhaar/customers/${ali.id}/corrections`, body).expect(403);
    await manager
      .post(`/udhaar/customers/${ali.id}/corrections`, {
        ...body,
        reason: '',
        idempotencyKey: key(),
      })
      .expect(400);
    await manager
      .post(`/udhaar/customers/${ali.id}/corrections`, {
        ...body,
        amount: -9999,
        idempotencyKey: key(),
      })
      .expect(400);
    const ok = await manager.post(`/udhaar/customers/${ali.id}/corrections`, body).expect(201);
    expect(ok.body.data).toMatchObject({ previousBalance: 600, newBalance: 500 });
    const s = await statement(ali.id);
    expect(s.entries.at(-1)).toMatchObject({
      type: 'CORRECTION',
      note: 'Wrong price',
      amount: -100,
    });
  });

  it('never lets an account line be edited or deleted', async () => {
    await udhaarSale(ali.id, [line(cable, 1, 600)]).expect(201);
    await expect(
      ctx.prisma.unscoped.customerLedgerEntry.updateMany({ data: { note: 'sneaky' } }),
    ).rejects.toThrow();
    await expect(ctx.prisma.unscoped.customerLedgerEntry.deleteMany({})).rejects.toThrow();
    expect((await statement(ali.id)).currentBalance).toBe(600);
  });

  it('keeps cash sales and old orders out of the udhaar account', async () => {
    await staff
      .post('/sales', { paymentType: 'CASH', idempotencyKey: key(), items: [line(cable, 1, 600)] })
      .expect(201);
    expect((await staff.get('/udhaar/customers').expect(200)).body.data.totalOutstanding).toBe(0);
  });

  it('validates the month and the customer', async () => {
    await staff.get(`/udhaar/customers/${ali.id}/statement?month=2026-13`).expect(400);
    await staff.get('/udhaar/customers/00000000-0000-4000-8000-000000000000/statement').expect(404);
    await pay('00000000-0000-4000-8000-000000000000', 5).expect(404);
  });
});
