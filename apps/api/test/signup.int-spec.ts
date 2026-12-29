import { createApp, createUser, PASSWORD, resetDatabase, type TestContext } from './helpers';

const NEW_MEMBER = { name: 'New Member', email: 'New.Member@test.example ', password: PASSWORD };

describe('Public sign-up when ALLOW_SIGNUP=false', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.ALLOW_SIGNUP = 'false';
    ctx = await createApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('reports sign-up as off and refuses to create an account', async () => {
    await resetDatabase(ctx.prisma);
    const status = await ctx.http().get('/api/v1/auth/signup-status').expect(200);
    expect(status.body.data).toEqual({ enabled: false });

    const res = await ctx.http().post('/api/v1/auth/signup').send(NEW_MEMBER).expect(403);
    expect(res.body.error).toMatchObject({ code: 'FORBIDDEN' });
    expect(await ctx.prisma.unscoped.user.count()).toBe(0);
  });
});

describe('Public sign-up is on by default', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    delete process.env.ALLOW_SIGNUP;
    ctx = await createApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('reports sign-up as on when ALLOW_SIGNUP is not set', async () => {
    const status = await ctx.http().get('/api/v1/auth/signup-status').expect(200);
    expect(status.body.data).toEqual({ enabled: true });
  });
});

describe('Public sign-up when ALLOW_SIGNUP is on', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.ALLOW_SIGNUP = 'true';
    ctx = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'ADMIN', 'admin@test.example');
  });

  afterAll(async () => {
    await ctx.app.close();
    delete process.env.ALLOW_SIGNUP;
  });

  it('opens a new shop for the person, signs them in as its admin, and never returns the password hash', async () => {
    const status = await ctx.http().get('/api/v1/auth/signup-status').expect(200);
    expect(status.body.data).toEqual({ enabled: true });

    const res = await ctx.http().post('/api/v1/auth/signup').send(NEW_MEMBER).expect(201);
    expect(res.body.data).toMatchObject({
      expiresIn: 900,
      user: { email: 'new.member@test.example', name: 'New Member', role: 'ADMIN' },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
    expect(cookie).toMatch(/sw_refresh=.+HttpOnly/i);

    // The new member can sign in again with the password they chose.
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'new.member@test.example', password: PASSWORD })
      .expect(200);
  });

  it('saves the company, phone and country, and rejects a bad phone number', async () => {
    const profile = {
      name: 'Profile Person',
      email: 'profile@test.example',
      password: PASSWORD,
      companyName: ' Acme Traders ',
      phone: '+92 300 1234567',
      country: 'Pakistan',
      shopCategories: ['Mobile Repair', 'Mobile Accessories', 'Mobile Repair'],
    };
    await ctx.http().post('/api/v1/auth/signup').send(profile).expect(201);
    const saved = await ctx.prisma.unscoped.user.findUniqueOrThrow({
      where: { email: 'profile@test.example' },
    });
    expect(saved).toMatchObject({
      companyName: 'Acme Traders',
      phone: '+92 300 1234567',
      country: 'Pakistan',
      shopCategories: ['Mobile Repair', 'Mobile Accessories'],
    });

    await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ ...profile, email: 'bad.phone@test.example', phone: 'call me' })
      .expect(400);
    await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ ...profile, email: 'bad.type@test.example', shopCategories: ['Spaceships'] })
      .expect(400);
  });

  it("never puts a sign-up into someone else's shop, whatever role it asks for", async () => {
    const existing = await ctx.prisma.unscoped.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const res = await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ ...NEW_MEMBER, role: 'ADMIN', workspaceId: existing.workspaceId });
    // The validation pipe may reject the unknown fields or strip them; either way nobody joins the existing shop.
    if (res.status === 201) {
      const created = await ctx.prisma.unscoped.user.findUniqueOrThrow({
        where: { email: 'new.member@test.example' },
      });
      expect(created.workspaceId).not.toBe(existing.workspaceId);
    }
    expect(
      await ctx.prisma.unscoped.user.count({ where: { workspaceId: existing.workspaceId } }),
    ).toBe(1);
  });

  it('gives every sign-up its own shop: one owner never sees the other\'s data', async () => {
    const make = async (email: string, shop: string) =>
      (
        await ctx
          .http()
          .post('/api/v1/auth/signup')
          .send({ name: 'Owner', email, password: PASSWORD, companyName: shop })
          .expect(201)
      ).body.data;
    const first = await make('owner1@test.example', 'Fresh Mart');
    const second = await make('owner2@test.example', 'Other Mart');
    const as1 = { Authorization: `Bearer ${first.accessToken}` };
    const as2 = { Authorization: `Bearer ${second.accessToken}` };
    await ctx.http().post('/api/v1/categories').set(as1).send({ name: 'Mine' }).expect(201);
    const one = await ctx.http().get('/api/v1/categories').set(as1).expect(200);
    const two = await ctx.http().get('/api/v1/categories').set(as2).expect(200);
    expect(one.body.data).toHaveLength(1);
    expect(two.body.data).toHaveLength(0);
    expect((await ctx.http().get('/api/v1/settings').set(as1).expect(200)).body.data.storeName).toBe('Fresh Mart');
    expect((await ctx.http().get('/api/v1/settings').set(as2).expect(200)).body.data.storeName).toBe('Other Mart');
    expect(first.user.role).toBe('ADMIN');
  });

  it('refuses an email that already has an account, whatever its case', async () => {
    const res = await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ name: 'Imposter', email: 'ADMIN@test.example', password: PASSWORD })
      .expect(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'email' })]);
    expect(await ctx.prisma.unscoped.user.count()).toBe(1);
  });

  it('validates name, email and password length', async () => {
    const bad = [
      { ...NEW_MEMBER, name: '   ' },
      { ...NEW_MEMBER, email: 'not-an-email' },
      { ...NEW_MEMBER, password: 'short' },
    ];
    for (const body of bad) await ctx.http().post('/api/v1/auth/signup').send(body).expect(400);
    expect(await ctx.prisma.unscoped.user.count()).toBe(1);
  });
});
