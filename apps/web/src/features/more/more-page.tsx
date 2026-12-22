import { ChevronRightIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useSetupGuide } from '@/features/setup-guide/setup-guide-provider';
import { NAV_SECTIONS, TAB_BAR_ITEMS, type NavItem } from '@/components/layout/nav';
import { PageHeader } from '@/components/common/page-header';
import { useWorkspaceSummary } from '@/features/analytics/api';
import { formatNumber, pluralize } from '@/lib/format';
import type { WorkspaceSummary } from '@/types/api';

/** One line of live context under each destination, so the hub is more than a list of links. */
function describe(to: string, summary: WorkspaceSummary | undefined): string | null {
  if (!summary) return null;
  switch (to) {
    case '/purchase-orders':
      return `${formatNumber(summary.openPurchaseOrders)} open · ${formatNumber(summary.awaitingDelivery)} awaiting delivery`;
    case '/suppliers':
      return `${pluralize(summary.activeSuppliers, 'active supplier')}`;
    case '/customers':
      return `${pluralize(summary.customers, 'customer')}`;
    case '/stock-adjustments':
      return summary.adjustmentsAwaitingReview > 0
        ? `${formatNumber(summary.adjustmentsAwaitingReview)} awaiting review`
        : `${formatNumber(summary.adjustmentsToday)} recorded today`;
    case '/reports':
      return `${pluralize(summary.reports, 'report')} ready to export`;
    case '/settings':
      return `${pluralize(summary.teamMembers, 'team member')}`;
    default:
      return null;
  }
}

/** The phone hub for every module that does not fit in the bottom tab bar. */
export default function MorePage() {
  const summary = useWorkspaceSummary().data;
  const guide = useSetupGuide();
  const inTabBar = new Set(TAB_BAR_ITEMS.map((item) => item.to));
  const items: NavItem[] = NAV_SECTIONS.flatMap((section) => section.items).filter(
    (item) => !inTabBar.has(item.to),
  );

  return (
    <div className="space-y-6">
      <PageHeader title="More" description="Suppliers, purchasing, adjustments, reports and settings." />
      <nav aria-label="More sections">
        <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-card">
          {items.map((item) => {
            const detail = describe(item.to, summary);
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex items-center gap-3.5 px-4 py-3.5 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{item.label}</span>
                    {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-label="Help">
        <button
          type="button"
          onClick={() => guide.send('reopen')}
          className="flex w-full items-center justify-between rounded-xl border bg-card px-4 py-3.5 text-left shadow-card outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <span>
            <span className="block font-medium text-foreground">Setup guide</span>
            <span className="block text-sm text-muted-foreground">How to use Stockwise, step by step.</span>
          </span>
          {guide.data ? (
            <span className="text-sm font-semibold text-muted-foreground tabular-nums">
              {guide.data.doneCount}/{guide.data.total}
            </span>
          ) : null}
        </button>
      </section>
    </div>
  );
}
