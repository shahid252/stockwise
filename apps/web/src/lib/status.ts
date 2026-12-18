import type { BadgeTone } from '@/components/ui/badge';
import type {
  AdjustmentReason,
  AdjustmentStatus,
  CustomerType,
  ProductStatus,
  PurchaseOrderStatus,
  SalesOrderStatus,
  StockMovementType,
  StockStatus,
  SupplierStatus,
  TurnoverRating,
  UserRole,
  UserStatus,
} from '@/types/api';

/**
 * The words and tones for every status in the product, in one place, so the same state always
 * reads and looks the same on every screen.
 */
interface StatusMeta {
  label: string;
  tone: BadgeTone;
}

export const STOCK_STATUS: Record<StockStatus, StatusMeta> = {
  IN_STOCK: { label: 'In stock', tone: 'success' },
  LOW_STOCK: { label: 'Low stock', tone: 'warning' },
  OUT_OF_STOCK: { label: 'Out of stock', tone: 'danger' },
};

export const PRODUCT_STATUS: Record<ProductStatus, StatusMeta> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export const ORDER_STATUS: Record<SalesOrderStatus, StatusMeta> = {
  PENDING: { label: 'Pending', tone: 'warning' },
  PROCESSING: { label: 'Processing', tone: 'info' },
  FULFILLED: { label: 'Fulfilled', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const PURCHASE_ORDER_STATUS: Record<PurchaseOrderStatus, StatusMeta> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  IN_TRANSIT: { label: 'In transit', tone: 'info' },
  RECEIVED: { label: 'Received', tone: 'secondary' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const SUPPLIER_STATUS: Record<SupplierStatus, StatusMeta> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
};

export const CUSTOMER_TYPE: Record<CustomerType, StatusMeta> = {
  NEW: { label: 'New', tone: 'info' },
  RETURNING: { label: 'Returning', tone: 'success' },
};

export const ADJUSTMENT_STATUS: Record<AdjustmentStatus, StatusMeta> = {
  PENDING: { label: 'Awaiting review', tone: 'warning' },
  APPROVED: { label: 'Applied', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'neutral' },
};

export const USER_STATUS: Record<UserStatus, StatusMeta> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  DISABLED: { label: 'Deactivated', tone: 'neutral' },
};

export const USER_ROLE: Record<UserRole, { label: string; description: string }> = {
  ADMIN: {
    label: 'Admin',
    description: 'Full access, including workspace settings and team management.',
  },
  MANAGER: {
    label: 'Manager',
    description: 'Manages products, suppliers and purchasing, approves adjustments, runs reports.',
  },
  STAFF: {
    label: 'Staff',
    description: 'Creates orders and records adjustments, which a manager reviews.',
  },
};

export const ADJUSTMENT_REASON: Record<AdjustmentReason, string> = {
  STOCK_RECEIVED: 'Stock received',
  DAMAGED_GOODS: 'Damaged goods',
  COUNT_CORRECTION: 'Count correction',
  CUSTOMER_RETURN: 'Customer return',
  THEFT_OR_LOSS: 'Theft or loss',
  OTHER: 'Other',
};

export const MOVEMENT_TYPE: Record<StockMovementType, string> = {
  OPENING_BALANCE: 'Opening balance',
  PURCHASE_RECEIPT: 'Stock received',
  SALE: 'Order fulfilled',
  ADJUSTMENT: 'Adjustment',
};

export const TURNOVER_RATING: Record<TurnoverRating, string> = {
  HEALTHY: 'Healthy',
  MODERATE: 'Moderate',
  SLOW: 'Slow moving',
};

/** The label shown for a ledger entry: the adjustment reason when there is one. */
export function movementLabel(type: StockMovementType, reason: AdjustmentReason | null): string {
  return type === 'ADJUSTMENT' && reason ? ADJUSTMENT_REASON[reason] : MOVEMENT_TYPE[type];
}
