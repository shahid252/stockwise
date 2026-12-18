import type { StockMovement } from '@/types/api';

/** Where the record behind a ledger entry lives in the app. */
export function referencePath(reference: NonNullable<StockMovement['reference']>): string {
  switch (reference.kind) {
    case 'ORDER':
      return `/orders/${reference.id}`;
    case 'PURCHASE_ORDER':
      return `/purchase-orders/${reference.id}`;
    case 'ADJUSTMENT':
      // Adjustments have no page of their own; the log is searched by reference.
      return `/stock-adjustments?q=${encodeURIComponent(reference.code)}`;
  }
}
