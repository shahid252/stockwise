import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import type { Supplier, SupplierStats, SupplierStatus } from '@/types/api';

/** List filters: `status` (ACTIVE | INACTIVE). Sort keys: name, leadTimeDays, productCount, createdAt. */
export interface SupplierInput {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  leadTimeDays?: number | null;
  status?: SupplierStatus;
  notes?: string | null;
}

export function useSuppliers(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.suppliers, 'list', query],
    queryFn: () => api.list<Supplier>('/suppliers', query),
    placeholderData: keepPreviousData,
  });
}

export function useSupplierStats() {
  return useQuery({
    queryKey: [...queryKeys.suppliers, 'stats'],
    queryFn: () => api.get<SupplierStats>('/suppliers/stats'),
  });
}

export function useSupplier(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.suppliers, 'detail', id],
    queryFn: () => api.get<Supplier>(`/suppliers/${id}`),
    enabled: Boolean(id),
  });
}

/** Loader for supplier pickers: active suppliers matching a search term. */
export function searchSuppliers(term: string): Promise<Supplier[]> {
  return api
    .list<Supplier>('/suppliers', { search: term, status: 'ACTIVE', pageSize: 20, sort: 'name', order: 'asc' })
    .then((page) => page.data);
}

function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.suppliers }),
    client.invalidateQueries({ queryKey: queryKeys.products }),
    client.invalidateQueries({ queryKey: queryKeys.analytics }),
  ]);
}

/** Create when `id` is omitted, otherwise update. */
export function useSaveSupplier(id?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: SupplierInput) =>
      id ? api.patch<Supplier>(`/suppliers/${id}`, input) : api.post<Supplier>('/suppliers', input),
    onSuccess: () => invalidate(client),
  });
}

export function useDeleteSupplier() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/suppliers/${id}`),
    onSuccess: () => invalidate(client),
  });
}
