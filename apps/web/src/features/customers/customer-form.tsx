import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { FormSheet } from '@/components/common/form-sheet';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSaveCustomer } from '@/features/customers/api';
import { applyServerErrors, emptyToNull } from '@/lib/forms';
import type { Customer } from '@/types/api';

const emailRule = z.email();

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter the customer's name")
    .max(120, 'Keep the name under 120 characters'),
  email: z
    .string()
    .trim()
    .max(254, 'Keep the email under 254 characters')
    .refine(
      (value) => value === '' || emailRule.safeParse(value).success,
      'Enter a valid email address',
    ),
  phone: z.string().trim().max(40, 'Keep the phone number under 40 characters'),
  address: z.string().max(300, 'Keep the address under 300 characters'),
  notes: z.string().max(1000, 'Keep the notes under 1,000 characters'),
});

type CustomerValues = z.infer<typeof schema>;

const FIELDS = ['name', 'email', 'phone', 'address', 'notes'] as const;

function toDefaults(customer: Customer | null | undefined): CustomerValues {
  return {
    name: customer?.name ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
    address: customer?.address ?? '',
    notes: customer?.notes ?? '',
  };
}

interface CustomerFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The customer to edit. Leave out to add a new one. */
  customer?: Customer | null;
  /** Called with the saved record, e.g. to select a customer that was just created. */
  onSaved?: (customer: Customer) => void;
}

export function CustomerForm({ open, onOpenChange, customer, onSaved }: CustomerFormProps) {
  const editing = Boolean(customer);
  const save = useSaveCustomer(customer?.id);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<CustomerValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(customer),
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset(toDefaults(customer));
    setFormError(null);
  }, [open, customer, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await save.mutateAsync({
        name: values.name,
        email: emptyToNull(values.email),
        phone: emptyToNull(values.phone),
        address: emptyToNull(values.address),
        notes: emptyToNull(values.notes),
      });
      toast.success(editing ? `${saved.name} saved` : `${saved.name} added`);
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      setFormError(applyServerErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit customer' : 'Add customer'}
      description={
        editing
          ? 'Update contact details. Order history is kept as it is.'
          : 'Customers are records for orders — they do not sign in.'
      }
      // Stop the event here: this sheet can be opened from inside another form (new order).
      onSubmit={(event) => {
        event.stopPropagation();
        void onSubmit(event);
      }}
      submitLabel={editing ? 'Save changes' : 'Add customer'}
      submitting={isSubmitting}
      error={formError}
    >
      <FormField label="Name" error={errors.name?.message}>
        <Input
          autoFocus={!editing}
          placeholder="Full name or business name"
          {...form.register('name')}
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Email" optional error={errors.email?.message}>
          <Input
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="name@example.com"
            {...form.register('email')}
          />
        </FormField>
        <FormField label="Phone" optional error={errors.phone?.message}>
          <Input type="tel" inputMode="tel" autoComplete="off" {...form.register('phone')} />
        </FormField>
      </div>

      <FormField label="Address" optional error={errors.address?.message}>
        <Textarea rows={2} placeholder="Street, city, postal code" {...form.register('address')} />
      </FormField>

      <FormField
        label="Notes"
        optional
        error={errors.notes?.message}
        hint="Visible to your team only."
      >
        <Textarea rows={3} {...form.register('notes')} />
      </FormField>
    </FormSheet>
  );
}
