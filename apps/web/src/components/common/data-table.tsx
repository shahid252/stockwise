import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { cn } from 'cn';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { SortOrder } from '@/types/api';

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** The API sort key. Omit for columns that cannot be sorted. */
  sortKey?: string;
  align?: 'left' | 'right';
  /** Hide the column below this width to keep the table inside the viewport. */
  hideBelow?: 'lg' | 'xl';
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading: boolean;
  /** True while a new page or filter is loading over existing rows. */
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Rendered when there are no rows: an `<EmptyState>`. */
  empty: ReactNode;
  sort?: { key: string; order: SortOrder };
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  /** Accessible name for a clickable row, e.g. the product name. */
  rowLabel?: (row: T) => string;
  /** Phones show this stacked card instead of the table row. */
  mobileCard?: (row: T) => ReactNode;
  skeletonRows?: number;
}

const HIDE_BELOW = {
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
} as const;

/** Clicks on links, buttons and menus inside a row act on that control, not on the row. */
function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('a, button, input, [role="menuitem"]') !== null;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  isFetching = false,
  error,
  onRetry,
  empty,
  sort,
  onSort,
  onRowClick,
  rowLabel,
  mobileCard,
  skeletonRows = 6,
}: DataTableProps<T>) {
  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />;
  if (!isLoading && rows?.length === 0) return <>{empty}</>;

  const handleRowClick = (row: T) => (event: MouseEvent) => {
    if (!onRowClick || isInteractive(event.target)) return;
    // Selecting text in a row should not navigate away.
    if (window.getSelection()?.toString()) return;
    onRowClick(row);
  };

  const handleRowKey = (row: T) => (event: KeyboardEvent) => {
    if (!onRowClick || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onRowClick(row);
    }
  };

  const busy = isFetching && !isLoading;

  return (
    <div aria-busy={isLoading || isFetching} className="relative">
      {mobileCard && (
        <ul
          className={cn('divide-y border-t md:hidden', busy && 'opacity-60 transition-opacity')}
        >
          {isLoading
            ? Array.from({ length: Math.min(skeletonRows, 4) }, (_, index) => (
                <li key={index} className="space-y-2.5 px-(--card-spacing) py-4" aria-hidden="true">
                  <div className="flex justify-between gap-4">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-5 w-16" />
                  </div>
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-28" />
                </li>
              ))
            : rows?.map((row) => (
                <li key={rowKey(row)}>
                  {onRowClick ? (
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={rowLabel ? `Open ${rowLabel(row)}` : undefined}
                      onClick={handleRowClick(row)}
                      onKeyDown={handleRowKey(row)}
                      className="cursor-pointer px-(--card-spacing) py-4 transition-colors outline-none focus-visible:bg-accent active:bg-muted"
                    >
                      {mobileCard(row)}
                    </div>
                  ) : (
                    <div className="px-(--card-spacing) py-4">{mobileCard(row)}</div>
                  )}
                </li>
              ))}
        </ul>
      )}

      <div className={cn(mobileCard && 'hidden md:block', busy && 'opacity-60 transition-opacity')}>
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => {
                const active = sort && column.sortKey === sort.key;
                return (
                  <TableHead
                    key={column.id}
                    aria-sort={
                      active ? (sort.order === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                    className={cn(
                      column.align === 'right' && 'text-right',
                      column.hideBelow && HIDE_BELOW[column.hideBelow],
                      column.className,
                    )}
                  >
                    {column.sortKey && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(column.sortKey as string)}
                        className={cn(
                          'group/sort -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 tracking-[inherit] uppercase transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30',
                          column.align === 'right' && 'flex-row-reverse',
                          active && 'text-foreground',
                        )}
                      >
                        {column.header}
                        {active ? (
                          sort.order === 'asc' ? (
                            <ArrowUpIcon className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDownIcon className="size-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ChevronsUpDownIcon
                            className="size-3.5 opacity-40 group-hover/sort:opacity-100"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: skeletonRows }, (_, rowIndex) => (
                  <TableRow key={rowIndex} aria-hidden="true" className="hover:bg-transparent">
                    {columns.map((column, columnIndex) => (
                      <TableCell
                        key={column.id}
                        className={cn(column.hideBelow && HIDE_BELOW[column.hideBelow])}
                      >
                        <Skeleton
                          className={cn(
                            'h-5',
                            columnIndex === 0 ? 'w-40' : 'w-20',
                            column.align === 'right' && 'ml-auto',
                          )}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : rows?.map((row) => (
                  <TableRow
                    key={rowKey(row)}
                    onClick={handleRowClick(row)}
                    onKeyDown={handleRowKey(row)}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={onRowClick && rowLabel ? `Open ${rowLabel(row)}` : undefined}
                    className={cn(
                      onRowClick &&
                        'cursor-pointer outline-none focus-visible:bg-accent focus-visible:shadow-[inset_2px_0_0_var(--primary)]',
                    )}
                  >
                    {columns.map((column) => (
                      <TableCell
                        key={column.id}
                        className={cn(
                          column.align === 'right' && 'text-right tabular-nums',
                          column.hideBelow && HIDE_BELOW[column.hideBelow],
                          column.className,
                        )}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
