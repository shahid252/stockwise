import type { Prisma } from '../../generated/prisma/client';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type StockFilter = StockStatus | 'ATTENTION';

/** The reorder level that applies: the product's own, or the workspace default. */
export function effectiveReorderLevel(reorderLevel: number | null, defaultThreshold: number): number {
  return reorderLevel ?? defaultThreshold;
}

/** Out of stock at zero; low stock at or below the reorder level; otherwise in stock. */
export function stockStatus(quantity: number, reorderLevel: number | null, defaultThreshold: number): StockStatus {
  if (quantity <= 0) return 'OUT_OF_STOCK';
  return quantity <= effectiveReorderLevel(reorderLevel, defaultThreshold) ? 'LOW_STOCK' : 'IN_STOCK';
}

/**
 * The same rule as `stockStatus`, as a database filter. `reorderLevelField` is Prisma's
 * reference to the column (`prisma.product.fields.reorderLevel`), which lets the database
 * compare on-hand stock with each product's own level.
 */
export function stockWhere(
  filter: StockFilter,
  defaultThreshold: number,
  reorderLevelField: Prisma.IntFieldRefInput<'Product'>,
): Prisma.ProductWhereInput {
  const atOrBelow: Prisma.ProductWhereInput = {
    OR: [
      { reorderLevel: null, quantityOnHand: { lte: defaultThreshold } },
      { reorderLevel: { not: null }, quantityOnHand: { lte: reorderLevelField } },
    ],
  };
  switch (filter) {
    case 'OUT_OF_STOCK':
      return { quantityOnHand: { lte: 0 } };
    case 'LOW_STOCK':
      return { AND: [{ quantityOnHand: { gt: 0 } }, atOrBelow] };
    case 'ATTENTION':
      return { OR: [{ quantityOnHand: { lte: 0 } }, atOrBelow] };
    case 'IN_STOCK':
      return { AND: [{ quantityOnHand: { gt: 0 } }, { NOT: atOrBelow }] };
  }
}

/** Purchase orders that are still in play: not yet received or cancelled. */
export const OPEN_PO_STATUSES = ['DRAFT', 'CONFIRMED', 'IN_TRANSIT'] as const;
/** Purchase orders the supplier has been asked to deliver: stock that is on its way. */
export const AWAITING_DELIVERY_STATUSES = ['CONFIRMED', 'IN_TRANSIT'] as const;
