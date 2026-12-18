import { useState, type ReactNode } from 'react';
import { PackageIcon, PencilIcon, PlusIcon, TruckIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { DataTable, type Column } from '@/components/common/data-table';
import { DetailList, ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StatusBadge, StockStatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useProducts } from '@/features/inventory/api';
import { usePurchaseOrders } from '@/features/purchase-orders/api';
import { useMoney } from '@/features/settings/api';
import { useSupplier } from '@/features/suppliers/api';
import { SupplierForm } from '@/features/suppliers/supplier-form';
import { ApiError } from '@/lib/api-client';
import { EMPTY, formatDate, formatDateOnly, formatNumber, pluralize } from '@/lib/format';
import { PURCHASE_ORDER_STATUS, SUPPLIER_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { Product, PurchaseOrderSummary } from '@/types/api';

const TABLE_PAGE_SIZE = 10;

const LINK = 'text-primary outline-none hover:underline focus-visible:underline';

/** Active catalog items this supplier is the preferred source for. */
function SupplierProducts({ supplierId }: { supplierId: string }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const products = useProducts({
    supplierId,
    status: 'ACTIVE',
    page,
    pageSize: TABLE_PAGE_SIZE,
    sort: 'name',
    order: 'asc',
  });

  const columns: Column<Product>[] = [
    {
      id: 'product',
      header: 'Product',
      cell: (product) => (
        <div className="min-w-0">
          <Link to={`/inventory/${product.id}`} className={`block truncate font-medium ${LINK}`}>
            {product.name}
          </Link>
          <p className="truncate text-[0.8125rem] text-muted-foreground">{product.sku}</p>
        </div>
      ),
    },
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
  ];

  return (
    <ListCard title="Products" description="Catalog items sourced from this supplier.">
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
            icon={PackageIcon}
            title="No products linked yet"
            description="Set this supplier on a product to see it here and pre-fill its purchase orders."
            action={
              <Button variant="outline" asChild>
                <Link to="/inventory">Go to inventory</Link>
              </Button>
            }
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(product) => (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{product.name}</p>
              <p className="truncate text-[0.8125rem] text-muted-foreground">
                {product.sku} · {formatNumber(product.quantityOnHand)} on hand
              </p>
            </div>
            <StockStatusBadge status={product.stockStatus} className="shrink-0" />
          </div>
        )}
      />
      <Pagination meta={products.data?.meta} onPageChange={setPage} noun="products" />
    </ListCard>
  );
}

/** Every purchase order raised with this supplier, newest first. */
function SupplierPurchaseOrders({
  supplierId,
  createAction,
}: {
  supplierId: string;
  createAction: ReactNode;
}) {
  const navigate = useNavigate();
  const money = useMoney();
  const [page, setPage] = useState(1);
  const orders = usePurchaseOrders({
    supplierId,
    page,
    pageSize: TABLE_PAGE_SIZE,
    sort: 'createdAt',
    order: 'desc',
  });

  const columns: Column<PurchaseOrderSummary>[] = [
    {
      id: 'order',
      header: 'PO',
      cell: (order) => (
        <Link to={`/purchase-orders/${order.id}`} className={`font-medium ${LINK}`}>
          {order.code}
        </Link>
      ),
    },
    { id: 'created', header: 'Created', cell: (order) => formatDate(order.createdAt) },
    {
      id: 'expected',
      header: 'Expected',
      hideBelow: 'lg',
      cell: (order) => formatDateOnly(order.expectedAt),
    },
    { id: 'total', header: 'Total', align: 'right', cell: (order) => money.format(order.total) },
    {
      id: 'status',
      header: 'Status',
      cell: (order) => <StatusBadge meta={PURCHASE_ORDER_STATUS[order.status]} />,
    },
  ];

  return (
    <ListCard title="Purchase orders" description="Orders placed with this supplier, newest first.">
      <DataTable
        columns={columns}
        rows={orders.data?.data}
        rowKey={(order) => order.id}
        isLoading={orders.isLoading}
        isFetching={orders.isFetching}
        error={orders.error}
        onRetry={() => void orders.refetch()}
        skeletonRows={3}
        onRowClick={(order) => void navigate(`/purchase-orders/${order.id}`)}
        rowLabel={(order) => order.code}
        empty={
          <EmptyState
            icon={TruckIcon}
            title="No purchase orders yet"
            description="Orders you place with this supplier will be listed here."
            action={createAction}
            className="py-10 sm:py-12"
          />
        }
        mobileCard={(order) => (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{order.code}</p>
              <p className="truncate text-[0.8125rem] text-muted-foreground">
                {formatDate(order.createdAt)} · {money.format(order.total)}
              </p>
            </div>
            <StatusBadge meta={PURCHASE_ORDER_STATUS[order.status]} className="shrink-0" />
          </div>
        )}
      />
      <Pagination meta={orders.data?.meta} onPageChange={setPage} noun="purchase orders" />
    </ListCard>
  );
}

export default function SupplierDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const query = useSupplier(id);
  const [editOpen, setEditOpen] = useState(false);

  if (query.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading supplier">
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
  const supplier = query.data;
  if (!supplier) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const active = supplier.status === 'ACTIVE';
  // Inactive suppliers are not offered for new purchase orders.
  const createOrder = active && can('purchasing.manage') && (
    <Button asChild>
      <Link to={`/purchase-orders/new?supplier=${supplier.id}`}>
        <PlusIcon />
        Create purchase order
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/suppliers', label: 'Suppliers' }}
        title={supplier.name}
        badge={<StatusBadge meta={SUPPLIER_STATUS[supplier.status]} />}
        description={
          supplier.contactName
            ? `${supplier.contactName} · Supplier since ${formatDate(supplier.createdAt)}`
            : `Supplier since ${formatDate(supplier.createdAt)}`
        }
        actions={
          <>
            {can('catalog.manage') && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <PencilIcon />
                Edit
              </Button>
            )}
            {createOrder}
          </>
        }
      />

      <StatGrid>
        <StatCard
          lead
          label="Products"
          value={formatNumber(supplier.productCount)}
          hint="Sourced from this supplier"
        />
        <StatCard
          label="Open purchase orders"
          value={formatNumber(supplier.openPurchaseOrderCount)}
          hint="Not yet received"
        />
        <StatCard
          label="Last delivery"
          value={supplier.lastDeliveryAt ? formatDate(supplier.lastDeliveryAt) : 'None yet'}
          hint="Most recent received order"
        />
        <StatCard
          label="Lead time"
          value={supplier.leadTimeDays === null ? EMPTY : pluralize(supplier.leadTimeDays, 'day')}
          hint="Typical order to delivery"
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
                { label: 'Contact', value: supplier.contactName ?? EMPTY },
                {
                  label: 'Email',
                  value: supplier.email ? (
                    <a href={`mailto:${supplier.email}`} className={LINK}>
                      {supplier.email}
                    </a>
                  ) : (
                    EMPTY
                  ),
                },
                {
                  label: 'Phone',
                  value: supplier.phone ? (
                    <a href={`tel:${supplier.phone.replace(/[^\d+]/g, '')}`} className={LINK}>
                      {supplier.phone}
                    </a>
                  ) : (
                    EMPTY
                  ),
                },
                {
                  label: 'Address',
                  value: supplier.address ? (
                    <span className="whitespace-pre-line">{supplier.address}</span>
                  ) : (
                    EMPTY
                  ),
                },
              ]}
            />
            {supplier.notes && (
              <div className="mt-5 border-t pt-4">
                <p className="eyebrow text-muted-foreground">Notes</p>
                <p className="mt-1 text-sm text-pretty whitespace-pre-line text-foreground">{supplier.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4 lg:space-y-6 xl:col-span-3">
          <SupplierPurchaseOrders supplierId={supplier.id} createAction={createOrder} />
          <SupplierProducts supplierId={supplier.id} />
        </div>
      </div>

      <SupplierForm open={editOpen} onOpenChange={setEditOpen} supplier={supplier} />
    </div>
  );
}
