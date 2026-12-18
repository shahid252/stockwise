import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppError, ErrorCode } from '../../common/errors';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import type { User } from '../../generated/prisma/client';
import { toUserView, type UserView } from '../users/user.dto';
import type { ChangePasswordDto, SessionView } from './auth.dto';
import { hashPassword, verifyAgainstDecoy, verifyPassword } from './password';

/**
 * Two requests that present the same refresh token within this window are treated as a race
 * (two tabs restoring the session at once), not as theft.
 */
const REUSE_GRACE_MS = 10_000;

export interface IssuedSession {
  session: SessionView;
  /** The raw refresh token, to be set as the HttpOnly cookie. Never stored or logged. */
  refreshToken: string;
  refreshExpiresAt: Date;
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async login(email: string, password: string): Promise<IssuedSession> {
    const invalid = new AppError(
      HttpStatus.UNAUTHORIZED,
      ErrorCode.INVALID_CREDENTIALS,
      'That email and password do not match.',
    );

    const user = await this.prisma.client.user.findUnique({ where: { email } });
    if (!user) {
      await verifyAgainstDecoy(password);
      throw invalid;
    }
    // Same answer for a wrong password and a disabled account: no account enumeration.
    if (!(await verifyPassword(user.passwordHash, password)) || user.status !== 'ACTIVE') throw invalid;

    const signedIn = await this.prisma.client.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.issue(signedIn, randomUUID());
  }

  /** Exchange a refresh token for a new session, rotating the token. */
  async refresh(rawToken: string | undefined): Promise<IssuedSession> {
    const expired = AppError.unauthenticated('Your session has expired. Sign in again.');
    if (!rawToken) throw expired;

    const token = await this.prisma.client.refreshToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: { user: true },
    });
    if (!token || token.expiresAt <= new Date() || token.user.status !== 'ACTIVE') throw expired;

    if (token.revokedAt) {
      const recentRotation = token.rotated && Date.now() - token.revokedAt.getTime() <= REUSE_GRACE_MS;
      if (!recentRotation) {
        // A rotated or signed-out token came back: assume it was stolen and end every session
        // that descends from the same sign-in.
        await this.prisma.client.refreshToken.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        this.logger.warn(`Refresh token reuse detected for user ${token.userId}; session family revoked`);
        throw expired;
      }
    } else {
      await this.prisma.client.refreshToken.update({
        where: { id: token.id },
        data: { revokedAt: new Date(), rotated: true },
      });
    }
    return this.issue(token.user, token.familyId);
  }

  /** End the session behind this refresh token. Unknown tokens are ignored. */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.client.refreshToken.updateMany({
      where: { tokenHash: sha256(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<UserView> {
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.unauthenticated();
    return toUserView(user);
  }

  async updateProfile(userId: string, name: string): Promise<UserView> {
    return toUserView(await this.prisma.client.user.update({ where: { id: userId }, data: { name } }));
  }

  /** Change the caller's own password and sign out every other device. */
  async changePassword(userId: string, dto: ChangePasswordDto, currentRawToken: string | undefined): Promise<void> {
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.unauthenticated();

    // A 400, not a 401: the caller is signed in; one field of the form is wrong.
    if (!(await verifyPassword(user.passwordHash, dto.currentPassword))) {
      throw AppError.field('currentPassword', 'That is not your current password.');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw AppError.field('newPassword', 'Choose a password you are not using now.');
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const keep = currentRawToken
      ? await this.prisma.client.refreshToken.findUnique({ where: { tokenHash: sha256(currentRawToken) } })
      : null;

    await this.prisma.transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(keep?.userId === userId ? { familyId: { not: keep.familyId } } : {}),
        },
        data: { revokedAt: new Date() },
      });
    });
  }

  /** Revoke every session of a user (password reset by an admin, account disabled). */
  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issue(user: User, familyId: string): Promise<IssuedSession> {
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);

    const [accessToken] = await Promise.all([
      this.jwt.signAsync(
        { sub: user.id },
        { secret: this.env.JWT_ACCESS_SECRET, algorithm: 'HS256', expiresIn: this.env.JWT_ACCESS_TTL_SECONDS },
      ),
      this.prisma.client.refreshToken.create({
        data: { userId: user.id, tokenHash: sha256(refreshToken), familyId, expiresAt: refreshExpiresAt },
      }),
    ]);

    return {
      session: { accessToken, expiresIn: this.env.JWT_ACCESS_TTL_SECONDS, user: toUserView(user) },
      refreshToken,
      refreshExpiresAt,
    };
  }
}
