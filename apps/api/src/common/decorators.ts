import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../generated/prisma/client';
import { AppError } from './errors';
import type { AuthUser } from './request-context';
import { resolveTimeZone } from './time';

export const IS_PUBLIC = 'isPublic';
/** Marks a route that needs no access token (sign-in, refresh, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Restricts a route to the given roles. Without it, any signed-in user may call the route. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

/** Managers and admins: catalog, purchasing, reviews, exports. */
export const MANAGERS: UserRole[] = ['ADMIN', 'MANAGER'];

/** The signed-in user. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const user = context.switchToHttp().getRequest<Request>().user;
  if (!user) throw AppError.unauthenticated();
  return user;
});

/**
 * The viewer's IANA time zone from the `X-Timezone` header (UTC when absent or unknown).
 * "Today", date ranges and per-day buckets are computed in this zone.
 */
export const TimeZone = createParamDecorator((_data: unknown, context: ExecutionContext): string =>
  resolveTimeZone(context.switchToHttp().getRequest<Request>().header('x-timezone')),
);
