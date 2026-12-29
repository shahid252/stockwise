import { useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { ChartNoAxesColumnIcon, Table2Icon } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface ChartTable {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}

interface ChartCardProps {
  title: string;
  description?: string;
  /** Headline figure and delta, shown to the right of the title. */
  headline?: ReactNode;
  /** Series key. Required when a chart shows two or more series. */
  legend?: ReactNode;
  /** The same data as a table: the accessible, exact twin of the chart. */
  table?: ChartTable;
  /** `forest` is the deep-green surface of the inventory value trend. */
  surface?: 'card' | 'muted' | 'forest';
  isLoading: boolean;
  /** True while a new period loads over the previous render. */
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  className?: string;
  children: ReactNode;
}

const SURFACE = {
  card: 'border bg-card shadow-card',
  muted: 'bg-muted',
  forest: 'bg-forest-surface text-forest-foreground shadow-raised',
} as const;

/**
 * Frame for every chart: title, optional headline and legend, and a switch between the chart
 * and its data table. While a new period loads, the previous chart stays in place, dimmed —
 * no skeleton flash and no layout jump.
 */
export function ChartCard({
  title,
  description,
  headline,
  legend,
  table,
  surface = 'card',
  isLoading,
  isFetching = false,
  error,
  onRetry,
  isEmpty = false,
  emptyMessage = 'There is no data for this period yet.',
  className,
  children,
}: ChartCardProps) {
  const [showTable, setShowTable] = useState(false);
  const onForest = surface === 'forest';
  const failed = Boolean(error) && !isLoading;
  const canToggle = Boolean(table) && !isLoading && !failed && !isEmpty;

  return (
    <section className={cn('flex min-w-0 flex-col rounded-xl p-5 sm:p-6', SURFACE[surface], className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className={cn('text-lg leading-snug font-bold', onForest && 'text-white')}>
            {title}
          </h2>
          {description && (
            <p className={cn('mt-0.5 text-sm', onForest ? 'text-forest-foreground/70' : 'text-muted-foreground')}>
              {description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {!isLoading && !failed && headline}
          {canToggle && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={showTable}
                  aria-label={showTable ? 'Show chart' : 'Show data as a table'}
                  onClick={() => setShowTable((current) => !current)}
                  className={cn(
                    onForest
                      ? 'text-forest-foreground/70 hover:bg-white/10 hover:text-white aria-expanded:bg-white/10'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {showTable ? <ChartNoAxesColumnIcon /> : <Table2Icon />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{showTable ? 'Show chart' : 'Show as table'}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {legend && !isLoading && !failed && !isEmpty && !showTable && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">{legend}</div>
      )}

      <div
        className={cn('mt-5 min-w-0 flex-1 transition-opacity', isFetching && !isLoading && 'opacity-60')}
        aria-busy={isLoading || isFetching}
      >
        {isLoading ? (
          <Skeleton className={cn('h-60 w-full rounded-lg', onForest && 'bg-white/10')} />
        ) : failed ? (
          <ErrorState
            error={error}
            onRetry={onRetry}
            className={cn('py-10', onForest && '[&_h3]:text-white [&_p]:text-forest-foreground/70')}
          />
        ) : isEmpty ? (
          <p
            className={cn(
              'flex h-60 items-center justify-center text-center text-sm',
              onForest ? 'text-forest-foreground/70' : 'text-muted-foreground',
            )}
          >
            {emptyMessage}
          </p>
        ) : showTable && table ? (
          <div className="max-h-72 overflow-auto scrollbar-thin">
            <table className="w-full text-sm">
              <caption className="sr-only">{table.caption}</caption>
              <thead>
                <tr className={cn('border-b', onForest && 'border-white/15')}>
                  {table.columns.map((column, index) => (
                    <th
                      key={column}
                      scope="col"
                      className={cn(
                        'eyebrow py-2 font-semibold',
                        index === 0 ? 'text-left' : 'text-right',
                        onForest ? 'text-forest-foreground/70' : 'text-muted-foreground',
                      )}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className={cn('border-b last:border-0', onForest && 'border-white/10')}>
                    {row.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={cn('py-2', cellIndex === 0 ? 'text-left' : 'text-right tabular-nums')}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

/** One legend entry: a swatch shaped like the mark, then the series name in text ink. */
export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
      <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

/** Shared tooltip shell for all charts: the value leads, the series name follows. */
export function ChartTooltipShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2.5 text-popover-foreground shadow-overlay">
      <p className="text-xs text-muted-foreground">{title}</p>
      <div className="mt-1.5 space-y-1">{children}</div>
    </div>
  );
}

export function ChartTooltipRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-5 text-sm">
      <span className="inline-flex items-center gap-2 text-muted-foreground">
        <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ backgroundColor: color }} />
        {label}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
