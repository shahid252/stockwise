import { cn } from 'cn';
import { Link } from 'react-router';
import { useSettings } from '@/features/settings/api';

/** The Stockwise mark: an emerald tile with the "S" monogram, or the store's own logo. */
export function BrandMark({ className }: { className?: string }) {
  const logo = useSettings().data?.logoDataUrl;

  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        className={cn('size-9 shrink-0 rounded-lg border bg-white object-contain', className)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-lg font-semibold text-white',
        className,
      )}
    >
      S
    </span>
  );
}

/** Mark plus wordmark, linking home. The store name sits underneath when it has been set. */
export function Brand({ className }: { className?: string }) {
  const storeName = useSettings().data?.storeName;
  const showStore = storeName && storeName.trim().toLowerCase() !== 'stockwise';

  return (
    <Link
      to="/dashboard"
      className={cn(
        'flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30',
        className,
      )}
    >
      <BrandMark />
      <span className="flex min-w-0 flex-col">
        <span className="font-heading text-xl leading-6 font-semibold tracking-tight text-forest">
          stockwise
        </span>
        {showStore && (
          <span className="truncate text-xs leading-4 text-muted-foreground">{storeName}</span>
        )}
      </span>
    </Link>
  );
}
