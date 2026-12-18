import { useState } from 'react';
import { cn } from 'cn';
import {
  BellIcon,
  CheckCheckIcon,
  ClipboardCheckIcon,
  PackageMinusIcon,
  PackageXIcon,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/api';
import { errorMessage } from '@/lib/api-client';
import { formatTimeAgo } from '@/lib/format';
import type { Notification, NotificationType } from '@/types/api';

const TYPE_ICON: Record<NotificationType, { icon: LucideIcon; className: string }> = {
  LOW_STOCK: { icon: PackageMinusIcon, className: 'bg-warning-soft text-warning' },
  OUT_OF_STOCK: { icon: PackageXIcon, className: 'bg-danger-soft text-danger' },
  ADJUSTMENT_REVIEW: { icon: ClipboardCheckIcon, className: 'bg-info-soft text-info' },
};

function NotificationRow({
  notification,
  onOpen,
}: {
  notification: Notification;
  onOpen: (notification: Notification) => void;
}) {
  const { icon: Icon, className } = TYPE_ICON[notification.type];
  const unread = notification.readAt === null;

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notification)}
        className="flex w-full gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
      >
        <span
          className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg', className)}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className={cn('text-sm', unread ? 'font-medium text-foreground' : 'text-foreground/80')}>
              {notification.title}
            </span>
            {unread && (
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
                <span className="sr-only">Unread</span>
              </span>
            )}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-[0.8125rem] text-muted-foreground">
            {notification.message}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {formatTimeAgo(notification.createdAt)}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Bell with unread count; opens the latest notifications with links to what they are about. */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const unread = useUnreadCount();
  const list = useNotifications(open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const count = unread.data?.count ?? 0;

  const handleOpen = (notification: Notification) => {
    if (notification.readAt === null) markRead.mutate(notification.id);
    setOpen(false);
    if (notification.link) void navigate(notification.link);
  };

  const handleMarkAll = () => {
    markAllRead.mutate(undefined, {
      onError: (error) => toast.error(errorMessage(error, 'Notifications could not be updated.')),
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground hover:text-foreground"
          aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
        >
          <BellIcon className="size-[1.125rem]" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-signal px-1 text-[0.625rem] leading-none font-semibold text-signal-foreground ring-2 ring-background"
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="text-base font-medium">Notifications</h2>
          {count > 0 && (
            <Button
              variant="ghost"
              size="xs"
              className="text-primary"
              loading={markAllRead.isPending}
              onClick={handleMarkAll}
            >
              <CheckCheckIcon />
              Mark all as read
            </Button>
          )}
        </div>

        <div className="max-h-[min(26rem,60vh)] overflow-y-auto scrollbar-thin">
          {list.isLoading ? (
            <ul className="divide-y" aria-hidden="true">
              {Array.from({ length: 3 }, (_, index) => (
                <li key={index} className="flex gap-3 px-4 py-3">
                  <Skeleton className="size-8 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </li>
              ))}
            </ul>
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} className="py-10" />
          ) : list.data?.data.length ? (
            <ul className="divide-y">
              {list.data.data.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onOpen={handleOpen}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={BellIcon}
              title="You are all caught up"
              description="Low-stock alerts and adjustments waiting for review will appear here."
              className="py-10"
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
