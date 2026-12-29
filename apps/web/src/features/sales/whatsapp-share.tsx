import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useCustomer } from '@/features/customers/api';
import { receiptFile, type ShareFormat } from '@/features/sales/receipt-image';
import { whatsappNumber } from '@/features/sales/share-file';
import { useMoney, useSettings } from '@/features/settings/api';
import type { SalesOrder } from '@/types/api';

function WhatsAppLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="currentColor">
      <path d="M16.01 3C8.83 3 3 8.83 3 16c0 2.3.6 4.55 1.75 6.53L3 29l6.65-1.7A12.97 12.97 0 0 0 16 29c7.17 0 13-5.83 13-13S23.18 3 16.01 3Zm0 23.6c-1.95 0-3.85-.52-5.5-1.5l-.4-.23-3.95 1.01 1.05-3.85-.26-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.32-.16-1.88-.93-2.17-1.03-.29-.1-.5-.16-.72.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.58a9.6 9.6 0 0 1-1.78-2.2c-.19-.32 0-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.53-.72-.54h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.1-1.12 2.67s1.15 3.1 1.3 3.31c.16.21 2.26 3.45 5.48 4.84.77.33 1.37.53 1.83.68.77.24 1.47.21 2.02.13.62-.09 1.88-.77 2.14-1.51.27-.74.27-1.37.19-1.51-.08-.13-.29-.21-.61-.37Z" />
    </svg>
  );
}

/**
 * Share an installment bill on WhatsApp as a picture or PDF.
 * On a phone the share sheet opens with the file attached (pick WhatsApp). Where the browser cannot share files
 * (most laptops) the file is saved and the customer's WhatsApp chat opens, ready for the file to be attached.
 */
export function WhatsAppShare({ order }: { order: SalesOrder }) {
  const money = useMoney();
  const shop = useSettings().data;
  const customer = useCustomer(order.customer?.id);
  const [format, setFormat] = useState<ShareFormat>('png');
  const [busy, setBusy] = useState(false);
  if (!order.customer) return null;

  const message = [
    `Hello ${order.customer.name}, your bill ${order.code} from ${shop?.storeName ?? 'our shop'}:`,
    `Total ${money.format(order.total)}`,
    order.udhaar ? `You now owe ${money.format(order.udhaar.newBalance)}.` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const share = async () => {
    const number = whatsappNumber(customer.data?.phone);
    // Can this browser share files at all? Asked now, so a fallback tab can still open from this click.
    const canShareFiles =
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([], 'a.png', { type: 'image/png' })] });
    const chat = `https://wa.me/${number ?? ''}?text=${encodeURIComponent(message)}`;
    const tab = canShareFiles ? null : window.open(chat, '_blank', 'noopener');
    setBusy(true);
    try {
      const file = await receiptFile(order, shop, money.format, format);
      if (canShareFiles && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: message });
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
        }
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(
        `${file.name} saved. Attach it in the WhatsApp chat${tab ? '' : ' (allow pop-ups to open it)'}.`,
      );
    } catch {
      toast.error('Could not prepare the bill. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Share as"
        className="h-10 rounded-lg border bg-background px-2 text-sm"
        value={format}
        onChange={(e) => setFormat(e.target.value as ShareFormat)}
      >
        <option value="png">PNG</option>
        <option value="jpg">JPG</option>
        <option value="pdf">PDF</option>
      </select>
      <Button
        type="button"
        loading={busy}
        onClick={share}
        className="h-10 bg-[#25D366] text-white hover:bg-[#1fb857]"
        aria-label="Share on WhatsApp"
      >
        <WhatsAppLogo className="size-5" />
        WhatsApp
      </Button>
    </div>
  );
}
