import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { addDays, format } from 'date-fns';
import { LockIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { EntityCombobox } from '@/components/common/entity-combobox';
import { FormError, FormField } from '@/components/common/form-field';
import { LineItemsEditor, type LineItem } from '@/components/common/line-items-editor';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useProduct } from '@/features/inventory/api';
import {
  useLineProducts,
  usePurchaseOrder,
  useSavePurchaseOrder,
} from '@/features/purchase-orders/api';
import { searchSuppliers, useSupplier } from '@/features/suppliers/api';
import { ApiError, errorDetails, errorMessage } from '@/lib/api-client';
import { emptyToNull, MAX_MONEY, MAX_QUANTITY } from '@/lib/forms';
import { formatNumber, pluralize } from '@/lib/format';
import { PURCHASE_ORDER_STATUS } from '@/lib/status';
import { NotFoundPage } from '@/routes/route-states';
import type { Product, PurchaseOrder, Ref } from '@/types/api';

const DAY = 'yyyy-MM-dd';

/** Today as a date-only value in the viewer's time zone. */
function today(): string {
  return format(new Date(), DAY);
}

const schema = z.object({
  expectedAt: z
    .string()
    .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a valid date')
    .refine((value) => value === '' || value >= today(), 'Choose today or a later date'),
  notes: z.string().max(1000, 'Keep the notes under 1,000 characters'),
});

type FormValues = z.infer<typeof schema>;

/** A supplier as the picker knows it: search results also carry the lead time. */
type SupplierOption = Ref & { leadTimeDays?: number | null };

/** Everything the form starts from: an existing draft, a URL prefill, or nothing. */
interface Draft {
  supplier: SupplierOption | null;
  expectedAt: string;
  notes: string;
  items: LineItem[];
}

/** When an order placed today would arrive, going by the supplier's usual lead time. */
function suggestedDate(supplier: SupplierOption | null): string {
  if (!supplier || supplier.leadTimeDays === null || supplier.leadTimeDays === undefined) return '';
  return format(addDays(new Date(), supplier.leadTimeDays), DAY);
}

/** Enough to bring the product back to twice its reorder level, and never less than one unit. */
function suggestedQuantity(product: Product): number {
  return Math.max(1, product.effectiveReorderLevel * 2 - product.quantityOnHand);
}

/** The problem with one line, or null when it can be ordered as entered. */
function lineProblem(item: LineItem): string | null {
  if (item.quantity === null || !Number.isInteger(item.quantity) || item.quantity < 1) {
    return 'Enter a whole quantity of 1 or more.';
  }
  if (item.quantity > MAX_QUANTITY) return `Quantity cannot exceed ${formatNumber(MAX_QUANTITY)}.`;
  if (item.unitPrice === null) return 'Enter the unit cost (0 if the item is free).';
  if (item.unitPrice < 0) return 'Unit cost cannot be negative.';
  if (item.unitPrice > MAX_MONEY) return 'That unit cost is too large.';
  return null;
}

function FormSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading purchase order form">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-10 w-72 max-w-full" />
      <div className="grid gap-4 lg:gap-6 xl:grid-cols-3">
        <Skeleton className="h-72 rounded-xl xl:col-start-3 xl:row-start-1" />
        <Skeleton className="h-96 rounded-xl xl:col-span-2 xl:col-start-1 xl:row-start-1" />
      </div>
    </div>
  );
}

