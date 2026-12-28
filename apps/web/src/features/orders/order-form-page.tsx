import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { EntityCombobox } from '@/components/common/entity-combobox';
import { FormError, FormField } from '@/components/common/form-field';
import { itemsTotal, LineItemsEditor, type LineItem } from '@/components/common/line-items-editor';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { searchCustomers, useCustomer } from '@/features/customers/api';
import { CustomerForm } from '@/features/customers/customer-form';
import { useCreateOrder } from '@/features/orders/api';
import { useMoney } from '@/features/settings/api';
import { ApiError, errorDetails, errorMessage } from '@/lib/api-client';
import { emptyToNull, MAX_QUANTITY } from '@/lib/forms';
import { EMPTY, formatNumber, pluralize } from '@/lib/format';
import { CUSTOMER_TYPE } from '@/lib/status';
import type { Customer } from '@/types/api';

const schema = z.object({
  notes: z.string().max(1000, 'Keep the notes under 1,000 characters'),
});

type OrderValues = z.infer<typeof schema>;

/** Problems per product id, checked before anything is sent. The API repeats the stock check. */
function validateLines(items: LineItem[]): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const item of items) {
    const { product, quantity } = item;
    if (quantity === null || quantity < 1) {
      problems[product.id] = 'Enter a quantity of at least 1.';
    } else if (!Number.isInteger(quantity)) {
      problems[product.id] = 'Use a whole number.';
    } else if (quantity > MAX_QUANTITY) {
      problems[product.id] = `Quantity cannot exceed ${formatNumber(MAX_QUANTITY)}.`;
    } else if (quantity > product.availableQuantity) {
      problems[product.id] =
        `Only ${formatNumber(Math.max(product.availableQuantity, 0))} available.`;
    }
  }
  return problems;
}

