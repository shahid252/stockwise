import { VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { requestContext } from './common/request-context';
import { webProxyClientIp } from './common/web-proxy';
import { allowedOrigins, ENV, type Env } from './config/env';

/**
 * HTTP-level configuration shared by the real server (main.ts) and the integration tests, so
 * tests exercise the same middleware, prefix and security headers as production.
 */
export function setupApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);

  // Read the real client IP (rate limiting, logs) behind the hosting platform's proxy.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');
  app.use(webProxyClientIp(env.WEB_PROXY_SECRET));

  // Swagger UI needs inline scripts and styles, so the content security policy is relaxed
  // only when the docs are switched on.
  app.use(helmet({ contentSecurityPolicy: env.SWAGGER_ENABLED ? false : undefined }));
  app.use(cookieParser());
  app.use(requestContext);
  // Responses contain business data: no browser or proxy may cache them.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // Large enough for a 200 KB store logo sent as base64, and nothing more.
  app.useBodyParser('json', { limit: '400kb' });

  app.enableCors({
    origin: allowedOrigins(env), // explicit allow-list; never `*` with credentials
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id', 'X-Timezone'],
    exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'Retry-After'],
    maxAge: 600,
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableShutdownHooks();

  if (env.SWAGGER_ENABLED) {
    const config = new DocumentBuilder()
      .setTitle('Stockwise API')
      .setDescription(
        [
          'Inventory management: products, stock ledger, orders, purchase orders, analytics and reports.',
          '',
          'Success responses are wrapped as `{ data }` (lists as `{ data, meta }`); errors as',
          '`{ error: { code, message, details?, requestId } }`.',
          '',
          'Authenticate with `POST /api/v1/auth/login`, then send the access token as a Bearer token.',
          'Send the viewer’s IANA time zone in the `X-Timezone` header; "today", date ranges',
          '(`from` / `to`, inclusive, `YYYY-MM-DD`) and per-day figures are computed in that zone.',
        ].join('\n'),
      )
      .setVersion('1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config), {
      customSiteTitle: 'Stockwise API',
    });
  }
}