function PurchaseOrderEditor({ order, initial }: { order?: PurchaseOrder; initial: Draft }) {
  const navigate = useNavigate();
  const save = useSavePurchaseOrder(order?.id);
  const backTo = order ? `/purchase-orders/${order.id}` : '/purchase-orders';

  const [supplier, setSupplier] = useState<SupplierOption | null>(initial.supplier);
  const [items, setItems] = useState<LineItem[]>(initial.items);
  const [supplierError, setSupplierError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { expectedAt: initial.expectedAt, notes: initial.notes },
  });
  const { errors } = form.formState;

  const chooseSupplier = (next: SupplierOption | null) => {
    setSupplier(next);
    setSupplierError(null);
    // Offer a delivery date from the supplier's lead time, without overriding a chosen one.
    const suggestion = suggestedDate(next);
    if (suggestion && form.getValues('expectedAt') === '') {
      form.setValue('expectedAt', suggestion, { shouldDirty: true });
    }
  };

  /** Checks the supplier and the lines, which live outside the field form. */
  const checkOrder = (): boolean => {
    const problems: Record<string, string> = {};
    for (const item of items) {
      const problem = lineProblem(item);
      if (problem) problems[item.product.id] = problem;
    }
    setLineErrors(problems);
    setSupplierError(supplier ? null : 'Choose a supplier');
    setItemsError(items.length === 0 ? 'Add at least one product to order.' : null);
    return Boolean(supplier) && items.length > 0 && Object.keys(problems).length === 0;
  };

  /** Put the API's messages next to what they are about; the rest becomes the form-level error. */
  const showServerErrors = (error: unknown) => {
    const details = errorDetails(error);
    const problems: Record<string, string> = {};
    let attached = 0;
    for (const detail of details) {
      const index = /^items\.(\d+)/.exec(detail.field ?? '')?.[1];
      const productId =
        detail.productId ?? (index === undefined ? undefined : items[Number(index)]?.product.id);
      if (productId) {
        problems[productId] = detail.message;
      } else if (detail.field === 'supplierId') {
        setSupplierError(detail.message);
      } else if (detail.field === 'expectedAt' || detail.field === 'notes') {
        form.setError(detail.field, { type: 'server', message: detail.message });
      } else if (detail.field === 'items') {
        setItemsError(detail.message);
      } else {
        continue;
      }
      attached += 1;
    }
    setLineErrors(problems);
    setFormError(details.length > 0 && attached === details.length ? null : errorMessage(error));
  };

  const onSubmit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      if (!checkOrder() || !supplier) return;
      try {
        const saved = await save.mutateAsync({
          supplierId: supplier.id,
          expectedAt: values.expectedAt || null,
          notes: emptyToNull(values.notes),
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity ?? 0,
            unitCost: item.unitPrice ?? 0,
          })),
        });
        toast.success(order ? `${saved.code} saved` : `${saved.code} saved as a draft`);
        void navigate(`/purchase-orders/${saved.id}`);
      } catch (error) {
        showServerErrors(error);
      }
    },
    // The date or notes failed validation: still report supplier and line problems alongside.
    () => void checkOrder(),
  );

  const leadTime = supplier?.leadTimeDays;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6 lg:space-y-8">
      <PageHeader
        back={order ? { to: backTo, label: order.code } : { to: backTo, label: 'Purchase orders' }}
        title={order ? `Edit ${order.code}` : 'New purchase order'}
        description={
          order
            ? 'Change the draft before you confirm it with the supplier.'
            : 'Saved as a draft first — confirm it when you have placed the order with the supplier.'
        }
      />

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <Card className="xl:col-start-3 xl:row-start-1">
          <CardHeader>
            <CardTitle>Order details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <FormField label="Supplier" error={supplierError ?? undefined}>
              <EntityCombobox<SupplierOption>
                value={supplier}
                onChange={chooseSupplier}
                search={searchSuppliers}
                queryKey={['suppliers', 'picker']}
                getId={(item) => item.id}
                getLabel={(item) => item.name}
                placeholder="Choose a supplier…"
                searchPlaceholder="Search suppliers"
                emptyText="No active suppliers match."
                disabled={save.isPending}
              />
            </FormField>

            <FormField
              label="Expected delivery"
              optional
              error={errors.expectedAt?.message}
              hint={
                supplier && leadTime !== null && leadTime !== undefined
                  ? leadTime === 0
                    ? `${supplier.name} usually delivers the same day.`
                    : `${supplier.name} usually delivers in ${pluralize(leadTime, 'day')}.`
                  : undefined
              }
            >
              <Input type="date" min={today()} disabled={save.isPending} {...form.register('expectedAt')} />
            </FormField>

            <FormField label="Notes" optional error={errors.notes?.message}>
              <Textarea
                rows={3}
                placeholder="Delivery instructions, reference numbers…"
                disabled={save.isPending}
                {...form.register('notes')}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2 xl:col-start-1 xl:row-start-1">
          <CardHeader>
            <CardTitle>Products</CardTitle>
            <CardDescription>
              What to order, how many, and the cost per unit agreed with the supplier.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <LineItemsEditor
              mode="purchase"
              items={items}
              onChange={(next) => {
                setItems(next);
                setItemsError(null);
                setLineErrors({});
              }}
              errors={lineErrors}
              disabled={save.isPending}
            />
            {itemsError && (
              <p role="alert" className="text-[0.8125rem] text-danger">
                {itemsError}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <FormError message={formError} />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link to={backTo}>Cancel</Link>
        </Button>
        <Button type="submit" loading={save.isPending}>
          {order ? 'Save changes' : 'Save draft'}
        </Button>
      </div>
    </form>
  );
}

