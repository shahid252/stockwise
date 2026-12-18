import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { DownloadIcon, ImageIcon, MinusIcon, PlusIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Navigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { NumberInput } from '@/components/common/number-input';
import { SelectField } from '@/components/common/select-field';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { useExportDataset } from '@/features/reports/api';
import { useSettings, useUpdateSettings } from '@/features/settings/api';
import { errorMessage } from '@/lib/api-client';
import { applyServerErrors, emptyToNull } from '@/lib/forms';
import { formatNumber } from '@/lib/format';
import type { ExportDataset, StoreSettings } from '@/types/api';

// ── Store profile ────────────────────────────────────────────────────────────

/** ISO 4217 codes the workspace can report in. Amounts are displayed, never converted. */
const CURRENCIES: [code: string, name: string][] = [
  ['USD', 'US dollar'],
  ['EUR', 'Euro'],
  ['GBP', 'British pound'],
  ['AED', 'UAE dirham'],
  ['AUD', 'Australian dollar'],
  ['NZD', 'New Zealand dollar'],
  ['CAD', 'Canadian dollar'],
  ['SGD', 'Singapore dollar'],
  ['INR', 'Indian rupee'],
  ['SAR', 'Saudi riyal'],
  ['ZAR', 'South African rand'],
  ['CHF', 'Swiss franc'],
];

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const LOGO_MAX_BYTES = 200 * 1024;

const profileSchema = z.object({
  storeName: z
    .string()
    .trim()
    .min(1, 'Enter the store name')
    .max(80, 'Keep the name under 80 characters'),
  contactEmail: z
    .string()
    .trim()
    .max(254, 'That email address is too long')
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address'),
  phone: z.string().trim().max(40, 'Keep the phone number under 40 characters'),
  address: z.string().max(300, 'Keep the address under 300 characters'),
  currency: z.string().min(1, 'Choose a currency'),
  logoDataUrl: z.string().nullable(),
});

type ProfileValues = z.infer<typeof profileSchema>;

const PROFILE_FIELDS = ['storeName', 'contactEmail', 'phone', 'address', 'currency', 'logoDataUrl'] as const;

function toProfileValues(settings: StoreSettings): ProfileValues {
  return {
    storeName: settings.storeName,
    contactEmail: settings.contactEmail ?? '',
    phone: settings.phone ?? '',
    address: settings.address ?? '',
    currency: settings.currency,
    logoDataUrl: settings.logoDataUrl,
  };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unreadable file'));
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable file'));
    reader.readAsDataURL(file);
  });
}

