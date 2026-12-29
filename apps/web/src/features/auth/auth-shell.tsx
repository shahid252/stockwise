import type { ReactNode } from 'react';
import { ArrowLeftIcon, ArrowLeftRightIcon, ChartColumnIcon, PackageIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/**
 * The frame for sign in, sign up, forgot password and reset password: the green brand panel on the left,
 * and the form inside one rounded card on the right. Only the card is new; the form keeps the app's own look.
 */
const HIGHLIGHTS = [
  { icon: PackageIcon, text: 'Every product, stock level and reorder point in one place' },
  { icon: ArrowLeftRightIcon, text: 'A traceable reason behind every stock change' },
  { icon: ChartColumnIcon, text: 'Inventory value, turnover and sell-through at a glance' },
];

export function AuthShell({
  title,
  description,
  header,
  wide = false,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Shown above the title, for example a step indicator. */
  header?: ReactNode;
  /** A wider card, for screens with a grid of choices. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between bg-forest-surface p-12 text-forest-foreground lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-lg bg-primary font-heading text-lg font-semibold text-white"
          >
            S
          </span>
          <span className="font-heading text-xl font-semibold tracking-tight text-white">
            stockwise
          </span>
        </div>

        <div className="max-w-md">
          <p className="eyebrow text-signal">Inventory, in focus</p>
          <h2 className="mt-4 text-4xl leading-[1.15] font-bold text-balance text-white">
            Know what you have, what is moving, and what needs attention.
          </h2>
          <ul className="mt-10 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li
                key={text}
                className="flex items-start gap-3.5 text-[0.9375rem] text-forest-foreground/85"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/8">
                  <Icon className="size-4 text-signal" aria-hidden="true" />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-forest-foreground/60">
          Inventory management for growing stores.
        </p>
      </aside>

      <main className="flex min-w-0 flex-col bg-muted/60 px-5 py-6 sm:px-8">
        <div>
          <Button asChild variant="outline" size="sm">
            <Link to="/">
              <ArrowLeftIcon aria-hidden="true" />
              Back to home
            </Link>
          </Button>
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div
            className={`w-full ${wide ? 'max-w-xl' : 'max-w-md'} rounded-2xl border border-border bg-card p-7 shadow-[0_20px_50px_-24px_rgb(18_36_29/0.3)] sm:p-9`}
          >
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-lg bg-primary font-heading text-lg font-semibold text-white"
              >
                S
              </span>
              <span className="font-heading text-xl font-semibold tracking-tight text-forest">
                stockwise
              </span>
            </div>

            {header && <div className="mb-6">{header}</div>}
            <h1 className="text-[1.75rem] leading-9 font-bold">{title}</h1>
            {description && (
              <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">{description}</p>
            )}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
