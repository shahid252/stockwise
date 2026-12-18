import { useState } from 'react';
import { ArrowLeftRightIcon, HistoryIcon, PencilIcon, TruckIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { DataTable, type Column } from '@/components/common/data-table';
import { DetailList, ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { QuantityDelta, StatusBadge, StockStatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useProduct, useProductMovements } from '@/features/inventory/api';
import { ProductForm } from '@/features/inventory/product-form';
import { useMoney } from '@/features/settings/api';
import { AdjustStockDialog } from '@/features/stock-adjustments/adjust-stock-dialog';
import { ApiError } from '@/lib/api-client';
import { EMPTY, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { referencePath } from '@/lib/links';
import { movementLabel, PRODUCT_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { StockMovement } from '@/types/api';

const HISTORY_PAGE_SIZE = 10;

function MovementHistory({ productId }: { productId: string }) {
  const [page, setPage] = useState(1);
  const movements = useProductMovements(productId, {
    page,
    pageSize: HISTORY_PAGE_SIZE,
    sort: 'createdAt',
    order: 'desc',
  });

  const what = (movement: StockMovement) => (
    <div className="min-w-0">
      <p className="truncate font-medium text-foreground">{movementLabel(movement.type, movement.reason)}</p>
      {movement.reference && (
        <Link
          to={referencePath(movement.reference)}
          className="text-[0.8125rem] text-primary outline-none hover:underline focus-visible:underline"
        >
          {movement.reference.code}
        </Link>
      )}
    </div>
  );

  const columns: Column<StockMovement>[] = [
    { id: 'date', header: 'Date', cell: (movement) => formatDateTime(movement.createdAt) },
    { id: 'movement', header: 'Movement', cell: what },
    {
      id: 'change',
      header: 'Change',
      align: 'right',
      cell: (movement) => <QuantityDelta value={movement.quantity} />,
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (movement) => formatNumber(movement.balanceAfter),
    },
    {
      id: 'by',
      header: 'By',
      hideBelow: 'xl',
      cell: (movement) => movement.createdBy?.name ?? EMPTY,
    },
  ];

  return (
    <ListCard title="Stock history" description="Every change to this product's stock, newest first.">
      <DataTable
        columns={columns}
        rows={movements.data?.data}
        rowKey={(movement) => movement.id}
        isLoading={movements.isLoading}
        isFetching={movements.isFetching}
        error={movements.error}
        onRetry={() => void movements.refetch()}
        skeletonRows={4}
        empty={
          <EmptyState
            icon={HistoryIcon}
            title="No stock movements yet"
            description="Receiving, selling or adjusting this product will be listed here."
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(movement) => (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              {what(movement)}
              <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                {formatDateTime(movement.createdAt)}
              </p>
            </div>
            <div className="shrink-0 text-right text-sm">
              <QuantityDelta value={movement.quantity} />
              <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
                Balance {formatNumber(movement.balanceAfter)}
              </p>
            </div>
          </div>
        )}
      />
      <Pagination meta={movements.data?.meta} onPageChange={setPage} noun="movements" />
    </ListCard>
  );
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const money = useMoney();
  const query = useProduct(id);
  const [editOpen, setEditOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  if (query.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading product">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl first:col-span-2 lg:first:col-span-1" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
  const product = query.data;
  if (!product) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const archived = product.status === 'ARCHIVED';
  const margin =
    product.unitPrice > 0 ? ((product.unitPrice - product.costPrice) / product.unitPrice) * 100 : null;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/inventory', label: 'Inventory' }}
        title={product.name}
        badge={
          archived ? (
            <StatusBadge meta={PRODUCT_STATUS.ARCHIVED} />
          ) : (
            <StockStatusBadge status={product.stockStatus} />
          )
        }
        description={`${product.sku} · ${product.category.name}`}
        actions={
          <>
            {!archived && (
              <Button variant="outline" onClick={() => setAdjustOpen(true)}>
                <ArrowLeftRightIcon />
                Adjust stock
              </Button>
            )}
            {can('catalog.manage') && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <PencilIcon />
                Edit
              </Button>
            )}
            {!archived && can('purchasing.manage') && (
              <Button asChild>
                <Link to={`/purchase-orders/new?product=${product.id}`}>
                  <TruckIcon />
                  Reorder
                </Link>
              </Button>
            )}
          </>
        }
      />

      <StatGrid>
        <StatCard
          lead
          label="On hand"
          value={formatNumber(product.quantityOnHand)}
          hint={`Reorder at ${formatNumber(product.effectiveReorderLevel)}`}
        />
        <StatCard
          label="Available"
          value={formatNumber(product.availableQuantity)}
          hint={`${formatNumber(product.committedQuantity)} committed to open orders`}
        />
        <StatCard
          label="On order"
          value={formatNumber(product.onOrderQuantity)}
          hint="On open purchase orders"
        />
        <StatCard
          label="Stock value"
          value={money.rounded(product.stockValue)}
          hint={`${money.format(product.costPrice)} per unit at cost`}
        />
      </StatGrid>

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                { label: 'SKU', value: product.sku },
                {
                  label: 'Category',
                  value: (
                    <Link
                      to={`/inventory?categoryId=${product.category.id}`}
                      className="text-primary outline-none hover:underline focus-visible:underline"
                    >
                      {product.category.name}
                    </Link>
                  ),
                },
                {
                  label: 'Supplier',
                  value: product.supplier ? (
                    <Link
                      to={`/suppliers/${product.supplier.id}`}
                      className="text-primary outline-none hover:underline focus-visible:underline"
                    >
                      {product.supplier.name}
                    </Link>
                  ) : (
                    EMPTY
                  ),
                },
                {
                  label: 'Reorder level',
                  value:
                    product.reorderLevel === null
                      ? `${formatNumber(product.effectiveReorderLevel)} (workspace default)`
                      : formatNumber(product.reorderLevel),
                },
                { label: 'Selling price', value: money.format(product.unitPrice) },
                {
                  label: 'Cost per unit',
                  value: `${money.format(product.costPrice)}${margin === null ? '' : ` · ${margin.toFixed(0)}% margin`}`,
                },
                { label: 'Added', value: formatDate(product.createdAt) },
                { label: 'Last updated', value: formatDate(product.updatedAt) },
              ]}
            />
            {product.description && (
              <div className="mt-5 border-t pt-4">
                <p className="eyebrow text-muted-foreground">Description</p>
                <p className="mt-1 text-sm text-pretty whitespace-pre-line text-foreground">
                  {product.description}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 xl:col-span-3">
          <MovementHistory productId={product.id} />
        </div>
      </div>

      <ProductForm open={editOpen} onOpenChange={setEditOpen} product={product} />
      <AdjustStockDialog open={adjustOpen} onOpenChange={setAdjustOpen} product={product} />
    </div>
  );
}
