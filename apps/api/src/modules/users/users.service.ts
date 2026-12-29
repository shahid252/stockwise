import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors';
import { Page, pageArgs } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import { AuthService } from '../auth/auth.service';
import { hashPassword } from '../auth/password';
import {
  type CreateUserDto,
  toUserView,
  type UpdateUserDto,
  type UserListQueryDto,
  type UserView,
} from './user.dto';
import { workspaceContext } from '../../common/workspace-context';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async list(query: UserListQueryDto): Promise<Page<UserView>> {
    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [users, total] = await Promise.all([
      this.prisma.client.user.findMany({
        where,
        orderBy: [
          // Members who never signed in sort last either way.
          query.sort === 'lastLoginAt'
            ? { lastLoginAt: { sort: query.order, nulls: 'last' } }
            : { [query.sort]: query.order },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.client.user.count({ where }),
    ]);
    return new Page(users.map(toUserView), total, query);
  }

  async create(dto: CreateUserDto, actor?: AuthUser): Promise<UserView> {
    await this.assertEmailFree(dto.email);
    const user = await this.prisma.client.user.create({
      data: {
        workspaceId: workspaceContext.require(),
        name: dto.name,
        email: dto.email,
        role: dto.role,
        createdById: actor?.id,
        passwordHash: await hashPassword(dto.password),
      },
    });
    return toUserView(user);
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser): Promise<UserView> {
    const target = await this.prisma.client.user.findUnique({ where: { id } });
    if (!target) throw AppError.notFound('This team member');

    const roleChanges = dto.role !== undefined && dto.role !== target.role;
    const statusChanges = dto.status !== undefined && dto.status !== target.status;

    if (actor.id === id && (roleChanges || statusChanges)) {
      throw AppError.conflict('You cannot change your own role or deactivate your own account.');
    }
    if (dto.email !== undefined && dto.email !== target.email) await this.assertEmailFree(dto.email);

    const losesAdmin =
      target.role === 'ADMIN' &&
      target.status === 'ACTIVE' &&
      ((roleChanges && dto.role !== 'ADMIN') || (statusChanges && dto.status === 'DISABLED'));

    const updated = await this.prisma.transaction(async (tx) => {
      if (losesAdmin) {
        const otherAdmins = await tx.user.count({
          where: { role: 'ADMIN', status: 'ACTIVE', id: { not: id } },
        });
        if (otherAdmins === 0) {
          throw AppError.conflict('The workspace needs at least one active admin.');
        }
      }
      return tx.user.update({
        where: { id },
        data: { name: dto.name, email: dto.email, role: dto.role, status: dto.status },
      });
    });

    // A deactivated member is signed out everywhere at once.
    if (statusChanges && dto.status === 'DISABLED') await this.auth.revokeAllSessions(id);
    return toUserView(updated);
  }

  async resetPassword(id: string, password: string, actor: AuthUser): Promise<void> {
    if (actor.id === id) {
      throw AppError.conflict('Change your own password from Settings › Account.');
    }
    const target = await this.prisma.client.user.findUnique({ where: { id }, select: { id: true } });
    if (!target) throw AppError.notFound('This team member');

    await this.prisma.client.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(password) },
    });
    await this.auth.revokeAllSessions(id);
  }

  private async assertEmailFree(email: string): Promise<void> {
    const existing = await this.prisma.unscoped.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      const message = 'A team member with this email already exists.';
      throw AppError.conflict(message, [{ field: 'email', message }]);
    }
  }
}
