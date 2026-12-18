import { format, parseISO } from 'date-fns';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer } from '@/components/ui/chart';
import { useStockMovementSeries } from '@/features/analytics/api';
import {
  ChartCard,
  ChartTooltipRow,
  ChartTooltipShell,
  LegendItem,
} from '@/features/analytics/components/chart-card';
import { useDateRange } from '@/hooks/use-date-range';
import { formatNumber } from '@/lib/format';

const RECEIVED = 'var(--chart-emerald)';
const SHIPPED = 'var(--chart-amber)';

interface TooltipProps {
  active?: boolean;
  payload?: { dataKey?: string | number; value?: number }[];
  label?: string;
}

function MovementTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length || !label) return null;
  const valueOf = (key: string) => payload.find((entry) => entry.dataKey === key)?.value ?? 0;
  return (
    <ChartTooltipShell title={format(parseISO(label), 'EEEE, MMM d')}>
      <ChartTooltipRow color={RECEIVED} label="Received" value={`${formatNumber(valueOf('received'))} units`} />
      <ChartTooltipRow color={SHIPPED} label="Shipped" value={`${formatNumber(valueOf('shipped'))} units`} />
    </ChartTooltipShell>
  );
}

/**
 * Units received (purchase receipts and positive adjustments) against units shipped
 * (fulfilled orders and negative adjustments), per day. Two series on one axis, both in units.
 */
export function MovementChart({ className }: { className?: string }) {
  const { range } = useDateRange();
  const series = useStockMovementSeries(range);
  const days = series.data?.days ?? [];
  const hasMovement = days.some((day) => day.received > 0 || day.shipped > 0);

  return (
    <ChartCard
      title="Stock movement"
      description="Units received compared with units shipped"
      surface="muted"
      className={className}
      isLoading={series.isLoading}
      isFetching={series.isFetching}
      error={series.error}
      onRetry={() => void series.refetch()}
      isEmpty={!hasMovement}
      emptyMessage="No stock was received or shipped in this period."
      legend={
        <>
          <LegendItem color={RECEIVED} label="Received" />
          <LegendItem color={SHIPPED} label="Shipped" />
        </>
      }
      table={{
        caption: 'Units received and shipped by day',
        columns: ['Date', 'Received', 'Shipped'],
        rows: days.map((day) => [
          format(parseISO(day.date), 'MMM d, yyyy'),
          formatNumber(day.received),
          formatNumber(day.shipped),
        ]),
      }}
    >
      <ChartContainer
        config={{
          received: { label: 'Received', color: RECEIVED },
          shipped: { label: 'Shipped', color: SHIPPED },
        }}
        className="aspect-auto h-60 w-full sm:h-64"
      >
        <BarChart data={days} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tickMargin={10}
            minTickGap={20}
            interval="preserveStartEnd"
            tick={{ fontSize: 12 }}
            tickFormatter={(value: string, index: number) => {
              const current = parseISO(value);
              const previous = index > 0 ? days[index - 1] : undefined;
              const monthChanged = !previous || parseISO(previous.date).getMonth() !== current.getMonth();
              return format(current, monthChanged ? 'MMM d' : 'd');
            }}
          />
          <YAxis
            width={40}
            tickLine={false}
            axisLine={false}
            tickCount={5}
            allowDecimals={false}
            tick={{ fontSize: 12 }}
            tickFormatter={(value: number) => formatNumber(value)}
          />
          <Tooltip cursor={{ fill: 'rgb(11 59 46 / 0.06)' }} content={<MovementTooltip />} />
          <Bar dataKey="received" fill={RECEIVED} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="shipped" fill={SHIPPED} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
}
