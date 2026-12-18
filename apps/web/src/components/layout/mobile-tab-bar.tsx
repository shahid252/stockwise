import { cn } from 'cn';
import { NavLink, useLocation } from 'react-router';
import { MORE_ROUTES, TAB_BAR_ITEMS } from '@/components/layout/nav';

/**
 * Phone navigation: five thumb-reachable tabs. The amber bar above the active tab is the
 * prototype's active marker. Routes without a tab of their own keep "More" highlighted.
 */
export function MobileTabBar() {
  const { pathname } = useLocation();
  const underMore = MORE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
        {TAB_BAR_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className="group/tab relative flex h-full flex-col items-center justify-center gap-1 outline-none"
              >
                {({ isActive }) => {
                  const active = item.to === '/more' ? underMore : isActive;
                  return (
                    <>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute top-0 h-[3px] w-10 rounded-b-full transition-colors',
                          active ? 'bg-signal' : 'bg-transparent',
                        )}
                      />
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          'size-[1.375rem] transition-colors',
                          active ? 'text-primary' : 'text-muted-foreground',
                        )}
                        strokeWidth={active ? 2.2 : 1.8}
                      />
                      <span
                        className={cn(
                          'text-[0.6875rem] leading-none transition-colors group-focus-visible/tab:underline',
                          active ? 'font-semibold text-primary' : 'font-medium text-muted-foreground',
                        )}
                      >
                        {item.label}
                      </span>
                    </>
                  );
                }}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
