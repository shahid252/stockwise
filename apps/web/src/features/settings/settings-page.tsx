import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { TabNav, type TabNavItem } from '@/components/common/tab-nav';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';

/** Shown while a tab's code loads, so the header and tabs stay in place. */
function TabSkeleton() {
  return (
    <div className="max-w-3xl space-y-6" aria-busy="true" aria-label="Loading settings">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-44 rounded-xl" />
    </div>
  );
}

/**
 * Frame for the Settings module. Workspace and Team are admin areas, so their tabs are only
 * offered to roles that can use them; everyone has Account.
 */
export default function SettingsPage() {
  const { can } = useAuth();
  const canManageWorkspace = can('settings.manage');
  const canManageTeam = can('team.manage');

  const tabs: TabNavItem[] = [
    ...(canManageWorkspace ? [{ to: '/settings', label: 'Workspace', end: true }] : []),
    ...(canManageTeam ? [{ to: '/settings/team', label: 'Team' }] : []),
    { to: '/settings/account', label: 'Account' },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Settings"
        description={
          canManageWorkspace
            ? 'Store profile, stock alerts, team access and your own account.'
            : 'Your profile and password.'
        }
      />

      <div className="space-y-5">
        <TabNav label="Settings sections" tabs={tabs} />
        <Suspense fallback={<TabSkeleton />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}
