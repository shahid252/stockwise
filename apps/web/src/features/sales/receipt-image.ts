import type { StoreSettings, SalesOrder } from '@/types/api';
import { formatDateTime } from '@/lib/format';
import { pdfFromJpeg } from '@/features/sales/share-file';

export type ShareFormat = 'png' | 'jpg' | 'pdf';

const WIDTH = 576; // 80mm at 180 dpi
const PAD = 24;
const FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

type Row =
  | { kind: 'center'; text: string; bold?: boolean; size?: number }
  | { kind: 'pair'; left: string; right: string; bold?: boolean }
  | { kind: 'line' }
  | { kind: 'text'; text: string; small?: boolean };

function rowsFor(
  order: SalesOrder,
  shop: StoreSettings | undefined,
  money: (n: number) => string,
): Row[] {
  const rows: Row[] = [];
  if (shop?.storeName) rows.push({ kind: 'center', text: shop.storeName, bold: true, size: 30 });
  if (shop?.phone) rows.push({ kind: 'center', text: `Tel: ${shop.phone}` });
  if (shop?.address) rows.push({ kind: 'center', text: shop.address });
  rows.push({ kind: 'line' });
  rows.push({ kind: 'pair', left: 'Sale', right: order.code });
  rows.push({
    kind: 'pair',
    left: 'Date',
    right: formatDateTime(order.fulfilledAt ?? order.placedAt),
  });
  rows.push({ kind: 'line' });
  for (const item of order.items) {
    rows.push({ kind: 'text', text: item.product.name });
    if (item.note) rows.push({ kind: 'text', text: item.note, small: true });
    rows.push({
      kind: 'pair',
      left: `${item.quantity} x ${money(item.unitPrice)}`,
      right: money(item.lineTotal),
    });
  }
  rows.push({ kind: 'line' });
  if (order.discount > 0) {
    rows.push({ kind: 'pair', left: 'Subtotal', right: money(order.subtotal) });
    rows.push({ kind: 'pair', left: 'Discount', right: `-${money(order.discount)}` });
  }
  rows.push({ kind: 'pair', left: 'TOTAL', right: money(order.total), bold: true });
  rows.push({
    kind: 'pair',
    left: 'Paid by',
    right: order.paymentType === 'UDHAAR' ? 'Installment' : 'Cash',
  });
  if (order.customer) rows.push({ kind: 'pair', left: 'Customer', right: order.customer.name });
  if (order.udhaar) {
    rows.push({ kind: 'pair', left: 'Owed before', right: money(order.udhaar.previousBalance) });
    rows.push({
      kind: 'pair',
      left: 'Owes now',
      right: money(order.udhaar.newBalance),
      bold: true,
    });
  }
  rows.push({ kind: 'line' });
  rows.push({ kind: 'center', text: 'Thank you!' });
  return rows;
}

/** Draw the bill the same way the printed receipt reads, on a white canvas. */
export function drawReceipt(
  order: SalesOrder,
  shop: StoreSettings | undefined,
  money: (n: number) => string,
): HTMLCanvasElement {
  const rows = rowsFor(order, shop, money);
  const canvas = document.createElement('canvas');
  const measure = canvas.getContext('2d')!;
  const heightOf = (row: Row) =>
    row.kind === 'center' ? (row.size ?? 22) + 12 : row.kind === 'line' ? 20 : 32;
  canvas.width = WIDTH;
  canvas.height = PAD * 2 + rows.reduce((sum, row) => sum + heightOf(row), 0);
  const ctx = canvas.getContext('2d')!;
  void measure;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';

  const fit = (text: string, maxWidth: number) => {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let cut = text;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
    return `${cut}…`;
  };

  let y = PAD;
  for (const row of rows) {
    const h = heightOf(row);
    const mid = y + h / 2;
    if (row.kind === 'line') {
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(PAD, mid);
      ctx.lineTo(WIDTH - PAD, mid);
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (row.kind === 'center') {
      ctx.font = `${row.bold ? 'bold ' : ''}${row.size ?? 22}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(fit(row.text, WIDTH - PAD * 2), WIDTH / 2, mid);
    } else if (row.kind === 'text') {
      ctx.font = `${row.small ? 18 : 22}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(fit(row.text, WIDTH - PAD * 2), PAD, mid);
    } else {
      ctx.font = `${row.bold ? 'bold ' : ''}22px ${FONT}`;
      ctx.textAlign = 'right';
      const right = fit(row.right, WIDTH - PAD * 2 - 120);
      ctx.fillText(right, WIDTH - PAD, mid);
      const room = WIDTH - PAD * 2 - ctx.measureText(right).width - 12;
      ctx.textAlign = 'left';
      ctx.fillText(fit(row.left, room), PAD, mid);
    }
    y += h;
  }
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not make the picture.'))),
      type,
      quality,
    ),
  );

/** The bill as a PNG, JPG or PDF file, named after the sale. */
export async function receiptFile(
  order: SalesOrder,
  shop: StoreSettings | undefined,
  money: (n: number) => string,
  format: ShareFormat,
): Promise<File> {
  const canvas = drawReceipt(order, shop, money);
  if (format === 'png')
    return new File([await toBlob(canvas, 'image/png')], `${order.code}.png`, {
      type: 'image/png',
    });
  const jpeg = await toBlob(canvas, 'image/jpeg', 0.92);
  if (format === 'jpg') return new File([jpeg], `${order.code}.jpg`, { type: 'image/jpeg' });
  const bytes = pdfFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height);
  return new File([bytes.buffer as ArrayBuffer], `${order.code}.pdf`, { type: 'application/pdf' });
}
