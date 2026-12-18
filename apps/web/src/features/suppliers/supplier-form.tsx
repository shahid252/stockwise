import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { FormSheet } from '@/components/common/form-sheet';
import { NumberInput } from '@/components/common/number-input';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSaveSupplier } from '@/features/suppliers/api';
import { applyServerErrors, emptyToNull } from '@/lib/forms';
import type { Supplier } from '@/types/api';

const MAX_LEAD_TIME_DAYS = 365;

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the supplier name').max(120, 'Keep the name under 120 characters'),
  contactName: z.string().max(120, 'Keep the contact name under 120 characters'),
  email: z
    .string()
    .trim()
    .max(254, 'That email address is too long')
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address'),
  phone: z.string().max(40, 'Keep the phone number under 40 characters'),
  address: z.string().max(300, 'Keep the address under 300 characters'),
  leadTimeDays: z
    .number()
    .int('Use a whole number of days')
    .min(0, 'Cannot be negative')
    .max(MAX_LEAD_TIME_DAYS, `Lead time cannot exceed ${MAX_LEAD_TIME_DAYS} days`)
    .nullable(),
  notes: z.string().max(1000, 'Keep the notes under 1,000 characters'),
});

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

const FIELDS = ['name', 'contactName', 'email', 'phone', 'address', 'leadTimeDays', 'notes'] as const;

function toDefaults(supplier: Supplier | null | undefined): FormInput {
  return {
    name: supplier?.name ?? '',
    contactName: supplier?.contactName ?? '',
    email: supplier?.email ?? '',
    phone: supplier?.phone ?? '',
    address: supplier?.address ?? '',
    leadTimeDays: supplier?.leadTimeDays ?? null,
    notes: supplier?.notes ?? '',
  };
}

interface SupplierFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The supplier to edit. Leave out to add a new one. */
  supplier?: Supplier | null;
}

export function SupplierForm({ open, onOpenChange, supplier }: SupplierFormProps) {
  const editing = Boolean(supplier);
  const save = useSaveSupplier(supplier?.id);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(supplier),
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset(toDefaults(supplier));
    setFormError(null);
  }, [open, supplier, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync({
        name: values.name,
        contactName: emptyToNull(values.contactName),
        email: emptyToNull(values.email),
        phone: emptyToNull(values.phone),
        address: emptyToNull(values.address),
        leadTimeDays: values.leadTimeDays,
        notes: emptyToNull(values.notes),
      });
      toast.success(editing ? `${values.name} saved` : `${values.name} added to the directory`);
      onOpenChange(false);
    } catch (error) {
      setFormError(applyServerErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit supplier' : 'Add supplier'}
      description={
        editing
          ? 'Update how to reach this supplier and how long they take to deliver.'
          : 'Add a vendor you buy stock from. Only the name is required.'
      }
      onSubmit={(event) => void onSubmit(event)}
      submitLabel={editing ? 'Save changes' : 'Add supplier'}
      submitting={isSubmitting}
      error={formError}
    >
      <FormField label="Supplier name" error={errors.name?.message}>
        <Input autoFocus={!editing} placeholder="e.g. Northwind Textiles" {...form.register('name')} />
      </FormField>

      <FormField label="Contact name" optional error={errors.contactName?.message}>
        <Input autoComplete="off" placeholder="Who you usually deal with" {...form.register('contactName')} />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Email" optional error={errors.email?.message}>
          <Input
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="orders@supplier.com"
            {...form.register('email')}
          />
        </FormField>
        <FormField label="Phone" optional error={errors.phone?.message}>
          <Input type="tel" inputMode="tel" autoComplete="off" {...form.register('phone')} />
        </FormField>
      </div>

      <FormField label="Address" optional error={errors.address?.message}>
        <Textarea rows={2} {...form.register('address')} />
      </FormField>

      <FormField
        label="Lead time (days)"
        optional
        error={errors.leadTimeDays?.message}
        hint="Typical number of days from placing an order to delivery."
      >
        <Controller
          control={form.control}
          name="leadTimeDays"
          render={({ field }) => (
            <NumberInput
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              min={0}
              placeholder="e.g. 7"
              className="sm:max-w-40"
            />
          )}
        />
      </FormField>

      <FormField label="Notes" optional error={errors.notes?.message}>
        <Textarea rows={3} placeholder="Payment terms, minimum order, delivery days…" {...form.register('notes')} />
      </FormField>
    </FormSheet>
  );
}