/** A new draft, optionally started from `?product=<id>` (the Reorder flow) or `?supplier=<id>`. */
function CreatePurchaseOrder() {
  const [params] = useSearchParams();
  const product = useProduct(params.get('product') ?? undefined);
  // A prefill that cannot be used (deleted, archived or inactive) simply starts an empty form.
  const reorder = product.data?.status === 'ACTIVE' ? product.data : null;
  // An explicit supplier wins; otherwise the reordered product's own supplier is used.
  const supplier = useSupplier(params.get('supplier') ?? reorder?.supplier?.id);

  if (product.isLoading || supplier.isLoading) return <FormSkeleton />;

  const preselected = supplier.data?.status === 'ACTIVE' ? supplier.data : null;

  return (
    <PurchaseOrderEditor
      initial={{
        supplier: preselected,
        expectedAt: suggestedDate(preselected),
        notes: '',
        items: reorder
          ? [{ product: reorder, quantity: suggestedQuantity(reorder), unitPrice: reorder.costPrice }]
          : [],
      }}
    />
  );
}

/** An existing draft. Orders that have been confirmed can no longer be edited. */
function EditPurchaseOrder({ id }: { id: string }) {
  const query = usePurchaseOrder(id);
  const order = query.data;
  // The form's starting point is captured once, so saving (which refreshes the order) cannot
  // reset what is on screen.
  const [draft, setDraft] = useState<Draft | null>(null);
  const editable = order?.status === 'DRAFT';
  const lines = useLineProducts(editable && !draft ? order.items.map((item) => item.product.id) : []);

  if (draft && order) return <PurchaseOrderEditor order={order} initial={draft} />;

  if (query.isLoading) return <FormSkeleton />;
  if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
  if (!order) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  if (!editable) {
    return (
      <EmptyState
        icon={LockIcon}
        title={`${order.code} can no longer be edited`}
        description={`Only drafts can be changed, and this purchase order is ${PURCHASE_ORDER_STATUS[order.status].label.toLowerCase()}.`}
        action={
          <Button asChild>
            <Link to={`/purchase-orders/${order.id}`}>Back to {order.code}</Link>
          </Button>
        }
        className="min-h-[60vh]"
      />
    );
  }

  if (lines.isLoading) return <FormSkeleton />;

  const items: LineItem[] = [];
  order.items.forEach((item, index) => {
    const product = lines.products[index];
    if (product) items.push({ product, quantity: item.quantity, unitPrice: item.unitCost });
  });
  if (lines.error || items.length !== order.items.length) {
    return (
      <ErrorState
        title="This draft's products could not be loaded"
        error={lines.error}
        onRetry={lines.refetch}
      />
    );
  }

  // Everything is loaded: freeze the starting point and render the editor on the next pass.
  setDraft({
    supplier: order.supplier,
    expectedAt: order.expectedAt?.slice(0, 10) ?? '',
    notes: order.notes ?? '',
    items,
  });
  return <FormSkeleton />;
}

export default function PurchaseOrderFormPage() {
  const { id } = useParams();
  return id ? <EditPurchaseOrder key={id} id={id} /> : <CreatePurchaseOrder />;
}
