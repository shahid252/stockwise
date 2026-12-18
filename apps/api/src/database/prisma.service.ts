import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type Env } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';

/** A Prisma client bound to an open interactive transaction. */
export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** Either the shared client or a transaction: what a read helper needs. */
export type Db = PrismaClient | Tx;

const TX_OPTIONS = { maxWait: 5_000, timeout: 15_000 } as const;

/** The database client, on the node-postgres driver with a small connection pool. */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly client: PrismaClient;

  constructor(@Inject(ENV) env: Env) {
    this.client = new PrismaClient({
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
  }

  /**
   * Run `fn` in one database transaction: everything in it commits together or not at all.
   * Every operation that touches more than one record goes through here.
   */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.client.$transaction(fn, TX_OPTIONS);
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
