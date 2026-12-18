import { useState } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftRightIcon,
  PackageIcon,
  PackageSearchIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { FilterChips, FilterSelect, SearchInput } from '@/components/common/filters';
import { ListCard } from '@/components/common/list-card';
import { Pagination } from '@/components/common/pagination';
import { RowActions } from '@/components/common/row-actions';
import { EmptyState } from '@/components/common/states';
import { StatusBadge, StockLevelBar, StockStatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import {
  useCategories,
  useDeleteProduct,
  useProducts,
  useUpdateProduct,
} from '@/features/inventory/api';
import { ProductForm } from '@/features/inventory/product-form';
import { useMoney } from '@/features/settings/api';
import { AdjustStockDialog } from '@/features/stock-adjustments/adjust-stock-dialog';
import { useSuppliers } from '@/features/suppliers/api';
import { useListParams } from '@/hooks/use-list-params';
import { errorMessage } from '@/lib/api-client';
import { EMPTY, formatNumber } from '@/lib/format';
import { PRODUCT_STATUS } from '@/lib/status';
import type { Product } from '@/types/api';

const STOCK_FILTERS = [
  { value: '', label: 'All' },
  { value: 'ATTENTION', label: 'Needs restock' },
  { value: 'LOW_STOCK', label: 'Low stock' },
  { value: 'OUT_OF_STOCK', label: 'Out of stock' },
  { value: 'IN_STOCK', label: 'In stock' },
];

const STATUS_FILTERS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ARCHIVED', label: 'Archived' },
];

/** Archiving and restoring are the same update, so one small component owns the mutation. */
function useSetProductStatus(product: Product | null) {
  return useUpdateProduct(product?.id ?? '');
}