function StoreProfileCard({ settings }: { settings: StoreSettings }) {
  const update = useUpdateSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const logoHintId = useId();
  const [logoError, setLogoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toProfileValues(settings),
  });
  const { errors, isDirty, isSubmitting } = form.formState;
  const logo = form.watch('logoDataUrl');

  // Another card saved (or the settings were refetched): take the new values, keep unsaved edits.
  useEffect(() => {
    form.reset(toProfileValues(settings), { keepDirtyValues: true });
  }, [settings, form]);

  const currencyOptions = CURRENCIES.some(([code]) => code === settings.currency)
    ? CURRENCIES
    : [...CURRENCIES, [settings.currency, 'Current currency'] as [string, string]];

  const onLogoChosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clear the picker so choosing the same file again still fires a change.
    event.target.value = '';
    if (!file) return;

    if (!LOGO_TYPES.includes(file.type)) {
      setLogoError('Choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setLogoError(
        `That image is ${formatNumber(Math.ceil(file.size / 1024))} KB. Choose one of 200 KB or less.`,
      );
      return;
    }
    try {
      form.setValue('logoDataUrl', await readAsDataUrl(file), { shouldDirty: true });
      setLogoError(null);
    } catch {
      setLogoError('That file could not be read. Try another image.');
    }
  };

  const removeLogo = () => {
    form.setValue('logoDataUrl', null, { shouldDirty: true });
    setLogoError(null);
  };

  const discard = () => {
    form.reset(toProfileValues(settings));
    setLogoError(null);
    setFormError(null);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await update.mutateAsync({
        storeName: values.storeName,
        contactEmail: emptyToNull(values.contactEmail),
        phone: emptyToNull(values.phone),
        address: emptyToNull(values.address),
        currency: values.currency,
        logoDataUrl: values.logoDataUrl,
      });
      form.reset(toProfileValues(saved));
      toast.success('Store profile saved');
    } catch (error) {
      const message = applyServerErrors(error, form.setError, PROFILE_FIELDS);
      setFormError(message);
      toast.error(message ?? 'Check the highlighted fields and try again.');
    }
  });

  return (
    <Card>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <CardHeader>
          <CardTitle>Store profile</CardTitle>
          <CardDescription>
            How the store appears in the app, on reports and on exports.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm leading-none font-medium">Logo</span>
            <div className="flex flex-wrap items-center gap-4">
              {logo ? (
                <img
                  src={logo}
                  alt="Store logo preview"
                  className="size-16 shrink-0 rounded-lg border bg-white object-contain"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-dashed bg-muted/60 text-muted-foreground"
                >
                  <ImageIcon className="size-6" />
                </span>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInput}
                  type="file"
                  accept={LOGO_TYPES.join(',')}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => void onLogoChosen(event)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-describedby={logoHintId}
                  disabled={isSubmitting}
                  onClick={() => fileInput.current?.click()}
                >
                  <UploadIcon />
                  {logo ? 'Replace logo' : 'Upload logo'}
                </Button>
                {logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-danger"
                    disabled={isSubmitting}
                    onClick={removeLogo}
                  >
                    <Trash2Icon />
                    Remove logo
                  </Button>
                )}
              </div>
            </div>
            {logoError ? (
              <p id={logoHintId} role="alert" className="text-[0.8125rem] text-danger">
                {logoError}
              </p>
            ) : (
              <p id={logoHintId} className="text-[0.8125rem] text-muted-foreground">
                PNG, JPEG or WebP, up to 200 KB. A square image works best.
              </p>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Store name" error={errors.storeName?.message}>
              <Input autoComplete="organization" {...form.register('storeName')} />
            </FormField>
            <FormField
              label="Currency"
              error={errors.currency?.message}
              hint="Changes how amounts are shown. Existing amounts are not converted."
            >
              <Controller
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <SelectField
                    value={field.value}
                    onChange={field.onChange}
                    options={currencyOptions.map(([code, name]) => ({
                      value: code,
                      label: `${code} — ${name}`,
                    }))}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Contact email" optional error={errors.contactEmail?.message}>
              <Input
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="hello@yourstore.com"
                {...form.register('contactEmail')}
              />
            </FormField>
            <FormField label="Phone" optional error={errors.phone?.message}>
              <Input type="tel" inputMode="tel" autoComplete="tel" {...form.register('phone')} />
            </FormField>
          </div>

          <FormField label="Address" optional error={errors.address?.message}>
            <Textarea rows={3} autoComplete="street-address" {...form.register('address')} />
          </FormField>

          <FormError message={formError} />
        </CardContent>

        <CardFooter className="flex-wrap justify-end gap-2 bg-muted/40">
          {isDirty && (
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={discard}>
              Discard changes
            </Button>
          )}
          <Button type="submit" disabled={!isDirty} loading={isSubmitting}>
            Save changes
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ── Inventory alerts ─────────────────────────────────────────────────────────

const THRESHOLD_MAX = 100_000;

function InventoryAlertsCard({ settings }: { settings: StoreSettings }) {
  const toggleAlerts = useUpdateSettings();
  const saveThreshold = useUpdateSettings();
  const switchId = useId();
  const switchHintId = useId();
  const thresholdId = useId();
  const thresholdHintId = useId();
  const thresholdErrorId = useId();

  // What the switch shows while its save is in flight; null means "follow the saved value".
  const [pendingAlerts, setPendingAlerts] = useState<boolean | null>(null);
  const alertsOn = pendingAlerts ?? settings.lowStockAlertsEnabled;

  const [threshold, setThreshold] = useState<number | null>(settings.defaultReorderThreshold);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const thresholdChanged = threshold !== settings.defaultReorderThreshold;

  useEffect(() => {
    setThreshold(settings.defaultReorderThreshold);
    setThresholdError(null);
  }, [settings.defaultReorderThreshold]);

  const onToggle = (next: boolean) => {
    setPendingAlerts(next);
    toggleAlerts.mutate(
      { lowStockAlertsEnabled: next },
      {
        onSuccess: () => toast.success(next ? 'Low-stock alerts turned on' : 'Low-stock alerts turned off'),
        // Dropping the pending value puts the switch back to what is actually saved.
        onError: (error) => toast.error(errorMessage(error)),
        onSettled: () => setPendingAlerts(null),
      },
    );
  };

  const changeThreshold = (next: number | null) => {
    setThreshold(next);
    setThresholdError(null);
  };

  const onSaveThreshold = () => {
    if (threshold === null) {
      setThresholdError('Enter a threshold.');
      return;
    }
    if (threshold > THRESHOLD_MAX) {
      setThresholdError(`Use a number up to ${formatNumber(THRESHOLD_MAX)}.`);
      return;
    }
    saveThreshold.mutate(
      { defaultReorderThreshold: threshold },
      {
        onSuccess: () =>
          toast.success(`Default reorder threshold set to ${formatNumber(threshold)}`),
        onError: (error) => {
          setThresholdError(errorMessage(error));
          toast.error(errorMessage(error));
        },
      },
    );
  };

  const current = threshold ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventory alerts</CardTitle>
        <CardDescription>When the team hears that stock is running low.</CardDescription>
      </CardHeader>

      <CardContent className="divide-y">
        <div className="flex items-start justify-between gap-4 pb-5">
          <div className="min-w-0">
            <label htmlFor={switchId} className="text-sm font-medium">
              Low-stock alerts
            </label>
            <p id={switchHintId} className="mt-1 max-w-prose text-[0.8125rem] text-pretty text-muted-foreground">
              Active team members get an in-app notification when a product reaches its reorder
              level or runs out.
            </p>
          </div>
          <Switch
            id={switchId}
            aria-describedby={switchHintId}
            checked={alertsOn}
            disabled={toggleAlerts.isPending}
            onCheckedChange={onToggle}
            className="mt-0.5"
          />
        </div>

        <div className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <label htmlFor={thresholdId} className="text-sm font-medium">
              Default reorder threshold
            </label>
            <p
              id={thresholdHintId}
              className="mt-1 max-w-prose text-[0.8125rem] text-pretty text-muted-foreground"
            >
              Products without their own reorder level count as low stock at or below this many
              units.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="rounded-r-none"
                  aria-label="Decrease threshold"
                  disabled={saveThreshold.isPending || current <= 0}
                  onClick={() => changeThreshold(Math.max(0, current - 1))}
                >
                  <MinusIcon />
                </Button>
                <NumberInput
                  id={thresholdId}
                  aria-describedby={thresholdError ? thresholdErrorId : thresholdHintId}
                  aria-invalid={thresholdError ? true : undefined}
                  min={0}
                  value={threshold}
                  onChange={changeThreshold}
                  disabled={saveThreshold.isPending}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && thresholdChanged) onSaveThreshold();
                  }}
                  className="w-20 rounded-none border-x-0 px-1 text-center shadow-none"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="rounded-l-none"
                  aria-label="Increase threshold"
                  disabled={saveThreshold.isPending || current >= THRESHOLD_MAX}
                  onClick={() => changeThreshold(Math.min(THRESHOLD_MAX, current + 1))}
                >
                  <PlusIcon />
                </Button>
              </div>
              <span className="text-sm text-muted-foreground">units</span>
              <Button
                type="button"
                disabled={!thresholdChanged}
                loading={saveThreshold.isPending}
                onClick={onSaveThreshold}
              >
                Save
              </Button>
            </div>
            {thresholdError && (
              <p id={thresholdErrorId} role="alert" className="text-[0.8125rem] text-danger">
                {thresholdError}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Data export ──────────────────────────────────────────────────────────────

const DATASETS: { key: ExportDataset; name: string; description: string }[] = [
  {
    key: 'products',
    name: 'Products',
    description: 'The catalog with SKU, category, supplier, prices, stock on hand and reorder levels.',
  },
  {
    key: 'suppliers',
    name: 'Suppliers',
    description: 'The supplier directory with contact details, lead times and status.',
  },
  {
    key: 'customers',
    name: 'Customers',
    description: 'Every customer with contact details, order count and total spent.',
  },
  {
    key: 'orders',
    name: 'Orders',
    description: 'Every customer order with its status, dates, units and total.',
  },
  {
    key: 'purchase-orders',
    name: 'Purchase orders',
    description: 'Every purchase order with its supplier, status, dates and total.',
  },
];

function DataExportCard() {
  const exportDataset = useExportDataset();
  const [downloading, setDownloading] = useState<ExportDataset | null>(null);

  const download = (dataset: (typeof DATASETS)[number]) => {
    setDownloading(dataset.key);
    exportDataset.mutate(dataset.key, {
      onSuccess: (filename) => toast.success(`${filename} downloaded`),
      onError: (error) => toast.error(errorMessage(error)),
      onSettled: () => setDownloading(null),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Data export</CardTitle>
        <CardDescription>
          Download a full copy of each record type as a CSV file, for backups or spreadsheets.
        </CardDescription>
      </CardHeader>
      <ul className="divide-y border-t">
        {DATASETS.map((dataset) => (
          <li
            key={dataset.key}
            className="flex flex-col gap-3 px-(--card-spacing) py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{dataset.name}</p>
              <p className="mt-0.5 text-[0.8125rem] text-pretty text-muted-foreground">
                {dataset.description}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit shrink-0"
              aria-label={`Download ${dataset.name.toLowerCase()} as CSV`}
              loading={downloading === dataset.key}
              disabled={downloading !== null && downloading !== dataset.key}
              onClick={() => download(dataset)}
            >
              <DownloadIcon />
              Download CSV
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

/** Workspace-wide settings. Admins only: everyone else is taken to their own account. */
export default function WorkspaceTab() {
  const { can } = useAuth();
  const settings = useSettings();

  if (!can('settings.manage')) return <Navigate to="/settings/account" replace />;

  if (settings.isLoading) {
    return (
      <div className="max-w-3xl space-y-6" aria-busy="true" aria-label="Loading workspace settings">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  if (!settings.data) {
    return (
      <Card className="max-w-3xl">
        <ErrorState
          title="Workspace settings could not be loaded"
          error={settings.error}
          onRetry={() => void settings.refetch()}
        />
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <StoreProfileCard settings={settings.data} />
      <InventoryAlertsCard settings={settings.data} />
      <DataExportCard />
    </div>
  );
}
