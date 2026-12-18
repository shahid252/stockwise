import { ArrowRightIcon, HistoryIcon, PackageCheckIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { DataTable, type Column } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { QuantityDelta, StockStatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOverviewStats } from '@/features/analytics/api';
import { CategoryBreakdown } from '@/features/analytics/components/category-breakdown';
import { ValueTrendChart } from '@/features/analytics/components/value-trend-chart';
import { useAuth } from '@/features/auth/auth-context';
import { useProducts, useStockMovements } from '@/features/inventory/api';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { formatNumber, formatSignedPercent, formatTimeAgo, pluralize } from '@/lib/format';
import { movementLabel } from '@/lib/status';
import type { Product } from '@/types/api';

const WATCHLIST_SIZE = 5;
const ACTIVITY_SIZE = 6;

/** Products at or below their reorder level, lowest stock first, each one click from a purchase order. */
function RestockWatchlist() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canReorder = can('purchasing.manage');
  const products = useProducts({
    stock: 'ATTENTION',
    status: 'ACTIVE',
    sort: 'quantityOnHand',
    order: 'asc',
    pageSize: WATCHLIST_SIZE,
  });

  const reorderButton = (product: Product) =>
    canReorder ? (
      <Button size="sm" asChild>
        <Link to={`/purchase-orders/new?product=${product.id}`}>Reorder</Link>
      </Button>
    ) : null;

  const columns: Column<Product>[] = [
    {
      id: 'product',
      header: 'Product',
      cell: (product) => (
        <Link
          to={`/inventory/${product.id}`}
          className="font-medium text-foreground outline-none hover:text-primary focus-visible:underline"
        >
          {product.name}
        </Link>
      ),
    },
    { id: 'category', header: 'Category', cell: (product) => product.category.name, hideBelow: 'xl' },
    {
      id: 'onHand',
      header: 'On hand',
      align: 'right',
      cell: (product) => formatNumber(product.quantityOnHand),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (product) => <StockStatusBadge status={product.stockStatus} />,
    },
    ...(canReorder
      ? [{ id: 'action', header: <span className="sr-only">Action</span>, align: 'right' as const, cell: reorderButton }]
      : []),
  ];

  const total = products.data?.meta.total ?? 0;

  return (
    <Card className="xl:col-span-3">
      <CardHeader>
        <CardTitle>Restock watchlist</CardTitle>
        <CardDescription>Products that need attention first</CardDescription>
        {total > WATCHLIST_SIZE && (
          <CardAction>
            <Button variant="ghost" size="sm" className="text-primary" asChild>
              <Link to="/inventory?stock=ATTENTION">
                View all {formatNumber(total)}
                <ArrowRightIcon />
              </Link>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <DataTable
        columns={columns}
        rows={products.data?.data}
        rowKey={(product) => product.id}
        isLoading={products.isLoading}
        isFetching={products.isFetching}
        error={products.error}
        onRetry={() => void products.refetch()}
        skeletonRows={3}
        onRowClick={(product) => void navigate(`/inventory/${product.id}`)}
        rowLabel={(product) => product.name}
        empty={
          <EmptyState
            icon={PackageCheckIcon}
            title="Nothing needs restocking"
            description="Every product is above its reorder level."
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(product) => (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{product.name}</p>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{product.category.name}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <p className="text-sm font-semibold tabular-nums">
                {formatNumber(product.quantityOnHand)} on hand
              </p>
              {reorderButton(product) ?? <StockStatusBadge status={product.stockStatus} />}
            </div>
          </div>
        )}
      />
    </Card>
  );
}

/** The latest ledger entries: what changed, on which product, by how much. */
function RecentActivity() {
  const movements = useStockMovements({ pageSize: ACTIVITY_SIZE, sort: 'createdAt', order: 'desc' });
  const rows = movements.data?.data;

  return (
    <Card className="xl:col-span-2">
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>Latest stock movements</CardDescription>
      </CardHeader>
      {movements.isLoading ? (
        <ul className="divide-y border-t" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="flex items-center justify-between gap-4 px-(--card-spacing) py-3.5">
              <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3.5 w-44" />
              </div>
              <Skeleton className="h-4 w-16" />
            </li>
          ))}
        </ul>
      ) : movements.isError ? (
        <ErrorState error={movements.error} onRetry={() => void movements.refetch()} className="py-10" />
      ) : rows?.length ? (
        <ul className="divide-y border-t">
          {rows.map((movement) => (
            <li key={movement.id} className="flex items-center justify-between gap-4 px-(--card-spacing) py-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {movementLabel(movement.type, movement.reason)}
                </p>
                <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">
                  <Link
                    to={`/inventory/${movement.product.id}`}
                    className="outline-none hover:text-primary focus-visible:underline"
                  >
                    {movement.product.name}
                  </Link>
                  {' · '}
                  {formatTimeAgo(movement.createdAt)}
                </p>
              </div>
              <span className="shrink-0 text-sm">
                <QuantityDelta value={movement.quantity} />{' '}
                <span className="text-muted-foreground">{Math.abs(movement.quantity) === 1 ? 'unit' : 'units'}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={HistoryIcon}
          title="No stock movements yet"
          description="Receiving a purchase order, fulfilling an order or recording an adjustment will show up here."
          className="py-10 sm:py-12"
        />
      )}
    </Card>
  );
}

export default function OverviewPage() {
  const { range } = useDateRange();
  const stats = useOverviewStats(range);
  const money = useMoney();
  const data = stats.data;
  const loading = stats.isLoading;

  const valueChange = data?.inventoryValue.changePct ?? null;
  const ordersChange = data?.ordersToday.changePct ?? null;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Overview"
        description="A clear view of what is moving, what is low, and what needs attention."
      />

      {stats.isError && !data ? (
        <Card>
          <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
        </Card>
      ) : (
        <StatGrid columns={5}>
          <StatCard
            lead
            label="Inventory value"
            loading={loading}
            value={data && money.rounded(data.inventoryValue.value)}
            hint={valueChange === null ? 'At cost' : `${formatSignedPercent(valueChange)} over period`}
          />
          <StatCard
            label="Products"
            to="/inventory"
            loading={loading}
            value={data && formatNumber(data.products.total)}
            hint={
              data && data.products.addedThisMonth > 0
                ? `+${formatNumber(data.products.addedThisMonth)} this month`
                : 'None added this month'
            }
            hintTone={data && data.products.addedThisMonth > 0 ? 'positive' : 'neutral'}
          />
          <StatCard
            label="Low stock"
            to="/inventory?stock=LOW_STOCK"
            loading={loading}
            value={data && formatNumber(data.lowStock.count)}
            hint={data && `${formatNumber(data.lowStock.outOfStock)} out of stock`}
            hintTone={data && data.lowStock.outOfStock > 0 ? 'negative' : 'neutral'}
          />
          <StatCard
            label="Orders today"
            to="/orders"
            loading={loading}
            value={data && formatNumber(data.ordersToday.count)}
            hint={ordersChange === null ? 'None yesterday' : `${formatSignedPercent(ordersChange)} vs yesterday`}
            hintTone={ordersChange === null ? 'neutral' : ordersChange >= 0 ? 'positive' : 'negative'}
          />
          <StatCard
            label="Open purchase orders"
            to="/purchase-orders"
            loading={loading}
            value={data && formatNumber(data.openPurchaseOrders.count)}
            hint={data && `${pluralize(data.openPurchaseOrders.dueSoon, 'delivery', 'deliveries')} due this week`}
          />
        </StatGrid>
      )}

      <div className="grid gap-4 lg:gap-6 xl:grid-cols-5">
        <ValueTrendChart className="xl:col-span-3" />
        <CategoryBreakdown className="xl:col-span-2" />
      </div>

      <div className="grid gap-4 lg:gap-6 xl:grid-cols-5">
        <RestockWatchlist />
        <RecentActivity />
      </div>
    </div>
  );
}
