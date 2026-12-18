import { PlusIcon, SearchXIcon, TruckIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { DataTable, type Column } from '@/components/common/data-table';
import { FilterChips, SearchInput } from '@/components/common/filters';
import { ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { usePurchaseOrders, usePurchaseOrderStats } from '@/features/purchase-orders/api';
import { isOverdue } from '@/features/purchase-orders/status';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { useListParams } from '@/hooks/use-list-params';
import { EMPTY, formatDate, formatDateOnly, formatNumber, pluralize } from '@/lib/format';
import { PURCHASE_ORDER_STATUS } from '@/lib/status';
import type { PurchaseOrderSummary } from '@/types/api';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'IN_TRANSIT', label: 'In transit' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

/** The expected delivery date, flagged when an order that is still on its way is late. */
function Expected({ order }: { order: PurchaseOrderSummary }) {
  if (!order.expectedAt) return <>{EMPTY}</>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span>{formatDateOnly(order.expectedAt)}</span>
      {isOverdue(order) && <span className="text-[0.8125rem] font-medium text-danger">Overdue</span>}
    </span>
  );
}

export default function PurchaseOrdersPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can('purchasing.manage');
  const money = useMoney();
  const { range, label: periodLabel } = useDateRange();

  const stats = usePurchaseOrderStats();
  const list = useListParams({ sort: 'createdAt', order: 'desc', filters: { status: '' } });
  // The list shows orders created in the reporting period chosen in the header.
  const orders = usePurchaseOrders({ ...list.query, from: range.from, to: range.to });

  const createButton = canManage && (
    <Button asChild>
      <Link to="/purchase-orders/new">
        <PlusIcon />
        Create purchase order
      </Link>
    </Button>
  );

  const columns: Column<PurchaseOrderSummary>[] = [
    {
      id: 'order',
      header: 'PO',
      sortKey: 'number',
      cell: (order) => <span className="font-medium text-foreground">{order.code}</span>,
    },
    {
      id: 'supplier',
      header: 'Supplier',
      cell: (order) => <span className="block max-w-56 truncate">{order.supplier.name}</span>,
    },
    {
      id: 'created',
      header: 'Created',
      sortKey: 'createdAt',
      hideBelow: 'lg',
      cell: (order) => formatDate(order.createdAt),
    },
    {
      id: 'units',
      header: 'Units',
      sortKey: 'itemCount',
      align: 'right',
      hideBelow: 'xl',
      cell: (order) => formatNumber(order.itemCount),
    },
    {
      id: 'expected',
      header: 'Expected',
      sortKey: 'expectedAt',
      cell: (order) => <Expected order={order} />,
    },
    {
      id: 'total',
      header: 'Total',
      sortKey: 'total',
      align: 'right',
      cell: (order) => money.format(order.total),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (order) => <StatusBadge meta={PURCHASE_ORDER_STATUS[order.status]} />,
    },
  ];

  const data = stats.data;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Purchase orders"
        description="What you have ordered from suppliers, and when it is due."
        actions={createButton}
      />

      <StatGrid>
        <StatCard
          lead
          label="Open purchase orders"
          loading={stats.isLoading}
          value={data && formatNumber(data.open)}
          hint={data && `Across ${pluralize(data.suppliersWithOpen, 'supplier')}`}
        />
        <StatCard
          label="Awaiting delivery"
          loading={stats.isLoading}
          value={data && formatNumber(data.awaitingDelivery)}
          hint={data && `${formatNumber(data.dueThisWeek)} due this week`}
        />
        <StatCard
          label="Units on order"
          loading={stats.isLoading}
          value={data && formatNumber(data.unitsOnOrder)}
          hint="Confirmed and in transit"
        />
        <StatCard
          label="Spend this month"
          loading={stats.isLoading}
          value={data && money.rounded(data.spendThisMonth)}
          hint="Orders confirmed this month"
        />
      </StatGrid>

      <ListCard
        title="Purchase order activity"
        description={`Orders created ${range.from === range.to ? 'on ' : ''}${periodLabel}.`}
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by PO number or supplier"
              className="md:max-w-xs"
            />
            <FilterChips
              label="Purchase order status"
              options={STATUS_FILTERS}
              value={list.filters.status}
              onChange={(value) => list.setFilter('status', value)}
            />
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={orders.data?.data}
          rowKey={(order) => order.id}
          isLoading={orders.isLoading}
          isFetching={orders.isFetching}
          error={orders.error}
          onRetry={() => void orders.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          onRowClick={(order) => void navigate(`/purchase-orders/${order.id}`)}
          rowLabel={(order) => `${order.code}, ${order.supplier.name}`}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No purchase orders match"
                description="Try a different search or status, or choose a longer period."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={TruckIcon}
                title="No purchase orders in this period"
                description="Choose a longer period to see earlier orders, or create one to restock."
                action={createButton}
              />
            )
          }
          mobileCard={(order) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{order.code}</p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">{order.supplier.name}</p>
                </div>
                <StatusBadge meta={PURCHASE_ORDER_STATUS[order.status]} className="shrink-0" />
              </div>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <p className="min-w-0 text-muted-foreground">
                  {pluralize(order.itemCount, 'unit')}
                  {order.expectedAt && (
                    <>
                      {' · '}
                      {isOverdue(order) ? (
                        <span className="font-medium text-danger">
                          Overdue, was due {formatDateOnly(order.expectedAt)}
                        </span>
                      ) : (
                        `Expected ${formatDateOnly(order.expectedAt)}`
                      )}
                    </>
                  )}
                </p>
                <p className="shrink-0 font-semibold tabular-nums">{money.format(order.total)}</p>
              </div>
            </div>
          )}
        />
        <Pagination
          meta={orders.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="purchase orders"
        />
      </ListCard>
    </div>
  );
}
