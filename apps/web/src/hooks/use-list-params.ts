import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { SortOrder } from '@/types/api';

/**
 * List state (page, sort, search, filters) kept in the URL, so a filtered table can be
 * bookmarked, shared, and survives a refresh or the back button.
 */
interface ListDefaults<F extends string> {
  sort: string;
  order: SortOrder;
  pageSize?: number;
  /** Filter keys this list understands, each with its default (`''` means "no filter"). */
  filters?: Record<F, string>;
}

export interface ListState<F extends string> {
  page: number;
  pageSize: number;
  sort: string;
  order: SortOrder;
  search: string;
  filters: Record<F, string>;
  /** True when a search or any filter narrows the list. */
  isFiltered: boolean;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  /** Sort by a column; choosing the current column again flips the direction. */
  toggleSort: (key: string) => void;
  setSearch: (search: string) => void;
  setFilter: (key: F, value: string) => void;
  clearFilters: () => void;
  /** Ready to spread into an API query. Empty filters are omitted. */
  query: Record<string, string | number>;
}

const DEFAULT_PAGE_SIZE = 20;

export function useListParams<F extends string = never>(defaults: ListDefaults<F>): ListState<F> {
  const [params, setParams] = useSearchParams();
  const defaultPageSize = defaults.pageSize ?? DEFAULT_PAGE_SIZE;
  const filterDefaults = defaults.filters;

  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = Number(params.get('pageSize')) || defaultPageSize;
  const sort = params.get('sort') ?? defaults.sort;
  const order: SortOrder = params.get('order') === 'asc' || params.get('order') === 'desc'
    ? (params.get('order') as SortOrder)
    : defaults.order;
  const search = params.get('q') ?? '';

  const filters = useMemo(() => {
    const result = {} as Record<F, string>;
    if (filterDefaults) {
      for (const key of Object.keys(filterDefaults) as F[]) {
        result[key] = params.get(key) ?? filterDefaults[key];
      }
    }
    return result;
  }, [params, filterDefaults]);

  /** Apply changes to the URL. A value equal to its default is removed to keep URLs short. */
  const update = useCallback(
    (changes: Record<string, string | number | null>, resetPage = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          if (resetPage && !('page' in changes)) next.delete('page');
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );

  const setPage = useCallback(
    (value: number) => update({ page: value <= 1 ? null : value }, false),
    [update],
  );
  const setPageSize = useCallback(
    (value: number) => update({ pageSize: value === defaultPageSize ? null : value }),
    [update, defaultPageSize],
  );
  const toggleSort = useCallback(
    (key: string) => {
      const nextOrder: SortOrder = sort === key && order === 'asc' ? 'desc' : 'asc';
      update({ sort: key, order: nextOrder });
    },
    [sort, order, update],
  );
  const setSearch = useCallback((value: string) => update({ q: value.trim() || null }), [update]);
  const setFilter = useCallback(
    (key: F, value: string) => {
      const isDefault = filterDefaults ? filterDefaults[key] === value : value === '';
      update({ [key]: isDefault ? null : value });
    },
    [update, filterDefaults],
  );
  const clearFilters = useCallback(() => {
    const changes: Record<string, null> = { q: null };
    if (filterDefaults) for (const key of Object.keys(filterDefaults)) changes[key] = null;
    update(changes);
  }, [update, filterDefaults]);

  const isFiltered =
    search !== '' ||
    (filterDefaults
      ? (Object.keys(filterDefaults) as F[]).some((key) => filters[key] !== filterDefaults[key])
      : false);

  const query = useMemo(() => {
    const result: Record<string, string | number> = { page, pageSize, sort, order };
    if (search) result.search = search;
    for (const [key, value] of Object.entries(filters) as [string, string][]) {
      if (value) result[key] = value;
    }
    return result;
  }, [page, pageSize, sort, order, search, filters]);

  return {
    page,
    pageSize,
    sort,
    order,
    search,
    filters,
    isFiltered,
    setPage,
    setPageSize,
    toggleSort,
    setSearch,
    setFilter,
    clearFilters,
    query,
  };
}
