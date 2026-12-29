import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { IS_PUBLIC } from '../decorators';
import { AppError } from '../errors';

export interface AccessTokenPayload {
  sub: string;
}

/**
 * Requires a valid access token on every route that is not marked `@Public()`.
 *
 * The user is loaded on each request, not trusted from the token, so disabling an account or
 * changing a role takes effect immediately instead of when the token expires.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const [scheme, token] = (request.header('authorization') ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) throw AppError.unauthenticated();

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.env.JWT_ACCESS_SECRET,
        algorithms: ['HS256'],
      });
    } catch {
      throw AppError.unauthenticated('Your session has expired. Sign in again.');
    }

    // Looked up across shops on purpose: this is how we learn which shop the request belongs to.
    const user = await this.prisma.unscoped.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, role: true, status: true, workspaceId: true },
    });
    if (!user || user.status !== 'ACTIVE') throw AppError.unauthenticated();

    request.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      workspaceId: user.workspaceId,
    };
    return true;
  }
}
