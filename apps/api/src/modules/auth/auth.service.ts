import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppError, ErrorCode } from '../../common/errors';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import type { User } from '../../generated/prisma/client';
import { toUserView, type UserView } from '../users/user.dto';
import type { ChangePasswordDto, ResetPasswordDto, SessionView, SignupDto } from './auth.dto';
import { MailService } from '../mail/mail.service';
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
const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
    private readonly mail: MailService,
  ) {}

  async login(email: string, password: string): Promise<IssuedSession> {
    const invalid = new AppError(
      HttpStatus.UNAUTHORIZED,
      ErrorCode.INVALID_CREDENTIALS,
      'That email and password do not match.',
    );

    const user = await this.prisma.unscoped.user.findUnique({ where: { email } });
    if (!user) {
      await verifyAgainstDecoy(password);
      throw invalid;
    }
    // Same answer for a wrong password and a disabled account: no account enumeration.
    if (!(await verifyPassword(user.passwordHash, password)) || user.status !== 'ACTIVE')
      throw invalid;

    const signedIn = await this.prisma.unscoped.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.issue(signedIn, randomUUID());
  }

  /** Open a new shop with its owner (an admin) and sign them in. Only when ALLOW_SIGNUP is on. */
  async signup(dto: SignupDto): Promise<IssuedSession> {
    if (!this.env.ALLOW_SIGNUP) {
      throw new AppError(
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'Sign-up is turned off. Ask a workspace admin for an account.',
      );
    }
    if (await this.prisma.unscoped.user.findUnique({ where: { email: dto.email } })) {
      throw AppError.field('email', 'An account with this email already exists. Sign in instead.');
    }
    // A sign-up opens a new shop of its own and its owner is that shop's admin. Nobody joins
    // someone else's shop this way: other people are added by the shop's admin in Settings › Team.
    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.unscopedTransaction(async (tx) => {
      const workspace = await tx.workspace.create({ data: {} });
      await tx.storeSettings.create({
        data: { workspaceId: workspace.id, storeName: dto.companyName || 'My shop' },
      });
      return tx.user.create({
        data: {
          workspaceId: workspace.id,
          name: dto.name,
          email: dto.email,
          companyName: dto.companyName || null,
          phone: dto.phone || null,
          country: dto.country || null,
          shopCategories: [...new Set(dto.shopCategories ?? [])],
          // A new sign-up is welcomed with the setup guide; everyone else starts with it closed.
          setupGuide: { panel: 'welcome', manual: [], activeStep: null },
          role: 'ADMIN',
          passwordHash,
        },
      });
    });
    return this.issue(user, randomUUID());
  }

  /** Whether the sign-in page should offer sign-up. */
  signupEnabled(): boolean {
    return this.env.ALLOW_SIGNUP;
  }

  /**
   * Start a password reset. Always completes the same way whether or not the email has an account, so
   * the form cannot be used to find out who is registered. The email is sent in the background for the
   * same reason: an existing account must not answer more slowly.
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.unscoped.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return;

    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.env.RESET_TOKEN_TTL_MINUTES * 60_000);
    await this.prisma.unscopedTransaction(async (tx) => {
      // Only the newest link works.
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(rawToken), expiresAt },
      });
    });

    const link = `${this.env.PUBLIC_APP_URL.replace(/\/+$/, '')}/reset-password?token=${rawToken}`;
    const minutes = this.env.RESET_TOKEN_TTL_MINUTES;
    void this.mail
      .send({
        to: user.email,
        subject: 'Reset your Stockwise password',
        text:
          `Hi ${user.name},\n\nUse this link to choose a new Stockwise password. ` +
          `It works once and expires in ${minutes} minutes:\n\n${link}\n\n` +
          'If you did not ask for this, you can ignore this email; your password has not changed.',
        html:
          `<p>Hi ${escapeHtml(user.name)},</p><p>Use the button below to choose a new Stockwise password. ` +
          `It works once and expires in ${minutes} minutes.</p>` +
          `<p><a href="${link}" style="background:#0f7a56;color:#fff;padding:12px 20px;border-radius:8px;` +
          'text-decoration:none;display:inline-block">Choose a new password</a></p>' +
          `<p style="color:#5b6f66;font-size:13px">If you did not ask for this, ignore this email; your password has not changed.</p>`,
      })
      .catch((error: unknown) => this.logger.error(`Could not send reset email: ${String(error)}`));
  }

  /** Finish a password reset: set the new password, use up the link, sign out every device. */
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const invalid = AppError.field(
      'token',
      'This reset link is invalid or has expired. Ask for a new one.',
    );
    const token = await this.prisma.unscoped.passwordResetToken.findUnique({
      where: { tokenHash: sha256(dto.token) },
      include: { user: true },
    });
    if (!token || token.usedAt || token.expiresAt <= new Date() || token.user.status !== 'ACTIVE')
      throw invalid;

    const passwordHash = await hashPassword(dto.newPassword);
    const used = await this.prisma.unscopedTransaction(async (tx) => {
      // The conditional update makes the link single-use even if two requests race.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) return false;
      await tx.user.update({ where: { id: token.userId }, data: { passwordHash } });
      await tx.refreshToken.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return true;
    });
    if (!used) throw invalid;
  }

  /** Exchange a refresh token for a new session, rotating the token. */
  async refresh(rawToken: string | undefined): Promise<IssuedSession> {
    const expired = AppError.unauthenticated('Your session has expired. Sign in again.');
    if (!rawToken) throw expired;

    const token = await this.prisma.unscoped.refreshToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: { user: true },
    });
    if (!token || token.expiresAt <= new Date() || token.user.status !== 'ACTIVE') throw expired;

    if (token.revokedAt) {
      const recentRotation =
        token.rotated && Date.now() - token.revokedAt.getTime() <= REUSE_GRACE_MS;
      if (!recentRotation) {
        // A rotated or signed-out token came back: assume it was stolen and end every session
        // that descends from the same sign-in.
        await this.prisma.unscoped.refreshToken.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        this.logger.warn(
          `Refresh token reuse detected for user ${token.userId}; session family revoked`,
        );
        throw expired;
      }
    } else {
      await this.prisma.unscoped.refreshToken.update({
        where: { id: token.id },
        data: { revokedAt: new Date(), rotated: true },
      });
    }
    return this.issue(token.user, token.familyId);
  }

  /** End the session behind this refresh token. Unknown tokens are ignored. */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.unscoped.refreshToken.updateMany({
      where: { tokenHash: sha256(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<UserView> {
    const user = await this.prisma.unscoped.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.unauthenticated();
    return toUserView(user);
  }

  async updateProfile(userId: string, name: string): Promise<UserView> {
    return toUserView(
      await this.prisma.unscoped.user.update({ where: { id: userId }, data: { name } }),
    );
  }

  /** Change the caller's own password and sign out every other device. */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    currentRawToken: string | undefined,
  ): Promise<void> {
    const user = await this.prisma.unscoped.user.findUnique({ where: { id: userId } });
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
      ? await this.prisma.unscoped.refreshToken.findUnique({
          where: { tokenHash: sha256(currentRawToken) },
        })
      : null;

    await this.prisma.unscopedTransaction(async (tx) => {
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
    await this.prisma.unscoped.refreshToken.updateMany({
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
        {
          secret: this.env.JWT_ACCESS_SECRET,
          algorithm: 'HS256',
          expiresIn: this.env.JWT_ACCESS_TTL_SECONDS,
        },
      ),
      this.prisma.unscoped.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(refreshToken),
          familyId,
          expiresAt: refreshExpiresAt,
        },
      }),
    ]);

    return {
      session: { accessToken, expiresIn: this.env.JWT_ACCESS_TTL_SECONDS, user: toUserView(user) },
      refreshToken,
      refreshExpiresAt,
    };
  }
}
