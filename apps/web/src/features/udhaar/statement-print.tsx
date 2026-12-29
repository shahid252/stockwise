import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSettings, useMoney } from '@/features/settings/api';
import { formatDateTime } from '@/lib/format';
import { monthLabel } from '@/features/udhaar/months';
import type { Statement } from '@/types/api';

const TYPE_LABEL = {
  UDHAAR_SALE: 'Sale on installment',
  PAYMENT: 'Payment received',
  CORRECTION: 'Correction',
} as const;

/** The printable monthly bill. Only visible while printing; shop details come from Settings. */
export function StatementPrint({ statement }: { statement: Statement }) {
  const settings = useSettings().data;
  const money = useMoney();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  if (!host) return null;
  const cell = { padding: '3px 6px', borderBottom: '1px solid #ccc', textAlign: 'left' as const };
  const right = { ...cell, textAlign: 'right' as const };
  return createPortal(
    <div className="receipt-print" data-width="doc" aria-hidden="true">
      <div style={{ fontWeight: 700, fontSize: '1.3em' }}>{settings?.storeName}</div>
      {settings?.phone && <div>Tel: {settings.phone}</div>}
      <h2 style={{ margin: '12px 0 2px', fontSize: '1.2em' }}>
        Installment bill: {monthLabel(statement.month)}
      </h2>
      <div>
        Customer: <strong>{statement.customer.name}</strong>
        {statement.customer.phone ? ` · ${statement.customer.phone}` : ''}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', margin: '10px 0' }}>
        <thead>
          <tr>
            <th style={cell}>Date</th>
            <th style={cell}>Details</th>
            <th style={right}>Amount</th>
            <th style={right}>Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={cell} colSpan={3}>
              Opening balance
            </td>
            <td style={right}>{money.format(statement.openingBalance)}</td>
          </tr>
          {statement.entries.map((entry) => (
            <tr key={entry.id}>
              <td style={cell}>{formatDateTime(entry.at)}</td>
              <td style={cell}>
                {TYPE_LABEL[entry.type]}
                {entry.order ? ` ${entry.order.code}` : ''}
                {entry.note ? ` (${entry.note})` : ''}
              </td>
              <td style={right}>{money.format(entry.amount)}</td>
              <td style={right}>{money.format(entry.balanceAfter)}</td>
            </tr>
          ))}
          <tr>
            <td style={{ ...cell, fontWeight: 700 }} colSpan={3}>
              Closing balance (amount to pay)
            </td>
            <td style={{ ...right, fontWeight: 700 }}>{money.format(statement.closingBalance)}</td>
          </tr>
        </tbody>
      </table>
      <div>
        Sales {money.format(statement.salesTotal)} · Payments{' '}
        {money.format(statement.paymentsTotal)}
        {statement.correctionsTotal !== 0
          ? ` · Corrections ${money.format(statement.correctionsTotal)}`
          : ''}
      </div>
    </div>,
    host,
  );
}