export default function OrderFormPage() {
  const navigate = useNavigate();
  const money = useMoney();
  const create = useCreateOrder();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [items, setItems] = useState<LineItem[]>([]);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<OrderValues>({
    resolver: zodResolver(schema),
    defaultValues: { notes: '' },
  });
  const { errors } = form.formState;

  // `/orders/new?customer=<id>` (from a customer's page) starts with that customer selected.
  const [params] = useSearchParams();
  const presetId = params.get('customer') ?? undefined;
  const preset = useCustomer(presetId);
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !preset.data) return;
    prefilled.current = true;
    setCustomer((current) => current ?? preset.data);
  }, [preset.data]);

  const selectCustomer = (next: Customer | null) => {
    // Choosing by hand always wins over a prefill that is still loading.
    prefilled.current = true;
    setCustomer(next);
    if (next) setCustomerError(null);
  };

  const changeItems = (next: LineItem[]) => {
    // A message stays on a line until that line's quantity changes.
    setLineErrors((current) => {
      const kept: Record<string, string> = {};
      for (const item of next) {
        const previous = items.find((other) => other.product.id === item.product.id);
        const message = current[item.product.id];
        if (message && previous && previous.quantity === item.quantity)
          kept[item.product.id] = message;
      }
      return kept;
    });
    setItems(next);
    if (next.length > 0) setItemsError(null);
  };

  /** Checks the parts of the form that live outside react-hook-form. */
  const validateSelection = (): boolean => {
    const problems = validateLines(items);
    setCustomerError(customer ? null : 'Choose a customer.');
    setItemsError(items.length === 0 ? 'Add at least one product.' : null);
    setLineErrors(problems);
    return Boolean(customer) && items.length > 0 && Object.keys(problems).length === 0;
  };

  const onSubmit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      if (!validateSelection() || !customer) return;
      try {
        const order = await create.mutateAsync({
          customerId: customer.id,
          notes: emptyToNull(values.notes),
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity ?? 0,
          })),
        });
        toast.success(`${order.code} created for ${order.customer?.name ?? 'walk-in'}`);
        void navigate(`/orders/${order.id}`, { replace: true });
      } catch (error) {
        const shortages = errorDetails(error).filter((detail) => detail.productId);
        if (
          error instanceof ApiError &&
          error.code === 'INSUFFICIENT_STOCK' &&
          shortages.length > 0
        ) {
          // Someone else claimed the stock first: show the fresh figure on each affected line.
          setLineErrors(
            Object.fromEntries(
              shortages.map((detail) => [detail.productId as string, detail.message]),
            ),
          );
          setItems((current) =>
            current.map((item) => {
              const shortage = shortages.find((detail) => detail.productId === item.product.id);
              return shortage && typeof shortage.available === 'number'
                ? { ...item, product: { ...item.product, availableQuantity: shortage.available } }
                : item;
            }),
          );
          setFormError(
            'Some products are no longer available in the quantity requested. Adjust the marked lines and try again.',
          );
        } else {
          setFormError(errorMessage(error));
        }
      }
    },
    () => {
      // The notes are invalid; still show every other problem in the same pass.
      setFormError(null);
      validateSelection();
    },
  );

  const submitting = create.isPending;
  const units = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        back={{ to: '/orders', label: 'Orders' }}
        title="New order"
        description="Choose a customer and add products. Stock is set aside now and deducted when the order is fulfilled."
      />

      <form
        onSubmit={(event) => void onSubmit(event)}
        noValidate
        className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3"
      >
        <div className="min-w-0 space-y-4 lg:space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
              <CardDescription>Who the order is for.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <FormField
                  label="Customer"
                  error={customerError ?? undefined}
                  className="sm:flex-1"
                >
                  <EntityCombobox<Customer>
                    value={customer}
                    onChange={selectCustomer}
                    search={searchCustomers}
                    queryKey={['customers', 'picker']}
                    getId={(item) => item.id}
                    getLabel={(item) => item.name}
                    renderItem={(item) => (
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.email ?? item.phone ?? 'No contact details'}
                        </span>
                      </span>
                    )}
                    placeholder={
                      presetId && preset.isLoading ? 'Loading customer…' : 'Choose a customer…'
                    }
                    searchPlaceholder="Search by name or email"
                    emptyText="No customers match."
                    disabled={submitting}
                  />
                </FormField>
                {/* Offset by the label's height so the button lines up with the picker. */}
                <Button
                  type="button"
                  variant="outline"
                  className="sm:mt-5"
                  disabled={submitting}
                  onClick={() => setCustomerFormOpen(true)}
                >
                  <PlusIcon />
                  New customer
                </Button>
              </div>

              {customer && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-sm">
                  <StatusBadge meta={CUSTOMER_TYPE[customer.type]} />
                  <span className="min-w-0 truncate text-muted-foreground">
                    {customer.email ?? customer.phone ?? 'No contact details'} ·{' '}
                    {pluralize(customer.orderCount, 'previous order')}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Products</CardTitle>
              <CardDescription>
                Prices are the current selling prices. Quantities are checked against what is
                available.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <LineItemsEditor
                items={items}
                onChange={changeItems}
                mode="sale"
                errors={lineErrors}
                disabled={submitting}
              />
              {itemsError && (
                <p role="alert" className="text-[0.8125rem] text-danger">
                  {itemsError}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <FormField
                label="Order notes"
                optional
                error={errors.notes?.message}
                hint="Delivery instructions or anything the team should know."
              >
                <Textarea rows={3} disabled={submitting} {...form.register('notes')} />
              </FormField>
            </CardContent>
          </Card>
        </div>

        <Card className="xl:sticky xl:top-24">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Customer</dt>
                <dd className="min-w-0 truncate font-medium text-foreground">
                  {customer?.name ?? EMPTY}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Products</dt>
                <dd className="tabular-nums">{formatNumber(items.length)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">Units</dt>
                <dd className="tabular-nums">{formatNumber(units)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t pt-3">
                <dt className="font-medium text-foreground">Total</dt>
                <dd className="numeral text-2xl leading-8 font-medium text-forest">
                  {money.format(itemsTotal(items))}
                </dd>
              </div>
            </dl>

            <FormError message={formError} />

            <div className="flex flex-col gap-2">
              <Button type="submit" size="lg" loading={submitting}>
                Create order
              </Button>
              {submitting ? (
                <Button type="button" variant="outline" disabled>
                  Cancel
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link to="/orders">Cancel</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </form>

      <CustomerForm
        open={customerFormOpen}
        onOpenChange={setCustomerFormOpen}
        onSaved={selectCustomer}
      />
    </div>
  );
}
