import type { ReactNode } from 'react';
import { cn } from 'cn';
import { ArrowUpRightIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';

type HintTone = 'positive' | 'negative' | 'neutral';

interface StatCardProps {
  label: string;
  /** Already formatted. `undefined` while loading. */
  value: ReactNode | undefined;
  /** One short line of context under the value. */
  hint?: ReactNode;
  hintTone?: HintTone;
  /** The first card of a row: emerald fill, carries the page's headline figure. */
  lead?: boolean;
  /** Makes the whole card a link to the filtered view behind the number. */
  to?: string;
  loading?: boolean;
  className?: string;
}

const HINT_TONE: Record<HintTone, string> = {
  positive: 'text-success',
  negative: 'text-danger',
  neutral: 'text-muted-foreground',
};

export function StatCard({
  label,
  value,
  hint,
  hintTone = 'neutral',
  lead = false,
  to,
  loading = false,
  className,
}: StatCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className={cn('eyebrow', lead ? 'text-white/80' : 'text-muted-foreground')}>{label}</p>
        {to && (
          <ArrowUpRightIcon
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 opacity-0 transition-opacity group-hover/stat:opacity-100 group-focus-visible/stat:opacity-100',
              lead ? 'text-white/80' : 'text-muted-foreground',
            )}
          />
        )}
      </div>
      {loading || value === undefined ? (
        <div className="mt-3 space-y-2.5" aria-hidden="true">
          <Skeleton className={cn('h-8 w-24', lead && 'bg-white/20')} />
          <Skeleton className={cn('h-4 w-28', lead && 'bg-white/20')} />
        </div>
      ) : (
        <>
          <p
            className={cn(
              'numeral mt-2.5 text-[clamp(1.125rem,1.5vw,1.625rem)] leading-9 font-medium tracking-tight whitespace-nowrap',
              lead ? 'text-white' : 'text-forest',
            )}
          >
            {value}
          </p>
          {hint && (
            <p
              className={cn(
                'mt-1 line-clamp-2 text-[0.8125rem] font-medium text-pretty',
                lead ? 'text-white/85' : HINT_TONE[hintTone],
              )}
            >
              {hint}
            </p>
          )}
        </>
      )}
    </>
  );

  const classes = cn(
    'group/stat block min-w-0 rounded-xl p-4 sm:p-5',
    lead ? 'bg-primary text-primary-foreground shadow-raised' : 'bg-muted',
    to &&
      'transition-[background-color,box-shadow] outline-none focus-visible:ring-3 focus-visible:ring-ring/30',
    to && (lead ? 'hover:bg-primary/92' : 'hover:bg-accent'),
    className,
  );

  if (to) {
    return (
      <Link to={to} className={classes} aria-busy={loading || undefined}>
        {body}
      </Link>
    );
  }
  return (
    <div className={classes} aria-busy={loading || undefined}>
      {body}
    </div>
  );
}

/**
 * A row of stat cards. On phones the lead card spans the full width and the rest pair up; a
 * card left alone on the last row stretches so the grid never ends with a gap.
 */
export function StatGrid({
  children,
  columns = 4,
  className,
}: {
  children: ReactNode;
  columns?: 4 | 5;
  className?: string;
}) {
  return (
    <section
      aria-label="Key figures"
      className={cn(
        'grid grid-cols-2 gap-3 *:first:col-span-2 max-lg:[&>*:last-child:nth-child(even)]:col-span-2 lg:gap-4 lg:*:first:col-span-1',
        columns === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4',
        className,
      )}
    >
      {children}
    </section>
  );
}
