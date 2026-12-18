import { useMutation, useQuery } from '@tanstack/react-query';
import type { DateRange } from '@/hooks/use-date-range';
import { api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import type { ExportDataset, ReportFormat, ReportsOverview } from '@/types/api';

export function useReports() {
  return useQuery({
    queryKey: [...queryKeys.reports, 'overview'],
    queryFn: () => api.get<ReportsOverview>('/reports'),
  });
}

/** Download one report. Reports that use the reporting period are limited to `period`. */
export function useDownloadReport() {
  return useMutation({
    mutationFn: ({ key, format, period }: { key: string; format: ReportFormat; period: DateRange }) =>
      api.download(`/reports/${key}/download`, { format, from: period.from, to: period.to }, `${key}.${format}`),
  });
}

/** Full CSV export of one dataset (Settings › Workspace › Data export). */
export function useExportDataset() {
  return useMutation({
    mutationFn: (dataset: ExportDataset) => api.download(`/exports/${dataset}`, undefined, `${dataset}.csv`),
  });
}
