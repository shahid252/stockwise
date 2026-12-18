import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { formatMoney, formatMoneyCompact, formatMoneyRounded } from '@/lib/format';
import { queryKeys } from '@/lib/query-client';
import type { StoreSettings } from '@/types/api';

export type UpdateSettingsInput = Partial<Omit<StoreSettings, 'updatedAt'>>;

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: () => api.get<StoreSettings>('/settings'),
    staleTime: 5 * 60_000,
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => api.patch<StoreSettings>('/settings', input),
    onSuccess: (settings) => {
      client.setQueryData(queryKeys.settings, settings);
      // The reorder threshold and currency change what stock screens show.
      void client.invalidateQueries({ queryKey: queryKeys.products });
      void client.invalidateQueries({ queryKey: queryKeys.analytics });
      void client.invalidateQueries({ queryKey: queryKeys.suppliers });
    },
  });
}

/** Money formatters bound to the workspace currency. */
export function useMoney() {
  const currency = useSettings().data?.currency ?? 'USD';
  return {
    currency,
    format: (value: number) => formatMoney(value, currency),
    rounded: (value: number) => formatMoneyRounded(value, currency),
    compact: (value: number) => formatMoneyCompact(value, currency),
  };
}
