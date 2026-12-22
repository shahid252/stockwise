import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { LedgerResult, Statement, UdhaarCustomer, UdhaarList } from '@/types/api';

export function useUdhaarList(q: string) {
  return useQuery({
    queryKey: ['udhaar', 'list', q.trim()],
    queryFn: ({ signal }) => api.get<UdhaarList>('/udhaar/customers', { q: q.trim() }, signal),
    placeholderData: (previous) => previous,
  });
}

/** Any customer by name or phone, with what they owe, for the sale screen. */
export function useUdhaarCustomerSearch(q: string, enabled = true) {
  return useQuery({
    queryKey: ['udhaar', 'search', q.trim()],
    queryFn: ({ signal }) =>
      api.get<UdhaarCustomer[]>('/udhaar/customer-search', { q: q.trim() }, signal),
    enabled,
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
}

export function useStatement(id: string | undefined, month: string | undefined) {
  return useQuery({
    queryKey: ['udhaar', 'statement', id, month ?? 'current'],
    queryFn: ({ signal }) =>
      api.get<Statement>(`/udhaar/customers/${id}/statement`, { month }, signal),
    enabled: Boolean(id),
  });
}

export function useReceivePayment(customerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { amount: number; note?: string; idempotencyKey: string }) =>
      api.post<LedgerResult>(`/udhaar/customers/${customerId}/payments`, input),
    onSuccess: () => client.invalidateQueries({ queryKey: ['udhaar'] }),
  });
}

export function useCorrectBalance(customerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { amount: number; reason: string; idempotencyKey: string }) =>
      api.post<LedgerResult>(`/udhaar/customers/${customerId}/corrections`, input),
    onSuccess: () => client.invalidateQueries({ queryKey: ['udhaar'] }),
  });
}
