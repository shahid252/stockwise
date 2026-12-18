import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { EntityCombobox } from '@/components/common/entity-combobox';
import { NumberInput } from '@/components/common/number-input';
import { Button } from '@/components/ui/button';
import { searchProducts } from '@/features/inventory/api';
import { useMoney } from '@/features/settings/api';
import { formatNumber, pluralize } from '@/lib/format';
import type { Product } from '@/types/api';

export interface LineItem {
  product: Product;
  /** null while the quantity field is empty. */
  quantity: number | null;
  /** Selling price per unit on orders; cost per unit on purchase orders. */
  unitPrice: number | null;
}

interface LineItemsEditorProps {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
  /**
   * `sale`: price is fixed to the product's price and quantity is checked against what is
   * available. `purchase`: unit cost is editable and starts from the product's current cost.
   */
  mode: 'sale' | 'purchase';
  /** Messages per product id (from validation or the server), shown under the line. */
  errors?: Record<string, string | undefined>;
  disabled?: boolean;
}

export function lineTotal(item: LineItem): number {
  return (item.quantity ?? 0) * (item.unitPrice ?? 0);
}

export function itemsTotal(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + lineTotal(item), 0);
}

/**
 * The lines of an order or purchase order: pick a product, set quantity (and cost), see the
 * running total. Renders as a compact grid on wide screens and as stacked rows on phones.
 */
export function LineItemsEditor({ items, onChange, mode, errors, disabled }: LineItemsEditorProps) {
  const money = useMoney();
  const selectedIds = new Set(items.map((item) => item.product.id));
  const isSale = mode === 'sale';
  const priceLabel = isSale ? 'Price' : 'Unit cost';

  const update = (productId: string, patch: Partial<LineItem>) =>
    onChange(items.map((item) => (item.product.id === productId ? { ...item, ...patch } : item)));

  const add = (product: Product | null) => {
    if (!product || selectedIds.has(product.id)) return;
    onChange([
      ...items,
      { product, quantity: 1, unitPrice: isSale ? product.unitPrice : product.costPrice },
    ]);
  };

  const units = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);

  return (
    <div className="space-y-3">
      <EntityCombobox<Product>
        value={null}
        onChange={add}
        search={searchProducts}
        queryKey={['products', 'picker']}
        getId={(product) => product.id}
        getLabel={(product) => product.name}
        isItemDisabled={(product) =>
          selectedIds.has(product.id) || (isSale && product.availableQuantity <= 0)
        }
        renderItem={(product) => (
          <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate">{product.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{product.sku}</span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {selectedIds.has(product.id)
                ? 'Added'
                : isSale
                  ? `${formatNumber(product.availableQuantity)} available`
                  : `${formatNumber(product.quantityOnHand)} on hand`}
            </span>
          </span>
        )}
        placeholder="Add a product…"
        searchPlaceholder="Search by name or SKU"
        emptyText="No products match."
        disabled={disabled}
      />

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No products added yet. Search above to add the first line.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <div
            aria-hidden="true"
            className="eyebrow hidden grid-cols-[minmax(0,1fr)_8.5rem_7.5rem_6.5rem_2.25rem] gap-3 bg-muted px-4 py-2.5 text-muted-foreground sm:grid"
          >
            <span>Product</span>
            <span>Quantity</span>
            <span>{priceLabel}</span>
            <span className="text-right">Total</span>
            <span />
          </div>
          <ul className="divide-y">
            {items.map((item) => {
              const { product } = item;
              const error = errors?.[product.id];
              const overAvailable = isSale && (item.quantity ?? 0) > product.availableQuantity;
              const message =
                error ??
                (overAvailable
                  ? `Only ${formatNumber(Math.max(product.availableQuantity, 0))} available.`
                  : undefined);
              const quantity = item.quantity ?? 0;

              return (
                <li key={product.id} className="px-4 py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_7.5rem_6.5rem_2.25rem]">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {product.sku} ·{' '}
                        {isSale
                          ? `${formatNumber(product.availableQuantity)} available`
                          : `${formatNumber(product.quantityOnHand)} on hand`}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-danger sm:order-last"
                      aria-label={`Remove ${product.name}`}
                      disabled={disabled}
                      onClick={() => onChange(items.filter((other) => other.product.id !== product.id))}
                    >
                      <Trash2Icon />
                    </Button>

                    <div className="col-span-2 grid grid-cols-[8.5rem_minmax(0,1fr)_auto] items-center gap-3 sm:col-span-3 sm:grid-cols-[8.5rem_7.5rem_6.5rem]">
                      <div className="flex items-center">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          className="rounded-r-none"
                          aria-label={`Decrease quantity of ${product.name}`}
                          disabled={disabled || quantity <= 1}
                          onClick={() => update(product.id, { quantity: Math.max(1, quantity - 1) })}
                        >
                          <MinusIcon />
                        </Button>
                        <NumberInput
                          aria-label={`Quantity of ${product.name}`}
                          aria-invalid={message ? true : undefined}
                          min={1}
                          value={item.quantity}
                          onChange={(value) => update(product.id, { quantity: value })}
                          disabled={disabled}
                          className="h-8 rounded-none border-x-0 px-1 text-center shadow-none"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          className="rounded-l-none"
                          aria-label={`Increase quantity of ${product.name}`}
                          disabled={disabled}
                          onClick={() => update(product.id, { quantity: quantity + 1 })}
                        >
                          <PlusIcon />
                        </Button>
                      </div>

                      {isSale ? (
                        <p className="text-sm text-muted-foreground tabular-nums">
                          <span className="sm:hidden">@ </span>
                          {money.format(item.unitPrice ?? 0)}
                        </p>
                      ) : (
                        <NumberInput
                          aria-label={`Unit cost of ${product.name}`}
                          decimal
                          min={0}
                          value={item.unitPrice}
                          onChange={(value) => update(product.id, { unitPrice: value })}
                          disabled={disabled}
                          className="h-8"
                        />
                      )}

                      <p className="text-right text-sm font-semibold tabular-nums">
                        {money.format(lineTotal(item))}
                      </p>
                    </div>
                  </div>
                  {message && (
                    <p role="alert" className="mt-2 text-[0.8125rem] text-danger">
                      {message}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between gap-4 border-t bg-muted/50 px-4 py-3">
            <span className="text-sm text-muted-foreground">
              {pluralize(items.length, 'product')} · {pluralize(units, 'unit')}
            </span>
            <span className="text-sm">
              <span className="mr-2 text-muted-foreground">Total</span>
              <span className="numeral text-lg font-medium text-forest">{money.format(itemsTotal(items))}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
