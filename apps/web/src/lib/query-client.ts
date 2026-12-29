import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api-client';

/** Retry transient failures only: a 4xx will not succeed the second time. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: shouldRetry,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
      // Send the request even when the browser says it is offline, so the person gets a real
      // "could not reach the server" error instead of a button that spins forever.
      networkMode: 'always',
    },
  },
});

/**
 * Query-key roots. Every stock-changing action (receiving, fulfilling, adjusting) touches the
 * same set of screens, so they are invalidated together through `invalidateStock`.
 */
export const queryKeys = {
  products: ['products'] as const,
  categories: ['categories'] as const,
  suppliers: ['suppliers'] as const,
  customers: ['customers'] as const,
  orders: ['orders'] as const,
  purchaseOrders: ['purchase-orders'] as const,
  adjustments: ['stock-adjustments'] as const,
  movements: ['stock-movements'] as const,
  analytics: ['analytics'] as const,
  reports: ['reports'] as const,
  notifications: ['notifications'] as const,
  settings: ['settings'] as const,
  users: ['users'] as const,
  search: ['search'] as const,
};

const STOCK_KEYS = [
  queryKeys.products,
  // Open orders and purchase orders show live on-hand figures for their lines.
  queryKeys.orders,
  queryKeys.purchaseOrders,
  queryKeys.movements,
  queryKeys.analytics,
  queryKeys.reports,
  queryKeys.notifications,
  queryKeys.suppliers,
  queryKeys.categories,
] as const;

export function invalidateStock(client: QueryClient = queryClient): Promise<void[]> {
  return Promise.all(STOCK_KEYS.map((queryKey) => client.invalidateQueries({ queryKey })));
}
