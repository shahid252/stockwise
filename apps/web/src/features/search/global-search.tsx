import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ContactRoundIcon,
  FactoryIcon,
  Loader2Icon,
  PackageIcon,
  ReceiptTextIcon,
  SearchIcon,
  TruckIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { StatusBadge, StockStatusBadge } from '@/components/common/status-badge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Command,
} from '@/components/ui/command';
import { NAV_SECTIONS } from '@/components/layout/nav';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import { ORDER_STATUS, PURCHASE_ORDER_STATUS } from '@/lib/status';
import type { SearchResults } from '@/types/api';

const MIN_TERM = 2;

function useGlobalSearch(term: string) {
  return useQuery({
    queryKey: [...queryKeys.search, term],
    queryFn: ({ signal }) => api.get<SearchResults>('/search', { q: term }, signal),
    enabled: term.length >= MIN_TERM,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });
}

/**
 * Workspace search (Ctrl/⌘ K): products, orders, purchase orders, suppliers and customers.
 * With nothing typed it doubles as a quick way to jump between pages.
 */
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term.trim(), 200);
  const results = useGlobalSearch(debounced);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const go = (path: string) => {
    onOpenChange(false);
    setTerm('');
    void navigate(path);
  };

  const searching = debounced.length >= MIN_TERM;
  const data = searching ? results.data : undefined;
  const hasResults =
    data !== undefined &&
    data.products.length +
      data.orders.length +
      data.purchaseOrders.length +
      data.suppliers.length +
      data.customers.length >
      0;

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setTerm('');
      }}
      title="Search the workspace"
      description="Find products, orders, purchase orders, suppliers and customers."
      className="top-[12vh] sm:max-w-xl"
    >
      <Command shouldFilter={!searching}>
        <CommandInput
          value={term}
          onValueChange={setTerm}
          placeholder="Search products, orders, suppliers…"
        />
        <CommandList className="max-h-[min(26rem,60vh)]">
          {searching && results.isFetching && !data ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              Searching…
            </div>
          ) : searching && results.isError ? (
            <p className="px-4 py-10 text-center text-sm text-danger">
              Search is unavailable right now. Please try again.
            </p>
          ) : searching && !hasResults ? (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <SearchIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">No matches for “{debounced}”</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a product name, SKU, order number or supplier.
              </p>
            </div>
          ) : data ? (
            <>
              {data.products.length > 0 && (
                <CommandGroup heading="Products">
                  {data.products.map((product) => (
                    <CommandItem
                      key={product.id}
                      value={`product-${product.id}`}
                      onSelect={() => go(`/inventory/${product.id}`)}
                    >
                      <PackageIcon className="text-muted-foreground" />
                      <span className="truncate">{product.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{product.sku}</span>
                      <StockStatusBadge status={product.stockStatus} className="ml-auto" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {data.orders.length > 0 && (
                <CommandGroup heading="Orders">
                  {data.orders.map((order) => (
                    <CommandItem
                      key={order.id}
                      value={`order-${order.id}`}
                      onSelect={() => go(`/orders/${order.id}`)}
                    >
                      <ReceiptTextIcon className="text-muted-foreground" />
                      <span className="font-medium">{order.code}</span>
                      <span className="truncate text-muted-foreground">{order.customerName}</span>
                      <StatusBadge meta={ORDER_STATUS[order.status]} className="ml-auto" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {data.purchaseOrders.length > 0 && (
                <CommandGroup heading="Purchase orders">
                  {data.purchaseOrders.map((order) => (
                    <CommandItem
                      key={order.id}
                      value={`po-${order.id}`}
                      onSelect={() => go(`/purchase-orders/${order.id}`)}
                    >
                      <TruckIcon className="text-muted-foreground" />
                      <span className="font-medium">{order.code}</span>
                      <span className="truncate text-muted-foreground">{order.supplierName}</span>
                      <StatusBadge meta={PURCHASE_ORDER_STATUS[order.status]} className="ml-auto" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {data.suppliers.length > 0 && (
                <CommandGroup heading="Suppliers">
                  {data.suppliers.map((supplier) => (
                    <CommandItem
                      key={supplier.id}
                      value={`supplier-${supplier.id}`}
                      onSelect={() => go(`/suppliers/${supplier.id}`)}
                    >
                      <FactoryIcon className="text-muted-foreground" />
                      <span className="truncate">{supplier.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {data.customers.length > 0 && (
                <CommandGroup heading="Customers">
                  {data.customers.map((customer) => (
                    <CommandItem
                      key={customer.id}
                      value={`customer-${customer.id}`}
                      onSelect={() => go(`/customers/${customer.id}`)}
                    >
                      <ContactRoundIcon className="text-muted-foreground" />
                      <span className="truncate">{customer.name}</span>
                      {customer.email && (
                        <span className="truncate text-xs text-muted-foreground">
                          {customer.email}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </>
          ) : (
            <>
              <CommandEmpty>No page matches that.</CommandEmpty>
              {NAV_SECTIONS.map((section) => (
                <CommandGroup key={section.label} heading={section.label}>
                  {section.items.map((item) => (
                    <CommandItem key={item.to} value={item.label} onSelect={() => go(item.to)}>
                      <item.icon className="text-muted-foreground" />
                      {item.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
