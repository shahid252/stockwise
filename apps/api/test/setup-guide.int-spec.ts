import {
  as,
  createApp,
  createUser,
  login,
  PASSWORD,
  resetDatabase,
  type TestContext,
} from './helpers';

describe('Setup guide', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.ALLOW_SIGNUP = 'true';
    ctx = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'ADMIN', 'admin@test.example', 'Ada Admin');
  });

  afterAll(async () => {
    delete process.env.ALLOW_SIGNUP;
    await ctx.app.close();
  });

  const adminApi = async () => as(ctx, await login(ctx, 'admin@test.example'));

  it('needs a signed-in user', async () => {
    await ctx.http().get('/api/v1/setup-guide').expect(401);
  });

  it('stays closed for an existing user, with steps already done where the data exists', async () => {
    const admin = await adminApi();
    await admin.post('/categories', { name: 'Grocery' }).expect(201);
    await admin.post('/suppliers', { name: 'Alder Mills', leadTimeDays: 3 }).expect(201);

    const guide = (await admin.get('/setup-guide').expect(200)).body.data;
    expect(guide.panel).toBe('closed');
    expect(guide.total).toBe(7);
    const done = guide.steps
      .filter((s: { done: boolean }) => s.done)
      .map((s: { id: string }) => s.id);
    expect(done).toEqual(['account', 'categories', 'suppliers']);
  });

  it('welcomes a brand-new sign-up', async () => {
    const res = await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ name: 'New Owner', email: 'owner@test.example', password: PASSWORD })
      .expect(201);
    const owner = as(ctx, { token: res.body.data.accessToken, cookie: '' });
    const guide = (await owner.get('/setup-guide').expect(200)).body.data;
    expect(guide.panel).toBe('welcome');
    expect(guide.doneCount).toBe(1);
  });

  it('completes the steps from real saves: workspace, category, product, customer, team member', async () => {
    const admin = await adminApi();
    const doneIds = async () =>
      (await admin.get('/setup-guide').expect(200)).body.data.steps
        .filter((s: { done: boolean }) => s.done)
        .map((s: { id: string }) => s.id);

    expect(await doneIds()).toEqual(['account']);
    await admin.patch('/settings', { storeName: 'Fresh Mart' }).expect(200);
    expect(await doneIds()).toEqual(['account', 'workspace']);

    const category = (await admin.post('/categories', { name: 'Grocery' }).expect(201)).body.data;
    const supplier = (
      await admin.post('/suppliers', { name: 'Alder Mills', leadTimeDays: 3 }).expect(201)
    ).body.data;
    await admin
      .post('/products', {
        sku: 'SKU-1',
        name: 'Rice',
        categoryId: category.id,
        supplierId: supplier.id,
        unitPrice: 10,
        costPrice: 6,
        reorderLevel: 5,
        initialQuantity: 20,
      })
      .expect(201);
    await admin
      .post('/customers', { name: 'Avery Thompson', email: 'avery@example.com' })
      .expect(201);
    expect(await doneIds()).toEqual([
      'account',
      'workspace',
      'categories',
      'suppliers',
      'products',
      'customers',
    ]);

    await admin
      .post('/users', {
        name: 'Sky Staff',
        email: 'staff@test.example',
        role: 'STAFF',
        password: PASSWORD,
      })
      .expect(201);
    const guide = (await admin.get('/setup-guide').expect(200)).body.data;
    expect(guide.doneCount).toBe(7);
  });

  it('remembers the panel state, the open step and hand-ticked steps, per user', async () => {
    const admin = await adminApi();
    await admin.patch('/setup-guide', { panel: 'minimized', activeStep: 'team' }).expect(200);
    await admin.patch('/setup-guide', { markDone: 'customers' }).expect(200);

    // A fresh sign-in (another device) sees the same thing.
    const again = await adminApi();
    const guide = (await again.get('/setup-guide').expect(200)).body.data;
    expect(guide).toMatchObject({ panel: 'minimized', activeStep: 'team' });
    expect(guide.steps.find((s: { id: string }) => s.id === 'customers')).toEqual({
      id: 'customers',
      done: true,
      manual: true,
    });

    await again.patch('/setup-guide', { unmarkDone: 'customers' }).expect(200);
    expect((await again.get('/setup-guide').expect(200)).body.data.doneCount).toBe(1);

    // Another person has their own guide.
    await createUser(ctx.prisma, 'STAFF', 'staff@test.example');
    const staff = as(ctx, await login(ctx, 'staff@test.example'));
    expect((await staff.get('/setup-guide').expect(200)).body.data.panel).toBe('closed');
  });

  it('refuses unknown panels and steps', async () => {
    const admin = await adminApi();
    await admin.patch('/setup-guide', { panel: 'huge' }).expect(400);
    await admin.patch('/setup-guide', { markDone: 'launch-rocket' }).expect(400);
  });
});
