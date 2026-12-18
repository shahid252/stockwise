import type { ReactNode } from 'react';
import { cn } from 'cn';
import { ChevronLeftIcon } from 'lucide-react';
import { Link, useMatches } from 'react-router';
import { DateRangePicker } from '@/components/common/date-range-picker';
import type { RouteHandle } from '@/routes/handle';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Primary actions, right-aligned on wide screens. */
  actions?: ReactNode;
  /** Detail pages: where "back" leads, and what that place is called. */
  back?: { to: string; label: string };
  /** A status pill or similar, shown next to the title. */
  badge?: ReactNode;
  className?: string;
}

/** Whether the current route filters its data by the workspace reporting period. */
export function useRouteUsesDateRange(): boolean {
  return useMatches().some((match) => (match.handle as RouteHandle | undefined)?.dateRange);
}

/**
 * Title, one-line description and actions for a page. On small screens the reporting-period
 * control lives here, under the description; on large screens it sits in the top bar.
 */
export function PageHeader({ title, description, actions, back, badge, className }: PageHeaderProps) {
  const usesDateRange = useRouteUsesDateRange();

  return (
    <header className={cn('flex flex-col gap-4', className)}>
      {back && (
        <Link
          to={back.to}
          className="-ml-1 inline-flex w-fit items-center gap-1 rounded-md px-1 py-0.5 text-sm font-medium text-primary transition-colors outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-[1.75rem] leading-9 font-medium text-balance sm:text-[2rem] sm:leading-10">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="mt-1.5 max-w-2xl text-[0.9375rem] text-pretty text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {usesDateRange && <DateRangePicker className="w-fit lg:hidden" />}
    </header>
  );
}
