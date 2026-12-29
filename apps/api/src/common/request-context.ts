import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../generated/prisma/client';

/** The signed-in user, as attached to the request by the auth guard. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** The shop this user belongs to. */
  workspaceId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- the documented way to extend Express's Request
  namespace Express {
    interface Request {
      requestId: string;
      user?: AuthUser;
    }
  }
}

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;
const logger = new Logger('HTTP');

/**
 * Gives every request an id (echoed as `X-Request-Id` and included in error bodies) and writes
 * one access-log line when it finishes. Query strings are not logged: search terms can be
 * personal data.
 */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  req.requestId = incoming && REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const line = `${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(0)}ms user=${req.user?.id ?? '-'} id=${req.requestId}`;
    if (res.statusCode >= 500) logger.error(line);
    else if (res.statusCode >= 400) logger.warn(line);
    else logger.log(line);
  });
  next();
}
