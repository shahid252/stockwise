import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import type { Customer, CustomerStats } from '@/types/api';

/** List filters: `type` (NEW | RETURNING). Sort keys: name, orderCount, totalSpent, lastOrderAt, createdAt. */
export interface CustomerInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

export function useCustomers(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.customers, 'list', query],
    queryFn: () => api.list<Customer>('/customers', query),
    placeholderData: keepPreviousData,
  });
}

export function useCustomerStats() {
  return useQuery({
    queryKey: [...queryKeys.customers, 'stats'],
    queryFn: () => api.get<CustomerStats>('/customers/stats'),
  });
}

export function useCustomer(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.customers, 'detail', id],
    queryFn: () => api.get<Customer>(`/customers/${id}`),
    enabled: Boolean(id),
  });
}

/** Loader for customer pickers. */
export function searchCustomers(term: string): Promise<Customer[]> {
  return api
    .list<Customer>('/customers', { search: term, pageSize: 20, sort: 'name', order: 'asc' })
    .then((page) => page.data);
}

function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.customers }),
    client.invalidateQueries({ queryKey: queryKeys.analytics }),
  ]);
}

/** Create when `id` is omitted, otherwise update. */
export function useSaveCustomer(id?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerInput) =>
      id ? api.patch<Customer>(`/customers/${id}`, input) : api.post<Customer>('/customers', input),
    onSuccess: () => invalidate(client),
  });
}

export function useDeleteCustomer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/customers/${id}`),
    onSuccess: () => invalidate(client),
  });
}
