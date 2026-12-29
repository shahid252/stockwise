import { useState } from 'react';
import { ArrowLeftIcon, UserPlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSaveCustomer } from '@/features/customers/api';
import { useUdhaarCustomerSearch } from '@/features/udhaar/api';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { errorMessage } from '@/lib/api-client';
import type { UdhaarCustomer } from '@/types/api';

interface Props {
  total: number;
  format: (value: number) => string;
  loading: boolean;
  onBack: () => void;
  /** Called with the chosen customer to finish the installment sale. */
  onConfirm: (customer: UdhaarCustomer) => void;
}

/** Choose who is taking the bill as an installment, see the balance before and after, confirm. */
export function UdhaarStep({ total, format, loading, onBack, onConfirm }: Props) {
  const [q, setQ] = useState('');
  const debounced = useDebouncedValue(q, 200);
  const results = useUdhaarCustomerSearch(debounced);
  const [chosen, setChosen] = useState<UdhaarCustomer | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = useSaveCustomer();

  const addCustomer = () => {
    setError(null);
    if (!name.trim()) return setError('Enter the customer name.');
    save.mutate(
      { name: name.trim(), phone: phone.trim() || null },
      {
        onSuccess: (customer) => {
          setChosen({ id: customer.id, name: customer.name, phone: customer.phone, balance: 0 });
          setAdding(false);
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  if (chosen) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border bg-muted/40 p-4 text-sm">
          <p className="text-base font-medium">{chosen.name}</p>
          {chosen.phone && <p className="text-muted-foreground">{chosen.phone}</p>}
          <dl className="mt-3 space-y-1">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Owes now</dt>
              <dd className="tabular-nums">{format(chosen.balance)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">This bill</dt>
              <dd className="tabular-nums">+ {format(total)}</dd>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <dt>Will owe</dt>
              <dd className="tabular-nums">{format(chosen.balance + total)}</dd>
            </div>
          </dl>
        </div>
        <Button
          size="lg"
          className="h-12 w-full"
          autoFocus
          loading={loading}
          onClick={() => onConfirm(chosen)}
        >
          Confirm installment {format(total)}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={loading}
          onClick={() => setChosen(null)}
        >
          Choose another customer
        </Button>
      </div>
    );
  }

  if (adding) {
    return (
      <div className="space-y-3">
        <Input
          autoFocus
          placeholder="Customer name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="New customer name"
        />
        <Input
          inputMode="tel"
          placeholder="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-label="New customer phone"
        />
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button className="h-11 w-full" loading={save.isPending} onClick={addCustomer}>
          Save customer
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => setAdding(false)}>
          Back to search
        </Button>
      </div>
    );
  }

  const customers = results.data ?? [];
  return (
    <div className="space-y-3">
      <Input
        autoFocus
        placeholder="Search customer by name or phone"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search customers"
        className="h-11"
      />
      <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border">
        {customers.length === 0 && (
          <li className="p-3 text-sm text-muted-foreground">
            {debounced.trim() ? 'No customer found.' : 'No customers yet. Add one below.'}
          </li>
        )}
        {customers.map((customer) => (
          <li key={customer.id}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent"
              onClick={() => setChosen(customer)}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{customer.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {customer.phone ?? 'No phone'}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {customer.balance > 0 ? `owes ${format(customer.balance)}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="h-11 w-full"
        onClick={() => {
          setName(q);
          setAdding(true);
        }}
      >
        <UserPlusIcon /> Add new customer
      </Button>
      <Button variant="ghost" className="w-full" onClick={onBack}>
        <ArrowLeftIcon /> Back
      </Button>
    </div>
  );
}
