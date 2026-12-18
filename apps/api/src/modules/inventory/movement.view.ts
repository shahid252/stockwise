import { adjustmentCode, orderCode, ProductRefView, purchaseOrderCode, RefView } from '../../common/codes';
import { num } from '../../common/money';
import type { AdjustmentReason, Prisma, StockMovementType } from '../../generated/prisma/client';

export class MovementReferenceView {
  kind: 'ORDER' | 'PURCHASE_ORDER' | 'ADJUSTMENT';
  id: string;
  code: string;
}

export class StockMovementView {
  id: string;
  product: ProductRefView;
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  unitCost: number;
  reason: AdjustmentReason | null;
  reference: MovementReferenceView | null;
  createdBy: RefView | null;
  createdAt: Date;
}

export const MOVEMENT_INCLUDE = {
  product: { select: { id: true, sku: true, name: true } },
  salesOrder: { select: { id: true, number: true } },
  purchaseOrder: { select: { id: true, number: true } },
  adjustment: { select: { id: true, number: true } },
  createdBy: { select: { id: true, name: true } },
} as const satisfies Prisma.StockMovementInclude;

type MovementRow = Prisma.StockMovementGetPayload<{ include: typeof MOVEMENT_INCLUDE }>;

export function toMovementView(row: MovementRow): StockMovementView {
  const reference: MovementReferenceView | null = row.salesOrder
    ? { kind: 'ORDER', id: row.salesOrder.id, code: orderCode(row.salesOrder.number) }
    : row.purchaseOrder
      ? { kind: 'PURCHASE_ORDER', id: row.purchaseOrder.id, code: purchaseOrderCode(row.purchaseOrder.number) }
      : row.adjustment
        ? { kind: 'ADJUSTMENT', id: row.adjustment.id, code: adjustmentCode(row.adjustment.number) }
        : null;
  return {
    id: row.id,
    product: row.product,
    type: row.type,
    quantity: row.quantity,
    balanceAfter: row.balanceAfter,
    unitCost: num(row.unitCost),
    reason: row.reason,
    reference,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}
