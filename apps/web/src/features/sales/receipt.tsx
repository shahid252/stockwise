import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSettings } from '@/features/settings/api';
import { useMoney } from '@/features/settings/api';
import { formatDateTime } from '@/lib/format';
import type { SalesOrder } from '@/types/api';

export type ReceiptWidth = '80' | '58';
const WIDTH_KEY = 'stockwise.receipt-width';

export function useReceiptWidth(): [ReceiptWidth, (width: ReceiptWidth) => void] {
  const [width, setWidthState] = useState<ReceiptWidth>(() =>
    localStorage.getItem(WIDTH_KEY) === '58' ? '58' : '80',
  );
  const setWidth = (next: ReceiptWidth) => {
    localStorage.setItem(WIDTH_KEY, next);
    setWidthState(next);
  };
  return [width, setWidth];
}

/** Print only the receipt: the page body is hidden by CSS while this class is on. */
export function printReceipt(): void {
  document.body.classList.add('printing-receipt');
  const done = () => {
    document.body.classList.remove('printing-receipt');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

/**
 * The till receipt. It sits outside the app root (in a portal) and is only visible when printing.
 * Shop name and phone come from Settings; nothing is invented.
 */
export function Receipt({ order, width }: { order: SalesOrder; width: ReceiptWidth }) {
  const settings = useSettings().data;
  const money = useMoney();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  if (!host) return null;

  const line = <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />;
  const row = (left: string, right: string, bold = false) => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 6,
        fontWeight: bold ? 700 : 400,
      }}
    >
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );

  return createPortal(
    <div className="receipt-print" data-width={width} aria-hidden="true">
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: '1.15em' }}>{settings?.storeName}</div>
        {settings?.phone && <div>Tel: {settings.phone}</div>}
        {settings?.address && <div>{settings.address}</div>}
      </div>
      {line}
      {row('Sale', order.code)}
      {row('Date', formatDateTime(order.fulfilledAt ?? order.placedAt))}
      {line}
      {order.items.map((item) => (
        <div key={item.id} style={{ marginBottom: 3 }}>
          <div>{item.product.name}</div>
          {item.note && <div style={{ fontSize: '0.9em' }}>{item.note}</div>}
          {row(`${item.quantity} x ${money.format(item.unitPrice)}`, money.format(item.lineTotal))}
        </div>
      ))}
      {line}
      {order.discount > 0 && (
        <>
          {row('Subtotal', money.format(order.subtotal))}
          {row('Discount', `-${money.format(order.discount)}`)}
        </>
      )}
      {row('TOTAL', money.format(order.total), true)}
      {row('Paid by', order.paymentType === 'UDHAAR' ? 'Installment' : 'Cash')}
      {order.customer && row('Customer', order.customer.name)}
      {order.udhaar && (
        <>
          {row('Owed before', money.format(order.udhaar.previousBalance))}
          {row('Owes now', money.format(order.udhaar.newBalance), true)}
        </>
      )}
      {line}
      <div style={{ textAlign: 'center' }}>Thank you!</div>
    </div>,
    host,
  );
}
