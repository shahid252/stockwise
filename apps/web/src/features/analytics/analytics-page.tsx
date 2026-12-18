import type { ReactNode } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { ErrorState } from '@/components/common/states';
import { QuantityDelta } from '@/components/common/status-badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAnalyticsSummary, useStockMovementSeries } from '@/features/analytics/api';
import { CategoryBreakdown } from '@/features/analytics/components/category-breakdown';
import { MovementChart } from '@/features/analytics/components/movement-chart';
import { ValueTrendChart } from '@/features/analytics/components/value-trend-chart';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { EMPTY, formatNumber, formatPercent, formatSignedPercent, pluralize } from '@/lib/format';
import { TURNOVER_RATING } from '@/lib/status';
import type { TurnoverRating } from '@/types/api';

const RATING_TONE: Record<TurnoverRating, 'positive' | 'negative' | 'neutral'> = {
  HEALTHY: 'positive',
  MODERATE: 'neutral',
  SLOW: 'negative',
};

/**
 * Period totals under the movement chart: what came in, what went out, and the difference.
 * The chart card above owns the error state for this data, so nothing is shown here on failure.
 */
function MovementTotals() {
  const { range, label } = useDateRange();
  const series = useStockMovementSeries(range);
  const totals = series.data?.totals;

  if (!totals && !series.isLoading) return null;

  const items: { label: string; value: ReactNode }[] = totals
    ? [
        { label: 'Units received', value: formatNumber(totals.received) },
        { label: 'Units shipped', value: formatNumber(totals.shipped) },
        { label: 'Net change', value: <QuantityDelta value={totals.received - totals.shipped} /> },
      ]
    : [
        { label: 'Units received', value: null },
        { label: 'Units shipped', value: null },
        { label: 'Net change', value: null },
      ];

  return (
    <section
      aria-label={`Stock movement totals for ${label}`}
      aria-busy={series.isLoading || series.isFetching}
      className="rounded-xl border bg-card shadow-card"
    >
      <dl className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-baseline justify-between gap-4 px-5 py-3.5 sm:flex-col sm:items-start sm:justify-start sm:gap-1 sm:py-4"
          >
            <dt className="eyebrow text-muted-foreground">{item.label}</dt>
            <dd className="numeral text-xl leading-7 font-medium text-forest">
              {item.value ?? <Skeleton className="h-7 w-16" />}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function AnalyticsPage() {
  const { range } = useDateRange();
  const summary = useAnalyticsSummary(range);
  const money = useMoney();
  const data = summary.data;
  const loading = summary.isLoading;

  const valueChange = data?.inventoryValue.changePct ?? null;
  const rate = data?.turnover.rate ?? null;
  const rating = data?.turnover.rating ?? null;
  const sellThrough = data?.sellThrough.pct ?? null;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Analytics"
        description="How inventory value, stock levels and movement are trending over the selected period."
      />

      {summary.isError && !data ? (
        <Card>
          <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        </Card>
      ) : (
        <StatGrid>
          <StatCard
            lead
            label="Inventory value"
            loading={loading}
            value={data && money.rounded(data.inventoryValue.value)}
            hint={valueChange === null ? 'At cost' : `${formatSignedPercent(valueChange)} over period`}
          />
          <StatCard
            label="Units on hand"
            loading={loading}
            value={data && formatNumber(data.unitsOnHand.units)}
            hint={data && `Across ${pluralize(data.unitsOnHand.skus, 'SKU')}`}
          />
          <StatCard
            label="Turnover rate"
            loading={loading}
            value={data && (rate === null ? EMPTY : `${rate.toFixed(1)}×`)}
            hint={rating ? TURNOVER_RATING[rating] : 'Not enough sales to rate yet'}
            hintTone={rating ? RATING_TONE[rating] : 'neutral'}
          />
          <StatCard
            label="Sell-through"
            loading={loading}
            value={data && (sellThrough === null ? EMPTY : formatPercent(sellThrough))}
            hint={data && `${pluralize(data.sellThrough.unitsSold, 'unit')} sold in period`}
          />
        </StatGrid>
      )}

      <div className="grid gap-4 lg:gap-6 xl:grid-cols-5">
        <ValueTrendChart className="xl:col-span-3" />
        <CategoryBreakdown className="xl:col-span-2" />
      </div>

      <div className="space-y-3 lg:space-y-4">
        <MovementChart />
        <MovementTotals />
      </div>
    </div>
  );
}
