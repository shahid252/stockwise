import { useState, type FormEvent } from 'react';
import { InfoIcon } from 'lucide-react';
import { toast } from 'sonner';
import { FormError } from '@/components/common/form-field';
import { NumberInput } from '@/components/common/number-input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useReceivePurchaseOrder } from '@/features/purchase-orders/api';
import { errorDetails, errorMessage } from '@/lib/api-client';
import { formatNumber, pluralize } from '@/lib/format';
import type { PurchaseOrder, PurchaseOrderItem } from '@/types/api';

type Quantities = Record<string, number | null>;

/** The problem with one line's received quantity, or null when it is fine. */
function lineError(item: PurchaseOrderItem, received: number | null | undefined): string | null {
  if (received === null || received === undefined) return 'Enter the quantity that arrived (0 if none).';
  if (!Number.isInteger(received) || received < 0) return 'Use a whole number, 0 or more.';
  if (received > item.quantity) {
    return `Only ${formatNumber(item.quantity)} were ordered. Record extra units as a stock adjustment.`;
  }
  return null;
}

interface ReceiveFormProps {
  order: PurchaseOrder;
  receive: ReturnType<typeof useReceivePurchaseOrder>;
  onClose: () => void;
}

/**
 * The dialog body. It is mounted each time the dialog opens, so every delivery starts from the
 * ordered quantities and a refresh of the order in the background cannot reset what was typed.
 */
function ReceiveForm({ order, receive, onClose }: ReceiveFormProps) {
  const [quantities, setQuantities] = useState<Quantities>(() =>
    Object.fromEntries(order.items.map((item) => [item.id, item.quantity])),
  );
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const ordered = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const received = order.items.reduce((sum, item) => sum + (quantities[item.id] ?? 0), 0);
  const short = Math.max(ordered - received, 0);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setServerErrors({});
    if (order.items.some((item) => lineError(item, quantities[item.id]) !== null)) {
      setShowErrors(true);
      return;
    }
    if (received === 0) {
      setFormError('Nothing is marked as received. If the delivery did not arrive, cancel the order instead.');
      return;
    }
    try {
      await receive.mutateAsync({
        items: order.items.map((item) => ({ itemId: item.id, receivedQuantity: quantities[item.id] ?? 0 })),
      });
      toast.success(`${order.code} received — ${pluralize(received, 'unit')} added to stock`);
      onClose();
    } catch (error) {
      // Attach per-line messages (`items.<index>.receivedQuantity`) to their rows when the API sends them.
      const byLine: Record<string, string> = {};
      for (const detail of errorDetails(error)) {
        const index = /^items\.(\d+)/.exec(detail.field ?? '')?.[1];
        const item = index === undefined ? undefined : order.items[Number(index)];
        if (item) byLine[item.id] = detail.message;
      }
      setServerErrors(byLine);
      setFormError(errorMessage(error));
    }
  };

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Receive delivery</DialogTitle>
        <DialogDescription>
          Confirm what arrived for {order.code} from {order.supplier.name}. Lower a quantity if the
          delivery was short.
        </DialogDescription>
      </DialogHeader>

      <div className="overflow-hidden rounded-lg border">
        <ul className="max-h-[45vh] divide-y overflow-y-auto scrollbar-thin">
          {order.items.map((item) => {
            const error =
              serverErrors[item.id] ?? (showErrors ? lineError(item, quantities[item.id]) : null);
            const inputId = `receive-${item.id}`;
            return (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor={inputId} className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {item.product.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.product.sku} · {formatNumber(item.quantity)} ordered
                    </span>
                  </label>
                  <NumberInput
                    id={inputId}
                    value={quantities[item.id] ?? null}
                    onChange={(next) => {
                      setQuantities((current) => ({ ...current, [item.id]: next }));
                      setServerErrors({});
                    }}
                    min={0}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${inputId}-error` : undefined}
                    disabled={receive.isPending}
                    className="h-8 w-24 shrink-0 text-right"
                  />
                </div>
                {error && (
                  <p id={`${inputId}-error`} role="alert" className="mt-2 text-[0.8125rem] text-danger">
                    {error}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t bg-muted/50 px-4 py-3 text-sm"
        >
          <span>
            <span className="font-semibold tabular-nums">{formatNumber(received)}</span>{' '}
            <span className="text-muted-foreground">of {pluralize(ordered, 'unit')} received</span>
          </span>
          {short > 0 && <span className="font-medium text-warning">{formatNumber(short)} short</span>}
        </div>
      </div>

      <p className="flex items-start gap-2 text-[0.8125rem] text-muted-foreground">
        <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Receiving adds these units to stock and updates each product&apos;s average cost. It cannot
        be undone — correct a mistake afterwards with a stock adjustment.
      </p>

      <FormError message={formError} />

      <DialogFooter>
        <Button type="button" variant="outline" disabled={receive.isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={receive.isPending}>
          Receive delivery
        </Button>
      </DialogFooter>
    </form>
  );
}

interface ReceiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PurchaseOrder;
}

/**
 * Record what actually arrived for a purchase order. Every line starts at the ordered quantity;
 * lower it for a short delivery. Receiving adds the units to stock in one step.
 */
export function ReceiveDialog({ open, onOpenChange, order }: ReceiveDialogProps) {
  const receive = useReceivePurchaseOrder(order.id);

  return (
    <Dialog open={open} onOpenChange={(next) => !receive.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <ReceiveForm order={order} receive={receive} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
