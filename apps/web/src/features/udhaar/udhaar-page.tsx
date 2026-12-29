import { useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { Input } from '@/components/ui/input';
import { useMoney } from '@/features/settings/api';
import { useUdhaarList } from '@/features/udhaar/api';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

export default function UdhaarPage() {
  const money = useMoney();
  const [q, setQ] = useState('');
  const debounced = useDebouncedValue(q, 250);
  const list = useUdhaarList(debounced);
  const customers = list.data?.customers ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Installments"
        description="Customers who owe money. Open one to see the monthly bill and receive a payment."
      />
      <div className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">Total installment outstanding</p>
        <p className="numeral text-3xl font-semibold text-forest">
          {money.format(list.data?.totalOutstanding ?? 0)}
        </p>
      </div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or phone"
          className="h-11 pl-9"
          aria-label="Search installment customers"
        />
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {list.isLoading && <li className="p-4 text-sm text-muted-foreground">Loading…</li>}
        {!list.isLoading && customers.length === 0 && (
          <li className="p-4 text-sm text-muted-foreground">
            {debounced.trim()
              ? 'No customer with an installment matches that search.'
              : 'Nobody owes anything right now. Installment sales from New sale will show here.'}
          </li>
        )}
        {customers.map((customer) => (
          <li key={customer.id}>
            <Link
              to={`/udhaar/${customer.id}`}
              className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{customer.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {customer.phone ?? 'No phone'}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {money.format(customer.balance)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
