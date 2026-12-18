/** Display references for numbered records: SO-1042, PO-1048, ADJ-1090. */
export const orderCode = (number: number): string => `SO-${number}`;
export const purchaseOrderCode = (number: number): string => `PO-${number}`;
export const adjustmentCode = (number: number): string => `ADJ-${number}`;

/**
 * The record number inside a search term, if the term looks like a reference: "SO-1042",
 * "so1042", "#1042" and "1042" all give 1042. Returns null for anything else.
 */
export function numberFromSearch(search: string, prefix: 'SO' | 'PO' | 'ADJ'): number | null {
  const match = new RegExp(`^#?(?:${prefix}[-\\s]?)?(\\d{1,9})$`, 'i').exec(search.trim());
  return match ? Number(match[1]) : null;
}

export class RefView {
  id: string;
  name: string;
}

export class ProductRefView {
  id: string;
  sku: string;
  name: string;
}

export const REF_SELECT = { id: true, name: true } as const;
export const PRODUCT_REF_SELECT = { id: true, sku: true, name: true } as const;
