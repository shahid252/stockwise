import { useId, type ReactElement, type ReactNode } from 'react';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import { FieldContext } from '@/components/common/field-context';
import { Label } from '@/components/ui/label';

interface FormFieldProps {
  label: string;
  /** The validation message for this field, if any. */
  error?: string;
  /** Guidance shown under the control until there is an error. */
  hint?: ReactNode;
  /** Marks the label "optional". Fields are required unless they say otherwise. */
  optional?: boolean;
  className?: string;
  /** Exactly one control. It receives `id`, `aria-invalid` and `aria-describedby`. */
  children: ReactElement;
}

/**
 * Label, control, hint and error as one unit. The control is wired to its label and messages
 * for screen readers without each form having to manage ids.
 */
export function FormField({ label, error, hint, optional, className, children }: FormFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const hasMessage = Boolean(error || hint);

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id} className="justify-between">
        <span>{label}</span>
        {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
      </Label>
      <FieldContext
        value={{
          id,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': hasMessage ? messageId : undefined,
        }}
      >
        <Slot.Root
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMessage ? messageId : undefined}
        >
          {children}
        </Slot.Root>
      </FieldContext>
      {error ? (
        <p id={messageId} role="alert" className="text-[0.8125rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-[0.8125rem] text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A form-level error (for example "That SKU is already in use") shown above the actions. */
export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-danger/20 bg-danger-soft/60 px-3 py-2.5 text-sm text-danger"
    >
      {message}
    </p>
  );
}
