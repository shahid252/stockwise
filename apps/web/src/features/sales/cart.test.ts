import { describe, expect, it } from 'vitest';
import {
  addProduct,
  bill,
  cartSignature,
  parseDiscountCents,
  parseSavedCart,
  removeLine,
  setNote,
  setQuantity,
  unitCount,
  type CartProduct,
} from './cart';

const phone: CartProduct = {
  id: 'p1',
  sku: 'PH-1',
  name: 'Phone X',
  unitPrice: 20000,
  available: 5,
};
const charger: CartProduct = {
  id: 'c1',
  sku: 'CH-1',
  name: '20W Charger',
  unitPrice: 1499.99,
  available: 3,
};

describe('adding products', () => {
  it('adds a new line with quantity 1, and the same product again raises that line', () => {
    const one = addProduct([], phone);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ productId: 'p1', quantity: 1, unitPrice: 20000 });
    const two = addProduct(one, phone);
    expect(two).toHaveLength(1);
    expect(two[0]?.quantity).toBe(2);
  });

  it('never goes above what is available', () => {
    let lines = addProduct([], { ...charger, available: 2 });
    lines = addProduct(
      addProduct(addProduct(lines, { ...charger, available: 2 }), { ...charger, available: 2 }),
      {
        ...charger,
        available: 2,
      },
    );
    expect(lines[0]?.quantity).toBe(2);
  });

  it('ignores a product that is out of stock', () => {
    expect(addProduct([], { ...phone, available: 0 })).toEqual([]);
  });
});

describe('changing lines', () => {
  const lines = addProduct(addProduct([], phone), charger);

  it('keeps a typed quantity between 1 and the stock', () => {
    expect(setQuantity(lines, 'p1', 0)[0]?.quantity).toBe(1);
    expect(setQuantity(lines, 'p1', 3)[0]?.quantity).toBe(3);
    expect(setQuantity(lines, 'p1', 99)[0]?.quantity).toBe(5);
    expect(setQuantity(lines, 'p1', 2.9)[0]?.quantity).toBe(2);
    expect(setQuantity(lines, 'p1', Number.NaN)[0]?.quantity).toBe(1);
  });

  it('removes a line and edits a note', () => {
    expect(removeLine(lines, 'p1').map((l) => l.productId)).toEqual(['c1']);
    expect(setNote(lines, 'p1', 'IMEI 123')[0]?.note).toBe('IMEI 123');
  });
});

describe('the bill', () => {
  it('adds up exactly, in cents', () => {
    const lines = setQuantity(addProduct(addProduct([], phone), charger), 'c1', 3);
    expect(bill(lines, '')).toEqual({
      subtotal: 2000000 + 449997,
      discount: 0,
      total: 2449997,
      problem: null,
    });
    expect(unitCount(lines)).toBe(4);
  });

  it('takes a discount off the total', () => {
    const lines = addProduct([], phone);
    expect(bill(lines, '500')).toMatchObject({ discount: 50000, total: 1950000, problem: null });
    expect(bill(lines, '250.50')).toMatchObject({ discount: 25050, total: 1974950 });
    expect(bill(lines, '1,000')).toMatchObject({ discount: 100000 });
  });

  it('flags a discount that is larger than the bill or unreadable', () => {
    const lines = addProduct([], charger);
    expect(bill(lines, '5000').problem).toMatch(/more than the bill/);
    expect(bill(lines, 'abc').problem).toMatch(/amount/);
    expect(bill(lines, '-5').problem).toMatch(/amount/);
    expect(bill(lines, '1.234').problem).toMatch(/amount/);
  });

  it('cannot be paid while empty', () => {
    expect(bill([], '').problem).toMatch(/Add a product/);
  });

  it('reads discount text', () => {
    expect(parseDiscountCents('')).toBe(0);
    expect(parseDiscountCents(' 12 ')).toBe(1200);
    expect(parseDiscountCents('0.5')).toBe(50);
    expect(parseDiscountCents('1e3')).toBeNull();
  });
});

describe('saved carts and keys', () => {
  it('survives a round trip and drops damaged data', () => {
    const lines = addProduct([], phone);
    const saved = JSON.stringify({ lines, discount: '100' });
    expect(parseSavedCart(saved)).toEqual({ lines, discount: '100' });
    expect(parseSavedCart('not json')).toEqual({ lines: [], discount: '' });
    expect(
      parseSavedCart(JSON.stringify({ lines: [{ productId: 1 }, ...lines] })).lines,
    ).toHaveLength(1);
    expect(parseSavedCart(null)).toEqual({ lines: [], discount: '' });
  });

  it('gives a different signature when the cart changes', () => {
    const a = addProduct([], phone);
    expect(cartSignature(a, '')).toBe(cartSignature(a, ' '));
    expect(cartSignature(a, '')).not.toBe(cartSignature(addProduct(a, phone), ''));
    expect(cartSignature(a, '')).not.toBe(cartSignature(a, '10'));
  });
});
