import {
  differenceInCalendarDays,
  format,
  isSameYear,
  isToday,
  isYesterday,
  parseISO,
} from 'date-fns';

/** `—` for values that do not exist, so empty cells never look like a zero. */
export const EMPTY = '—';

const numberFormat = new Intl.NumberFormat('en-US');
const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const currencyFormats = new Map<string, Intl.NumberFormat>();

function currencyFormat(currency: string, fractionDigits: number): Intl.NumberFormat {
  const key = `${currency}:${fractionDigits}`;
  let formatter = currencyFormats.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
    } catch {
      // An unknown currency code should never break a page.
      formatter = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
    }
    currencyFormats.set(key, formatter);
  }
  return formatter;
}

/** `$1,248.00` — exact amounts in tables and forms. */
export function formatMoney(value: number, currency = 'USD'): string {
  return currencyFormat(currency, 2).format(value);
}

/** `$48,290` — headline figures, where cents are noise. */
export function formatMoneyRounded(value: number, currency = 'USD'): string {
  return currencyFormat(currency, 0).format(Math.round(value));
}

/** `48.3k` — chart axes and compact labels. */
export function formatCompact(value: number): string {
  return compactFormat.format(value).toLowerCase();
}

/** `$48.3k` — compact money for chart axes. */
export function formatMoneyCompact(value: number, currency = 'USD'): string {
  const symbol =
    currencyFormat(currency, 0)
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? '';
  // Below a thousand, compact notation adds nothing but a stray decimal ($664.8).
  if (Math.abs(value) < 1000) return `${symbol}${Math.round(value)}`;
  return `${symbol}${formatCompact(value)}`;
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** `+12.5%` / `−3.2%` with a real minus sign. */
export function formatSignedPercent(value: number, fractionDigits = 1): string {
  const rounded = Number(value.toFixed(fractionDigits));
  if (rounded === 0) return '0%';
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(fractionDigits).replace(/\.0+$/, '')}%`;
}

export function formatPercent(value: number, fractionDigits = 0): string {
  return `${value.toFixed(fractionDigits).replace(/\.0+$/, '')}%`;
}

/** `+24` / `−2` for stock movements. */
export function formatSignedQuantity(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '−'}${numberFormat.format(Math.abs(value))}`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${numberFormat.format(count)} ${count === 1 ? singular : plural}`;
}

function toDate(value: string | Date): Date {
  return typeof value === 'string' ? parseISO(value) : value;
}

/** `Today`, `Yesterday`, `May 16`, or `May 16, 2025` for other years. */
export function formatRelativeDay(value: string | Date | null | undefined): string {
  if (!value) return EMPTY;
  const date = toDate(value);
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, isSameYear(date, new Date()) ? 'MMM d' : 'MMM d, yyyy');
}

/** `May 16, 2026` */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return EMPTY;
  return format(toDate(value), 'MMM d, yyyy');
}

/** `May 16, 2026, 2:41 PM` */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return EMPTY;
  return format(toDate(value), 'MMM d, yyyy, h:mm a');
}

/** `Just now`, `12 min ago`, `3 h ago`, then the relative day. */
export function formatTimeAgo(value: string | Date): string {
  const date = toDate(value);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24 && isToday(date)) return `${hours} h ago`;
  return formatRelativeDay(date);
}

/** A date-only value (`2026-05-18`) shown without time-zone drift. */
export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const date = parseISO(value.slice(0, 10));
  return format(date, isSameYear(date, new Date()) ? 'MMM d' : 'MMM d, yyyy');
}

/** Whole days from today to a date-only value; negative when it is in the past. */
export function daysUntil(value: string): number {
  return differenceInCalendarDays(parseISO(value.slice(0, 10)), new Date());
}

/** `JD` from `Jordan Davis`. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
