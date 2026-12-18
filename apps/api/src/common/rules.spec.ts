import { numberFromSearch } from './codes';
import { toCsv } from './csv';
import { changePct, movingAverageCost } from './money';
import { addDays, dayStart, isRealDate, listDays, localDate, resolveRange, resolveTimeZone } from './time';
import { stockStatus } from '../modules/inventory/stock-rules';

describe('stock status', () => {
  it('is out of stock at zero, low at or below the reorder level, in stock above it', () => {
    expect(stockStatus(0, 5, 10)).toBe('OUT_OF_STOCK');
    expect(stockStatus(5, 5, 10)).toBe('LOW_STOCK');
    expect(stockStatus(6, 5, 10)).toBe('IN_STOCK');
  });

  it('uses the workspace default when the product has no level of its own', () => {
    expect(stockStatus(10, null, 10)).toBe('LOW_STOCK');
    expect(stockStatus(11, null, 10)).toBe('IN_STOCK');
  });

  it('treats a reorder level of zero as "only alert when out"', () => {
    expect(stockStatus(1, 0, 10)).toBe('IN_STOCK');
  });
});

describe('moving average cost', () => {
  it('weights existing stock and the received units', () => {
    // 10 units at 4.00 + 30 units at 6.00 = 220 / 40 = 5.50
    expect(movingAverageCost(10, 4, 30, 6).toString()).toBe('5.5');
  });

  it('takes the receipt cost when nothing is on hand', () => {
    expect(movingAverageCost(0, 99, 5, 7.25).toString()).toBe('7.25');
  });

  it('rounds to cents', () => {
    // (3 × 1.00 + 1 × 2.00) / 4 = 1.25; (1 × 1 + 2 × 2) / 3 = 1.666… → 1.67
    expect(movingAverageCost(1, 1, 2, 2).toString()).toBe('1.67');
  });
});

describe('percentage change', () => {
  it('has no baseline when the earlier value is zero', () => {
    expect(changePct(0, 50)).toBeNull();
  });

  it('rounds to one decimal', () => {
    expect(changePct(200, 225)).toBe(12.5);
    expect(changePct(3, 2)).toBe(-33.3);
  });
});

describe('calendar days in a time zone', () => {
  it('falls back to UTC for unknown or malformed zones', () => {
    expect(resolveTimeZone('Mars/Olympus')).toBe('UTC');
    expect(resolveTimeZone('Europe/London; DROP TABLE')).toBe('UTC');
    expect(resolveTimeZone(undefined)).toBe('UTC');
    expect(resolveTimeZone('Asia/Karachi')).toBe('Asia/Karachi');
  });

  it('finds the start of a local day', () => {
    expect(dayStart('2026-12-18', 'Asia/Karachi').toISOString()).toBe('2026-12-17T19:00:00.000Z');
    expect(dayStart('2026-12-18', 'America/New_York').toISOString()).toBe('2026-12-18T05:00:00.000Z');
  });

  it('handles days on which daylight saving time changes', () => {
    // Clocks go forward at 02:00 on 8 March 2026 in New York; midnight is still EST.
    expect(dayStart('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(dayStart('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
  });

  it('reads the local date of an instant', () => {
    const instant = new Date('2026-12-17T20:30:00Z');
    expect(localDate(instant, 'Asia/Karachi')).toBe('2026-12-18');
    expect(localDate(instant, 'UTC')).toBe('2026-12-17');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(listDays('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('rejects impossible dates and reversed or oversized ranges', () => {
    expect(isRealDate('2026-02-31')).toBe(false);
    expect(() => resolveRange({ from: '2026-12-10', to: '2026-12-01' }, 'UTC')).toThrow('must not be after');
    expect(() => resolveRange({ from: '2024-01-01', to: '2026-12-01' }, 'UTC')).toThrow('at most 366 days');
  });

  it('defaults to the last seven days ending today', () => {
    const range = resolveRange({}, 'UTC');
    expect(range.days).toBe(7);
  });
});

describe('reference search', () => {
  it('recognises order numbers in the forms people type', () => {
    for (const term of ['SO-1042', 'so1042', '#1042', '1042', 'SO 1042']) expect(numberFromSearch(term, 'SO')).toBe(1042);
    expect(numberFromSearch('PO-1042', 'SO')).toBeNull();
    expect(numberFromSearch('linen', 'SO')).toBeNull();
  });
});

describe('CSV', () => {
  it('quotes separators and neutralises spreadsheet formulas', () => {
    const csv = toCsv(['Name', 'Note'], [['Smith, J', '=HYPERLINK("x")'], ['A "quoted" word', '+1'], [null, 12.5]]);
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines[1]).toBe(`"Smith, J","'=HYPERLINK(""x"")"`);
    expect(lines[2]).toBe(`"A ""quoted"" word",'+1`);
    expect(lines[3]).toBe(',12.5');
  });
});
