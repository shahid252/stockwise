import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MinusIcon, PlusIcon, PrinterIcon, SearchIcon, Trash2Icon } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/features/auth/auth-context';
import { useCreateSale, useSaleProducts, type SaleProduct } from '@/features/sales/api';
import {
  addProduct,
  bill,
  cartSignature,
  fromCents,
  lineTotalCents,
  parseSavedCart,
  removeLine,
  setNote,
  setQuantity,
  unitCount,
  type CartLine,
} from '@/features/sales/cart';
import { UdhaarStep } from '@/features/sales/udhaar-step';
import { WhatsAppShare } from '@/features/sales/whatsapp-share';
import { printReceipt, Receipt, useReceiptWidth } from '@/features/sales/receipt';
import { useMoney } from '@/features/settings/api';
import { ApiError, errorDetails, errorMessage } from '@/lib/api-client';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { cn } from 'cn';
import type { SalesOrder, UdhaarCustomer } from '@/types/api';

function newKey(): string {
  return `sale-${crypto.randomUUID()}`;
}

export default function NewSalePage() {
  const { user } = useAuth();
  const money = useMoney();
  const storageKey = `stockwise.cart.${user?.id ?? 'anon'}`;

  const [lines, setLines] = useState<CartLine[]>(
    () => parseSavedCart(localStorage.getItem(storageKey)).lines,
  );
  const [discountText, setDiscountText] = useState(
    () => parseSavedCart(localStorage.getItem(storageKey)).discount,
  );
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [payStep, setPayStep] = useState<'choose' | 'udhaar'>('choose');
  const [cartOpen, setCartOpen] = useState(false);
  const [done, setDone] = useState<SalesOrder | null>(null);
  const [receiptWidth, setReceiptWidth] = useReceiptWidth();
  const searchRef = useRef<HTMLInputElement>(null);

  // One idempotency key per distinct bill: a double click or a retry reuses it, a changed cart gets a new one.
  const signature = cartSignature(lines, discountText);
  const keyRef = useRef<{ signature: string; key: string }>({ signature, key: newKey() });
  if (keyRef.current.signature !== signature) keyRef.current = { signature, key: newKey() };

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify({ lines, discount: discountText }));
  }, [lines, discountText, storageKey]);

  const debounced = useDebouncedValue(query, 200);
  const results = useSaleProducts(debounced);
  const products = results.data ?? [];
  useEffect(() => setHighlight(0), [debounced]);

  const totals = bill(lines, discountText);
  const units = unitCount(lines);
  const createSale = useCreateSale();

  const focusSearch = useCallback(() => {
    searchRef.current?.focus();
    searchRef.current?.select();
  }, []);
  useEffect(() => focusSearch(), [focusSearch]);

  const add = (product: SaleProduct) => {
    if (product.available < 1) return;
    setLines((current) => addProduct(current, product));
    setQuery('');
    focusSearch();
  };

  const openPay = useCallback(() => {
    if (totals.problem) {
      toast.error(totals.problem);
      return;
    }
    setPayStep('choose');
    setPayOpen(true);
  }, [totals.problem]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        focusSearch();
      } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !done) {
        event.preventDefault();
        openPay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusSearch, openPay, done]);

  const handleSearchKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(products.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const product = products[highlight];
      if (product) add(product);
    }
  };

  const pay = (customer?: UdhaarCustomer) => {
    createSale.mutate(
      {
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          expectedUnitPrice: line.unitPrice,
          ...(line.note.trim() ? { note: line.note.trim() } : {}),
        })),
        discount: fromCents(totals.discount),
        paymentType: customer ? 'UDHAAR' : 'CASH',
        ...(customer ? { customerId: customer.id } : {}),
        idempotencyKey: keyRef.current.key,
      },
      {
        onSuccess: (order) => {
          setPayOpen(false);
          setCartOpen(false);
          setDone(order);
          setLines([]);
          setDiscountText('');
          setQuery('');
        },
        onError: (error) => {
          setPayOpen(false);
          if (error instanceof ApiError && error.code === 'PRICE_CHANGED') {
            const changed = errorDetails(error).filter(
              (d) => d.productId && d.currentPrice !== undefined,
            );
            setLines((current) =>
              current.map((line) => {
                const hit = changed.find((d) => d.productId === line.productId);
                return hit?.currentPrice !== undefined
                  ? { ...line, unitPrice: hit.currentPrice }
                  : line;
              }),
            );
            toast.error('A price has changed. Check the bill and press pay again to confirm.');
          } else if (error instanceof ApiError && error.code === 'INSUFFICIENT_STOCK') {
            const short = errorDetails(error).filter(
              (d) => d.productId && d.available !== undefined,
            );
            setLines((current) =>
              current.map((line) => {
                const hit = short.find((d) => d.productId === line.productId);
                if (!hit || hit.available === undefined) return line;
                toast.error(`Only ${hit.available} of ${line.name} left. Nothing was sold.`);
                return {
                  ...line,
                  available: hit.available,
                  quantity: Math.max(1, Math.min(line.quantity, hit.available)),
                };
              }),
            );
          } else {
            toast.error(errorMessage(error));
          }
        },
      },
    );
  };

  const startNext = () => {
    setDone(null);
    focusSearch();
  };

  const cartPanel = (
    <CartPanel
      lines={lines}
      discountText={discountText}
      onDiscount={setDiscountText}
      totals={totals}
      onQty={(id, q) => setLines((c) => setQuantity(c, id, q))}
      onNote={(id, n) => setLines((c) => setNote(c, id, n))}
      onRemove={(id) => setLines((c) => removeLine(c, id))}
      onPay={openPay}
      format={money.format}
    />
  );

  if (done) {
    return (
      <div className="mx-auto max-w-lg space-y-6">
        <PageHeader
          title="Sale complete"
          description={`${done.code} · ${money.format(done.total)}`}
        />
        <div className="space-y-4 rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">
            Saved and stock updated. {done.items.length} product{done.items.length === 1 ? '' : 's'}
            {done.paymentType === 'UDHAAR' && done.customer
              ? `, added to ${done.customer.name}'s installment (now owes ${money.format(done.udhaar?.newBalance ?? 0)})`
              : ', paid in cash'}
            .
          </p>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Paper</span>
            {(['80', '58'] as const).map((w) => (
              <Button
                key={w}
                size="sm"
                variant={receiptWidth === w ? 'default' : 'outline'}
                onClick={() => setReceiptWidth(w)}
              >
                {w}mm
              </Button>
            ))}
          </div>
          {done.paymentType === 'UDHAAR' && <WhatsAppShare order={done} />}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" className="h-12 flex-1" onClick={printReceipt}>
              <PrinterIcon /> Print receipt
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 flex-1"
              autoFocus
              onClick={startNext}
            >
              New sale
            </Button>
          </div>
        </div>
        <Receipt order={done} width={receiptWidth} />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader
        title="New sale"
        description="Search a product, add it to the bill, take the cash."
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKey}
              placeholder="Search product name or SKU   ( / )"
              className="h-12 pl-9 text-base"
              autoComplete="off"
              aria-label="Search products"
            />
          </div>
          <ul className="divide-y rounded-xl border bg-card" aria-label="Products">
            {results.isLoading && <li className="p-4 text-sm text-muted-foreground">Searching…</li>}
            {!results.isLoading && products.length === 0 && (
              <li className="p-4 text-sm text-muted-foreground">
                {debounced.trim() ? 'No product matches that search.' : 'No products yet.'}
              </li>
            )}
            {products.map((product, index) => {
              const out = product.available < 1;
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => add(product)}
                    onMouseEnter={() => setHighlight(index)}
                    className={cn(
                      'flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left',
                      index === highlight && !out && 'bg-accent',
                      out && 'opacity-50',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{product.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {product.sku} · {out ? 'Out of stock' : `${product.available} left`}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {money.format(product.unitPrice)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="hidden lg:block">{cartPanel}</div>
      </div>

      {/* Phone: a bar that opens the bill as a bottom sheet. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-3 lg:hidden">
        <Button size="lg" className="h-12 w-full justify-between" onClick={() => setCartOpen(true)}>
          <span>
            {units} item{units === 1 ? '' : 's'}
          </span>
          <span className="tabular-nums">{money.format(fromCents(totals.total))} · View bill</span>
        </Button>
      </div>
      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Bill</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">{cartPanel}</div>
        </SheetContent>
      </Sheet>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Take payment</DialogTitle>
            <DialogDescription>
              {units} item{units === 1 ? '' : 's'} · total {money.format(fromCents(totals.total))}
            </DialogDescription>
          </DialogHeader>
          {payStep === 'choose' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                size="lg"
                className="h-14 text-base"
                autoFocus
                loading={createSale.isPending}
                onClick={() => pay()}
              >
                Cash {money.format(fromCents(totals.total))}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-14 text-base"
                disabled={createSale.isPending}
                onClick={() => setPayStep('udhaar')}
              >
                Installment
              </Button>
            </div>
          ) : (
            <UdhaarStep
              total={fromCents(totals.total)}
              format={money.format}
              loading={createSale.isPending}
              onBack={() => setPayStep('choose')}
              onConfirm={(customer) => pay(customer)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface CartPanelProps {
  lines: CartLine[];
  discountText: string;
  onDiscount: (text: string) => void;
  totals: ReturnType<typeof bill>;
  onQty: (id: string, quantity: number) => void;
  onNote: (id: string, note: string) => void;
  onRemove: (id: string) => void;
  onPay: () => void;
  format: (value: number) => string;
}

function CartPanel({
  lines,
  discountText,
  onDiscount,
  totals,
  onQty,
  onNote,
  onRemove,
  onPay,
  format,
}: CartPanelProps) {
  const [noteOpen, setNoteOpen] = useState<Record<string, boolean>>({});
  const over = useMemo(() => totals.problem && lines.length > 0, [totals.problem, lines.length]);
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      {lines.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">The bill is empty.</p>
      ) : (
        <ul className="divide-y">
          {lines.map((line) => (
            <li key={line.productId} className="space-y-2 py-3 first:pt-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{format(line.unitPrice)} each</p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {format(fromCents(lineTotalCents(line)))}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="icon"
                  variant="outline"
                  className="size-10"
                  aria-label={`Less ${line.name}`}
                  onClick={() => onQty(line.productId, line.quantity - 1)}
                >
                  <MinusIcon />
                </Button>
                <Input
                  inputMode="numeric"
                  aria-label={`Quantity of ${line.name}`}
                  className="h-10 w-16 text-center"
                  value={line.quantity}
                  onChange={(e) =>
                    onQty(line.productId, Number(e.target.value.replace(/\D/g, '')) || 1)
                  }
                />
                <Button
                  size="icon"
                  variant="outline"
                  className="size-10"
                  aria-label={`More ${line.name}`}
                  disabled={line.quantity >= line.available}
                  onClick={() => onQty(line.productId, line.quantity + 1)}
                >
                  <PlusIcon />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() =>
                    setNoteOpen((n) => ({ ...n, [line.productId]: !n[line.productId] }))
                  }
                >
                  Serial / note
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-10 text-danger"
                  aria-label={`Remove ${line.name}`}
                  onClick={() => onRemove(line.productId)}
                >
                  <Trash2Icon />
                </Button>
              </div>
              {(noteOpen[line.productId] || line.note) && (
                <Input
                  placeholder="Serial / IMEI / note"
                  value={line.note}
                  maxLength={200}
                  onChange={(e) => onNote(line.productId, e.target.value)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2 border-t pt-3 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="tabular-nums">{format(fromCents(totals.subtotal))}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="sale-discount" className="text-muted-foreground">
            Discount
          </label>
          <Input
            id="sale-discount"
            inputMode="decimal"
            className="h-9 w-32 text-right"
            placeholder="0"
            value={discountText}
            onChange={(e) => onDiscount(e.target.value)}
          />
        </div>
        {over && <p className="text-xs text-danger">{totals.problem}</p>}
        <div className="flex items-baseline justify-between border-t pt-2">
          <span className="font-medium">Total</span>
          <span className="numeral text-2xl font-semibold text-forest">
            {format(fromCents(totals.total))}
          </span>
        </div>
      </div>
      <Button
        size="lg"
        className="h-12 w-full text-base"
        disabled={lines.length === 0 || Boolean(totals.problem)}
        onClick={onPay}
      >
        Pay (Ctrl+Enter)
      </Button>
    </div>
  );
}
