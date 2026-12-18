import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DateRange } from '@/hooks/use-date-range';
import { api, type Query } from '@/lib/api-client';
import { invalidateStock, queryKeys } from '@/lib/query-client';
import type { AdjustmentReason, StockAdjustment, StockAdjustmentStats } from '@/types/api';

/**
 * List filters: `status`, `reason`, `productId`, `from` / `to` (recorded date, inclusive).
 * Sort keys: number, createdAt, quantity.
 */
export interface AdjustmentInput {
  productId: string;
  reason: AdjustmentReason;
  /** Signed and never zero: positive adds stock, negative removes it. */
  quantity: number;
  note?: string | null;
}

export function useAdjustments(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.adjustments, 'list', query],
    queryFn: () => api.list<StockAdjustment>('/stock-adjustments', query),
    placeholderData: keepPreviousData,
  });
}

/** `today` and `awaitingReview` are live; units added / removed cover the reporting period. */
export function useAdjustmentStats(period: DateRange) {
  return useQuery({
    queryKey: [...queryKeys.adjustments, 'stats', period],
    queryFn: () =>
      api.get<StockAdjustmentStats>('/stock-adjustments/stats', { from: period.from, to: period.to }),
    placeholderData: keepPreviousData,
  });
}

function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.adjustments }),
    invalidateStock(client),
  ]);
}

/** Applies immediately for managers and admins; waits for review when recorded by staff. */
export function useCreateAdjustment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AdjustmentInput) => api.post<StockAdjustment>('/stock-adjustments', input),
    onSuccess: () => invalidate(client),
  });
}

export function useReviewAdjustment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      api.post<StockAdjustment>(`/stock-adjustments/${id}/${decision}`),
    onSuccess: () => invalidate(client),
  });
}
