import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { invalidateStock, queryKeys } from '@/lib/query-client';
import type {
  Category,
  Product,
  ProductDetail,
  ProductStats,
  ProductStatus,
  StockMovement,
} from '@/types/api';

// ── Products ─────────────────────────────────────────────────────────────────

export interface ProductInput {
  sku: string;
  name: string;
  description?: string | null;
  categoryId: string;
  supplierId?: string | null;
  unitPrice: number;
  costPrice: number;
  /** null = follow the workspace default threshold. */
  reorderLevel?: number | null;
  /** Opening stock. Only accepted when creating a product. */
  initialQuantity?: number;
  status?: ProductStatus;
}

export function useProducts(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.products, 'list', query],
    queryFn: () => api.list<Product>('/products', query),
    placeholderData: keepPreviousData,
  });
}

export function useProductStats() {
  return useQuery({
    queryKey: [...queryKeys.products, 'stats'],
    queryFn: () => api.get<ProductStats>('/products/stats'),
  });
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.products, 'detail', id],
    queryFn: () => api.get<ProductDetail>(`/products/${id}`),
    enabled: Boolean(id),
  });
}

export function useProductMovements(id: string | undefined, query: Query) {
  return useQuery({
    queryKey: [...queryKeys.movements, 'product', id, query],
    queryFn: () => api.list<StockMovement>(`/products/${id}/movements`, query),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
  });
}

/** Loader for product pickers: active products matching a search term. */
export function searchProducts(term: string): Promise<Product[]> {
  return api
    .list<Product>('/products', { search: term, status: 'ACTIVE', pageSize: 20, sort: 'name', order: 'asc' })
    .then((page) => page.data);
}

export function useCreateProduct() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) => api.post<Product>('/products', input),
    onSuccess: () => invalidateStock(client),
  });
}

export function useUpdateProduct(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<ProductInput>) => api.patch<Product>(`/products/${id}`, input),
    onSuccess: () => invalidateStock(client),
  });
}

export function useDeleteProduct() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => invalidateStock(client),
  });
}

// ── Categories ───────────────────────────────────────────────────────────────

export interface CategoryInput {
  name: string;
  description?: string | null;
}

export function useCategories(query: Query = { pageSize: 100, sort: 'name', order: 'asc' }) {
  return useQuery({
    queryKey: [...queryKeys.categories, 'list', query],
    queryFn: () => api.list<Category>('/categories', query),
    placeholderData: keepPreviousData,
  });
}

export function useSaveCategory(id?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CategoryInput) =>
      id ? api.patch<Category>(`/categories/${id}`, input) : api.post<Category>('/categories', input),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.categories }),
        client.invalidateQueries({ queryKey: queryKeys.products }),
        client.invalidateQueries({ queryKey: queryKeys.analytics }),
      ]),
  });
}

export function useDeleteCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/categories/${id}`),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.categories }),
        client.invalidateQueries({ queryKey: queryKeys.products }),
      ]),
  });
}

// ── Stock movements ──────────────────────────────────────────────────────────

export function useStockMovements(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.movements, 'list', query],
    queryFn: () => api.list<StockMovement>('/stock-movements', query),
    placeholderData: keepPreviousData,
  });
}
