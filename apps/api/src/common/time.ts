import { AppError } from './errors';

/**
 * Calendar-day arithmetic in the viewer's time zone. Dates travel as `YYYY-MM-DD` strings and
 * are turned into UTC instants only at the database boundary, so "today" and day buckets match
 * what the person sees on their own calendar.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let cached = formatters.get(timeZone);
  if (!cached) {
    cached = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, cached);
  }
  return cached;
}

/** A valid IANA zone from a request header, or UTC. */
export function resolveTimeZone(value: string | undefined): string {
  if (!value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return 'UTC';
  try {
    formatter(value);
    return value;
  } catch {
    return 'UTC';
  }
}

function wallClock(instant: Date, timeZone: string): Record<string, number> {
  const parts: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return parts;
}

/** Milliseconds the zone is ahead of UTC at `instant` (negative when behind). */
export function offsetMs(instant: Date, timeZone: string): number {
  const p = wallClock(instant, timeZone);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

const pad = (value: number): string => String(value).padStart(2, '0');

function parse(date: string): [number, number, number] {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return [year, month, day];
}

/** The calendar date (`YYYY-MM-DD`) of `instant` in the zone. */
export function localDate(instant: Date, timeZone: string): string {
  const p = wallClock(instant, timeZone);
  return `${p.year}-${pad(p.month!)}-${pad(p.day!)}`;
}

export function today(timeZone: string, now: Date = new Date()): string {
  return localDate(now, timeZone);
}

/** Add whole days to a calendar date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = parse(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/** Whole days from `from` to `to` (0 when equal). */
export function diffDays(from: string, to: string): number {
  const [fy, fm, fd] = parse(from);
  const [ty, tm, td] = parse(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** True for a real calendar date (rejects 2026-02-31). */
export function isRealDate(date: string): boolean {
  const [year, month, day] = parse(date);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

/** The UTC instant at which the calendar day starts in the zone. */
export function dayStart(date: string, timeZone: string): Date {
  const [year, month, day] = parse(date);
  const utcMidnight = Date.UTC(year, month - 1, day);
  // The offset depends on the instant, which depends on the offset: two passes settle it
  // on days when daylight saving time changes.
  let instant = utcMidnight - offsetMs(new Date(utcMidnight), timeZone);
  instant = utcMidnight - offsetMs(new Date(instant), timeZone);
  return new Date(instant);
}

/** First day of the month that `date` falls in. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** First day of the month before the one `date` falls in. */
export function previousMonthStart(date: string): string {
  const [year, month] = parse(date);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  return `${previous.getUTCFullYear()}-${pad(previous.getUTCMonth() + 1)}-01`;
}

export interface DayRange {
  /** First and last calendar day, inclusive. */
  from: string;
  to: string;
  /** UTC instants: `start` inclusive, `end` exclusive. */
  start: Date;
  end: Date;
  /** Number of calendar days covered. */
  days: number;
}

export const MAX_RANGE_DAYS = 366;

/**
 * Resolve optional `from` / `to` into a concrete range. Missing ends default to the last
 * `defaultDays` days ending today. Returns undefined when `optional` and neither end is given.
 */
export function resolveRange(
  query: { from?: string; to?: string },
  timeZone: string,
  options: { defaultDays?: number; maxDays?: number } = {},
): DayRange {
  const { defaultDays = 7, maxDays = MAX_RANGE_DAYS } = options;
  const to = query.to ?? today(timeZone);
  const from = query.from ?? addDays(to, -(defaultDays - 1));
  for (const [field, value] of [['from', from], ['to', to]] as const) {
    if (!isRealDate(value)) throw AppError.field(field, `${field} is not a real calendar date.`);
  }
  const days = diffDays(from, to) + 1;
  if (days < 1) throw AppError.field('from', 'The start date must not be after the end date.');
  if (days > maxDays) throw AppError.field('to', `Choose a period of at most ${maxDays} days.`);
  return { from, to, start: dayStart(from, timeZone), end: dayStart(addDays(to, 1), timeZone), days };
}

/** A `createdAt`-style filter for an optional range: nothing when neither end is given. */
export function optionalRange(
  query: { from?: string; to?: string },
  timeZone: string,
): { gte?: Date; lt?: Date } | undefined {
  if (!query.from && !query.to) return undefined;
  for (const [field, value] of [['from', query.from], ['to', query.to]] as const) {
    if (value && !isRealDate(value)) throw AppError.field(field, `${field} is not a real calendar date.`);
  }
  if (query.from && query.to && diffDays(query.from, query.to) < 0) {
    throw AppError.field('from', 'The start date must not be after the end date.');
  }
  return {
    ...(query.from ? { gte: dayStart(query.from, timeZone) } : {}),
    ...(query.to ? { lt: dayStart(addDays(query.to, 1), timeZone) } : {}),
  };
}

/** Every calendar day from `from` to `to`, inclusive. */
export function listDays(from: string, to: string): string[] {
  const count = diffDays(from, to) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addDays(from, index));
}

/** A `DATE` column value (midnight UTC) as `YYYY-MM-DD`. */
export function dateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

/** `YYYY-MM-DD` as the Date a `DATE` column expects. */
export function toDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

/** `YYYY-MM-DD HH:mm` in the zone, for exports. */
export function localDateTime(instant: Date, timeZone: string): string {
  let format = dateTimeFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    dateTimeFormatters.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(instant).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}
