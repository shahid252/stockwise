import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { invalidateStock, queryKeys } from '@/lib/query-client';
import type { SalesOrder } from '@/types/api';

export interface SaleProduct {
  id: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantityOnHand: number;
  available: number;
}

export interface CreateSaleInput {
  items: { productId: string; quantity: number; expectedUnitPrice: number; note?: string }[];
  discount?: number;
  paymentType: 'CASH' | 'UDHAAR';
  customerId?: string;
  idempotencyKey: string;
}

/** Product search for the counter: only fast fields, no cost. */
export function useSaleProducts(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ['products', 'sale-search', term],
    queryFn: ({ signal }) =>
      api.get<SaleProduct[]>('/sales/products', { q: term, limit: 20 }, signal),
    staleTime: 5_000,
    placeholderData: (previous) => previous,
  });
}

export function useCreateSale() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSaleInput) => api.post<SalesOrder>('/sales', input),
    onSuccess: () => {
      void invalidateStock(client);
      void client.invalidateQueries({ queryKey: queryKeys.customers });
      void client.invalidateQueries({ queryKey: ['udhaar'] });
    },
  });
}
