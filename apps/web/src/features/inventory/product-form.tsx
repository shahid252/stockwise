import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { EntityCombobox } from '@/components/common/entity-combobox';
import { FormField } from '@/components/common/form-field';
import { FormSheet } from '@/components/common/form-sheet';
import { NumberInput } from '@/components/common/number-input';
import { SelectField } from '@/components/common/select-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCategories, useCreateProduct, useUpdateProduct } from '@/features/inventory/api';
import { useSettings } from '@/features/settings/api';
import { searchSuppliers } from '@/features/suppliers/api';
import { applyServerErrors, emptyToNull, MAX_MONEY, MAX_QUANTITY, requiredNumber } from '@/lib/forms';
import type { Product, Ref } from '@/types/api';

const money = (missing: string) =>
  requiredNumber(missing).pipe(
    z.number().min(0, 'Cannot be negative').max(MAX_MONEY, 'That amount is too large'),
  );

const quantity = z
  .number()
  .int('Use a whole number')
  .min(0, 'Cannot be negative')
  .max(MAX_QUANTITY, 'That quantity is too large')
  .nullable();

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a product name').max(120, 'Keep the name under 120 characters'),
  sku: z
    .string()
    .trim()
    .min(1, 'Enter a SKU')
    .max(40, 'Keep the SKU under 40 characters')
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Use letters, numbers, dots, dashes or underscores'),
  categoryId: z.string().min(1, 'Choose a category'),
  unitPrice: money('Enter the selling price'),
  costPrice: money('Enter the cost per unit'),
  initialQuantity: quantity,
  reorderLevel: quantity,
  description: z.string().max(1000, 'Keep the description under 1,000 characters'),
});

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

const FIELDS = ['name', 'sku', 'categoryId', 'unitPrice', 'costPrice', 'initialQuantity', 'reorderLevel', 'description'] as const;

function toDefaults(product: Product | null | undefined): FormInput {
  return {
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    categoryId: product?.category.id ?? '',
    unitPrice: product?.unitPrice ?? null,
    costPrice: product?.costPrice ?? null,
    initialQuantity: null,
    reorderLevel: product?.reorderLevel ?? null,
    description: product?.description ?? '',
  };
}

interface ProductFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The product to edit. Leave out to add a new one. */
  product?: Product | null;
}

export function ProductForm({ open, onOpenChange, product }: ProductFormProps) {
  const editing = Boolean(product);
  const categories = useCategories();
  const settings = useSettings();
  const create = useCreateProduct();
  const update = useUpdateProduct(product?.id ?? '');
  const [supplier, setSupplier] = useState<Ref | null>(product?.supplier ?? null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(product),
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset(toDefaults(product));
    setSupplier(product?.supplier ?? null);
    setFormError(null);
  }, [open, product, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const shared = {
      name: values.name,
      sku: values.sku,
      categoryId: values.categoryId,
      supplierId: supplier?.id ?? null,
      unitPrice: values.unitPrice,
      costPrice: values.costPrice,
      reorderLevel: values.reorderLevel,
      description: emptyToNull(values.description),
    };
    try {
      if (editing) {
        await update.mutateAsync(shared);
        toast.success(`${values.name} saved`);
      } else {
        await create.mutateAsync({ ...shared, initialQuantity: values.initialQuantity ?? 0 });
        toast.success(`${values.name} added to the catalog`);
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(applyServerErrors(error, form.setError, FIELDS));
    }
  });

  const defaultThreshold = settings.data?.defaultReorderThreshold;
  const currency = settings.data?.currency ?? 'USD';

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit product' : 'Add product'}
      description={
        editing
          ? 'Stock on hand is not edited here — record an adjustment to change it.'
          : 'Add an item to the catalog and set its opening stock.'
      }
      onSubmit={(event) => void onSubmit(event)}
      submitLabel={editing ? 'Save changes' : 'Add product'}
      submitting={isSubmitting}
      error={formError}
    >
      <FormField label="Product name" error={errors.name?.message}>
        <Input autoFocus={!editing} placeholder="e.g. Organic cotton tee" {...form.register('name')} />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="SKU" error={errors.sku?.message} hint="The unique code on labels and orders.">
          <Input placeholder="e.g. TEE-ORG-M" autoCapitalize="characters" {...form.register('sku')} />
        </FormField>
        <FormField label="Category" error={errors.categoryId?.message}>
          <Controller
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <SelectField
                value={field.value}
                onChange={field.onChange}
                placeholder={categories.isLoading ? 'Loading…' : 'Choose a category…'}
                disabled={categories.isLoading}
                options={(categories.data?.data ?? []).map((category) => ({
                  value: category.id,
                  label: category.name,
                }))}
              />
            )}
          />
        </FormField>
      </div>

      <FormField label="Supplier" optional hint="Used to pre-fill purchase orders for this product.">
        <EntityCombobox<Ref>
          value={supplier}
          onChange={setSupplier}
          search={searchSuppliers}
          queryKey={['suppliers', 'picker']}
          getId={(item) => item.id}
          getLabel={(item) => item.name}
          placeholder="No supplier"
          searchPlaceholder="Search suppliers"
          emptyText="No suppliers match."
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label={`Selling price (${currency})`} error={errors.unitPrice?.message}>
          <Controller
            control={form.control}
            name="unitPrice"
            render={({ field }) => (
              <NumberInput
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                decimal
                min={0}
                placeholder="0.00"
              />
            )}
          />
        </FormField>
        <FormField
          label={`Cost per unit (${currency})`}
          error={errors.costPrice?.message}
          hint={editing ? 'Changing this re-values the stock on hand.' : undefined}
        >
          <Controller
            control={form.control}
            name="costPrice"
            render={({ field }) => (
              <NumberInput
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                decimal
                min={0}
                placeholder="0.00"
              />
            )}
          />
        </FormField>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {!editing && (
          <FormField label="Opening stock" optional error={errors.initialQuantity?.message}>
            <Controller
              control={form.control}
              name="initialQuantity"
              render={({ field }) => (
                <NumberInput
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  min={0}
                  placeholder="0"
                />
              )}
            />
          </FormField>
        )}
        <FormField
          label="Reorder level"
          optional
          error={errors.reorderLevel?.message}
          hint={
            defaultThreshold === undefined
              ? 'Leave empty to use the workspace default.'
              : `Leave empty to use the workspace default (${defaultThreshold}).`
          }
        >
          <Controller
            control={form.control}
            name="reorderLevel"
            render={({ field }) => (
              <NumberInput
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                min={0}
                placeholder={defaultThreshold === undefined ? '' : String(defaultThreshold)}
              />
            )}
          />
        </FormField>
      </div>

      <FormField label="Description" optional error={errors.description?.message}>
        <Textarea rows={3} {...form.register('description')} />
      </FormField>
    </FormSheet>
  );
}
