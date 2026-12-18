export type ReportFormat = 'csv' | 'pdf';

export interface ReportDefinition {
  key: string;
  name: string;
  description: string;
  /** Limited to the selected period; otherwise a snapshot of now. */
  usesDateRange: boolean;
  formats: ReportFormat[];
}

const BOTH: ReportFormat[] = ['csv', 'pdf'];

export const REPORTS: ReportDefinition[] = [
  {
    key: 'inventory-valuation',
    name: 'Inventory valuation',
    description: 'Every product with stock on hand, its average cost and total value at cost and at retail.',
    usesDateRange: false,
    formats: BOTH,
  },
  {
    key: 'low-stock',
    name: 'Low-stock summary',
    description: 'Products at or below their reorder level, with supplier and units already on order.',
    usesDateRange: false,
    formats: BOTH,
  },
  {
    key: 'sales-by-product',
    name: 'Sales by product',
    description: 'Units sold, revenue, cost of goods and gross margin per product from fulfilled orders.',
    usesDateRange: true,
    formats: BOTH,
  },
  {
    key: 'supplier-deliveries',
    name: 'Supplier delivery log',
    description: 'Purchase orders received in the period: units ordered and received, value, and on-time delivery.',
    usesDateRange: true,
    formats: BOTH,
  },
  {
    key: 'stock-ledger',
    name: 'Stock movement ledger',
    description: 'Every stock change in the period with its reference, quantity, resulting balance and cost.',
    usesDateRange: true,
    formats: BOTH,
  },
  {
    key: 'purchase-orders',
    name: 'Purchase order summary',
    description: 'Purchase orders created in the period with supplier, status, expected date and value.',
    usesDateRange: true,
    formats: BOTH,
  },
  {
    key: 'customers',
    name: 'Customer summary',
    description: 'Every customer with orders placed, total spent and last order date.',
    usesDateRange: false,
    formats: BOTH,
  },
  {
    key: 'stock-adjustments',
    name: 'Stock adjustment log',
    description: 'Adjustments recorded in the period with reason, quantity, status and reviewer.',
    usesDateRange: true,
    formats: BOTH,
  },
];
