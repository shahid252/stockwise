import { useState } from 'react';
import { CalendarRangeIcon, CameraIcon, DownloadIcon, FileTextIcon, InfoIcon } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ListCard } from '@/components/common/list-card';
import { PageHeader } from '@/components/common/page-header';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useDownloadReport, useReports } from '@/features/reports/api';
import { useMoney } from '@/features/settings/api';
import { useDateRange } from '@/hooks/use-date-range';
import { errorMessage } from '@/lib/api-client';
import { formatNumber, formatSignedPercent, formatTimeAgo } from '@/lib/format';
import type { ReportDefinition, ReportFormat } from '@/types/api';

const FORMAT_LABEL: Record<ReportFormat, string> = { csv: 'CSV', pdf: 'PDF' };

const downloadKey = (report: ReportDefinition, format: ReportFormat) => `${report.key}:${format}`;

/** Placeholder rows while the library loads. */
function LibrarySkeleton() {
  return (
    <ul className="divide-y border-t" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex items-center gap-4 px-(--card-spacing) py-4">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="hidden h-8 w-36 sm:block" />
        </li>
      ))}
    </ul>
  );
}

export default function ReportsPage() {
  const { range, label: periodLabel } = useDateRange();
  const { can } = useAuth();
  const canExport = can('reports.export');
  const money = useMoney();
  const overview = useReports();
  const download = useDownloadReport();
  // Several downloads can run at once, so each button tracks its own request.
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(new Set());

  const start = async (report: ReportDefinition, format: ReportFormat) => {
    const key = downloadKey(report, format);
    setInFlight((current) => new Set(current).add(key));
    try {
      const filename = await download.mutateAsync({ key: report.key, format, period: range });
      toast.success(`${filename} downloaded`);
    } catch (error) {
      toast.error(errorMessage(error, `${report.name} could not be downloaded. Please try again.`));
    } finally {
      setInFlight((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  };

  const data = overview.data;
  const stats = data?.stats;
  const reports = data?.reports;
  const salesChange = stats?.salesChangePct ?? null;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Reports"
        description="Export inventory, sales, purchasing and adjustment data for the selected period."
      />

      {overview.isError && !data ? (
        <Card>
          <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
        </Card>
      ) : (
        <>
          <StatGrid>
            <StatCard
              lead
              label="Reports"
              loading={overview.isLoading}
              value={stats && formatNumber(stats.reportCount)}
              hint="Ready to export"
            />
            <StatCard
              label="Inventory value"
              loading={overview.isLoading}
              value={stats && money.rounded(stats.inventoryValue)}
              hint="At cost"
            />
            <StatCard
              label="Low stock items"
              to="/inventory?stock=LOW_STOCK"
              loading={overview.isLoading}
              value={stats && formatNumber(stats.lowStockItems)}
              hint="At or below reorder level"
            />
            <StatCard
              label="Sales this month"
              loading={overview.isLoading}
              value={stats && money.rounded(stats.salesThisMonth)}
              hint={
                salesChange === null
                  ? 'No sales last month'
                  : `${formatSignedPercent(salesChange)} vs last month`
              }
              hintTone={salesChange === null ? 'neutral' : salesChange >= 0 ? 'positive' : 'negative'}
            />
          </StatGrid>

          <ListCard
            title="Reports library"
            description="Download any report as a spreadsheet (CSV) or a printable PDF."
          >
            {!canExport && (
              <p className="mx-(--card-spacing) mb-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
                <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Managers and admins can download reports. Ask one of them if you need an export.
              </p>
            )}

            {overview.isLoading ? (
              <LibrarySkeleton />
            ) : !reports?.length ? (
              <EmptyState
                icon={FileTextIcon}
                title="No reports available yet"
                description="Reports are built from your products, orders and purchase orders. Add products to get started."
                action={
                  <Button variant="outline" asChild>
                    <Link to="/inventory">Go to inventory</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y border-t">
                {reports.map((report) => {
                  const ScopeIcon = report.usesDateRange ? CalendarRangeIcon : CameraIcon;
                  return (
                    <li
                      key={report.key}
                      className="flex flex-col gap-3 px-(--card-spacing) py-4 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                          <FileTextIcon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-sans text-sm font-medium text-foreground">{report.name}</h3>
                          <p className="mt-0.5 text-sm text-pretty text-muted-foreground">
                            {report.description}
                          </p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8125rem] text-muted-foreground">
                            <ScopeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {report.usesDateRange ? `Covers ${periodLabel}` : 'Current snapshot'}
                            </span>
                            {report.updatedAt && (
                              <span>· Data updated {formatTimeAgo(report.updatedAt).toLowerCase()}</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {canExport && report.formats.length > 0 && (
                        <div className="grid shrink-0 auto-cols-fr grid-flow-col gap-2 sm:flex">
                          {report.formats.map((format) => {
                            const busy = inFlight.has(downloadKey(report, format));
                            return (
                              <Button
                                key={format}
                                variant="outline"
                                size="sm"
                                loading={busy}
                                aria-label={`Download ${report.name} as ${FORMAT_LABEL[format]}`}
                                onClick={() => void start(report, format)}
                              >
                                {/* The button shows its own spinner while the file is prepared. */}
                                {!busy && <DownloadIcon />}
                                {FORMAT_LABEL[format]}
                              </Button>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </ListCard>
        </>
      )}
    </div>
  );
}
