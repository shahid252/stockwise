import { Prisma } from '../generated/prisma/client';

type Numeric = Prisma.Decimal | number | string | null | undefined;

/** A database decimal as a plain number for JSON. Money has two decimals, so this is exact. */
export function num(value: Numeric): number {
  return value === null || value === undefined ? 0 : Number(value);
}

/** Round to cents, half away from zero. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** `quantity × unit` as an exact decimal. */
export function lineTotal(unit: Numeric, quantity: number): Prisma.Decimal {
  return new Prisma.Decimal(unit ?? 0).mul(quantity).toDecimalPlaces(2);
}

/**
 * Moving average cost after receiving `receivedQty` units at `receivedCost` on top of
 * `onHand` units valued at `currentCost`.
 */
export function movingAverageCost(
  onHand: number,
  currentCost: Numeric,
  receivedQty: number,
  receivedCost: Numeric,
): Prisma.Decimal {
  const received = new Prisma.Decimal(receivedCost ?? 0);
  if (onHand <= 0) return received.toDecimalPlaces(2);
  const total = new Prisma.Decimal(currentCost ?? 0).mul(onHand).add(received.mul(receivedQty));
  return total.div(onHand + receivedQty).toDecimalPlaces(2);
}

/**
 * Spread a bill discount over its lines in proportion to each line's total, to the cent, so the
 * shares always add up to exactly the discount (the largest remainders take the spare cents).
 * Amounts are in cents; the result is in cents too.
 */
export function allocateDiscountCents(lineTotalsCents: number[], discountCents: number): number[] {
  const subtotal = lineTotalsCents.reduce((sum, cents) => sum + cents, 0);
  if (discountCents <= 0 || subtotal <= 0) return lineTotalsCents.map(() => 0);
  const exact = lineTotalsCents.map((cents) => (cents * discountCents) / subtotal);
  const shares = exact.map(Math.floor);
  let spare = discountCents - shares.reduce((sum, cents) => sum + cents, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (spare <= 0) break;
    shares[index]! += 1;
    spare -= 1;
  }
  return shares;
}

/** Percentage change from `before` to `after`, or null when there is no baseline. */
export function changePct(before: number, after: number): number | null {
  if (before === 0) return null;
  return Math.round(((after - before) / Math.abs(before)) * 1000) / 10;
}
