/**
 * The API contract as the web app sees it. These types mirror the JSON the NestJS API returns
 * (see apps/api) — keep both sides in step when a response shape changes.
 */

// ── Shared ───────────────────────────────────────────────────────────────────

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export type SortOrder = 'asc' | 'desc';

export interface ListParams {
  page?: number;
  pageSize?: number;
  sort?: string;
  order?: SortOrder;
  search?: string;
}

export interface DateRangeParams {
  /** Inclusive, `YYYY-MM-DD`, in the viewer's time zone. */
  from?: string;
  to?: string;
}

export interface Ref {
  id: string;
  name: string;
}

export interface ProductRef {
  id: string;
  sku: string;
  name: string;
}

// ── Users and auth ───────────────────────────────────────────────────────────

export type UserRole = 'ADMIN' | 'MANAGER' | 'STAFF';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuthSession {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: User;
}

// ── Settings ─────────────────────────────────────────────────────────────────

export interface StoreSettings {
  storeName: string;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
  logoDataUrl: string | null;
  lowStockAlertsEnabled: boolean;
  defaultReorderThreshold: number;
  updatedAt: string;
}

// ── Catalog ──────────────────────────────────────────────────────────────────

export interface Category {
  id: string;
  name: string;
  description: string | null;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export type SupplierStatus = 'ACTIVE' | 'INACTIVE';

export interface Supplier {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  leadTimeDays: number | null;
  status: SupplierStatus;
  notes: string | null;
  productCount: number;
  openPurchaseOrderCount: number;
  lastDeliveryAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierStats {
  active: number;
  total: number;
  openPurchaseOrders: number;
  arrivingSoon: number;
  avgLeadTimeDays: number | null;
  productsDueToReorder: number;
}

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type ProductStatus = 'ACTIVE' | 'ARCHIVED';

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  category: Ref;
  supplier: Ref | null;
  unitPrice: number;
  costPrice: number;
  quantityOnHand: number;
  /** Units claimed by open (pending or processing) orders. */
  committedQuantity: number;
  /** On hand minus committed: what a new order can still take. */
  availableQuantity: number;
  /** The product's own reorder level, or null when it follows the workspace default. */
  reorderLevel: number | null;
  /** The level actually applied: the product's own, or the workspace default. */
  effectiveReorderLevel: number;
  stockStatus: StockStatus;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetail extends Product {
  /** Units on confirmed or in-transit purchase orders. */
  onOrderQuantity: number;
  stockValue: number;
}

export interface ProductStats {
  products: number;
  categories: number;
  lowStock: number;
  outOfStock: number;
  /** Low or out-of-stock products that no open purchase order covers yet. */
  notOnOrder: number;
  inventoryValue: number;
}

// ── Customers and orders ─────────────────────────────────────────────────────

export type CustomerType = 'NEW' | 'RETURNING';

export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  /** What the customer owes on udhaar now; null if they never took udhaar. */
  udhaarBalance: number | null;
  type: CustomerType;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerStats {
  total: number;
  returningPct: number | null;
  avgOrderValue: number | null;
  newThisMonth: number;
}

export type SalesOrderStatus = 'PENDING' | 'PROCESSING' | 'FULFILLED' | 'CANCELLED';

export interface SalesOrderSummary {
  id: string;
  number: number;
  /** Display reference, e.g. `SO-1042`. */
  code: string;
  /** Empty for a walk-in cash sale. */
  customer: Ref | null;
  status: SalesOrderStatus;
  /** Total units across all lines. */
  itemCount: number;
  total: number;
  placedAt: string;
  fulfilledAt: string | null;
  cancelledAt: string | null;
}

export interface SalesOrderItem {
  id: string;
  product: ProductRef & { quantityOnHand: number };
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** This line's share of the whole-bill discount. */
  discount: number;
  note: string | null;
}

export interface SalesOrder extends SalesOrderSummary {
  notes: string | null;
  subtotal: number;
  discount: number;
  paymentType: 'CASH' | 'UDHAAR' | null;
  /** For an udhaar sale: what the customer owed before and after it. */
  udhaar: { previousBalance: number; newBalance: number } | null;
  items: SalesOrderItem[];
  createdBy: Ref | null;
}

export interface SalesOrderStats {
  today: number;
  todayChangePct: number | null;
  pending: number;
  processing: number;
  fulfilledThisMonth: number;
}

// ── Purchase orders ──────────────────────────────────────────────────────────

export type PurchaseOrderStatus = 'DRAFT' | 'CONFIRMED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseOrderSummary {
  id: string;
  number: number;
  /** Display reference, e.g. `PO-1048`. */
  code: string;
  supplier: Ref;
  status: PurchaseOrderStatus;
  /** Total units ordered across all lines. */
  itemCount: number;
  total: number;
  expectedAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
}

export interface PurchaseOrderItem {
  id: string;
  product: ProductRef;
  quantity: number;
  receivedQuantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder extends PurchaseOrderSummary {
  notes: string | null;
  items: PurchaseOrderItem[];
  createdBy: Ref | null;
}

export interface PurchaseOrderStats {
  open: number;
  suppliersWithOpen: number;
  awaitingDelivery: number;
  dueThisWeek: number;
  unitsOnOrder: number;
  spendThisMonth: number;
}

// ── Stock ────────────────────────────────────────────────────────────────────

export type AdjustmentReason =
  | 'STOCK_RECEIVED'
  | 'DAMAGED_GOODS'
  | 'COUNT_CORRECTION'
  | 'CUSTOMER_RETURN'
  | 'THEFT_OR_LOSS'
  | 'OTHER';

export type AdjustmentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface StockAdjustment {
  id: string;
  number: number;
  /** Display reference, e.g. `ADJ-1090`. */
  code: string;
  product: ProductRef;
  reason: AdjustmentReason;
  /** Signed: positive adds stock, negative removes it. */
  quantity: number;
  note: string | null;
  status: AdjustmentStatus;
  createdBy: Ref | null;
  reviewedBy: Ref | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StockAdjustmentStats {
  today: number;
  unitsAdded: number;
  unitsRemoved: number;
  awaitingReview: number;
}

export type StockMovementType = 'OPENING_BALANCE' | 'PURCHASE_RECEIPT' | 'SALE' | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  product: ProductRef;
  type: StockMovementType;
  /** Signed quantity. */
  quantity: number;
  balanceAfter: number;
  unitCost: number;
  /** Set for adjustments: why the stock changed. */
  reason: AdjustmentReason | null;
  /** The order, purchase order or adjustment that caused the movement. */
  reference: { kind: 'ORDER' | 'PURCHASE_ORDER' | 'ADJUSTMENT'; id: string; code: string } | null;
  createdBy: Ref | null;
  createdAt: string;
}

// ── Analytics ────────────────────────────────────────────────────────────────

export interface OverviewStats {
  inventoryValue: { value: number; changePct: number | null };
  products: { total: number; addedThisMonth: number };
  lowStock: { count: number; outOfStock: number };
  ordersToday: { count: number; changePct: number | null };
  openPurchaseOrders: { count: number; dueSoon: number };
}

export type TurnoverRating = 'HEALTHY' | 'MODERATE' | 'SLOW';

export interface AnalyticsSummary {
  inventoryValue: { value: number; changePct: number | null };
  unitsOnHand: { units: number; skus: number };
  turnover: { rate: number | null; rating: TurnoverRating | null };
  sellThrough: { pct: number | null; unitsSold: number };
}

export interface ValueTrend {
  points: { date: string; value: number }[];
  current: number;
  changePct: number | null;
}

export interface StockByCategory {
  total: number;
  categories: { categoryId: string; name: string; value: number; units: number; pct: number }[];
}

export interface StockMovementSeries {
  days: { date: string; received: number; shipped: number }[];
  totals: { received: number; shipped: number };
}

export interface WorkspaceSummary {
  lowStock: number;
  outOfStock: number;
  openPurchaseOrders: number;
  awaitingDelivery: number;
  activeSuppliers: number;
  customers: number;
  adjustmentsToday: number;
  adjustmentsAwaitingReview: number;
  reports: number;
  teamMembers: number;
}

// ── Reports ──────────────────────────────────────────────────────────────────

export type ReportFormat = 'csv' | 'pdf';

export interface ReportDefinition {
  key: string;
  name: string;
  description: string;
  /** Whether the report is limited to the selected date range. */
  usesDateRange: boolean;
  formats: ReportFormat[];
  updatedAt: string | null;
}

export interface ReportsOverview {
  reports: ReportDefinition[];
  stats: {
    reportCount: number;
    inventoryValue: number;
    lowStockItems: number;
    salesThisMonth: number;
    salesChangePct: number | null;
  };
}

export type ExportDataset = 'products' | 'suppliers' | 'customers' | 'orders' | 'purchase-orders';

// ── Notifications and search ─────────────────────────────────────────────────

export type NotificationType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ADJUSTMENT_REVIEW';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  /** In-app path to open, e.g. `/inventory/<id>`. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SearchResults {
  products: (ProductRef & { stockStatus: StockStatus; quantityOnHand: number })[];
  orders: { id: string; code: string; customerName: string; status: SalesOrderStatus }[];
  purchaseOrders: { id: string; code: string; supplierName: string; status: PurchaseOrderStatus }[];
  suppliers: Ref[];
  customers: (Ref & { email: string | null })[];
}

// ── Udhaar (customer credit) ─────────────────────────────────────────────────

export interface UdhaarCustomer {
  id: string;
  name: string;
  phone: string | null;
  /** What this customer owes now. */
  balance: number;
}

export interface UdhaarList {
  customers: UdhaarCustomer[];
  totalOutstanding: number;
}

export type LedgerEntryType = 'UDHAAR_SALE' | 'PAYMENT' | 'CORRECTION';

export interface StatementEntry {
  id: string;
  type: LedgerEntryType;
  /** Signed: sales and upward corrections are positive, payments negative. */
  amount: number;
  balanceAfter: number;
  note: string | null;
  at: string;
  order: { id: string; code: string } | null;
  by: string | null;
}

export interface Statement {
  customer: { id: string; name: string; phone: string | null };
  month: string;
  months: string[];
  openingBalance: number;
  salesTotal: number;
  paymentsTotal: number;
  correctionsTotal: number;
  closingBalance: number;
  currentBalance: number;
  entries: StatementEntry[];
}

export interface LedgerResult {
  id: string;
  previousBalance: number;
  newBalance: number;
}
