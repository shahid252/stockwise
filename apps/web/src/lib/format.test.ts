import { describe, expect, it } from 'vitest';
import {
  formatDateOnly,
  formatMoney,
  formatMoneyCompact,
  formatSignedPercent,
  formatSignedQuantity,
  initials,
  pluralize,
} from './format';

describe('formatters', () => {
  it('formats money in the workspace currency', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney(10, 'EUR')).toBe('€10.00');
  });

  it('keeps compact money readable at every size', () => {
    expect(formatMoneyCompact(664.8)).toBe('$665');
    expect(formatMoneyCompact(48_290)).toBe('$48.3k');
  });

  it('signs percentages and quantities with a true minus sign where it matters', () => {
    expect(formatSignedPercent(12.5)).toBe('+12.5%');
    expect(formatSignedPercent(-7.6)).toMatch(/^[−-]7\.6%$/);
    expect(formatSignedQuantity(-3)).toMatch(/^[−-]3$/);
  });

  it('pluralises counts', () => {
    expect(pluralize(1, 'product')).toBe('1 product');
    expect(pluralize(3, 'category', 'categories')).toBe('3 categories');
  });

  it('reads a date-only value without shifting it by the time zone', () => {
    expect(formatDateOnly('2027-01-05')).toContain('5');
    expect(formatDateOnly('2027-01-05')).toMatch(/Jan/);
  });

  it('makes initials for avatars', () => {
    expect(initials('Avery Thompson')).toBe('AT');
    expect(initials('madonna')).toBe('M');
  });
});