export default function ProductsTab() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canManage = can('catalog.manage');
  const money = useMoney();

  const list = useListParams({
    sort: 'name',
    order: 'asc',
    filters: { stock: '', categoryId: '', supplierId: '', status: 'ACTIVE' },
  });
  const products = useProducts(list.query);
  const categories = useCategories();
  const suppliers = useSuppliers({ pageSize: 100, sort: 'name', order: 'asc' });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [archiving, setArchiving] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const setStatus = useSetProductStatus(archiving);
  const remove = useDeleteProduct();

  const openForm = (product: Product | null) => {
    setEditing(product);
    setFormOpen(true);
  };

  const confirmArchive = () => {
    if (!archiving) return;
    const restoring = archiving.status === 'ARCHIVED';
    setStatus.mutate(
      { status: restoring ? 'ACTIVE' : 'ARCHIVED' },
      {
        onSuccess: () => {
          toast.success(restoring ? `${archiving.name} restored` : `${archiving.name} archived`);
          setArchiving(null);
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

  const badge = (product: Product) =>
    product.status === 'ARCHIVED' ? (
      <StatusBadge meta={PRODUCT_STATUS.ARCHIVED} />
    ) : (
      <StockStatusBadge status={product.stockStatus} />
    );

  const actions = (product: Product) => (
    <RowActions
      label={`Actions for ${product.name}`}
      actions={[
        { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(product), hidden: !canManage },
        {
          label: 'Adjust stock',
          icon: ArrowLeftRightIcon,
          onSelect: () => setAdjusting(product),
          hidden: product.status === 'ARCHIVED',
        },
        {
          label: product.status === 'ARCHIVED' ? 'Restore' : 'Archive',
          icon: product.status === 'ARCHIVED' ? ArchiveRestoreIcon : ArchiveIcon,
          onSelect: () => setArchiving(product),
          hidden: !canManage,
        },
        {
          label: 'Delete',
          icon: Trash2Icon,
          onSelect: () => setDeleting(product),
          destructive: true,
          hidden: !canManage,
        },
      ]}
    />
  );

  const columns: Column<Product>[] = [
    {
      id: 'product',
      header: 'Product',
      sortKey: 'name',
      cell: (product) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{product.name}</p>
          <p className="truncate text-[0.8125rem] text-muted-foreground">{product.sku}</p>
        </div>
      ),
    },
    { id: 'category', header: 'Category', cell: (product) => product.category.name, hideBelow: 'lg' },
    {
      id: 'stock',
      header: 'In stock',
      sortKey: 'quantityOnHand',
      cell: (product) => (
        <div className="flex min-w-28 items-center gap-3">
          <span className="w-10 shrink-0 text-right font-medium tabular-nums">
            {formatNumber(product.quantityOnHand)}
          </span>
          <StockLevelBar
            quantity={product.quantityOnHand}
            reorderLevel={product.effectiveReorderLevel}
            status={product.stockStatus}
            className="max-w-24"
          />
        </div>
      ),
    },
    {
      id: 'price',
      header: 'Price',
      sortKey: 'unitPrice',
      align: 'right',
      cell: (product) => money.format(product.unitPrice),
    },
    {
      id: 'supplier',
      header: 'Supplier',
      cell: (product) => product.supplier?.name ?? EMPTY,
      hideBelow: 'xl',
    },
    { id: 'status', header: 'Status', cell: badge },
    { id: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: actions },
  ];

  return (
    <>
      <ListCard
        title="Product catalog"
        description="Stock levels, pricing and suppliers for every item."
        action={
          canManage && (
            <Button onClick={() => openForm(null)}>
              <PlusIcon />
              Add product
            </Button>
          )
        }
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <SearchInput
                value={list.search}
                onChange={list.setSearch}
                placeholder="Search by name or SKU"
                className="md:max-w-xs md:flex-1"
              />
              <div className="grid grid-cols-2 gap-2 md:ml-auto md:flex">
                <FilterSelect
                  label="Category"
                  allLabel="All categories"
                  options={(categories.data?.data ?? []).map((category) => ({
                    value: category.id,
                    label: category.name,
                  }))}
                  value={list.filters.categoryId}
                  onChange={(value) => list.setFilter('categoryId', value)}
                />
                <FilterSelect
                  label="Supplier"
                  allLabel="All suppliers"
                  options={(suppliers.data?.data ?? []).map((supplier) => ({
                    value: supplier.id,
                    label: supplier.name,
                  }))}
                  value={list.filters.supplierId}
                  onChange={(value) => list.setFilter('supplierId', value)}
                />
                <FilterSelect
                  label="Catalog status"
                  allLabel="Active and archived"
                  options={STATUS_FILTERS}
                  value={list.filters.status}
                  onChange={(value) => list.setFilter('status', value)}
                  className="col-span-2 md:w-44"
                />
              </div>
            </div>
            <FilterChips
              label="Stock status"
              options={STOCK_FILTERS}
              value={list.filters.stock}
              onChange={(value) => list.setFilter('stock', value)}
            />
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={products.data?.data}
          rowKey={(product) => product.id}
          isLoading={products.isLoading}
          isFetching={products.isFetching}
          error={products.error}
          onRetry={() => void products.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          onRowClick={(product) => void navigate(`/inventory/${product.id}`)}
          rowLabel={(product) => product.name}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={PackageSearchIcon}
                title="No products match"
                description="Try a different search, or clear the filters to see the whole catalog."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={PackageIcon}
                title="No products yet"
                description="Add your first product to start tracking stock, value and reorder points."
                action={
                  canManage && (
                    <Button onClick={() => openForm(null)}>
                      <PlusIcon />
                      Add product
                    </Button>
                  )
                }
              />
            )
          }
          mobileCard={(product) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{product.name}</p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {product.sku} · {product.category.name}
                  </p>
                </div>
                <div className="-mt-1 -mr-2 shrink-0">{actions(product)}</div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm">
                  <span className="font-semibold tabular-nums">{formatNumber(product.quantityOnHand)}</span>{' '}
                  <span className="text-muted-foreground">in stock · {money.format(product.unitPrice)}</span>
                </p>
                {badge(product)}
              </div>
              <StockLevelBar
                quantity={product.quantityOnHand}
                reorderLevel={product.effectiveReorderLevel}
                status={product.stockStatus}
              />
            </div>
          )}
        />
        <Pagination
          meta={products.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="products"
        />
      </ListCard>

      <ProductForm open={formOpen} onOpenChange={setFormOpen} product={editing} />
      <AdjustStockDialog
        open={adjusting !== null}
        onOpenChange={(open) => !open && setAdjusting(null)}
        product={adjusting}
      />
      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(open) => !open && setArchiving(null)}
        title={archiving?.status === 'ARCHIVED' ? 'Restore this product?' : 'Archive this product?'}
        description={
          archiving?.status === 'ARCHIVED'
            ? `${archiving.name} will be available for orders and purchase orders again.`
            : `${archiving?.name ?? 'This product'} will be hidden from new orders and purchase orders. Its stock and history are kept, and you can restore it at any time.`
        }
        confirmLabel={archiving?.status === 'ARCHIVED' ? 'Restore product' : 'Archive product'}
        loading={setStatus.isPending}
        onConfirm={confirmArchive}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this product?"
        description={`${deleting?.name ?? 'This product'} will be removed permanently. Products that appear on orders, purchase orders or adjustments cannot be deleted — archive them instead.`}
        confirmLabel="Delete product"
        destructive
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
