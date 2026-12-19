import { CompassIcon } from 'lucide-react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';

/** Unknown URL inside the signed-in shell. */
export function NotFoundPage() {
  return (
    <EmptyState
      icon={CompassIcon}
      title="This page does not exist"
      description="The link may be out of date, or the record may have been deleted."
      action={
        <Button asChild>
          <Link to="/dashboard">Back to overview</Link>
        </Button>
      }
      className="min-h-[60vh]"
    />
  );
}

/** Last line of defence: a page threw while rendering or its code failed to load. */
export function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  if (notFound) return <NotFoundPage />;

  // A failed dynamic import usually means a new version was deployed; reloading picks it up.
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <ErrorState
        title="Something went wrong on this page"
        error={new Error('Reload the page to try again. If it keeps happening, contact your workspace admin.')}
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}
