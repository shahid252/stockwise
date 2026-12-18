import { format, parseISO } from 'date-fns';
import { Area, AreaChart, CartesianGrid, ReferenceDot, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { ChartContainer } from '@/components/ui/chart';
import { useValueTrend } from '@/features/analytics/api';
import {
  ChartCard,
  ChartTooltipRow,
  ChartTooltipShell,
} from '@/features/analytics/components/chart-card';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { formatSignedPercent } from '@/lib/format';

const LINE = 'var(--chart-amber-deep)';
const SURFACE = 'var(--forest)';

/**
 * A y-axis that hugs the data on round steps (1, 2 or 5 × a power of ten), so small changes stay
 * visible and every label is a clean number.
 */
function niceAxis(values: number[]): { domain: [number, number]; ticks: number[] } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const rawStep = span / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((s) => s >= rawStep) ?? rawStep;
  const low = Math.max(0, Math.floor(min / step) * step);
  const high = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let tick = low; tick <= high + step / 2; tick += step) ticks.push(Math.round(tick * 100) / 100);
  return { domain: [low, high], ticks };
}

/** `May 12`, then bare day numbers until the month changes — as in the prototype. */
function tickLabel(date: string, index: number, all: { date: string }[]): string {
  const current = parseISO(date);
  const previous = index > 0 ? all[index - 1] : undefined;
  const monthChanged = !previous || parseISO(previous.date).getMonth() !== current.getMonth();
  return format(current, monthChanged ? 'MMM d' : 'd');
}

interface TooltipProps {
  active?: boolean;
  payload?: { value?: number }[];
  label?: string;
  formatValue: (value: number) => string;
}

function TrendTooltip({ active, payload, label, formatValue }: TooltipProps) {
  const value = payload?.[0]?.value;
  if (!active || value === undefined || !label) return null;
  return (
    <ChartTooltipShell title={format(parseISO(label), 'EEEE, MMM d')}>
      <ChartTooltipRow color={LINE} label="Inventory value" value={formatValue(value)} />
    </ChartTooltipShell>
  );
}

/**
 * Inventory value at the end of each day of the reporting period. One series, so no legend:
 * the title says what is plotted. The last point carries a marker; the headline carries its value.
 */
export function ValueTrendChart({ className }: { className?: string }) {
  const { range } = useDateRange();
  const trend = useValueTrend(range);
  const money = useMoney();

  const points = trend.data?.points ?? [];
  const last = points[points.length - 1];
  const change = trend.data?.changePct ?? null;
  const axis = niceAxis(points.length > 0 ? points.map((point) => point.value) : [0]);

  return (
    <ChartCard
      title="Inventory value trend"
      description="Stock valuation at cost across the selected period"
      surface="forest"
      className={className}
      isLoading={trend.isLoading}
      isFetching={trend.isFetching}
      error={trend.error}
      onRetry={() => void trend.refetch()}
      isEmpty={points.length < 2}
      emptyMessage="Choose a period of two days or more to see how inventory value moved."
      headline={
        trend.data && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            <span className="numeral text-2xl leading-8 font-medium text-white sm:text-[1.75rem]">
              {money.rounded(trend.data.current)}
            </span>
            {change !== null && (
              <Badge variant="signal" className="h-6 px-2.5 font-semibold">
                {formatSignedPercent(change)} over period
              </Badge>
            )}
          </div>
        )
      }
      table={{
        caption: 'Inventory value by day',
        columns: ['Date', 'Inventory value'],
        rows: points.map((point) => [format(parseISO(point.date), 'MMM d, yyyy'), money.format(point.value)]),
      }}
    >
      <ChartContainer
        config={{ value: { label: 'Inventory value', color: LINE } }}
        className="aspect-auto h-60 w-full sm:h-64"
      >
        <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid-on-forest)" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={24}
            interval="preserveStartEnd"
            tick={{ fill: 'rgb(238 246 241 / 0.72)', fontSize: 12 }}
            tickFormatter={(value: string, index: number) => tickLabel(value, index, points)}
          />
          <YAxis
            width={52}
            tickLine={false}
            axisLine={false}
            domain={axis.domain}
            ticks={axis.ticks}
            tick={{ fill: 'rgb(238 246 241 / 0.72)', fontSize: 12 }}
            tickFormatter={(value: number) => money.compact(value)}
          />
          <Tooltip
            cursor={{ stroke: 'rgb(255 255 255 / 0.35)', strokeWidth: 1 }}
            content={<TrendTooltip formatValue={money.format} />}
          />
          <Area
            type="linear"
            dataKey="value"
            stroke={LINE}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill={LINE}
            fillOpacity={0.14}
            dot={false}
            activeDot={{ r: 5, fill: LINE, stroke: SURFACE, strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {last && (
            <ReferenceDot x={last.date} y={last.value} r={5} fill={LINE} stroke={SURFACE} strokeWidth={2} />
          )}
        </AreaChart>
      </ChartContainer>
    </ChartCard>
  );
}
