import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { invalidateStock, queryKeys } from '@/lib/query-client';
import type { ProductDetail, PurchaseOrder, PurchaseOrderStats, PurchaseOrderSummary } from '@/types/api';

/**
 * List filters: `status`, `supplierId`, `from` / `to` (created date, inclusive).
 * Sort keys: number, createdAt, expectedAt, total, itemCount.
 */
export interface PurchaseOrderInput {
  supplierId: string;
  /** Expected delivery date, `YYYY-MM-DD`. */
  expectedAt?: string | null;
  notes?: string | null;
  /** One line per product. On update the lines replace the existing ones. */
  items: { productId: string; quantity: number; unitCost: number }[];
}

export interface ReceiveInput {
  /** Quantity that actually arrived per line. Lines left out are received in full. */
  items: { itemId: string; receivedQuantity: number }[];
}

export type PurchaseOrderAction = 'confirm' | 'ship' | 'cancel';

export function usePurchaseOrders(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.purchaseOrders, 'list', query],
    queryFn: () => api.list<PurchaseOrderSummary>('/purchase-orders', query),
    placeholderData: keepPreviousData,
  });
}

export function usePurchaseOrderStats() {
  return useQuery({
    queryKey: [...queryKeys.purchaseOrders, 'stats'],
    queryFn: () => api.get<PurchaseOrderStats>('/purchase-orders/stats'),
  });
}

export function usePurchaseOrder(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.purchaseOrders, 'detail', id],
    queryFn: () => api.get<PurchaseOrder>(`/purchase-orders/${id}`),
    enabled: Boolean(id),
  });
}

function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.purchaseOrders }),
    invalidateStock(client),
  ]);
}

/** Create a draft when `id` is omitted, otherwise update the draft. */
export function useSavePurchaseOrder(id?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PurchaseOrderInput) =>
      id
        ? api.patch<PurchaseOrder>(`/purchase-orders/${id}`, input)
        : api.post<PurchaseOrder>('/purchase-orders', input),
    onSuccess: () => invalidate(client),
  });
}

/** Drafts only. */
export function useDeletePurchaseOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/purchase-orders/${id}`),
    onSuccess: () => invalidate(client),
  });
}

/** `confirm` a draft, mark a confirmed order as shipped (`ship`), or `cancel` it. */
export function usePurchaseOrderAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: PurchaseOrderAction) => api.post<PurchaseOrder>(`/purchase-orders/${id}/${action}`),
    onSuccess: () => invalidate(client),
  });
}

/** Record the delivery: adds stock, updates average cost and writes the ledger. */
export function useReceivePurchaseOrder(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ReceiveInput) => api.post<PurchaseOrder>(`/purchase-orders/${id}/receive`, input),
    onSuccess: () => invalidate(client),
  });
}

/**
 * Full product records for the lines of a draft being edited. An order's lines carry only the
 * product's id, SKU and name; the line editor also needs stock and cost. Shares the cache entry
 * of the product detail page (`GET /products/:id`).
 */
export function useLineProducts(productIds: string[]) {
  return useQueries({
    queries: productIds.map((productId) => ({
      queryKey: [...queryKeys.products, 'detail', productId],
      queryFn: () => api.get<ProductDetail>(`/products/${productId}`),
    })),
    combine: (results) => ({
      products: results.map((result) => result.data),
      isLoading: results.some((result) => result.isLoading),
      error: results.find((result) => result.error)?.error ?? null,
      refetch: () => void Promise.all(results.map((result) => result.refetch())),
    }),
  });
}
