import { allocateDiscountCents } from './money';

describe('allocateDiscountCents', () => {
  it('gives nothing when there is no discount', () => {
    expect(allocateDiscountCents([1000, 2000], 0)).toEqual([0, 0]);
  });

  it('spreads a discount in proportion to the line totals', () => {
    expect(allocateDiscountCents([1000, 3000], 400)).toEqual([100, 300]);
  });

  it('always adds up to exactly the discount, to the cent', () => {
    for (const [lines, discount] of [
      [[333, 333, 334], 100],
      [[100, 100, 100], 1],
      [[1999, 2501, 777, 4], 1234],
      [[1], 1],
    ] as [number[], number][]) {
      const shares = allocateDiscountCents(lines, discount);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(discount);
      shares.forEach((share, i) => expect(share).toBeLessThanOrEqual(lines[i]!));
    }
  });

  it('can discount the whole bill', () => {
    expect(allocateDiscountCents([500, 700], 1200)).toEqual([500, 700]);
  });
});
