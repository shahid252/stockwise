import { useStockByCategory } from '@/features/analytics/api';
import { ChartCard } from '@/features/analytics/components/chart-card';
import { useMoney } from '@/features/settings/api';
import { formatNumber, formatPercent } from '@/lib/format';
import type { StockByCategory } from '@/types/api';

const MAX_ROWS = 6;

type Row = StockByCategory['categories'][number];

/** The largest categories, with the tail folded into one "Other" row so the list stays readable. */
function toRows(data: StockByCategory | undefined): Row[] {
  if (!data) return [];
  const ranked = data.categories.filter((category) => category.value > 0);
  if (ranked.length <= MAX_ROWS) return ranked;
  const head = ranked.slice(0, MAX_ROWS - 1);
  const tail = ranked.slice(MAX_ROWS - 1);
  return [
    ...head,
    {
      categoryId: 'other',
      name: `Other (${tail.length} categories)`,
      value: tail.reduce((sum, category) => sum + category.value, 0),
      units: tail.reduce((sum, category) => sum + category.units, 0),
      pct: tail.reduce((sum, category) => sum + category.pct, 0),
    },
  ];
}

/**
 * Stock value by category as ranked bars on one baseline. Bars compare more exactly than the
 * prototype's donut segments, and one hue is enough: the name beside each bar carries identity,
 * so no colour has to be learned.
 */
export function CategoryBreakdown({ className }: { className?: string }) {
  const breakdown = useStockByCategory();
  const money = useMoney();
  const rows = toRows(breakdown.data);
  const largest = Math.max(...rows.map((row) => row.value), 1);

  return (
    <ChartCard
      title="Stock by category"
      description="Value across product groups"
      surface="muted"
      className={className}
      isLoading={breakdown.isLoading}
      isFetching={breakdown.isFetching}
      error={breakdown.error}
      onRetry={() => void breakdown.refetch()}
      isEmpty={rows.length === 0}
      emptyMessage="Add products with stock to see how value is spread across categories."
      table={{
        caption: 'Stock value by category',
        columns: ['Category', 'Units', 'Value', 'Share'],
        rows: rows.map((row) => [row.name, formatNumber(row.units), money.format(row.value), formatPercent(row.pct, 1)]),
      }}
    >
      <div>
        <p className="numeral text-[2rem] leading-10 font-medium text-forest">
          {money.compact(breakdown.data?.total ?? 0)}
        </p>
        <p className="text-sm text-muted-foreground">total value</p>

        <ul className="mt-5 space-y-3.5">
          {rows.map((row) => (
            <li key={row.categoryId} title={`${row.name}: ${money.format(row.value)} · ${formatNumber(row.units)} units`}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-foreground">{row.name}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="mr-2 text-muted-foreground max-xs:hidden">{money.compact(row.value)}</span>
                  <span className="font-semibold text-forest">{formatPercent(row.pct)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-2" aria-hidden="true">
                <div
                  className="h-full min-w-1 rounded-r-[4px] bg-chart-emerald"
                  style={{ width: `${(row.value / largest) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}
