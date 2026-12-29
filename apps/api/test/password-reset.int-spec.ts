import { MailService, type MailMessage } from '../src/modules/mail/mail.service';
import { createApp, createUser, login, PASSWORD, resetDatabase, type TestContext } from './helpers';

const NEW_PASSWORD = 'A-Brand-New-Password-2';

describe('Forgot and reset password', () => {
  let ctx: TestContext;
  let outbox: MailMessage[];

  const tokenFrom = (message: MailMessage): string => {
    const match = /reset-password\?token=([\w-]+)/.exec(message.text);
    if (!match?.[1]) throw new Error('No reset link in the email');
    return match[1];
  };
  const forgot = (email: string) => ctx.http().post('/api/v1/auth/forgot-password').send({ email });
  const reset = (token: string, newPassword = NEW_PASSWORD) =>
    ctx.http().post('/api/v1/auth/reset-password').send({ token, newPassword });
  // The email is sent in the background, so give it a moment.
  const mailArrived = async (count: number) => {
    for (let i = 0; i < 50 && outbox.length < count; i++)
      await new Promise((r) => setTimeout(r, 20));
  };

  beforeAll(async () => {
    outbox = [];
    const mail = { send: (m: MailMessage) => Promise.resolve(void outbox.push(m)) };
    ctx = await createApp([{ provide: MailService, useValue: mail }]);
  });

  beforeEach(async () => {
    outbox.length = 0;
    await resetDatabase(ctx.prisma);
    await createUser(ctx.prisma, 'STAFF', 'staff@test.example');
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('emails a one-time link to a real account', async () => {
    await forgot('Staff@test.example ').expect(204);
    await mailArrived(1);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: 'staff@test.example',
      subject: expect.stringMatching(/reset/i),
    });
    expect(tokenFrom(outbox[0]!).length).toBeGreaterThan(20);
    // Only a hash is stored, never the token itself.
    const stored = await ctx.prisma.unscoped.passwordResetToken.findFirstOrThrow();
    expect(stored.tokenHash).toHaveLength(64);
    expect(stored.tokenHash).not.toContain(tokenFrom(outbox[0]!));
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const known = await forgot('staff@test.example').expect(204);
    const unknown = await forgot('ghost@test.example').expect(204);
    expect(unknown.body).toEqual(known.body);
    await mailArrived(2);
    expect(outbox).toHaveLength(1);
  });

  it('sends nothing to a deactivated account', async () => {
    await ctx.prisma.unscoped.user.update({
      where: { email: 'staff@test.example' },
      data: { status: 'DISABLED' },
    });
    await forgot('staff@test.example').expect(204);
    await new Promise((r) => setTimeout(r, 150));
    expect(outbox).toHaveLength(0);
  });

  it('sets the new password, retires the old one, and signs out every device', async () => {
    const session = await login(ctx, 'staff@test.example');
    await forgot('staff@test.example').expect(204);
    await mailArrived(1);
    await reset(tokenFrom(outbox[0]!)).expect(204);

    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.example', password: NEW_PASSWORD })
      .expect(200);
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.example', password: PASSWORD })
      .expect(401);
    await ctx.http().post('/api/v1/auth/refresh').set('Cookie', session.cookie).expect(401);
  });

  it('works only once', async () => {
    await forgot('staff@test.example').expect(204);
    await mailArrived(1);
    const token = tokenFrom(outbox[0]!);
    await reset(token).expect(204);
    const again = await reset(token, 'Yet-Another-Password-3').expect(400);
    expect(again.body.error.details).toEqual([expect.objectContaining({ field: 'token' })]);
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.example', password: NEW_PASSWORD })
      .expect(200);
  });

  it('only honours the newest link', async () => {
    await forgot('staff@test.example').expect(204);
    await mailArrived(1);
    await forgot('staff@test.example').expect(204);
    await mailArrived(2);
    await reset(tokenFrom(outbox[0]!)).expect(400);
    await reset(tokenFrom(outbox[1]!)).expect(204);
  });

  it('refuses an expired link', async () => {
    await forgot('staff@test.example').expect(204);
    await mailArrived(1);
    await ctx.prisma.unscoped.passwordResetToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await reset(tokenFrom(outbox[0]!)).expect(400);
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.example', password: PASSWORD })
      .expect(200);
  });

  it('refuses a made-up token and a too-short new password', async () => {
    await reset('x'.repeat(43)).expect(400);
    await forgot('staff@test.example').expect(204);
    await mailArrived(1);
    await reset(tokenFrom(outbox[0]!), 'short').expect(400);
    // The failed attempt did not use up the link.
    await reset(tokenFrom(outbox[0]!)).expect(204);
  });
});
