/**
 * Udhaar months are calendar months in Pakistan time (Asia/Karachi), whatever the viewer's own
 * zone. Pakistan has used a fixed UTC+5 offset since 2009, so month edges are plain arithmetic.
 */
export const LEDGER_TIME_ZONE = 'Asia/Karachi';
const OFFSET_MS = 5 * 60 * 60 * 1000;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

/** The Karachi calendar month an instant falls in, as `YYYY-MM`. */
export function monthOf(instant: Date): string {
  const local = new Date(instant.getTime() + OFFSET_MS);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** First instant of the month and first instant of the next one (end is exclusive). */
export function monthRange(month: string): { start: Date; end: Date } {
  const match = MONTH.exec(month);
  if (!match) throw new Error(`Not a month: ${month}`);
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  return {
    start: new Date(Date.UTC(year, index, 1) - OFFSET_MS),
    end: new Date(Date.UTC(year, index + 1, 1) - OFFSET_MS),
  };
}

/** Every month from `from` to `to` inclusive, newest first. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, index] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  const last = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7));
  while (year * 12 + index <= last) {
    months.push(`${year}-${String(index).padStart(2, '0')}`);
    index += 1;
    if (index > 12) {
      index = 1;
      year += 1;
    }
  }
  return months.reverse();
}
