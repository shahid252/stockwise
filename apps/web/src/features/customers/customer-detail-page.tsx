import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { PencilIcon, PlusIcon, ReceiptTextIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { DataTable, type Column } from '@/components/common/data-table';
import { DetailList, ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCustomer } from '@/features/customers/api';
import { CustomerForm } from '@/features/customers/customer-form';
import { useOrders } from '@/features/orders/api';
import { useMoney } from '@/features/settings/api';
import { ApiError } from '@/lib/api-client';
import { EMPTY, formatDate, formatNumber, formatRelativeDay, pluralize } from '@/lib/format';
import { CUSTOMER_TYPE, ORDER_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { SalesOrderSummary } from '@/types/api';

const HISTORY_PAGE_SIZE = 10;

const linkClass = 'text-primary outline-none hover:underline focus-visible:underline';

function OrderHistory({ customerId, newOrderPath }: { customerId: string; newOrderPath: string }) {
  const navigate = useNavigate();
  const money = useMoney();
  const [page, setPage] = useState(1);
  const orders = useOrders({
    customerId,
    page,
    pageSize: HISTORY_PAGE_SIZE,
    sort: 'placedAt',
    order: 'desc',
  });

  const columns: Column<SalesOrderSummary>[] = [
    {
      id: 'order',
      header: 'Order',
      cell: (order) => (
        <Link to={`/orders/${order.id}`} className={`font-medium ${linkClass}`}>
          {order.code}
        </Link>
      ),
    },
    { id: 'date', header: 'Date', cell: (order) => formatDate(order.placedAt) },
    {
      id: 'items',
      header: 'Items',
      align: 'right',
      cell: (order) => formatNumber(order.itemCount),
    },
    { id: 'total', header: 'Total', align: 'right', cell: (order) => money.format(order.total) },
    {
      id: 'status',
      header: 'Status',
      cell: (order) => <StatusBadge meta={ORDER_STATUS[order.status]} />,
    },
  ];

  return (
    <ListCard
      title="Order history"
      description="Every order this customer has placed, newest first."
    >
      <DataTable
        columns={columns}
        rows={orders.data?.data}
        rowKey={(order) => order.id}
        isLoading={orders.isLoading}
        isFetching={orders.isFetching}
        error={orders.error}
        onRetry={() => void orders.refetch()}
        skeletonRows={4}
        onRowClick={(order) => void navigate(`/orders/${order.id}`)}
        rowLabel={(order) => order.code}
        empty={
          <EmptyState
            icon={ReceiptTextIcon}
            title="No orders yet"
            description="Orders placed for this customer will be listed here."
            action={
              <Button asChild>
                <Link to={newOrderPath}>
                  <PlusIcon />
                  New order
                </Link>
              </Button>
            }
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(order) => (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{order.code}</p>
              <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">
                {formatDate(order.placedAt)} · {pluralize(order.itemCount, 'item')}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <p className="text-sm font-semibold tabular-nums">{money.format(order.total)}</p>
              <StatusBadge meta={ORDER_STATUS[order.status]} />
            </div>
          </div>
        )}
      />
      <Pagination meta={orders.data?.meta} onPageChange={setPage} noun="orders" />
    </ListCard>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams();
  const money = useMoney();
  const query = useCustomer(id);
  const [editOpen, setEditOpen] = useState(false);

  if (query.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading customer">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={index}
              className="h-28 rounded-xl first:col-span-2 lg:first:col-span-1"
            />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
  const customer = query.data;
  if (!customer) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const newOrderPath = `/orders/new?customer=${customer.id}`;
  const averageOrder = customer.orderCount > 0 ? customer.totalSpent / customer.orderCount : null;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/customers', label: 'Customers' }}
        title={customer.name}
        badge={<StatusBadge meta={CUSTOMER_TYPE[customer.type]} />}
        description={customer.email ?? customer.phone ?? 'No contact details on record'}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <PencilIcon />
              Edit
            </Button>
            <Button asChild>
              <Link to={newOrderPath}>
                <PlusIcon />
                New order
              </Link>
            </Button>
          </>
        }
      />

      <StatGrid>
        <StatCard
          lead
          label="Orders"
          value={formatNumber(customer.orderCount)}
          hint={customer.type === 'RETURNING' ? 'Returning customer' : 'New customer'}
        />
        <StatCard
          label="Total spent"
          value={money.format(customer.totalSpent)}
          hint={averageOrder === null ? 'No orders yet' : `${money.format(averageOrder)} per order`}
        />
        <StatCard
          label="Last order"
          value={formatRelativeDay(customer.lastOrderAt)}
          hint={customer.lastOrderAt ? formatDate(customer.lastOrderAt) : 'No orders yet'}
        />
        <StatCard
          label="Customer since"
          value={format(parseISO(customer.createdAt), 'MMM yyyy')}
          hint={`Added ${formatDate(customer.createdAt)}`}
        />
      </StatGrid>

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                {
                  label: 'Email',
                  value: customer.email ? (
                    <a href={`mailto:${customer.email}`} className={linkClass}>
                      {customer.email}
                    </a>
                  ) : (
                    EMPTY
                  ),
                },
                {
                  label: 'Phone',
                  value: customer.phone ? (
                    <a href={`tel:${customer.phone}`} className={linkClass}>
                      {customer.phone}
                    </a>
                  ) : (
                    EMPTY
                  ),
                },
                {
                  label: 'Address',
                  value: customer.address ? (
                    <span className="whitespace-pre-line">{customer.address}</span>
                  ) : (
                    EMPTY
                  ),
                },
                { label: 'Last updated', value: formatDate(customer.updatedAt) },
              ]}
            />
            {customer.notes && (
              <div className="mt-5 border-t pt-4">
                <p className="eyebrow text-muted-foreground">Notes</p>
                <p className="mt-1 text-sm text-pretty whitespace-pre-line text-foreground">
                  {customer.notes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 xl:col-span-3">
          <OrderHistory customerId={customer.id} newOrderPath={newOrderPath} />
        </div>
      </div>

      <CustomerForm open={editOpen} onOpenChange={setEditOpen} customer={customer} />
    </div>
  );
}
