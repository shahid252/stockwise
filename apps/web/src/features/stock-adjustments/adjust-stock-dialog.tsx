import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { ArrowRightIcon, InfoIcon } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { EntityCombobox } from '@/components/common/entity-combobox';
import { FormError, FormField } from '@/components/common/form-field';
import { NumberInput } from '@/components/common/number-input';
import { SelectField } from '@/components/common/select-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { searchProducts } from '@/features/inventory/api';
import { useCreateAdjustment } from '@/features/stock-adjustments/api';
import { errorMessage } from '@/lib/api-client';
import { emptyToNull, MAX_QUANTITY, requiredNumber } from '@/lib/forms';
import { formatNumber } from '@/lib/format';
import { ADJUSTMENT_REASON } from '@/lib/status';
import type { AdjustmentReason, ProductRef } from '@/types/api';

type Direction = 'add' | 'remove';

/** The product being adjusted: enough to label it and preview the new balance. */
export type AdjustableProduct = ProductRef & { quantityOnHand: number };

/** Reasons that make sense for each direction. The API enforces the same pairing. */
const REASONS: Record<Direction, AdjustmentReason[]> = {
  add: ['STOCK_RECEIVED', 'CUSTOMER_RETURN', 'COUNT_CORRECTION', 'OTHER'],
  remove: ['DAMAGED_GOODS', 'THEFT_OR_LOSS', 'COUNT_CORRECTION', 'OTHER'],
};

const schema = z.object({
  quantity: requiredNumber('Enter a quantity').pipe(
    z
      .number()
      .int('Use a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(MAX_QUANTITY, `Quantity cannot exceed ${formatNumber(MAX_QUANTITY)}`),
  ),
  reason: z.string().min(1, 'Choose a reason'),
  note: z.string().max(500, 'Keep the note under 500 characters'),
});

interface AdjustStockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselected product. Leave out to let the person pick one. */
  product?: AdjustableProduct | null;
}

/**
 * Record a manual stock change with its reason. Managers and admins change stock immediately;
 * an adjustment recorded by staff waits for review and changes nothing until it is approved.
 */
export function AdjustStockDialog({ open, onOpenChange, product: preset }: AdjustStockDialogProps) {
  const { can } = useAuth();
  const appliesNow = can('adjustments.review');
  const create = useCreateAdjustment();
  const [product, setProduct] = useState<AdjustableProduct | null>(preset ?? null);
  const [productError, setProductError] = useState<string | null>(null);
  const [direction, setDirection] = useState<Direction>('add');
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { quantity: null, reason: '', note: '' },
  });
  const { errors } = form.formState;
  const quantity = form.watch('quantity');

  // Start clean every time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setProduct(preset ?? null);
    setProductError(null);
    setDirection('add');
    setFormError(null);
    form.reset({ quantity: null, reason: '', note: '' });
  }, [open, preset, form]);

  const changeDirection = (next: Direction) => {
    setDirection(next);
    // Keep the reason only when it is valid for the new direction.
    if (!REASONS[next].includes(form.getValues('reason') as AdjustmentReason)) {
      form.setValue('reason', '');
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (!product) {
      setProductError('Choose a product');
      return;
    }
    if (direction === 'remove' && values.quantity > product.quantityOnHand) {
      form.setError('quantity', {
        message: `Only ${formatNumber(product.quantityOnHand)} on hand — stock cannot go below zero.`,
      });
      return;
    }
    try {
      const adjustment = await create.mutateAsync({
        productId: product.id,
        reason: values.reason as AdjustmentReason,
        quantity: direction === 'add' ? values.quantity : -values.quantity,
        note: emptyToNull(values.note),
      });
      toast.success(
        adjustment.status === 'PENDING'
          ? `${adjustment.code} sent for review`
          : `${adjustment.code} recorded — ${product.name} updated`,
      );
      onOpenChange(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  });

  const signed = quantity === null ? null : direction === 'add' ? quantity : -quantity;
  const balanceAfter = product && signed !== null ? product.quantityOnHand + signed : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Adjust stock</DialogTitle>
            <DialogDescription>
              Record a change that did not come from an order or a purchase order.
            </DialogDescription>
          </DialogHeader>

          <FormField label="Product" error={productError ?? undefined}>
            {preset ? (
              <Input readOnly value={`${preset.name} · ${preset.sku}`} className="bg-muted/60 shadow-none" />
            ) : (
              <EntityCombobox<AdjustableProduct>
                value={product}
                onChange={(next) => {
                  setProduct(next);
                  setProductError(null);
                }}
                search={searchProducts}
                queryKey={['products', 'picker']}
                getId={(item) => item.id}
                getLabel={(item) => item.name}
                renderItem={(item) => (
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate">{item.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.sku}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatNumber(item.quantityOnHand)} on hand
                    </span>
                  </span>
                )}
                placeholder="Choose a product…"
                searchPlaceholder="Search by name or SKU"
                emptyText="No products match."
              />
            )}
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span id="adjust-direction" className="text-sm leading-none font-medium">
                Change
              </span>
              <div
                role="radiogroup"
                aria-labelledby="adjust-direction"
                className="grid h-9 grid-cols-2 rounded-lg bg-muted p-0.5"
              >
                {(['add', 'remove'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={direction === option}
                    onClick={() => changeDirection(option)}
                    className={cn(
                      'rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30',
                      direction === option
                        ? 'bg-background text-forest shadow-card'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {option === 'add' ? 'Add stock' : 'Remove stock'}
                  </button>
                ))}
              </div>
            </div>

            <FormField label="Quantity" error={errors.quantity?.message}>
              <Controller
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <NumberInput
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    min={1}
                    placeholder="0"
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Reason" error={errors.reason?.message}>
            <Controller
              control={form.control}
              name="reason"
              render={({ field }) => (
                <SelectField
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Choose a reason…"
                  options={REASONS[direction].map((reason) => ({
                    value: reason,
                    label: ADJUSTMENT_REASON[reason],
                  }))}
                />
              )}
            />
          </FormField>

          <FormField label="Note" optional error={errors.note?.message}>
            <Textarea
              rows={3}
              placeholder="Anything a reviewer should know"
              {...form.register('note')}
            />
          </FormField>

          {product && balanceAfter !== null && balanceAfter >= 0 && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted px-3 py-2.5 text-sm">
              <span className="text-muted-foreground">On hand</span>
              <span className="font-semibold tabular-nums">{formatNumber(product.quantityOnHand)}</span>
              <ArrowRightIcon className="size-3.5 text-muted-foreground" aria-label="becomes" />
              <span className="font-semibold text-forest tabular-nums">{formatNumber(balanceAfter)}</span>
              {!appliesNow && <span className="text-muted-foreground">once approved</span>}
            </p>
          )}

          {!appliesNow && (
            <p className="flex items-start gap-2 text-[0.8125rem] text-muted-foreground">
              <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              A manager reviews adjustments recorded by staff. Stock changes when it is approved.
            </p>
          )}

          <FormError message={formError} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              {appliesNow ? 'Record adjustment' : 'Send for review'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
