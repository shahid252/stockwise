import { cn } from 'cn';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { formatNumber } from '@/lib/format';
import { STOCK_STATUS } from '@/lib/status';
import type { StockStatus } from '@/types/api';

/** A status pill from one of the maps in `lib/status.ts`. */
export function StatusBadge({
  meta,
  className,
}: {
  meta: { label: string; tone: BadgeTone };
  className?: string;
}) {
  return (
    <Badge variant={meta.tone} className={className}>
      {meta.label}
    </Badge>
  );
}

export function StockStatusBadge({ status, className }: { status: StockStatus; className?: string }) {
  return <StatusBadge meta={STOCK_STATUS[status]} className={className} />;
}

const BAR_TONE: Record<StockStatus, string> = {
  IN_STOCK: 'bg-primary',
  LOW_STOCK: 'bg-signal',
  OUT_OF_STOCK: 'bg-transparent',
};

interface StockLevelBarProps {
  quantity: number;
  reorderLevel: number;
  status: StockStatus;
  className?: string;
}

/**
 * How comfortably a product is stocked. The bar is full at three times the reorder level, so
 * its length reads as "distance from needing a reorder" rather than raw units.
 */
export function StockLevelBar({ quantity, reorderLevel, status, className }: StockLevelBarProps) {
  const full = Math.max(reorderLevel * 3, 1);
  const pct = Math.min(100, Math.round((quantity / full) * 100));

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={full}
      aria-valuenow={Math.min(quantity, full)}
      aria-valuetext={`${formatNumber(quantity)} on hand, reorder at ${formatNumber(reorderLevel)}`}
      title={`Reorder at ${formatNumber(reorderLevel)}`}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-border/80', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-300', BAR_TONE[status])}
        style={{ width: `${quantity > 0 ? Math.max(pct, 4) : 0}%` }}
      />
    </div>
  );
}

/** Signed stock change: green for stock in, red for stock out. */
export function QuantityDelta({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        'font-medium tabular-nums',
        value > 0 ? 'text-success' : value < 0 ? 'text-danger' : 'text-muted-foreground',
        className,
      )}
    >
      {value === 0 ? '0' : `${value > 0 ? '+' : '−'}${formatNumber(Math.abs(value))}`}
    </span>
  );
}
