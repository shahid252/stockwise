import type { ReactNode } from 'react';
import { ShieldAlertIcon } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router';
import { EmptyState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import type { Permission } from '@/lib/permissions';

/** Full-screen placeholder while the session is being restored from the refresh cookie. */
export function SessionSplash() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background"
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden="true"
        className="flex size-11 animate-pulse items-center justify-center rounded-xl bg-primary font-heading text-xl font-semibold text-white"
      >
        S
      </span>
      <p className="text-sm text-muted-foreground">Opening your workspace…</p>
    </div>
  );
}

/** Everything inside requires a signed-in user; otherwise the visitor is sent to sign in. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionSplash />;
  if (status === 'unauthenticated') {
    // Remember where the visitor was heading so sign-in can return them there.
    return (
      <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }
  return children;
}

/** The sign-in page is only for signed-out visitors. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionSplash />;
  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from;
    // Only follow in-app paths; never an absolute URL supplied from outside.
    return (
      <Navigate
        to={from?.startsWith('/') && !from.startsWith('//') ? from : '/dashboard'}
        replace
      />
    );
  }
  return children;
}

/**
 * Guards a page by permission. The navigation already hides what a role cannot do; this covers
 * a typed or bookmarked URL. The API enforces the same rule regardless.
 */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { can } = useAuth();
  if (can(permission)) return children;

  return (
    <EmptyState
      icon={ShieldAlertIcon}
      title="You do not have access to this page"
      description="Your role does not include this area. Ask a workspace admin if you need it."
      action={
        <Button variant="outline" asChild>
          <Link to="/dashboard">Back to overview</Link>
        </Button>
      }
      className="min-h-[60vh]"
    />
  );
}
