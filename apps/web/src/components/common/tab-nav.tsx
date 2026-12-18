import { cn } from 'cn';
import { NavLink } from 'react-router';

export interface TabNavItem {
  to: string;
  label: string;
  /** Match the path exactly (for the first tab of a section). */
  end?: boolean;
}

/** Section tabs that are real links, so each tab has its own URL and works with back / forward. */
export function TabNav({ label, tabs, className }: { label: string; tabs: TabNavItem[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn('-mx-1 overflow-x-auto px-1 no-scrollbar', className)}>
      <ul className="flex min-w-max gap-6 border-b">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  '-mb-px inline-flex h-10 items-center border-b-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:text-primary',
                  isActive
                    ? 'border-primary text-forest'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )
              }
            >
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
