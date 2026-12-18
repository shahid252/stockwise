import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { invalidateStock, queryKeys } from '@/lib/query-client';
import type { SalesOrder, SalesOrderStats, SalesOrderSummary } from '@/types/api';

/**
 * List filters: `status`, `customerId`, `from` / `to` (order date, inclusive).
 * Sort keys: number, placedAt, total, itemCount.
 */
export interface OrderInput {
  customerId: string;
  notes?: string | null;
  /** One line per product. The unit price is the product's price at the moment of ordering. */
  items: { productId: string; quantity: number }[];
}

export type OrderAction = 'process' | 'fulfill' | 'cancel';

export function useOrders(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.orders, 'list', query],
    queryFn: () => api.list<SalesOrderSummary>('/orders', query),
    placeholderData: keepPreviousData,
  });
}

export function useOrderStats() {
  return useQuery({
    queryKey: [...queryKeys.orders, 'stats'],
    queryFn: () => api.get<SalesOrderStats>('/orders/stats'),
  });
}

export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.orders, 'detail', id],
    queryFn: () => api.get<SalesOrder>(`/orders/${id}`),
    enabled: Boolean(id),
  });
}

/** Orders change committed stock (on create / cancel) and on-hand stock (on fulfil). */
function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.orders }),
    client.invalidateQueries({ queryKey: queryKeys.customers }),
    invalidateStock(client),
  ]);
}

export function useCreateOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderInput) => api.post<SalesOrder>('/orders', input),
    onSuccess: () => invalidate(client),
  });
}

/** Move an order forward (`process`, `fulfill`) or cancel it. */
export function useOrderAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: OrderAction) => api.post<SalesOrder>(`/orders/${id}/${action}`),
    onSuccess: () => invalidate(client),
  });
}
