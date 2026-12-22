/**
 * The counter cart: pure rules, in whole cents so money is never a floating-point guess.
 * The server repeats every check; these only keep the screen honest while the cashier types.
 */
export interface CartLine {
  productId: string;
  sku: string;
  name: string;
  /** The price shown to the cashier. The server refuses the sale if it has changed. */
  unitPrice: number;
  quantity: number;
  /** What could be sold when this line was added or last refreshed. */
  available: number;
  note: string;
}

export interface CartProduct {
  id: string;
  sku: string;
  name: string;
  unitPrice: number;
  available: number;
}

export const MAX_LINE_QUANTITY = 100_000;

export const toCents = (amount: number): number => Math.round(amount * 100);
export const fromCents = (cents: number): number => cents / 100;

/** Add a product, or one more of it. Never above what is available. */
export function addProduct(lines: readonly CartLine[], product: CartProduct): CartLine[] {
  if (product.available < 1) return [...lines];
  const existing = lines.find((line) => line.productId === product.id);
  if (!existing) {
    return [
      ...lines,
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        unitPrice: product.unitPrice,
        quantity: 1,
        available: product.available,
        note: '',
      },
    ];
  }
  return lines.map((line) =>
    line.productId === product.id
      ? {
          ...line,
          available: product.available,
          unitPrice: product.unitPrice,
          quantity: Math.min(line.quantity + 1, product.available),
        }
      : line,
  );
}

/** Set a line's quantity, kept between 1 and what is available. */
export function setQuantity(
  lines: readonly CartLine[],
  productId: string,
  quantity: number,
): CartLine[] {
  const whole = Number.isFinite(quantity) ? Math.floor(quantity) : 1;
  return lines.map((line) =>
    line.productId === productId
      ? { ...line, quantity: Math.max(1, Math.min(whole, line.available, MAX_LINE_QUANTITY)) }
      : line,
  );
}

export function setNote(lines: readonly CartLine[], productId: string, note: string): CartLine[] {
  return lines.map((line) =>
    line.productId === productId ? { ...line, note: note.slice(0, 200) } : line,
  );
}

export function removeLine(lines: readonly CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

export const lineTotalCents = (line: CartLine): number => toCents(line.unitPrice) * line.quantity;

export function subtotalCents(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotalCents(line), 0);
}

export function unitCount(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

/** Text typed in the discount box to cents. Empty is zero; anything unreadable is null. */
export function parseDiscountCents(text: string): number | null {
  const cleaned = text.replace(/[,\s]/g, '');
  if (cleaned === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

export interface Bill {
  subtotal: number;
  discount: number;
  total: number;
  /** Why the bill cannot be paid yet, if it cannot. */
  problem: string | null;
}

/** The bill in cents. A discount larger than the subtotal is a problem, not silently capped. */
export function bill(lines: readonly CartLine[], discountText: string): Bill {
  const subtotal = subtotalCents(lines);
  const parsed = parseDiscountCents(discountText);
  const discount = parsed ?? 0;
  let problem: string | null = null;
  if (lines.length === 0) problem = 'Add a product to start the bill.';
  else if (parsed === null) problem = 'Enter the discount as an amount, like 250 or 250.50.';
  else if (discount > subtotal) problem = 'The discount cannot be more than the bill.';
  return { subtotal, discount, total: Math.max(0, subtotal - discount), problem };
}

/** A short fingerprint of what is being sold, so a changed cart gets a fresh idempotency key. */
export function cartSignature(lines: readonly CartLine[], discountText: string): string {
  return JSON.stringify([
    lines.map((line) => [line.productId, line.quantity, line.unitPrice, line.note]),
    discountText.trim(),
  ]);
}

/** Read a saved cart defensively: anything odd is dropped rather than trusted. */
export function parseSavedCart(raw: string | null): { lines: CartLine[]; discount: string } {
  if (!raw) return { lines: [], discount: '' };
  try {
    const data = JSON.parse(raw) as { lines?: unknown; discount?: unknown };
    const lines = Array.isArray(data.lines)
      ? data.lines.filter(
          (line): line is CartLine =>
            typeof line === 'object' &&
            line !== null &&
            typeof (line as CartLine).productId === 'string' &&
            typeof (line as CartLine).name === 'string' &&
            typeof (line as CartLine).sku === 'string' &&
            Number.isFinite((line as CartLine).unitPrice) &&
            Number.isInteger((line as CartLine).quantity) &&
            (line as CartLine).quantity >= 1 &&
            Number.isInteger((line as CartLine).available),
        )
      : [];
    return {
      lines: lines.map((line) => ({
        ...line,
        note: typeof line.note === 'string' ? line.note : '',
      })),
      discount: typeof data.discount === 'string' ? data.discount : '',
    };
  } catch {
    return { lines: [], discount: '' };
  }
}
