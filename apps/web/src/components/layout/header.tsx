import { Fragment } from 'react';
import { MenuIcon, SearchIcon } from 'lucide-react';
import { useMatches } from 'react-router';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { useRouteUsesDateRange } from '@/components/common/page-header';
import { Brand } from '@/components/layout/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { UserMenu } from '@/components/layout/user-menu';
import { Button } from '@/components/ui/button';
import { NotificationsMenu } from '@/features/notifications/notifications-menu';
import type { RouteHandle } from '@/routes/handle';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** `WORKSPACE / INVENTORY / PRODUCT` from the matched routes' handles. */
function Breadcrumbs() {
  const crumbs = useMatches()
    .map((match) => (match.handle as RouteHandle | undefined)?.crumb)
    .filter((crumb): crumb is string => Boolean(crumb));

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="eyebrow flex items-center gap-2 text-muted-foreground">
        <li>Workspace</li>
        {crumbs.map((crumb, index) => (
          <Fragment key={`${crumb}-${index}`}>
            <li aria-hidden="true">/</li>
            <li
              className={
                index === crumbs.length - 1 ? 'truncate text-secondary-foreground' : 'truncate'
              }
              aria-current={index === crumbs.length - 1 ? 'page' : undefined}
            >
              {crumb}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

interface HeaderProps {
  onOpenSearch: () => void;
  onOpenMenu: () => void;
}

/**
 * Top bar. Wide screens: breadcrumb, search, reporting period, notifications, account.
 * Phones: the brand, then search, notifications and account as icons.
 */
export function Header({ onOpenSearch, onOpenMenu }: HeaderProps) {
  const usesDateRange = useRouteUsesDateRange();

  return (
    <header className="sticky top-0 z-30 border-b bg-sidebar/95 backdrop-blur-sm supports-backdrop-filter:bg-sidebar/85 lg:bg-background/95 lg:supports-backdrop-filter:bg-background/80">
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:gap-3 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2 hidden text-muted-foreground md:inline-flex lg:hidden"
          onClick={onOpenMenu}
          aria-label="Open navigation"
        >
          <MenuIcon className="size-5" />
        </Button>

        <Brand className="lg:hidden" />
        <div className="hidden min-w-0 flex-1 lg:block">
          <Breadcrumbs />
        </div>

        <div className="ml-auto flex items-center gap-1 lg:gap-3">
          {/* Search: a full field on wide screens, an icon on small ones. */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden h-9 w-64 items-center gap-2 rounded-lg border bg-muted/70 px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 lg:flex xl:w-72"
          >
            <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate text-left">Search products, orders</span>
            <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[0.6875rem] leading-none font-medium text-muted-foreground">
              {IS_MAC ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground lg:hidden"
            onClick={onOpenSearch}
            aria-label="Search"
          >
            <SearchIcon className="size-[1.125rem]" />
          </Button>

          {usesDateRange && <DateRangePicker className="hidden lg:inline-flex" />}
          <ThemeToggle />
          <NotificationsMenu />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
