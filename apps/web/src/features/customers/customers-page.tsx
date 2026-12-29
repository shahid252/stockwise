import { useState } from 'react';
import { format } from 'date-fns';
import {
  ContactRoundIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UserRoundSearchIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { FilterChips, SearchInput } from '@/components/common/filters';
import { ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { RowActions } from '@/components/common/row-actions';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { useCustomers, useCustomerStats, useDeleteCustomer } from '@/features/customers/api';
import { CustomerForm } from '@/features/customers/customer-form';
import { useMoney } from '@/features/settings/api';
import { useListParams } from '@/hooks/use-list-params';
import { errorMessage } from '@/lib/api-client';
import { EMPTY, formatNumber, formatPercent, formatRelativeDay, pluralize } from '@/lib/format';
import { CUSTOMER_TYPE } from '@/lib/status';
import type { Customer } from '@/types/api';

const TYPE_FILTERS = [
  { value: '', label: 'All' },
  { value: 'NEW', label: 'New' },
  { value: 'RETURNING', label: 'Returning' },
];

export default function CustomersPage() {
  const navigate = useNavigate();
  const money = useMoney();
  const stats = useCustomerStats();
  const data = stats.data;

  const list = useListParams({ sort: 'name', order: 'asc', filters: { type: '' } });
  const customers = useCustomers(list.query);
  const remove = useDeleteCustomer();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);

  const openForm = (customer: Customer | null) => {
    setEditing(customer);
    setFormOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${deleting.name} deleted`);
        setDeleting(null);
      },
      // A customer with orders is refused by the API; its message says why.
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const actions = (customer: Customer) => (
    <RowActions
      label={`Actions for ${customer.name}`}
      actions={[
        { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(customer) },
        {
          label: 'Delete',
          icon: Trash2Icon,
          onSelect: () => setDeleting(customer),
          destructive: true,
        },
      ]}
    />
  );

  const columns: Column<Customer>[] = [
    {
      id: 'customer',
      header: 'Customer',
      sortKey: 'name',
      cell: (customer) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{customer.name}</p>
          <p className="truncate text-[0.8125rem] text-muted-foreground">
            {customer.email ?? EMPTY}
          </p>
        </div>
      ),
    },
    {
      id: 'orders',
      header: 'Orders',
      sortKey: 'orderCount',
      align: 'right',
      cell: (customer) => formatNumber(customer.orderCount),
    },
    {
      id: 'spent',
      header: 'Total spent',
      sortKey: 'totalSpent',
      align: 'right',
      cell: (customer) => money.format(customer.totalSpent),
    },
    {
      id: 'udhaar',
      header: 'Installment',
      align: 'right',
      cell: (customer) =>
        customer.udhaarBalance === null ? (
          <span className="text-muted-foreground">{EMPTY}</span>
        ) : customer.udhaarBalance > 0 ? (
          <span className="font-semibold text-danger tabular-nums">
            {money.format(customer.udhaarBalance)}
          </span>
        ) : (
          <span className="text-forest">Clear</span>
        ),
    },
    {
      id: 'lastOrder',
      header: 'Last order',
      sortKey: 'lastOrderAt',
      hideBelow: 'lg',
      cell: (customer) => formatRelativeDay(customer.lastOrderAt),
    },
    {
      id: 'type',
      header: 'Type',
      cell: (customer) => <StatusBadge meta={CUSTOMER_TYPE[customer.type]} />,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: actions,
    },
  ];

  const addButton = (
    <Button onClick={() => openForm(null)}>
      <PlusIcon />
      Add customer
    </Button>
  );

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Customers"
        description="Who is buying, how often, and how much they have spent."
        actions={addButton}
      />

      <StatGrid>
        <StatCard
          lead
          label="Customers"
          loading={stats.isLoading}
          value={data && formatNumber(data.total)}
          hint="On record"
        />
        <StatCard
          label="Returning"
          loading={stats.isLoading}
          value={data && (data.returningPct === null ? EMPTY : formatPercent(data.returningPct))}
          hint="Placed two or more orders"
        />
        <StatCard
          label="Average order value"
          loading={stats.isLoading}
          value={data && (data.avgOrderValue === null ? EMPTY : money.format(data.avgOrderValue))}
          hint={data && data.avgOrderValue === null ? 'No orders yet' : 'Per order'}
        />
        <StatCard
          label="New this month"
          loading={stats.isLoading}
          value={data && formatNumber(data.newThisMonth)}
          hint={`Added in ${format(new Date(), 'MMMM')}`}
          hintTone={data && data.newThisMonth > 0 ? 'positive' : 'neutral'}
        />
      </StatGrid>

      <ListCard
        title="Customer activity"
        description="Orders, spend and the most recent purchase for each customer."
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by name or email"
              className="md:max-w-xs md:flex-1"
            />
            <FilterChips
              label="Customer type"
              options={TYPE_FILTERS}
              value={list.filters.type}
              onChange={(value) => list.setFilter('type', value)}
            />
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={customers.data?.data}
          rowKey={(customer) => customer.id}
          isLoading={customers.isLoading}
          isFetching={customers.isFetching}
          error={customers.error}
          onRetry={() => void customers.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          onRowClick={(customer) =>
            void navigate(
              customer.udhaarBalance === null
                ? `/customers/${customer.id}`
                : `/udhaar/${customer.id}`,
            )
          }
          rowLabel={(customer) => customer.name}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={UserRoundSearchIcon}
                title="No customers match"
                description="Try a different search, or clear the filters to see everyone."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ContactRoundIcon}
                title="No customers yet"
                description="Add a customer to start taking orders and tracking what they buy."
                action={addButton}
              />
            )
          }
          mobileCard={(customer) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{customer.name}</p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {customer.email ?? EMPTY}
                  </p>
                </div>
                <div className="-mt-1 -mr-2 shrink-0">{actions(customer)}</div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm">
                  <span className="font-semibold tabular-nums">
                    {money.format(customer.totalSpent)}
                  </span>{' '}
                  <span className="text-muted-foreground">
                    · {pluralize(customer.orderCount, 'order')}
                    {customer.lastOrderAt ? ` · ${formatRelativeDay(customer.lastOrderAt)}` : ''}
                  </span>
                </p>
                <StatusBadge meta={CUSTOMER_TYPE[customer.type]} className="shrink-0" />
              </div>
              {customer.udhaarBalance !== null && (
                <p className="text-sm">
                  <span className="text-muted-foreground">Installment: </span>
                  {customer.udhaarBalance > 0 ? (
                    <span className="font-semibold text-danger tabular-nums">
                      {money.format(customer.udhaarBalance)}
                    </span>
                  ) : (
                    <span className="text-forest">Clear</span>
                  )}
                </p>
              )}
            </div>
          )}
        />
        <Pagination
          meta={customers.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="customers"
        />
      </ListCard>

      <CustomerForm open={formOpen} onOpenChange={setFormOpen} customer={editing} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this customer?"
        description={
          deleting && deleting.orderCount > 0
            ? `${deleting.name} has ${pluralize(deleting.orderCount, 'order')}. A customer with order history cannot be deleted, so their records stay intact.`
            : `${deleting?.name ?? 'This customer'} will be removed permanently.`
        }
        confirmLabel="Delete customer"
        destructive
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
