import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { jumpTo, useActiveSection } from './scroll';

const LINKS = [
  { label: 'Features', id: 'features' },
  { label: 'How it works', id: 'how-it-works' },
  { label: 'About us', id: 'about' },
  // The design has no separate Pricing or Plus sections yet: both point at the closest content.
  { label: 'Pricing', id: 'signup' },
  { label: 'Stockwise Plus', id: 'plus' },
] as const;

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-xl bg-(--lp-emerald) font-heading text-xl font-semibold text-white"
      >
        S
      </span>
      <span className="font-heading text-2xl font-semibold tracking-tight text-(--lp-dark)">
        stockwise
      </span>
    </span>
  );
}

const startFree =
  'h-11 items-center rounded-xl bg-(--lp-emerald) px-5 whitespace-nowrap text-[0.9375rem] font-semibold text-white hover:bg-(--lp-dark) transition-colors';

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const active = useActiveSection();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-30 border-b border-transparent bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="lp-container flex h-20 items-center justify-between gap-6">
        <a
          href="#top"
          onClick={jumpTo('top')}
          className="rounded-lg"
          aria-label="Stockwise, back to top"
        >
          <Logo />
        </a>

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          {LINKS.map(({ label, id }) => (
            <a
              key={label}
              href={`#${id}`}
              onClick={jumpTo(id)}
              aria-current={active === id && label !== 'Pricing' ? 'true' : undefined}
              className="rounded text-[0.9375rem] text-(--lp-muted) transition-colors hover:text-(--lp-dark) aria-[current=true]:font-semibold aria-[current=true]:text-(--lp-dark)"
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="hidden rounded px-2 text-[0.9375rem] text-(--lp-muted) hover:text-(--lp-dark) sm:inline"
          >
            Sign in
          </Link>
          <Link to="/signup" className={`${startFree} hidden sm:inline-flex`}>
            Start free
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="landing-menu"
            onClick={() => setOpen((value) => !value)}
            className="h-11 rounded-xl border border-(--lp-line) px-4 text-[0.9375rem] font-semibold text-(--lp-dark) lg:hidden"
          >
            Menu
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="landing-menu"
          aria-label="Menu"
          className="border-t border-(--lp-line) bg-white px-5 pt-3 pb-6 shadow-lg sm:px-8 lg:hidden"
        >
          <ul className="grid">
            {LINKS.map(({ label, id }) => (
              <li key={label}>
                <a
                  href={`#${id}`}
                  onClick={jumpTo(id, close)}
                  className="block rounded py-3 text-base text-(--lp-dark)"
                >
                  {label}
                </a>
              </li>
            ))}
            <li>
              <Link
                to="/login"
                onClick={close}
                className="block rounded py-3 text-base text-(--lp-dark)"
              >
                Sign in
              </Link>
            </li>
          </ul>
          <Link
            to="/signup"
            onClick={close}
            className={`${startFree} mt-3 flex w-full justify-center`}
          >
            Start free
          </Link>
        </nav>
      )}
    </header>
  );
}
