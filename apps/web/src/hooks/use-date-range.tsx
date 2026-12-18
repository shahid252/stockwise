import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { endOfMonth, format, parseISO, startOfMonth, subDays, subMonths } from 'date-fns';

/**
 * The workspace-wide reporting period shown in the header. Dates are calendar days in the
 * viewer's time zone (`YYYY-MM-DD`); the API receives the zone separately and does the maths.
 */
export interface DateRange {
  from: string;
  to: string;
}

export type DateRangePreset = 'today' | '7d' | '30d' | 'month' | 'last-month' | 'custom';

export const DATE_RANGE_PRESETS: { key: Exclude<DateRangePreset, 'custom'>; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
];

const DAY = 'yyyy-MM-dd';
const STORAGE_KEY = 'stockwise.date-range';

export function resolvePreset(preset: Exclude<DateRangePreset, 'custom'>, now = new Date()): DateRange {
  switch (preset) {
    case 'today':
      return { from: format(now, DAY), to: format(now, DAY) };
    case '7d':
      return { from: format(subDays(now, 6), DAY), to: format(now, DAY) };
    case '30d':
      return { from: format(subDays(now, 29), DAY), to: format(now, DAY) };
    case 'month':
      return { from: format(startOfMonth(now), DAY), to: format(now, DAY) };
    case 'last-month': {
      const previous = subMonths(now, 1);
      return { from: format(startOfMonth(previous), DAY), to: format(endOfMonth(previous), DAY) };
    }
  }
}

/** `May 12 – May 18`, `May 12 – 18`-style compaction is avoided: clarity beats brevity here. */
export function formatDateRange(range: DateRange): string {
  const from = parseISO(range.from);
  const to = parseISO(range.to);
  const sameYear = from.getFullYear() === to.getFullYear();
  const currentYear = to.getFullYear() === new Date().getFullYear();
  if (range.from === range.to) return format(from, currentYear ? 'MMM d' : 'MMM d, yyyy');
  const fromLabel = format(from, sameYear ? 'MMM d' : 'MMM d, yyyy');
  const toLabel = format(to, sameYear && currentYear ? 'MMM d' : 'MMM d, yyyy');
  return `${fromLabel} – ${toLabel}`;
}

interface StoredState {
  preset: DateRangePreset;
  custom?: DateRange;
}

function readStored(): StoredState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredState;
      if (parsed.preset === 'custom' && parsed.custom?.from && parsed.custom.to) return parsed;
      if (DATE_RANGE_PRESETS.some((preset) => preset.key === parsed.preset)) {
        return { preset: parsed.preset };
      }
    }
  } catch {
    // Storage can be unavailable (private mode): fall back to the default period.
  }
  return { preset: '7d' };
}

interface DateRangeContextValue {
  range: DateRange;
  preset: DateRangePreset;
  label: string;
  setPreset: (preset: Exclude<DateRangePreset, 'custom'>) => void;
  setCustomRange: (range: DateRange) => void;
}

const DateRangeContext = createContext<DateRangeContextValue | null>(null);

export function DateRangeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoredState>(readStored);

  const persist = useCallback((next: StoredState) => {
    setState(next);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Not being able to remember the period is not worth surfacing.
    }
  }, []);

  const value = useMemo<DateRangeContextValue>(() => {
    const range =
      state.preset === 'custom' && state.custom ? state.custom : resolvePreset(
        state.preset === 'custom' ? '7d' : state.preset,
      );
    return {
      range,
      preset: state.preset,
      label: formatDateRange(range),
      setPreset: (preset) => persist({ preset }),
      setCustomRange: (custom) => persist({ preset: 'custom', custom }),
    };
  }, [state, persist]);

  return <DateRangeContext value={value}>{children}</DateRangeContext>;
}

export function useDateRange(): DateRangeContextValue {
  const context = use(DateRangeContext);
  if (!context) throw new Error('useDateRange must be used inside <DateRangeProvider>');
  return context;
}
