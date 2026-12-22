import { useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { PlusIcon, ReceiptTextIcon, SearchXIcon } from 'lucide-react';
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
import { useOrders, useOrderStats } from '@/features/orders/api';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { useListParams } from '@/hooks/use-list-params';
import { formatNumber, formatRelativeDay, formatSignedPercent, pluralize } from '@/lib/format';
import { ORDER_STATUS } from '@/lib/status';
import type { SalesOrderSummary } from '@/types/api';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'FULFILLED', label: 'Fulfilled' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function OrdersPage() {
  const navigate = useNavigate();
  const money = useMoney();
  const { range, label } = useDateRange();
  const stats = useOrderStats();
  const data = stats.data;

  const list = useListParams({ sort: 'placedAt', order: 'desc', filters: { status: '' } });
  const orders = useOrders({ ...list.query, from: range.from, to: range.to });

  // A new reporting period is a new list: go back to its first page.
  const { setPage } = list;
  const rangeKey = `${range.from}:${range.to}`;
  const previousRange = useRef(rangeKey);
  useEffect(() => {
    if (previousRange.current === rangeKey) return;
    previousRange.current = rangeKey;
    setPage(1);
  }, [rangeKey, setPage]);

  const todayChange = data?.todayChangePct ?? null;

  const newOrderButton = (
    <Button asChild>
      <Link to="/orders/new">
        <PlusIcon />
        New order
      </Link>
    </Button>
  );

  const columns: Column<SalesOrderSummary>[] = [
    {
      id: 'order',
      header: 'Order',
      sortKey: 'number',
      cell: (order) => <span className="font-medium text-foreground">{order.code}</span>,
    },
    {
      id: 'customer',
      header: 'Customer',
      cell: (order) => <span className="block max-w-56 truncate">{order.customer?.name ?? 'Walk-in'}</span>,
    },
    {
      id: 'date',
      header: 'Date',
      sortKey: 'placedAt',
      cell: (order) => formatRelativeDay(order.placedAt),
    },
    {
      id: 'items',
      header: 'Items',
      sortKey: 'itemCount',
      align: 'right',
      hideBelow: 'lg',
      cell: (order) => formatNumber(order.itemCount),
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
      cell: (order) => <StatusBadge meta={ORDER_STATUS[order.status]} />,
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Orders"
        description="Customer orders from the moment they are placed until they are fulfilled."
        actions={newOrderButton}
      />

      <StatGrid>
        <StatCard
          lead
          label="Orders today"
          loading={stats.isLoading}
          value={data && formatNumber(data.today)}
          hint={
            todayChange === null
              ? 'None yesterday'
              : `${formatSignedPercent(todayChange)} vs yesterday`
          }
        />
        <StatCard
          label="Pending"
          loading={stats.isLoading}
          value={data && formatNumber(data.pending)}
          hint="Waiting to be processed"
        />
        <StatCard
          label="Processing"
          loading={stats.isLoading}
          value={data && formatNumber(data.processing)}
          hint="Being prepared to fulfill"
        />
        <StatCard
          label="Fulfilled this month"
          loading={stats.isLoading}
          value={data && formatNumber(data.fulfilledThisMonth)}
          hint={`Completed in ${format(new Date(), 'MMMM')}`}
        />
      </StatGrid>

      <ListCard
        title="Order activity"
        description={`Orders placed ${label}.`}
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by order number or customer"
              className="md:max-w-xs md:flex-1"
            />
            <FilterChips
              label="Order status"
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
          onRowClick={(order) => void navigate(`/orders/${order.id}`)}
          rowLabel={(order) => order.code}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No orders match"
                description="Try a different search or status, or clear the filters to see every order in this period."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ReceiptTextIcon}
                title="No orders in this period"
                description="Choose a longer reporting period to see earlier orders, or create a new one."
                action={newOrderButton}
              />
            )
          }
          mobileCard={(order) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate font-medium text-foreground">{order.code}</p>
                <StatusBadge meta={ORDER_STATUS[order.status]} className="shrink-0" />
              </div>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-foreground">{order.customer?.name ?? 'Walk-in'}</p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {formatRelativeDay(order.placedAt)} · {pluralize(order.itemCount, 'item')}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {money.format(order.total)}
                </p>
              </div>
            </div>
          )}
        />
        <Pagination
          meta={orders.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="orders"
        />
      </ListCard>
    </div>
  );
}
