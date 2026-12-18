import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env files by itself.
if (existsSync('.env')) process.loadEnvFile('.env');

/**
 * Configuration for the Prisma CLI (generate, migrate, seed). The running API builds its own
 * client in `src/database/prisma.service.ts` from the same DATABASE_URL.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `prisma generate` needs no database, so a placeholder keeps it working without a .env.
    url: process.env.DATABASE_URL ?? 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  },
});
