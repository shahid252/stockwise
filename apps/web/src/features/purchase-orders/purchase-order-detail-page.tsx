import { useState } from 'react';
import {
  BanIcon,
  CircleCheckIcon,
  PackageCheckIcon,
  PackageIcon,
  PencilIcon,
  Trash2Icon,
  TruckIcon,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { DetailList, ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import {
  useDeletePurchaseOrder,
  usePurchaseOrder,
  usePurchaseOrderAction,
  type PurchaseOrderAction,
} from '@/features/purchase-orders/api';
import { ReceiveDialog } from '@/features/purchase-orders/receive-dialog';
import { isAwaitingDelivery, isOverdue } from '@/features/purchase-orders/status';
import { useMoney } from '@/features/settings/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import {
  daysUntil,
  EMPTY,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatNumber,
  pluralize,
} from '@/lib/format';
import { PURCHASE_ORDER_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { PurchaseOrder, PurchaseOrderItem } from '@/types/api';

const LINK = 'text-primary outline-none hover:underline focus-visible:underline';

/** What each one-step action reports when it succeeds. */
const ACTION_DONE: Record<PurchaseOrderAction, (code: string) => string> = {
  confirm: (code) => `${code} confirmed`,
  ship: (code) => `${code} marked as shipped`,
  cancel: (code) => `${code} cancelled`,
};

/** The expected date with how far away (or how late) it is while the order is still on its way. */
function expectedLabel(order: PurchaseOrder): string {
  if (!order.expectedAt) return EMPTY;
  const date = formatDateOnly(order.expectedAt);
  if (!isAwaitingDelivery(order.status)) return date;
  const days = daysUntil(order.expectedAt);
  if (days < 0) return `${date} · ${pluralize(-days, 'day')} overdue`;
  if (days === 0) return `${date} · due today`;
  return `${date} · in ${pluralize(days, 'day')}`;
}

function OrderItems({ order }: { order: PurchaseOrder }) {
  const money = useMoney();
  const received = order.status === 'RECEIVED';
  const orderedUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const receivedUnits = order.items.reduce((sum, item) => sum + item.receivedQuantity, 0);

  const shortBadge = (item: PurchaseOrderItem) =>
    received && item.receivedQuantity < item.quantity ? (
      <Badge variant="warning">Short by {formatNumber(item.quantity - item.receivedQuantity)}</Badge>
    ) : null;

  const columns: Column<PurchaseOrderItem>[] = [
    {
      id: 'product',
      header: 'Product',
      cell: (item) => (
        <div className="min-w-0">
          <Link to={`/inventory/${item.product.id}`} className={`block truncate font-medium ${LINK}`}>
            {item.product.name}
          </Link>
          <p className="truncate text-[0.8125rem] text-muted-foreground">{item.product.sku}</p>
        </div>
      ),
    },
    { id: 'ordered', header: 'Ordered', align: 'right', cell: (item) => formatNumber(item.quantity) },
    ...(received
      ? [
          {
            id: 'received',
            header: 'Received',
            align: 'right' as const,
            cell: (item: PurchaseOrderItem) => (
              <span className="inline-flex flex-wrap items-center justify-end gap-2">
                {shortBadge(item)}
                <span className="font-medium">{formatNumber(item.receivedQuantity)}</span>
              </span>
            ),
          },
        ]
      : []),
    {
      id: 'unitCost',
      header: 'Unit cost',
      align: 'right',
      hideBelow: 'lg',
      cell: (item) => money.format(item.unitCost),
    },
    {
      id: 'lineTotal',
      header: 'Total',
      align: 'right',
      cell: (item) => <span className="font-medium">{money.format(item.lineTotal)}</span>,
    },
  ];

  return (
    <ListCard
      title="Items"
      description={
        received
          ? `${formatNumber(receivedUnits)} of ${pluralize(orderedUnits, 'unit')} received.`
          : `${pluralize(order.items.length, 'product')}, ${pluralize(orderedUnits, 'unit')} ordered.`
      }
    >
      <DataTable
        columns={columns}
        rows={order.items}
        rowKey={(item) => item.id}
        isLoading={false}
        empty={
          <EmptyState
            icon={PackageIcon}
            title="No items on this order"
            description="Edit the draft to add the products you want to order."
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(item) => (
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Link to={`/inventory/${item.product.id}`} className={`block truncate font-medium ${LINK}`}>
                  {item.product.name}
                </Link>
                <p className="truncate text-[0.8125rem] text-muted-foreground">{item.product.sku}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{money.format(item.lineTotal)}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <p className="text-sm text-muted-foreground tabular-nums">
                {formatNumber(item.quantity)} ordered × {money.format(item.unitCost)}
                {received && ` · ${formatNumber(item.receivedQuantity)} received`}
              </p>
              {shortBadge(item)}
            </div>
          </div>
        )}
      />
      {order.items.length > 0 && (
        <div className="flex items-center justify-between gap-4 border-t bg-muted/50 px-(--card-spacing) py-3.5">
          <span className="text-sm text-muted-foreground">Order total</span>
          <span className="numeral text-lg font-medium text-forest">{money.format(order.total)}</span>
        </div>
      )}
    </ListCard>
  );
}

export default function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can('purchasing.manage');
  const query = usePurchaseOrder(id);
  const action = usePurchaseOrderAction(id ?? '');
  const remove = useDeletePurchaseOrder();

  const [asking, setAsking] = useState<'confirm' | 'cancel' | 'delete' | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);

  if (query.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading purchase order">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-56 max-w-full" />
        <Skeleton className="h-5 w-72 max-w-full" />
        <div className="grid gap-4 lg:gap-6 xl:grid-cols-5">
          <Skeleton className="h-80 rounded-xl xl:col-span-3" />
          <Skeleton className="h-64 rounded-xl xl:col-span-2" />
        </div>
      </div>
    );
  }

  // After a draft is deleted the page is on its way out; keep showing it instead of "not found".
  const leaving = remove.isPending || remove.isSuccess;
  if (!leaving && query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
  const order = query.data;
  if (!order) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const run = (name: PurchaseOrderAction) =>
    action.mutate(name, {
      onSuccess: (updated) => {
        toast.success(ACTION_DONE[name](updated.code));
        setAsking(null);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });

  const confirmDelete = () =>
    remove.mutate(order.id, {
      onSuccess: () => {
        toast.success(`${order.code} deleted`);
        void navigate('/purchase-orders', { replace: true });
      },
      onError: (error) => toast.error(errorMessage(error)),
    });

  const running = action.isPending ? action.variables : null;
  const busy = action.isPending || remove.isPending;
  const { status } = order;

  const actions = canManage && (
    <>
      {status === 'DRAFT' && (
        <>
          <Button variant="destructive-outline" disabled={busy} onClick={() => setAsking('delete')}>
            <Trash2Icon />
            Delete draft
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/purchase-orders/${order.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <Button disabled={busy} onClick={() => setAsking('confirm')}>
            <CircleCheckIcon />
            Confirm order
          </Button>
        </>
      )}
      {isAwaitingDelivery(status) && (
        <>
          <Button variant="destructive-outline" disabled={busy} onClick={() => setAsking('cancel')}>
            <BanIcon />
            Cancel order
          </Button>
          {status === 'CONFIRMED' && (
            <Button
              variant="outline"
              loading={running === 'ship'}
              disabled={busy}
              onClick={() => run('ship')}
            >
              {running !== 'ship' && <TruckIcon />}
              Mark as shipped
            </Button>
          )}
          <Button disabled={busy} onClick={() => setReceiveOpen(true)}>
            <PackageCheckIcon />
            Receive delivery
          </Button>
        </>
      )}
    </>
  );

  const milestones = [
    { label: 'Created', value: formatDateTime(order.createdAt) },
    ...(order.confirmedAt ? [{ label: 'Confirmed', value: formatDateTime(order.confirmedAt) }] : []),
    ...(order.receivedAt ? [{ label: 'Received', value: formatDateTime(order.receivedAt) }] : []),
    ...(order.cancelledAt ? [{ label: 'Cancelled', value: formatDateTime(order.cancelledAt) }] : []),
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/purchase-orders', label: 'Purchase orders' }}
        title={order.code}
        badge={<StatusBadge meta={PURCHASE_ORDER_STATUS[status]} />}
        description={`${order.supplier.name} · Created ${formatDate(order.createdAt)}`}
        actions={actions}
      />

      {isOverdue(order) && (
        <p
          role="status"
          className="rounded-lg border border-danger/20 bg-danger-soft/60 px-4 py-3 text-sm text-danger"
        >
          This delivery was expected on {formatDateOnly(order.expectedAt)} and has not been received yet.
        </p>
      )}

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-3">
          <OrderItems order={order} />
        </div>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Order details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                {
                  label: 'Supplier',
                  value: (
                    <Link to={`/suppliers/${order.supplier.id}`} className={LINK}>
                      {order.supplier.name}
                    </Link>
                  ),
                },
                { label: 'Expected delivery', value: expectedLabel(order) },
                ...milestones,
                { label: 'Created by', value: order.createdBy?.name ?? EMPTY },
              ]}
            />
            {order.notes && (
              <div className="mt-5 border-t pt-4">
                <p className="eyebrow text-muted-foreground">Notes</p>
                <p className="mt-1 text-sm text-pretty whitespace-pre-line text-foreground">{order.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {isAwaitingDelivery(status) && (
        <ReceiveDialog open={receiveOpen} onOpenChange={setReceiveOpen} order={order} />
      )}
      <ConfirmDialog
        open={asking === 'confirm'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Confirm this purchase order?"
        description={`${order.code} will count as on order with ${order.supplier.name}. A confirmed order can no longer be edited — only shipped, received or cancelled.`}
        confirmLabel="Confirm order"
        cancelLabel="Keep as draft"
        loading={running === 'confirm'}
        onConfirm={() => run('confirm')}
      />
      <ConfirmDialog
        open={asking === 'cancel'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Cancel this purchase order?"
        description={`${order.code} will be closed and its ${pluralize(order.itemCount, 'unit')} will no longer count as on order. Stock is not changed. This cannot be undone.`}
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        loading={running === 'cancel'}
        onConfirm={() => run('cancel')}
      />
      <ConfirmDialog
        open={asking === 'delete'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Delete this draft?"
        description={`${order.code} and its lines will be removed permanently.`}
        confirmLabel="Delete draft"
        destructive
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
