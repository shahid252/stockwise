import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type Env } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';
import { scopeToWorkspace } from './tenant';

/** A Prisma client bound to an open interactive transaction. */
export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** Either the shared client or a transaction: what a read helper needs. */
export type Db = PrismaClient | Tx;

const TX_OPTIONS = { maxWait: 5_000, timeout: 15_000 } as const;

/** The database client, on the node-postgres driver with a small connection pool. */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  /**
   * The client every feature uses. It only sees the signed-in user's shop: each query on
   * shop-owned tables is limited to the workspace of the request, and refused if there is none.
   */
  readonly client: PrismaClient;
  /**
   * Not limited to a shop. Only for code that runs before anyone is signed in (sign-in, sign-up,
   * password reset, the first-admin script) or that must look across shops on purpose.
   */
  readonly unscoped: PrismaClient;

  constructor(@Inject(ENV) env: Env) {
    this.unscoped = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        max: env.DATABASE_POOL_MAX,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        // Some hosts default the session to a local zone (Clouzark: Europe/Berlin). Day
        // boundaries are computed in code, but any SQL date function must still see UTC.
        options: '-c TimeZone=UTC',
      }),
      log: ['warn', 'error'],
    });
    // The extension changes behaviour, not types, so the scoped client is typed as a plain client.
    this.client = this.unscoped.$extends({
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }) {
            return query(scopeToWorkspace(model, operation, args as never) as never);
          },
        },
      },
    }) as unknown as PrismaClient;
  }

  /**
   * Run `fn` in one database transaction: everything in it commits together or not at all.
   * Every operation that touches more than one record goes through here.
   */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.client.$transaction(fn, TX_OPTIONS);
  }

  /** A transaction that is not limited to one shop (see `unscoped`). */
  unscopedTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.unscoped.$transaction(fn, TX_OPTIONS);
  }

  async onModuleInit(): Promise<void> {
    await this.unscoped.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.unscoped.$disconnect();
  }
}
