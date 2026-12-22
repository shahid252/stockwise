import { adjustmentCode, purchaseOrderCode } from '../../common/codes';
import { num } from '../../common/money';
import { type DayRange, dateOnly, localDate, localDateTime } from '../../common/time';
import type { Db } from '../../database/prisma.service';
import type { StoreSettings } from '../../generated/prisma/client';
import { MOVEMENT_INCLUDE, toMovementView } from '../inventory/movement.view';
import { AWAITING_DELIVERY_STATUSES, effectiveReorderLevel, stockStatus } from '../inventory/stock-rules';

export type ColumnKind = 'text' | 'int' | 'money' | 'percent';
export type RawCell = string | number | null;

export interface ReportColumn {
  header: string;
  kind?: ColumnKind;
  /** Relative width in the PDF. */
  width?: number;
  align?: 'left' | 'right';
}

/** Raw rows, plus their print formatting. */
export interface ReportData {
  columns: ReportColumn[];
  rows: RawCell[][];
  totals?: RawCell[];
  emptyMessage?: string;
}

/** Rows already formatted for print. */
export interface ReportTable {
  columns: ReportColumn[];
  rows: string[][];
  totals?: string[];
  emptyMessage?: string;
}

export interface ReportContext {
  db: Db;
  /** Set for reports that use the reporting period. */
  range?: DayRange;
  timeZone: string;
  settings: StoreSettings;
}

const STATUS_LABEL: Record<string, string> = {
  IN_STOCK: 'In stock',
  LOW_STOCK: 'Low stock',
  OUT_OF_STOCK: 'Out of stock',
  DRAFT: 'Draft',
  CONFIRMED: 'Confirmed',
  IN_TRANSIT: 'In transit',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
  PENDING: 'Awaiting review',
  APPROVED: 'Applied',
  REJECTED: 'Rejected',
  PROCESSING: 'Processing',
  FULFILLED: 'Fulfilled',
};

const REASON_LABEL: Record<string, string> = {
  STOCK_RECEIVED: 'Stock received',
  DAMAGED_GOODS: 'Damaged goods',
  COUNT_CORRECTION: 'Count correction',
  CUSTOMER_RETURN: 'Customer return',
  THEFT_OR_LOSS: 'Theft or loss',
  OTHER: 'Other',
};

const MOVEMENT_LABEL: Record<string, string> = {
  OPENING_BALANCE: 'Opening balance',
  PURCHASE_RECEIPT: 'Stock received',
  SALE: 'Order fulfilled',
  ADJUSTMENT: 'Adjustment',
};

const money = (value: number): number => Math.round(value * 100) / 100;
const col = (header: string, kind: ColumnKind = 'text', width = 1): ReportColumn => ({
  header,
  kind,
  width,
  align: kind === 'text' ? 'left' : 'right',
});

function periodWhere(range: DayRange | undefined): { gte: Date; lt: Date } | undefined {
  return range ? { gte: range.start, lt: range.end } : undefined;
}

type Builder = (context: ReportContext) => Promise<ReportData>;

