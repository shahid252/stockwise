import type { ComponentType, ReactNode } from 'react';
import { cn } from 'cn';
import { CloudOffIcon, RefreshCwIcon, type LucideProps } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

interface EmptyStateProps {
  icon: ComponentType<LucideProps>;
  title: string;
  description?: string;
  /** The next step: usually the primary action that fills this list. */
  action?: ReactNode;
  className?: string;
}

/** Shown when a list has nothing in it. Always says what would appear and how to get there. */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 py-14 text-center sm:py-16',
        className,
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-xl bg-muted text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-medium">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

interface ErrorStateProps {
  error?: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

/** Shown when loading failed. Says what happened and offers the way forward. */
export function ErrorState({
  error,
  title = 'This could not be loaded',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center px-6 py-14 text-center sm:py-16',
        className,
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <CloudOffIcon className="size-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-medium">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">
        {errorMessage(error)}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-5" onClick={onRetry}>
          <RefreshCwIcon />
          Try again
        </Button>
      )}
    </div>
  );
}
