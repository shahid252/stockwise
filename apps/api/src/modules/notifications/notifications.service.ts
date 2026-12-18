import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors';
import { type ListQueryDto, Page, pageArgs } from '../../common/pagination';
import { type Db, PrismaService } from '../../database/prisma.service';
import type { Notification, NotificationType, UserRole } from '../../generated/prisma/client';

export class NotificationView {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  /** In-app path to open, e.g. `/inventory/<id>`. */
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}

const toView = (n: Notification): NotificationView => ({
  id: n.id,
  type: n.type,
  title: n.title,
  message: n.message,
  link: n.link,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

export interface NewNotification {
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Send one notification to every active member (optionally only some roles), skipping
   * `exceptUserId` — nobody needs an alert about their own action.
   */
  async broadcast(
    db: Db,
    notification: NewNotification,
    options: { roles?: UserRole[]; exceptUserId?: string | null } = {},
  ): Promise<void> {
    const recipients = await db.user.findMany({
      where: {
        status: 'ACTIVE',
        ...(options.roles ? { role: { in: options.roles } } : {}),
        ...(options.exceptUserId ? { id: { not: options.exceptUserId } } : {}),
      },
      select: { id: true },
    });
    if (recipients.length === 0) return;
    await db.notification.createMany({
      data: recipients.map((user) => ({ userId: user.id, ...notification })),
    });
  }

  async list(userId: string, query: ListQueryDto): Promise<Page<NotificationView>> {
    const where = { userId };
    const [rows, total] = await Promise.all([
      this.prisma.client.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      }),
      this.prisma.client.notification.count({ where }),
    ]);
    return new Page(rows.map(toView), total, query);
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    return { count: await this.prisma.client.notification.count({ where: { userId, readAt: null } }) };
  }

  async markRead(userId: string, id: string): Promise<NotificationView> {
    // Scoped by user: nobody can read or mark someone else's notification.
    const existing = await this.prisma.client.notification.findFirst({ where: { id, userId } });
    if (!existing) throw AppError.notFound('This notification');
    if (existing.readAt) return toView(existing);
    return toView(
      await this.prisma.client.notification.update({ where: { id }, data: { readAt: new Date() } }),
    );
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.client.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }
}