export const REPORT_BUILDERS: Record<string, Builder> = {
  async 'inventory-valuation'({ db }) {
    const products = await db.product.findMany({
      where: { quantityOnHand: { gt: 0 } },
      include: { category: { select: { name: true } } },
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
    });
    let units = 0;
    let atCost = 0;
    let atRetail = 0;
    const rows = products.map((product) => {
      const cost = money(product.quantityOnHand * num(product.costPrice));
      const retail = money(product.quantityOnHand * num(product.unitPrice));
      units += product.quantityOnHand;
      atCost += cost;
      atRetail += retail;
      return [product.sku, product.name, product.category.name, product.quantityOnHand, num(product.costPrice), cost, num(product.unitPrice), retail];
    });
    return {
      columns: [col('SKU', 'text', 1.1), col('Product', 'text', 2.4), col('Category', 'text', 1.4), col('On hand', 'int', 0.8), col('Unit cost', 'money'), col('Value at cost', 'money', 1.2), col('Unit price', 'money'), col('Value at retail', 'money', 1.2)],
      rows,
      totals: ['Total', null, null, units, null, money(atCost), null, money(atRetail)],
      emptyMessage: 'No product has stock on hand.',
    };
  },

  async 'low-stock'({ db, settings }) {
    const products = await db.product.findMany({
      where: { status: 'ACTIVE' },
      include: {
        category: { select: { name: true } },
        supplier: { select: { name: true } },
        purchaseOrderItems: {
          where: { purchaseOrder: { status: { in: [...AWAITING_DELIVERY_STATUSES] } } },
          select: { quantity: true },
        },
      },
      orderBy: [{ quantityOnHand: 'asc' }, { name: 'asc' }],
    });
    const rows = products
      .filter((product) => stockStatus(product.quantityOnHand, product.reorderLevel, settings.defaultReorderThreshold) !== 'IN_STOCK')
      .map((product) => [
        product.sku,
        product.name,
        product.category.name,
        product.supplier?.name ?? null,
        product.quantityOnHand,
        effectiveReorderLevel(product.reorderLevel, settings.defaultReorderThreshold),
        product.purchaseOrderItems.reduce((sum, item) => sum + item.quantity, 0),
        STATUS_LABEL[stockStatus(product.quantityOnHand, product.reorderLevel, settings.defaultReorderThreshold)]!,
      ]);
    return {
      columns: [col('SKU', 'text', 1.1), col('Product', 'text', 2.2), col('Category', 'text', 1.3), col('Supplier', 'text', 1.6), col('On hand', 'int', 0.8), col('Reorder level', 'int', 0.9), col('On order', 'int', 0.8), col('Status', 'text', 1)],
      rows,
      emptyMessage: 'Every active product is above its reorder level.',
    };
  },

  async 'sales-by-product'({ db, range }) {
    const [items, sales] = await Promise.all([
      db.salesOrderItem.findMany({
        where: { order: { status: 'FULFILLED', fulfilledAt: periodWhere(range) } },
        include: { product: { select: { sku: true, name: true, category: { select: { name: true } } } } },
      }),
      db.stockMovement.findMany({
        where: { type: 'SALE', createdAt: periodWhere(range) },
        select: { productId: true, quantity: true, unitCost: true },
      }),
    ]);
    const cogs = new Map<string, number>();
    for (const sale of sales) cogs.set(sale.productId, (cogs.get(sale.productId) ?? 0) + -sale.quantity * num(sale.unitCost));

    const byProduct = new Map<string, { sku: string; name: string; category: string; units: number; revenue: number }>();
    for (const item of items) {
      const entry = byProduct.get(item.productId) ?? { sku: item.product.sku, name: item.product.name, category: item.product.category.name, units: 0, revenue: 0 };
      entry.units += item.quantity;
      // Revenue is what the customer paid: the line total less this line's share of any bill discount.
      entry.revenue += num(item.lineTotal) - num(item.discount);
      byProduct.set(item.productId, entry);
    }
    let units = 0;
    let revenue = 0;
    let cost = 0;
    const rows = [...byProduct.entries()]
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .map(([productId, entry]) => {
        const goods = money(cogs.get(productId) ?? 0);
        units += entry.units;
        revenue += entry.revenue;
        cost += goods;
        const margin = entry.revenue > 0 ? Math.round(((entry.revenue - goods) / entry.revenue) * 1000) / 10 : null;
        return [entry.sku, entry.name, entry.category, entry.units, money(entry.revenue), goods, money(entry.revenue - goods), margin];
      });
    return {
      columns: [col('SKU', 'text', 1.1), col('Product', 'text', 2.4), col('Category', 'text', 1.4), col('Units sold', 'int', 0.9), col('Revenue', 'money', 1.1), col('Cost of goods', 'money', 1.1), col('Gross profit', 'money', 1.1), col('Margin', 'percent', 0.8)],
      rows,
      totals: ['Total', null, null, units, money(revenue), money(cost), money(revenue - cost), revenue > 0 ? Math.round(((revenue - cost) / revenue) * 1000) / 10 : null],
      emptyMessage: 'No orders were fulfilled in this period.',
    };
  },

  async 'supplier-deliveries'({ db, range, timeZone }) {
    const orders = await db.purchaseOrder.findMany({
      where: { status: 'RECEIVED', receivedAt: periodWhere(range) },
      include: { supplier: { select: { name: true } }, items: true },
      orderBy: { receivedAt: 'asc' },
    });
    const rows = orders.map((order) => {
      const ordered = order.items.reduce((sum, item) => sum + item.quantity, 0);
      const received = order.items.reduce((sum, item) => sum + item.receivedQuantity, 0);
      const value = order.items.reduce((sum, item) => sum + item.receivedQuantity * num(item.unitCost), 0);
      const receivedOn = order.receivedAt ? localDate(order.receivedAt, timeZone) : null;
      const expected = dateOnly(order.expectedAt);
      const onTime = expected && receivedOn ? (receivedOn <= expected ? 'Yes' : 'Late') : '—';
      return [purchaseOrderCode(order.number), order.supplier.name, expected, receivedOn, ordered, received, money(value), onTime];
    });
    return {
      columns: [col('PO', 'text', 0.9), col('Supplier', 'text', 2), col('Expected', 'text', 1), col('Received', 'text', 1), col('Units ordered', 'int', 1), col('Units received', 'int', 1), col('Value received', 'money', 1.2), col('On time', 'text', 0.8)],
      rows,
      emptyMessage: 'No purchase orders were received in this period.',
    };
  },

  async 'stock-ledger'({ db, range, timeZone }) {
    const movements = await db.stockMovement.findMany({
      where: { createdAt: periodWhere(range) },
      include: MOVEMENT_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const rows = movements.map((row) => {
      const view = toMovementView(row);
      return [
        localDateTime(view.createdAt, timeZone),
        view.product.sku,
        view.product.name,
        view.type === 'ADJUSTMENT' && view.reason ? REASON_LABEL[view.reason]! : MOVEMENT_LABEL[view.type]!,
        view.reference?.code ?? null,
        view.quantity,
        view.balanceAfter,
        view.unitCost,
        view.createdBy?.name ?? null,
      ];
    });
    return {
      columns: [col('Date', 'text', 1.2), col('SKU', 'text', 1), col('Product', 'text', 2), col('Movement', 'text', 1.2), col('Reference', 'text', 0.9), col('Change', 'int', 0.7), col('Balance', 'int', 0.7), col('Unit cost', 'money', 0.9), col('By', 'text', 1.2)],
      rows,
      emptyMessage: 'No stock moved in this period.',
    };
  },

  async 'purchase-orders'({ db, range, timeZone }) {
    const orders = await db.purchaseOrder.findMany({
      where: { createdAt: periodWhere(range) },
      include: { supplier: { select: { name: true } } },
      orderBy: { number: 'asc' },
    });
    let total = 0;
    const rows = orders.map((order) => {
      if (order.status !== 'CANCELLED') total += num(order.total);
      return [purchaseOrderCode(order.number), order.supplier.name, STATUS_LABEL[order.status]!, localDate(order.createdAt, timeZone), dateOnly(order.expectedAt), order.itemCount, num(order.total)];
    });
    return {
      columns: [col('PO', 'text', 0.9), col('Supplier', 'text', 2.2), col('Status', 'text', 1), col('Created', 'text', 1), col('Expected', 'text', 1), col('Units', 'int', 0.8), col('Total', 'money', 1.1)],
      rows,
      totals: ['Total (excluding cancelled)', null, null, null, null, null, money(total)],
      emptyMessage: 'No purchase orders were created in this period.',
    };
  },

  async customers({ db, timeZone }) {
    const customers = await db.customer.findMany({ orderBy: [{ totalSpent: 'desc' }, { name: 'asc' }] });
    const rows = customers.map((customer) => [
      customer.name,
      customer.email,
      customer.phone,
      customer.orderCount,
      num(customer.totalSpent),
      customer.lastOrderAt ? localDate(customer.lastOrderAt, timeZone) : null,
      customer.orderCount >= 2 ? 'Returning' : 'New',
    ]);
    return {
      columns: [col('Customer', 'text', 1.8), col('Email', 'text', 2), col('Phone', 'text', 1.2), col('Orders', 'int', 0.7), col('Total spent', 'money', 1.1), col('Last order', 'text', 1), col('Type', 'text', 0.8)],
      rows,
      emptyMessage: 'There are no customers yet.',
    };
  },

  async 'stock-adjustments'({ db, range, timeZone }) {
    const adjustments = await db.stockAdjustment.findMany({
      where: { createdAt: periodWhere(range) },
      include: {
        product: { select: { sku: true, name: true } },
        createdBy: { select: { name: true } },
        reviewedBy: { select: { name: true } },
      },
      orderBy: { number: 'asc' },
    });
    const rows = adjustments.map((adjustment) => [
      adjustmentCode(adjustment.number),
      localDateTime(adjustment.createdAt, timeZone),
      adjustment.product.sku,
      adjustment.product.name,
      REASON_LABEL[adjustment.reason]!,
      adjustment.quantity,
      STATUS_LABEL[adjustment.status]!,
      adjustment.createdBy?.name ?? null,
      adjustment.reviewedBy?.name ?? null,
      adjustment.note,
    ]);
    return {
      columns: [col('Reference', 'text', 0.9), col('Recorded', 'text', 1.2), col('SKU', 'text', 1), col('Product', 'text', 1.8), col('Reason', 'text', 1.2), col('Quantity', 'int', 0.7), col('Status', 'text', 1), col('Recorded by', 'text', 1.1), col('Reviewed by', 'text', 1.1), col('Note', 'text', 1.8)],
      rows,
      emptyMessage: 'No adjustments were recorded in this period.',
    };
  },
};

/** Currency text that the PDF's built-in font can draw (falls back to the ISO code). */
export function printableMoney(currency: string): (value: number) => string {
  const symbol = new Intl.NumberFormat('en-US', { style: 'currency', currency });
  const code = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' });
  const sample = symbol.format(1);
  const drawable = [...sample].every((char) => char.charCodeAt(0) <= 0xff || char === '€');
  return (value) => (drawable ? symbol : code).format(value);
}

/** Format raw cells for print. */
export function toPrintTable(data: ReportData, currency: string): ReportTable {
  const formatMoney = printableMoney(currency);
  const integer = new Intl.NumberFormat('en-US');
  const format = (cell: RawCell, kind: ColumnKind = 'text'): string => {
    if (cell === null || cell === '') return kind === 'text' ? '—' : '';
    if (typeof cell === 'string') return cell;
    if (kind === 'money') return formatMoney(cell);
    if (kind === 'percent') return `${cell.toFixed(1)}%`;
    return integer.format(cell);
  };
  return {
    columns: data.columns,
    rows: data.rows.map((row) => row.map((cell, index) => format(cell, data.columns[index]?.kind))),
    totals: data.totals?.map((cell, index) => (cell === null ? '' : format(cell, data.columns[index]?.kind))),
    emptyMessage: data.emptyMessage,
  };
}

