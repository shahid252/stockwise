import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { SessionSplash } from '@/features/auth/route-guards';
import { useAuth, type AuthStatus } from '@/features/auth/auth-context';

const LandingPage = lazy(() => import('./landing-page'));

/** Where the dashboard lives. Everything else in the app keeps its own URL (/inventory, /orders, …). */
export const DASHBOARD_PATH = '/dashboard';

export type HomeView = 'checking' | 'landing' | 'dashboard';

/** What "/" shows: wait for the session to be restored, then send members to the app and visitors to the landing page. */
export function homeView(status: AuthStatus): HomeView {
  if (status === 'loading') return 'checking';
  return status === 'authenticated' ? 'dashboard' : 'landing';
}

export function HomeRoute() {
  const { status } = useAuth();
  const view = homeView(status);

  if (view === 'checking') return <SessionSplash />;
  if (view === 'dashboard') return <Navigate to={DASHBOARD_PATH} replace />;
  return (
    <Suspense fallback={null}>
      <LandingPage />
    </Suspense>
  );
}
