import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import type { UserRole } from '../src/generated/prisma/client';
import { hashPassword } from '../src/modules/auth/password';
import { setupApp } from '../src/setup-app';

export const PASSWORD = 'Integration-Test-Password-1';
export const TZ = { 'X-Timezone': 'UTC' };

export interface TestContext {
  app: NestExpressApplication;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
}

export async function createApp(
  overrides: Array<{ provide: unknown; useValue: unknown }> = [],
): Promise<TestContext> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  for (const { provide, useValue } of overrides)
    builder.overrideProvider(provide as never).useValue(useValue);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  setupApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  return { app, prisma, http: () => request(app.getHttpServer()) };
}

/** Empty every table. The test database is throwaway; this never runs anywhere else. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.unscoped.$executeRaw`
    TRUNCATE TABLE workspaces, notifications, stock_movements, stock_adjustments, purchase_order_items,
      purchase_orders, sales_order_items, sales_orders, customers, products, suppliers,
      categories, refresh_tokens, users, store_settings CASCADE`;
}

let passwordHash: string | undefined;

/**
 * Add a user. Without `workspaceId` the user joins the test's default shop (made on first use),
 * so tests that need several people in one shop stay simple. Pass a workspace to put someone in another shop.
 */
export async function createUser(
  prisma: PrismaService,
  role: UserRole,
  email: string,
  name = role.toLowerCase(),
  workspaceId?: string,
) {
  passwordHash ??= await hashPassword(PASSWORD);
  const shop = workspaceId ?? (await defaultWorkspace(prisma));
  return prisma.unscoped.user.create({
    data: { workspaceId: shop, email, name, role, passwordHash },
  });
}

/** The shop most tests work in: the oldest workspace, created if there is none yet. */
export async function defaultWorkspace(prisma: PrismaService): Promise<string> {
  const existing = await prisma.unscoped.workspace.findFirst({ orderBy: { createdAt: 'asc' } });
  return existing?.id ?? (await prisma.unscoped.workspace.create({ data: {} })).id;
}

/** A separate shop with its own admin, for isolation tests. */
export async function createShop(prisma: PrismaService, adminEmail: string): Promise<string> {
  const workspace = await prisma.unscoped.workspace.create({ data: {} });
  await createUser(prisma, 'ADMIN', adminEmail, 'admin', workspace.id);
  return workspace.id;
}

export interface Session {
  token: string;
  /** The `sw_refresh=…` cookie pair, ready for a Cookie header. */
  cookie: string;
}

export function refreshCookie(setCookie: string | string[] | undefined): string {
  const all = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const match = all.map((value) => /^(sw_refresh=[^;]*)/.exec(value)?.[1]).find(Boolean);
  if (!match) throw new Error('No refresh cookie in the response');
  return match;
}

export async function login(
  ctx: TestContext,
  email: string,
  password = PASSWORD,
): Promise<Session> {
  const res = await ctx
    .http()
    .post('/api/v1/auth/login')
    .set(TZ)
    .send({ email, password })
    .expect(200);
  return {
    token: res.body.data.accessToken as string,
    cookie: refreshCookie(res.headers['set-cookie']),
  };
}

/** Authenticated request helpers bound to one session. */
export function as(ctx: TestContext, session: Session) {
  const auth = { Authorization: `Bearer ${session.token}`, ...TZ };
  return {
    get: (path: string) => ctx.http().get(`/api/v1${path}`).set(auth),
    post: (path: string, body?: object) =>
      ctx
        .http()
        .post(`/api/v1${path}`)
        .set(auth)
        .send(body ?? {}),
    patch: (path: string, body: object) => ctx.http().patch(`/api/v1${path}`).set(auth).send(body),
    delete: (path: string) => ctx.http().delete(`/api/v1${path}`).set(auth),
  };
}
