import { daysUntil } from '@/lib/format';
import type { PurchaseOrderStatus } from '@/types/api';

/** Ordered from the supplier and not yet delivered. Drafts have not been sent, so they are not "open". */
export function isAwaitingDelivery(status: PurchaseOrderStatus): boolean {
  return status === 'CONFIRMED' || status === 'IN_TRANSIT';
}

/** An order still on its way whose expected delivery date has passed. */
export function isOverdue(order: { status: PurchaseOrderStatus; expectedAt: string | null }): boolean {
  return isAwaitingDelivery(order.status) && order.expectedAt !== null && daysUntil(order.expectedAt) < 0;
}
