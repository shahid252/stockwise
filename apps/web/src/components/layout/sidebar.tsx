import { cn } from 'cn';
import { ArrowRightIcon } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Brand } from '@/components/layout/brand';
import { NAV_SECTIONS, type NavItem } from '@/components/layout/nav';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaceSummary } from '@/features/analytics/api';
import { useSetupGuide } from '@/features/setup-guide/setup-guide-provider';
import { formatNumber, pluralize } from '@/lib/format';
import type { WorkspaceSummary } from '@/types/api';

function SidebarLink({
  item,
  summary,
  onNavigate,
}: {
  item: NavItem;
  summary: WorkspaceSummary | undefined;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const count = item.badge && summary ? summary[item.badge] : 0;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group/nav relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30',
          isActive
            ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-card'
            : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            aria-hidden="true"
            className={cn(
              'size-[1.125rem] shrink-0',
              isActive ? 'text-white' : 'text-muted-foreground group-hover/nav:text-primary',
            )}
          />
          <span className="truncate">{item.label}</span>
          {count > 0 ? (
            <span
              className={cn(
                'ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums',
                isActive ? 'bg-white/20 text-white' : 'bg-signal text-signal-foreground',
              )}
            >
              {formatNumber(count)}
              <span className="sr-only"> {item.badgeLabel}</span>
            </span>
          ) : (
            // The amber marker from the prototype: a quiet signal of "you are here".
            isActive && (
              <span aria-hidden="true" className="ml-auto size-1.5 rounded-full bg-signal" />
            )
          )}
        </>
      )}
    </NavLink>
  );
}

/** Live restock summary, in the slot where the prototype had an upsell card. */
function RestockSignals({
  summary,
  loading,
  onNavigate,
}: {
  summary: WorkspaceSummary | undefined;
  loading: boolean;
  onNavigate?: () => void;
}) {
  const needsAttention = summary ? summary.lowStock + summary.outOfStock : 0;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-card">
      <p className="eyebrow text-primary">Restock signals</p>
      {loading ? (
        <div className="mt-2 space-y-2" aria-hidden="true">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-40" />
        </div>
      ) : needsAttention > 0 && summary ? (
        <>
          <p className="mt-1.5 font-heading text-base leading-snug font-medium text-forest">
            {pluralize(needsAttention, 'product')} to restock
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            {formatNumber(summary.lowStock)} low · {formatNumber(summary.outOfStock)} out of stock
          </p>
          <Link
            to="/inventory?stock=ATTENTION"
            onClick={onNavigate}
            className="mt-3 inline-flex items-center gap-1 rounded-md text-[0.8125rem] font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            Review products
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          <p className="mt-1.5 font-heading text-base leading-snug font-medium text-forest">
            Stock levels look healthy
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            Nothing is at or below its reorder level.
          </p>
        </>
      )}
    </div>
  );
}

/** Sidebar body, shared by the fixed desktop sidebar and the tablet slide-over. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const summary = useWorkspaceSummary();
  const guide = useSetupGuide();

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Brand />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-3 scrollbar-thin">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="eyebrow px-3 pb-2 text-muted-foreground">{section.label}</p>
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.to}>
                  <SidebarLink item={item} summary={summary.data} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <p className="eyebrow px-3 pb-2 text-muted-foreground">Help</p>
          <button
            type="button"
            onClick={() => {
              guide.send('reopen');
              onNavigate?.();
            }}
            className="flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            <span className="truncate">Setup guide</span>
            {guide.data ? (
              <span className="ml-auto text-xs font-semibold text-muted-foreground tabular-nums">
                {guide.data.doneCount}/{guide.data.total}
              </span>
            ) : null}
          </button>
        </div>
      </nav>

      <div className="shrink-0 p-3">
        <RestockSignals
          summary={summary.data}
          loading={summary.isLoading}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
}
