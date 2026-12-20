import { createApp, createUser, PASSWORD, resetDatabase, type TestContext } from './helpers';

const NEW_MEMBER = { name: 'New Member', email: 'New.Member@test.example ', password: PASSWORD };

describe('Public sign-up is off by default', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    delete process.env.ALLOW_SIGNUP;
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
    expect(await ctx.prisma.client.user.count()).toBe(0);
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

  it('creates a Staff account, signs it in, and never returns the password hash', async () => {
    const status = await ctx.http().get('/api/v1/auth/signup-status').expect(200);
    expect(status.body.data).toEqual({ enabled: true });

    const res = await ctx.http().post('/api/v1/auth/signup').send(NEW_MEMBER).expect(201);
    expect(res.body.data).toMatchObject({
      expiresIn: 900,
      user: { email: 'new.member@test.example', name: 'New Member', role: 'STAFF' },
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
    const saved = await ctx.prisma.client.user.findUniqueOrThrow({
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

  it('ignores a role sent by the caller: nobody can sign up as an admin', async () => {
    const res = await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ ...NEW_MEMBER, role: 'ADMIN' });
    // The validation pipe may reject the unknown field or strip it; either way no admin is created.
    if (res.status === 201) expect(res.body.data.user.role).toBe('STAFF');
    expect(await ctx.prisma.client.user.count({ where: { role: 'ADMIN' } })).toBe(1);
  });

  it('refuses an email that already has an account, whatever its case', async () => {
    const res = await ctx
      .http()
      .post('/api/v1/auth/signup')
      .send({ name: 'Imposter', email: 'ADMIN@test.example', password: PASSWORD })
      .expect(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'email' })]);
    expect(await ctx.prisma.client.user.count()).toBe(1);
  });

  it('validates name, email and password length', async () => {
    const bad = [
      { ...NEW_MEMBER, name: '   ' },
      { ...NEW_MEMBER, email: 'not-an-email' },
      { ...NEW_MEMBER, password: 'short' },
    ];
    for (const body of bad) await ctx.http().post('/api/v1/auth/signup').send(body).expect(400);
    expect(await ctx.prisma.client.user.count()).toBe(1);
  });
});
