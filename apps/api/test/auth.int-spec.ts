import { as, createApp, createUser, login, PASSWORD, refreshCookie, resetDatabase, type TestContext, TZ } from './helpers';

describe('Authentication and access control', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'ADMIN', 'admin@test.example');
    await createUser(ctx.prisma, 'MANAGER', 'manager@test.example');
    await createUser(ctx.prisma, 'STAFF', 'staff@test.example');
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('signs in, sets an HttpOnly refresh cookie, and never returns the password hash', async () => {
    const res = await ctx.http().post('/api/v1/auth/login').set(TZ).send({ email: 'ADMIN@test.example ', password: PASSWORD }).expect(200);
    expect(res.body.data).toMatchObject({ expiresIn: 900, user: { email: 'admin@test.example', role: 'ADMIN' } });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
    expect(cookie).toMatch(/sw_refresh=.+HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await ctx.http().post('/api/v1/auth/login').send({ email: 'admin@test.example', password: 'nope-nope' }).expect(401);
    const unknown = await ctx.http().post('/api/v1/auth/login').send({ email: 'ghost@test.example', password: 'nope-nope' }).expect(401);
    expect(wrong.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('refuses a deactivated account', async () => {
    await ctx.prisma.unscoped.user.update({ where: { email: 'staff@test.example' }, data: { status: 'DISABLED' } });
    await ctx.http().post('/api/v1/auth/login').send({ email: 'staff@test.example', password: PASSWORD }).expect(401);
  });

  it('requires a valid access token everywhere except public routes', async () => {
    await ctx.http().get('/api/v1/products').expect(401);
    await ctx.http().get('/api/v1/products').set('Authorization', 'Bearer not-a-token').expect(401);
    await ctx.http().get('/api/v1/health').expect(200);
  });

  it('rotates the refresh token, and treats reuse of a rotated token as theft', async () => {
    const session = await login(ctx, 'admin@test.example');

    const first = await ctx.http().post('/api/v1/auth/refresh').set('Cookie', session.cookie).expect(200);
    const rotated = refreshCookie(first.headers['set-cookie']);
    expect(rotated).not.toBe(session.cookie);
    expect(first.body.data.accessToken).toEqual(expect.any(String));

    // Move the rotation outside the grace window for concurrent tabs, then replay the old token.
    await ctx.prisma.unscoped.refreshToken.updateMany({
      where: { rotated: true },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', session.cookie).expect(401);
    // The whole family is now revoked, including the legitimately rotated token.
    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', rotated).expect(401);
  });

  it('signs out by revoking the refresh token', async () => {
    const session = await login(ctx, 'manager@test.example');
    await ctx.http().post('/api/v1/auth/logout').set('Cookie', session.cookie).expect(204);
    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', session.cookie).expect(401);
  });

  it('enforces roles on the server, whatever the interface shows', async () => {
    const staff = as(ctx, await login(ctx, 'staff@test.example'));
    const manager = as(ctx, await login(ctx, 'manager@test.example'));

    await staff.post('/categories', { name: 'Apparel' }).expect(403);
    await staff.get('/users').expect(403);
    await staff.get('/reports/customers/download?format=csv').expect(403);
    await manager.patch('/settings', { storeName: 'Nope' }).expect(403);
    await manager.get('/users').expect(403);
    await manager.post('/categories', { name: 'Apparel' }).expect(201);
    await staff.get('/categories').expect(200);
  });

  it('a disabled account loses access at once, even with a valid access token', async () => {
    const staffSession = await login(ctx, 'staff@test.example');
    await ctx.prisma.unscoped.user.update({ where: { email: 'staff@test.example' }, data: { status: 'DISABLED' } });
    await as(ctx, staffSession).get('/products').expect(401);
  });

  it('changes a password, checks the current one, and signs out other devices', async () => {
    const laptop = await login(ctx, 'staff@test.example');
    const phone = await login(ctx, 'staff@test.example');

    const wrong = await as(ctx, laptop).post('/auth/change-password', { currentPassword: 'wrong', newPassword: 'A-brand-new-password' }).expect(400);
    expect(wrong.body.error.details).toEqual([expect.objectContaining({ field: 'currentPassword' })]);

    await ctx.http()
      .post('/api/v1/auth/change-password')
      .set({ Authorization: `Bearer ${laptop.token}`, Cookie: laptop.cookie })
      .send({ currentPassword: PASSWORD, newPassword: 'A-brand-new-password' })
      .expect(204);

    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', phone.cookie).expect(401);
    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', laptop.cookie).expect(200);
    await login(ctx, 'staff@test.example', 'A-brand-new-password');
  });

  it('keeps at least one active admin and unique emails', async () => {
    const admin = as(ctx, await login(ctx, 'admin@test.example'));
    const me = await admin.get('/auth/me').expect(200);

    await admin.patch(`/users/${me.body.data.id}`, { role: 'STAFF' }).expect(409);

    const duplicate = await admin.post('/users', { name: 'Copy', email: 'manager@test.example', role: 'STAFF', password: PASSWORD }).expect(409);
    expect(duplicate.body.error.details).toEqual([expect.objectContaining({ field: 'email' })]);

    const created = await admin.post('/users', { name: 'New Admin', email: 'second@test.example', role: 'ADMIN', password: PASSWORD }).expect(201);
    expect(created.body.data).not.toHaveProperty('passwordHash');
    // With a second admin in place, the first may now be changed by that admin.
    const second = as(ctx, await login(ctx, 'second@test.example'));
    await second.patch(`/users/${me.body.data.id}`, { role: 'MANAGER' }).expect(200);
  });

  it('rejects unknown fields and reports invalid ones per field', async () => {
    const admin = as(ctx, await login(ctx, 'admin@test.example'));
    const res = await admin.post('/users', { name: '', email: 'not-an-email', role: 'OWNER', password: 'short', isAdmin: true }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['isAdmin']));
    expect(res.body.error.requestId).toEqual(expect.any(String));
  });
});
