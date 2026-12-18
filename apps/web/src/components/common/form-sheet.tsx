import type { FormEventHandler, ReactNode } from 'react';
import { FormError } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** The form's submit handler (usually `form.handleSubmit(...)`). */
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** A verb that names the result: "Add product", "Save changes". */
  submitLabel: string;
  submitting?: boolean;
  /** A form-level error from the server, shown above the actions. */
  error?: string | null;
  /** The fields. */
  children: ReactNode;
}

/**
 * A create / edit form in a side panel (full screen on phones). Fields scroll; the title and the
 * actions stay in view. The panel cannot be dismissed while a save is in flight.
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel,
  submitting = false,
  error,
  children,
}: FormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <SheetContent side="right" aria-describedby={description ? undefined : ''}>
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 scrollbar-thin">
            {children}
            <FormError message={error} />
          </div>
          <SheetFooter>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {submitLabel}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
