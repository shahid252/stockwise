import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatNumber } from '@/lib/format';
import type { PageMeta } from '@/types/api';

interface PaginationProps {
  meta: PageMeta | undefined;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  /** What a row is called, for "Showing 1–20 of 84 products". */
  noun?: string;
}

const PAGE_SIZES = [10, 20, 50, 100];

/** Table footer: the visible range, rows per page, and previous / next. */
export function Pagination({ meta, onPageChange, onPageSizeChange, noun = 'results' }: PaginationProps) {
  if (!meta || meta.total === 0) return null;

  const first = (meta.page - 1) * meta.pageSize + 1;
  const last = Math.min(meta.page * meta.pageSize, meta.total);
  const hasPrevious = meta.page > 1;
  const hasNext = meta.page < meta.totalPages;

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-(--card-spacing) py-3"
    >
      <p className="text-sm text-muted-foreground tabular-nums">
        <span className="text-foreground">
          {formatNumber(first)}–{formatNumber(last)}
        </span>{' '}
        of {formatNumber(meta.total)} {noun}
      </p>

      <div className="flex items-center gap-3">
        {onPageSizeChange && (
          <div className="hidden items-center gap-2 sm:flex">
            <span id="rows-per-page" className="text-sm text-muted-foreground">
              Rows
            </span>
            <Select
              value={String(meta.pageSize)}
              onValueChange={(value) => onPageSizeChange(Number(value))}
            >
              <SelectTrigger size="sm" aria-labelledby="rows-per-page" className="w-[4.5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-sm text-muted-foreground tabular-nums max-sm:sr-only">
            Page {formatNumber(meta.page)} of {formatNumber(meta.totalPages)}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={!hasPrevious}
            onClick={() => onPageChange(meta.page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={!hasNext}
            onClick={() => onPageChange(meta.page + 1)}
            aria-label="Next page"
          >
            <ChevronRightIcon />
          </Button>
        </div>
      </div>
    </nav>
  );
}
