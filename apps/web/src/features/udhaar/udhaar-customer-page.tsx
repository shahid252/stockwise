import { useRef, useState } from 'react';
import { PrinterIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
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
import { useAuth } from '@/features/auth/auth-context';
import { printReceipt } from '@/features/sales/receipt';
import { useMoney } from '@/features/settings/api';
import { useCorrectBalance, useReceivePayment, useStatement } from '@/features/udhaar/api';
import { monthLabel } from '@/features/udhaar/months';
import { StatementPrint } from '@/features/udhaar/statement-print';
import { ApiError, errorMessage } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

const TYPE_LABEL = {
  UDHAAR_SALE: 'Sale on installment',
  PAYMENT: 'Payment received',
  CORRECTION: 'Correction',
} as const;

const newKey = () => `ledger-${crypto.randomUUID()}`;

export default function UdhaarCustomerPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const money = useMoney();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const query = useStatement(id, month);
  const statement = query.data;
  const [dialog, setDialog] = useState<'pay' | 'correct' | null>(null);

  if (query.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!statement || !id) {
    return (
      <div className="space-y-3">
        <p className="text-sm">{query.error ? errorMessage(query.error) : 'Customer not found.'}</p>
        <Link to="/udhaar" className="text-sm text-primary underline">
          Back to installments
        </Link>
      </div>
    );
  }
  const canCorrect = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return (
    <div className="space-y-4">
      <PageHeader
        back={{ to: '/udhaar', label: 'Installments' }}
        title={statement.customer.name}
        description={statement.customer.phone ?? 'No phone number'}
        actions={
          <>
            <Button variant="outline" onClick={printReceipt}>
              <PrinterIcon /> Print bill
            </Button>
            {canCorrect && (
              <Button variant="outline" onClick={() => setDialog('correct')}>
                Correct balance
              </Button>
            )}
            <Button disabled={statement.currentBalance <= 0} onClick={() => setDialog('pay')}>
              Receive payment
            </Button>
          </>
        }
      />
      <div className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">Owes now</p>
        <p className="numeral text-3xl font-semibold text-forest">
          {money.format(statement.currentBalance)}
        </p>
        {statement.currentBalance <= 0 && (
          <p className="mt-1 text-sm text-forest">Installment clear. Nothing is owed.</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="udhaar-month" className="text-sm text-muted-foreground">
          Month
        </label>
        <select
          id="udhaar-month"
          className="h-10 rounded-lg border bg-background px-3 text-sm"
          value={statement.month}
          onChange={(e) => setMonth(e.target.value)}
        >
          {statement.months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex justify-between px-4 py-3 text-sm">
          <span className="text-muted-foreground">Opening balance</span>
          <span className="tabular-nums">{money.format(statement.openingBalance)}</span>
        </div>
        <ul className="divide-y border-t">
          {statement.entries.length === 0 && (
            <li className="px-4 py-3 text-sm text-muted-foreground">
              Nothing happened this month.
            </li>
          )}
          {statement.entries.map((entry) => (
            <li key={entry.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">
                  {TYPE_LABEL[entry.type]}
                  {entry.order && (
                    <>
                      {' · '}
                      <Link to={`/orders/${entry.order.id}`} className="text-primary underline">
                        {entry.order.code}
                      </Link>
                    </>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(entry.at)}
                  {entry.by ? ` · ${entry.by}` : ''}
                  {entry.note ? ` · ${entry.note}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className={entry.amount < 0 ? 'text-forest' : ''}>
                  {entry.amount > 0 ? '+' : '−'} {money.format(Math.abs(entry.amount))}
                </p>
                <p className="text-xs text-muted-foreground">{money.format(entry.balanceAfter)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t bg-muted/50 px-4 py-3 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Sales</span>
            <span className="tabular-nums">{money.format(statement.salesTotal)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Payments</span>
            <span className="tabular-nums">− {money.format(statement.paymentsTotal)}</span>
          </div>
          {statement.correctionsTotal !== 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Corrections</span>
              <span className="tabular-nums">{money.format(statement.correctionsTotal)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold">
            <span>Closing balance</span>
            <span className="tabular-nums">{money.format(statement.closingBalance)}</span>
          </div>
        </div>
      </div>

      <StatementPrint statement={statement} />
      <PaymentDialog
        open={dialog === 'pay'}
        mode="pay"
        customerId={id}
        owed={statement.currentBalance}
        onClose={() => setDialog(null)}
      />
      <PaymentDialog
        open={dialog === 'correct'}
        mode="correct"
        customerId={id}
        owed={statement.currentBalance}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}

function PaymentDialog({
  open,
  mode,
  customerId,
  owed,
  onClose,
}: {
  open: boolean;
  mode: 'pay' | 'correct';
  customerId: string;
  owed: number;
  onClose: () => void;
}) {
  const money = useMoney();
  const [amount, setAmount] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newKey());
  const pay = useReceivePayment(customerId);
  const correct = useCorrectBalance(customerId);
  const busy = pay.isPending || correct.isPending;
  const isPay = mode === 'pay';
  const typed = amount.replace(/[,\s]/g, '');
  const paying = /^\d+(\.\d{1,2})?$/.test(typed) ? Number(typed) : 0;
  const remaining = paying > 0 && paying <= owed ? Math.round((owed - paying) * 100) / 100 : null;

  const submit = () => {
    setError(null);
    const cleaned = amount.replace(/[,\s]/g, '');
    if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned) || Number(cleaned) === 0) {
      return setError('Enter an amount like 500 or 500.50.');
    }
    const value = Number(cleaned);
    if (isPay && value < 0) return setError('Enter an amount greater than zero.');
    if (isPay && value > owed) return setError(`This customer owes only ${money.format(owed)}.`);
    if (!isPay && text.trim().length < 3)
      return setError('Write why the balance is being corrected.');
    const done = (result: { newBalance: number }) => {
      toast.success(`Saved. Now owes ${money.format(result.newBalance)}.`);
      keyRef.current = newKey();
      setAmount('');
      setText('');
      onClose();
    };
    const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : errorMessage(e));
    if (isPay) {
      pay.mutate(
        {
          amount: value,
          ...(text.trim() ? { note: text.trim() } : {}),
          idempotencyKey: keyRef.current,
        },
        { onSuccess: done, onError: fail },
      );
    } else {
      correct.mutate(
        { amount: value, reason: text.trim(), idempotencyKey: keyRef.current },
        { onSuccess: done, onError: fail },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isPay ? 'Receive payment' : 'Correct balance'}</DialogTitle>
          <DialogDescription>
            {isPay
              ? `Owes ${money.format(owed)}. Partial or full payment is fine.`
              : 'Use a plus amount to add to what is owed, a minus amount to take away. The old lines stay as they are.'}
          </DialogDescription>
        </DialogHeader>
        {isPay && (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Owes now</span>
              <span className="tabular-nums">{money.format(owed)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paying</span>
              <span className="tabular-nums">{money.format(paying)}</span>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Remaining</span>
              <span className="tabular-nums">
                {remaining === null
                  ? money.format(owed)
                  : remaining === 0
                    ? 'Clear (0)'
                    : money.format(remaining)}
              </span>
            </div>
          </div>
        )}
        <Input
          autoFocus
          inputMode="decimal"
          placeholder={isPay ? 'Amount received' : 'Amount, e.g. 200 or -200'}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Amount"
          className="h-11"
        />
        <Input
          placeholder={isPay ? 'Note (optional)' : 'Reason (required)'}
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          aria-label={isPay ? 'Note' : 'Reason'}
          className="h-11"
        />
        {isPay && (
          <Button type="button" variant="outline" onClick={() => setAmount(String(owed))}>
            Pay full {money.format(owed)}
          </Button>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="h-12" loading={busy} onClick={submit}>
          {isPay ? 'Save payment' : 'Save correction'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
