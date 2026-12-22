import { useState } from 'react';
import { BanIcon, PackageCheckIcon, PackageIcon, PlayIcon, PrinterIcon, TriangleAlertIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { DetailList, ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useOrder, useOrderAction, type OrderAction } from '@/features/orders/api';
import { printReceipt, Receipt, useReceiptWidth } from '@/features/sales/receipt';
import { WhatsAppShare } from '@/features/sales/whatsapp-share';
import { useMoney } from '@/features/settings/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import { EMPTY, formatDateTime, formatNumber, pluralize } from '@/lib/format';
import { ORDER_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { SalesOrderItem } from '@/types/api';

const linkClass = 'text-primary outline-none hover:underline focus-visible:underline';

const SUCCESS: Record<OrderAction, (code: string) => string> = {
  process: (code) => `${code} is now being processed`,
  fulfill: (code) => `${code} fulfilled — stock updated`,
  cancel: (code) => `${code} cancelled`,
};

export default function OrderDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const money = useMoney();
  const query = useOrder(id);
  const action = useOrderAction(id ?? '');
  const [confirming, setConfirming] = useState<'fulfill' | 'cancel' | null>(null);
  const [receiptWidth] = useReceiptWidth();

  if (query.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading order">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-10 w-56 max-w-full" />
        <Skeleton className="h-5 w-80 max-w-full" />
        <div className="grid gap-4 lg:gap-6 xl:grid-cols-3">
          <Skeleton className="h-80 rounded-xl xl:col-span-2" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
  const order = query.data;
  if (!order) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const open = order.status === 'PENDING' || order.status === 'PROCESSING';
  const running = action.isPending ? action.variables : null;
  // Lines that cannot be shipped from what is on the shelf right now.
  const shortLines = open
    ? order.items.filter((item) => item.product.quantityOnHand < item.quantity)
    : [];

  const run = (next: OrderAction) =>
    action.mutate(next, {
      onSuccess: (updated) => {
        toast.success(SUCCESS[next](updated.code));
        setConfirming(null);
      },
      onError: (error) => {
        toast.error(errorMessage(error));
        if (error instanceof ApiError && error.code === 'INSUFFICIENT_STOCK') {
          // Asking again will not help: close the question and show the current stock figures.
          setConfirming(null);
          void query.refetch();
        }
      },
    });

  const productCell = (item: SalesOrderItem) => (
    <div className="min-w-0">
      <Link
        to={`/inventory/${item.product.id}`}
        className={`block truncate font-medium ${linkClass}`}
      >
        {item.product.name}
      </Link>
      <p className="truncate text-[0.8125rem] text-muted-foreground">{item.product.sku}</p>
    </div>
  );

  const onHandCell = (item: SalesOrderItem) => {
    const short = item.product.quantityOnHand < item.quantity;
    return (
      <span className={short ? 'font-medium text-danger' : undefined}>
        {formatNumber(item.product.quantityOnHand)}
      </span>
    );
  };

  const columns: Column<SalesOrderItem>[] = [
    { id: 'product', header: 'Product', cell: productCell },
    {
      id: 'quantity',
      header: 'Quantity',
      align: 'right',
      cell: (item) => formatNumber(item.quantity),
    },
    // Stock on hand only matters while the order can still be fulfilled.
    ...(open
      ? [
          {
            id: 'onHand',
            header: 'On hand',
            align: 'right' as const,
            hideBelow: 'lg' as const,
            cell: onHandCell,
          },
        ]
      : []),
    {
      id: 'price',
      header: 'Unit price',
      align: 'right',
      cell: (item) => money.format(item.unitPrice),
    },
    {
      id: 'total',
      header: 'Line total',
      align: 'right',
      cell: (item) => (
        <span className="font-medium text-foreground">{money.format(item.lineTotal)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/orders', label: 'Orders' }}
        title={order.code}
        badge={<StatusBadge meta={ORDER_STATUS[order.status]} />}
        description={`${order.customer?.name ?? 'Walk-in'} · Placed ${formatDateTime(order.placedAt)}`}
        actions={
          order.status === 'FULFILLED' ? (
            <>
              {order.paymentType === 'UDHAAR' && <WhatsAppShare order={order} />}
              <Button variant="outline" onClick={printReceipt}>
                <PrinterIcon />
                Print receipt
              </Button>
            </>
          ) : (
            open && (
            <>
              {can('orders.cancel') && (
                <Button
                  variant="destructive-outline"
                  disabled={action.isPending}
                  onClick={() => setConfirming('cancel')}
                >
                  <BanIcon />
                  Cancel order
                </Button>
              )}
              {order.status === 'PENDING' ? (
                <Button
                  loading={running === 'process'}
                  disabled={action.isPending}
                  onClick={() => run('process')}
                >
                  {running !== 'process' && <PlayIcon />}
                  Start processing
                </Button>
              ) : (
                <Button disabled={action.isPending} onClick={() => setConfirming('fulfill')}>
                  <PackageCheckIcon />
                  Mark as fulfilled
                </Button>
              )}
            </>
            )
          )
        }
      />
      {order.status === 'FULFILLED' && <Receipt order={order} width={receiptWidth} />}

      {shortLines.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft/60 px-4 py-3.5 text-sm"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium text-foreground">
              Not enough stock on hand to fulfill this order
            </p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {shortLines.map((item) => (
                <li key={item.id}>
                  {item.product.name}: needs {formatNumber(item.quantity)},{' '}
                  {formatNumber(item.product.quantityOnHand)} on hand
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-muted-foreground">
              Receive or adjust stock for{' '}
              {shortLines.length === 1 ? 'this product' : 'these products'} before marking the order
              as fulfilled.
            </p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ListCard
            title="Items"
            description={`${pluralize(order.items.length, 'product')} · ${pluralize(order.itemCount, 'unit')}`}
          >
            <DataTable
              columns={columns}
              rows={order.items}
              rowKey={(item) => item.id}
              isLoading={false}
              empty={
                <EmptyState
                  icon={PackageIcon}
                  title="This order has no items"
                  description="The products on this order are no longer available to show."
                  className="py-10 sm:py-12"
                />
              }
              mobileCard={(item) => (
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    {productCell(item)}
                    <p className="mt-1 text-[0.8125rem] text-muted-foreground tabular-nums">
                      {formatNumber(item.quantity)} × {money.format(item.unitPrice)}
                      {open && (
                        <>
                          {' · '}
                          <span
                            className={
                              item.product.quantityOnHand < item.quantity
                                ? 'font-medium text-danger'
                                : undefined
                            }
                          >
                            {formatNumber(item.product.quantityOnHand)} on hand
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {money.format(item.lineTotal)}
                  </p>
                </div>
              )}
            />
            {order.discount > 0 && (
              <div className="space-y-1 border-t px-(--card-spacing) py-3 text-sm text-muted-foreground">
                <div className="flex justify-between gap-4">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{money.format(order.subtotal)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Discount</span>
                  <span className="tabular-nums">-{money.format(order.discount)}</span>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 border-t bg-muted/50 px-(--card-spacing) py-3.5">
              <span className="text-sm text-muted-foreground">Order total</span>
              <span className="numeral text-xl font-medium text-forest">
                {money.format(order.total)}
              </span>
            </div>
          </ListCard>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Order details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              className="xl:grid-cols-1"
              items={[
                {
                  label: 'Customer',
                  value: order.customer ? (
                    <Link to={`/customers/${order.customer.id}`} className={linkClass}>
                      {order.customer.name}
                    </Link>
                  ) : (
                    'Walk-in'
                  ),
                },
                { label: 'Placed', value: formatDateTime(order.placedAt) },
                ...(order.fulfilledAt
                  ? [{ label: 'Fulfilled', value: formatDateTime(order.fulfilledAt) }]
                  : []),
                ...(order.cancelledAt
                  ? [{ label: 'Cancelled', value: formatDateTime(order.cancelledAt) }]
                  : []),
                { label: 'Created by', value: order.createdBy?.name ?? EMPTY },
              ]}
            />
            {order.notes && (
              <div className="mt-5 border-t pt-4">
                <p className="eyebrow text-muted-foreground">Notes</p>
                <p className="mt-1 text-sm text-pretty whitespace-pre-line text-foreground">
                  {order.notes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirming === 'fulfill'}
        onOpenChange={(next) => !next && setConfirming(null)}
        title={`Mark ${order.code} as fulfilled?`}
        description={`${pluralize(order.itemCount, 'unit')} will be deducted from stock now. A fulfilled order cannot be cancelled — a return is recorded as a stock adjustment.`}
        confirmLabel="Mark as fulfilled"
        cancelLabel="Not yet"
        loading={running === 'fulfill'}
        onConfirm={() => run('fulfill')}
      />
      <ConfirmDialog
        open={confirming === 'cancel'}
        onOpenChange={(next) => !next && setConfirming(null)}
        title={`Cancel ${order.code}?`}
        description="The products set aside for this order become available again. A cancelled order cannot be reopened."
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        loading={running === 'cancel'}
        onConfirm={() => run('cancel')}
      />
    </div>
  );
}
