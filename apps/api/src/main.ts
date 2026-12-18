import 'reflect-metadata';
import { Logger, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ENV, type Env, EnvValidationError } from './config/env';
import { setupApp } from './setup-app';

const LEVELS: LogLevel[] = ['error', 'warn', 'log', 'debug', 'verbose'];

/** Everything at or above the configured level; `silent` switches logging off. */
export function logLevels(level: Env['LOG_LEVEL']): LogLevel[] | false {
  return level === 'silent' ? false : LEVELS.slice(0, LEVELS.indexOf(level) + 1);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const env = app.get<Env>(ENV);
  app.useLogger(logLevels(env.LOG_LEVEL));
  setupApp(app);

  await app.listen(env.PORT, '0.0.0.0');
  new Logger('Bootstrap').log(`Stockwise API listening on :${env.PORT} (${env.NODE_ENV})`);
}

bootstrap().catch((error: unknown) => {
  // Configuration problems are printed plainly (names only, never values) and stop the process.
  console.error(error instanceof EnvValidationError ? error.message : error);
  process.exit(1);
});
