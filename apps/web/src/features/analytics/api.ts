import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { DateRange } from '@/hooks/use-date-range';
import { api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import type {
  AnalyticsSummary,
  OverviewStats,
  StockByCategory,
  StockMovementSeries,
  ValueTrend,
  WorkspaceSummary,
} from '@/types/api';

const range = (value: DateRange) => ({ from: value.from, to: value.to });

export function useOverviewStats(period: DateRange) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'overview', period],
    queryFn: () => api.get<OverviewStats>('/analytics/overview', range(period)),
    placeholderData: keepPreviousData,
  });
}

export function useAnalyticsSummary(period: DateRange) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'summary', period],
    queryFn: () => api.get<AnalyticsSummary>('/analytics/summary', range(period)),
    placeholderData: keepPreviousData,
  });
}

export function useValueTrend(period: DateRange) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'value-trend', period],
    queryFn: () => api.get<ValueTrend>('/analytics/inventory-value-trend', range(period)),
    placeholderData: keepPreviousData,
  });
}

export function useStockByCategory() {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'by-category'],
    queryFn: () => api.get<StockByCategory>('/analytics/stock-by-category'),
  });
}

export function useStockMovementSeries(period: DateRange) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'movement', period],
    queryFn: () => api.get<StockMovementSeries>('/analytics/stock-movement', range(period)),
    placeholderData: keepPreviousData,
  });
}

/** Live counts for navigation badges, the restock card and the mobile "More" hub. */
export function useWorkspaceSummary() {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'workspace-summary'],
    queryFn: () => api.get<WorkspaceSummary>('/analytics/workspace-summary'),
    staleTime: 60_000,
  });
}
