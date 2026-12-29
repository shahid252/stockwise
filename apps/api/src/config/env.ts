import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

/** Injection token for the validated environment. */
export const ENV = Symbol('ENV');

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value; // left as-is so validation reports it
};

/**
 * Everything the API reads from the environment, validated once at start-up. A missing or
 * malformed value stops the process with the variable's name — never its value.
 */
export class Env {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  @Matches(/^postgres(ql)?:\/\/.+/, {
    message: 'DATABASE_URL must be a postgresql:// connection string',
  })
  DATABASE_URL: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  DATABASE_POOL_MAX: number = 10;

  /** Signs access tokens. At least 32 characters of random data. */
  @IsString()
  @MinLength(32, { message: 'JWT_ACCESS_SECRET must be at least 32 characters' })
  JWT_ACCESS_SECRET: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  JWT_ACCESS_TTL_SECONDS: number = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS: number = 7;

  /** Send the refresh cookie over HTTPS only. Defaults to true in production. */
  @Transform(toBoolean)
  @IsBoolean()
  COOKIE_SECURE: boolean;

  /** Comma-separated origins allowed to call the API directly. Empty when the web app proxies. */
  @IsString()
  CORS_ALLOWED_ORIGINS: string = '';

  @Transform(toBoolean)
  @IsBoolean()
  SWAGGER_ENABLED: boolean = true;

  /** SMTP connection for password-reset emails, e.g. smtp://user:pass@smtp.example.com:587. Empty = no email is sent. */
  @IsString()
  SMTP_URL: string = '';

  /** The From address on emails. */
  @IsString()
  MAIL_FROM: string = 'Stockwise <no-reply@stockwise.local>';

  /** Where the web app lives, used to build the link in reset emails. */
  @IsString()
  PUBLIC_APP_URL: string = 'http://localhost:5173';

  /** How long a password-reset link works. */
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(1440)
  RESET_TOKEN_TTL_MINUTES: number = 60;

  /** Let anyone open their own shop (a separate workspace, with them as its admin) from the sign-in page. On by default; set `false` to close sign-up. */
  @Transform(toBoolean)
  @IsBoolean()
  ALLOW_SIGNUP: boolean = true;

  @Transform(toBoolean)
  @IsBoolean()
  RATE_LIMIT_ENABLED: boolean = true;

  /** Reverse proxies in front of the API, so client IPs are read correctly. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY_HOPS: number = 1;

  /**
   * Shared with the web app's server (apps/web/server.mjs) when it forwards /api to this API.
   * A request carrying it may name the real client IP, so rate limits apply per visitor
   * instead of to the web server's single address. Empty = no proxy is trusted this way.
   */
  @IsString()
  @Matches(/^(|.{32,})$/, { message: 'WEB_PROXY_SECRET must be empty or at least 32 characters' })
  WEB_PROXY_SECRET: string = '';

  @IsIn(['error', 'warn', 'log', 'debug', 'verbose', 'silent'])
  LOG_LEVEL: 'error' | 'warn' | 'log' | 'debug' | 'verbose' | 'silent' = 'log';
}

export class EnvValidationError extends Error {
  constructor(problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

const KEYS = Object.keys(new Env()).concat(['DATABASE_URL', 'JWT_ACCESS_SECRET', 'COOKIE_SECURE']);

/** Read and validate the environment. `source` is injectable for tests. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // A local .env is a development convenience; real deployments set variables directly, and
  // tests configure the process themselves. Existing variables always win over the file.
  if (source === process.env && source.NODE_ENV !== 'test' && existsSync('.env')) {
    process.loadEnvFile('.env');
  }

  const picked: Record<string, string> = {};
  for (const key of new Set(KEYS)) {
    const value = source[key];
    if (value !== undefined && value !== '') picked[key] = value;
  }
  if (picked.COOKIE_SECURE === undefined) {
    picked.COOKIE_SECURE = String((picked.NODE_ENV ?? 'development') === 'production');
  }

  const env = plainToInstance(Env, picked, { exposeDefaultValues: true });
  const errors = validateSync(env, { whitelist: true, forbidUnknownValues: true });
  if (errors.length > 0) {
    throw new EnvValidationError(
      errors.map((error) =>
        Object.values(error.constraints ?? { invalid: `${error.property} is invalid` }).join('; '),
      ),
    );
  }
  return env;
}

export function allowedOrigins(env: Env): string[] {
  return env.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
