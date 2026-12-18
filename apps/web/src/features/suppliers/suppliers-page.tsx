import { useState } from 'react';
import {
  CircleCheckIcon,
  CirclePauseIcon,
  FactoryIcon,
  PencilIcon,
  PlusIcon,
  SearchXIcon,
  Trash2Icon,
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
import { useAuth } from '@/features/auth/auth-context';
import {
  useDeleteSupplier,
  useSaveSupplier,
  useSuppliers,
  useSupplierStats,
} from '@/features/suppliers/api';
import { SupplierForm } from '@/features/suppliers/supplier-form';
import { useListParams } from '@/hooks/use-list-params';
import { errorMessage } from '@/lib/api-client';
import { EMPTY, formatDate, formatNumber, pluralize } from '@/lib/format';
import { SUPPLIER_STATUS } from '@/lib/status';
import type { Supplier } from '@/types/api';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

function leadTime(days: number | null): string {
  return days === null ? EMPTY : pluralize(days, 'day');
}

export default function SuppliersPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can('catalog.manage');

  const stats = useSupplierStats();
  const list = useListParams({ sort: 'name', order: 'asc', filters: { status: '' } });
  const suppliers = useSuppliers(list.query);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [toggling, setToggling] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);

  // Bound to the supplier in the confirmation dialog, which is always set before it is used.
  const setStatus = useSaveSupplier(toggling?.id);
  const remove = useDeleteSupplier();

  const openForm = (supplier: Supplier | null) => {
    setEditing(supplier);
    setFormOpen(true);
  };

  const confirmToggle = () => {
    if (!toggling) return;
    const reactivating = toggling.status === 'INACTIVE';
    setStatus.mutate(
      {
        name: toggling.name,
        contactName: toggling.contactName,
        email: toggling.email,
        phone: toggling.phone,
        address: toggling.address,
        leadTimeDays: toggling.leadTimeDays,
        notes: toggling.notes,
        status: reactivating ? 'ACTIVE' : 'INACTIVE',
      },
      {
        onSuccess: () => {
          toast.success(reactivating ? `${toggling.name} reactivated` : `${toggling.name} deactivated`);
          setToggling(null);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${deleting.name} deleted`);
        setDeleting(null);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const actions = (supplier: Supplier) => (
    <RowActions
      label={`Actions for ${supplier.name}`}
      actions={[
        { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(supplier), hidden: !canManage },
        {
          label: supplier.status === 'INACTIVE' ? 'Reactivate' : 'Deactivate',
          icon: supplier.status === 'INACTIVE' ? CircleCheckIcon : CirclePauseIcon,
          onSelect: () => setToggling(supplier),
          hidden: !canManage,
        },
        {
          label: 'Delete',
          icon: Trash2Icon,
          onSelect: () => setDeleting(supplier),
          destructive: true,
          hidden: !canManage,
        },
      ]}
    />
  );

  const columns: Column<Supplier>[] = [
    {
      id: 'supplier',
      header: 'Supplier',
      sortKey: 'name',
      cell: (supplier) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{supplier.name}</p>
          <p className="truncate text-[0.8125rem] text-muted-foreground">
            {supplier.contactName ?? supplier.email ?? 'No contact on file'}
          </p>
        </div>
      ),
    },
    {
      id: 'products',
      header: 'Products',
      sortKey: 'productCount',
      align: 'right',
      cell: (supplier) => formatNumber(supplier.productCount),
    },
    {
      id: 'lastDelivery',
      header: 'Last delivery',
      hideBelow: 'lg',
      cell: (supplier) => formatDate(supplier.lastDeliveryAt),
    },
    {
      id: 'openOrders',
      header: 'Open POs',
      align: 'right',
      cell: (supplier) => formatNumber(supplier.openPurchaseOrderCount),
    },
    {
      id: 'leadTime',
      header: 'Lead time',
      sortKey: 'leadTimeDays',
      hideBelow: 'xl',
      cell: (supplier) => leadTime(supplier.leadTimeDays),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (supplier) => <StatusBadge meta={SUPPLIER_STATUS[supplier.status]} />,
    },
    { id: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: actions },
  ];

  const addButton = canManage && (
    <Button onClick={() => openForm(null)}>
      <PlusIcon />
      Add supplier
    </Button>
  );

  const data = stats.data;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Suppliers"
        description="The vendors you buy from, what they supply and what is on its way."
        actions={addButton}
      />

      <StatGrid>
        <StatCard
          lead
          label="Active suppliers"
          loading={stats.isLoading}
          value={data && formatNumber(data.active)}
          hint={data && `of ${formatNumber(data.total)} total`}
        />
        <StatCard
          label="Open purchase orders"
          to="/purchase-orders"
          loading={stats.isLoading}
          value={data && formatNumber(data.openPurchaseOrders)}
          hint={data && `${formatNumber(data.arrivingSoon)} arriving soon`}
        />
        <StatCard
          label="Average lead time"
          loading={stats.isLoading}
          value={
            data &&
            (data.avgLeadTimeDays === null
              ? EMPTY
              : `${formatNumber(Math.round(data.avgLeadTimeDays * 10) / 10)} days`)
          }
          hint="From order to delivery"
        />
        <StatCard
          label="Products due to reorder"
          to="/inventory?stock=ATTENTION"
          loading={stats.isLoading}
          value={data && formatNumber(data.productsDueToReorder)}
          hint="At or below reorder level"
          hintTone={data && data.productsDueToReorder > 0 ? 'negative' : 'neutral'}
        />
      </StatGrid>

      <ListCard
        title="Supplier directory"
        description="Contacts, lead times and open orders for every vendor."
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by name, contact or email"
              className="md:max-w-xs md:flex-1"
            />
            <FilterChips
              label="Supplier status"
              options={STATUS_FILTERS}
              value={list.filters.status}
              onChange={(value) => list.setFilter('status', value)}
            />
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={suppliers.data?.data}
          rowKey={(supplier) => supplier.id}
          isLoading={suppliers.isLoading}
          isFetching={suppliers.isFetching}
          error={suppliers.error}
          onRetry={() => void suppliers.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          onRowClick={(supplier) => void navigate(`/suppliers/${supplier.id}`)}
          rowLabel={(supplier) => supplier.name}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No suppliers match"
                description="Try a different search, or clear the filters to see the whole directory."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={FactoryIcon}
                title="No suppliers yet"
                description="Add the vendors you buy from to link them to products and raise purchase orders."
                action={addButton}
              />
            )
          }
          mobileCard={(supplier) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{supplier.name}</p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {supplier.contactName ?? supplier.email ?? 'No contact on file'}
                  </p>
                </div>
                <div className="-mt-1 -mr-2 shrink-0">{actions(supplier)}</div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm text-muted-foreground">
                  {pluralize(supplier.productCount, 'product')} ·{' '}
                  {formatNumber(supplier.openPurchaseOrderCount)} open{' '}
                  {supplier.openPurchaseOrderCount === 1 ? 'PO' : 'POs'}
                </p>
                <StatusBadge meta={SUPPLIER_STATUS[supplier.status]} className="shrink-0" />
              </div>
            </div>
          )}
        />
        <Pagination
          meta={suppliers.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="suppliers"
        />
      </ListCard>

      <SupplierForm open={formOpen} onOpenChange={setFormOpen} supplier={editing} />
      <ConfirmDialog
        open={toggling !== null}
        onOpenChange={(open) => !open && setToggling(null)}
        title={toggling?.status === 'INACTIVE' ? 'Reactivate this supplier?' : 'Deactivate this supplier?'}
        description={
          toggling?.status === 'INACTIVE'
            ? `${toggling.name} will be available for new purchase orders again.`
            : `${toggling?.name ?? 'This supplier'} will no longer be offered for new purchase orders. Their products, history and open orders are kept, and you can reactivate them at any time.`
        }
        confirmLabel={toggling?.status === 'INACTIVE' ? 'Reactivate supplier' : 'Deactivate supplier'}
        loading={setStatus.isPending}
        onConfirm={confirmToggle}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this supplier?"
        description={`${deleting?.name ?? 'This supplier'} will be removed permanently and unlinked from their products. Suppliers that appear on purchase orders cannot be deleted — deactivate them instead.`}
        confirmLabel="Delete supplier"
        destructive
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
