import { Link } from 'react-router';
import { Logo } from './landing-nav';
import { jumpTo } from './scroll';

const EMAIL = 'hello@stockwise.example';

/** Footer columns. In-page names scroll to the section that covers them. */
const COLUMNS: { title: string; links: { label: string; to: string }[] }[] = [
  {
    title: 'Inventory',
    links: ['Products', 'Stock levels', 'Categories', 'Low stock alerts'].map((label) => ({
      label,
      to: '#features',
    })),
  },
  {
    title: 'Orders & suppliers',
    links: ['Orders', 'Purchase orders', 'Suppliers', 'Customers'].map((label) => ({
      label,
      to: '#features',
    })),
  },
  {
    title: 'Stock control',
    links: ['Stock adjustments', 'Restock watchlist', 'Recent activity', 'Pending reorders'].map(
      (label) => ({ label, to: '#features' }),
    ),
  },
  {
    title: 'Insights',
    links: ['Overview', 'Inventory value trend', 'Stock by category', 'Analytics', 'Reports'].map(
      (label) => ({ label, to: '#features' }),
    ),
  },
  {
    title: 'Get started',
    links: [
      { label: 'All features', to: '#features' },
      { label: 'Start free', to: '/signup' },
      { label: 'Sign in', to: '/login' },
      { label: 'Stockwise Plus', to: '#plus' },
      { label: 'Contact us', to: `mailto:${EMAIL}` },
    ],
  },
];

const linkClass = 'rounded text-(--lp-muted) transition-colors hover:text-(--lp-dark)';

function FooterLink({ label, to }: { label: string; to: string }) {
  if (to.startsWith('#')) {
    return (
      <a href={to} onClick={jumpTo(to.slice(1))} className={linkClass}>
        {label}
      </a>
    );
  }
  if (to.startsWith('mailto:')) {
    return (
      <a href={to} className={linkClass}>
        {label}
      </a>
    );
  }
  return (
    <Link to={to} className={linkClass}>
      {label}
    </Link>
  );
}

export function ClosingSection() {
  return (
    <section
      aria-labelledby="closing-title"
      className="lp-on-dark bg-(--lp-dark) px-5 py-24 text-center text-white sm:px-8"
    >
      <p className="text-sm font-semibold tracking-[0.18em] text-(--lp-amber) uppercase">
        Ready when you are
      </p>
      <h2
        id="closing-title"
        className="mx-auto mt-4 max-w-3xl font-heading text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-6xl"
      >
        See your whole stock at a glance.
      </h2>
      <p className="mt-5 text-lg text-(--lp-on-dark)">
        Set up your workspace in ten minutes. No credit card required.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/signup"
          className="inline-flex h-14 items-center rounded-xl bg-(--lp-amber) px-8 font-semibold text-(--lp-dark) transition-colors hover:bg-white"
        >
          Start free trial
        </Link>
        <a
          href={`mailto:${EMAIL}`}
          className="inline-flex h-14 items-center rounded-xl bg-(--lp-tint) px-8 font-semibold text-(--lp-dark) transition-colors hover:bg-white"
        >
          Talk to us
        </a>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="bg-(--lp-footer)">
      <div className="lp-container grid gap-12 py-16 lg:grid-cols-[1.2fr_repeat(5,1fr)]">
        <div>
          <Logo />
          <p className="mt-3 text-xs font-semibold tracking-[0.2em] text-(--lp-emerald) uppercase">
            Track · Restock · Grow
          </p>
          <p className="mt-4 max-w-[16rem] text-[1.0625rem] leading-7 text-(--lp-muted)">
            Inventory management for a single store or a group of warehouses.
          </p>
        </div>
        <h2 className="sr-only">Explore Stockwise</h2>
        {COLUMNS.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h3 className="font-heading text-base font-semibold text-(--lp-dark)">{title}</h3>
            <ul className="mt-4 grid gap-3 text-[0.9375rem]">
              {links.map((link) => (
                <li key={link.label}>
                  <FooterLink {...link} />
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-(--lp-line)">
        <div className="lp-container flex flex-wrap items-center justify-between gap-4 py-6 text-[0.9375rem] text-(--lp-muted)">
          <p>© 2026 Stockwise. All rights reserved.</p>
          <a href={`mailto:${EMAIL}`} className={linkClass}>
            {EMAIL}
          </a>
          {/* TODO: add real Privacy and Terms pages. Until then these are plain text, not dead links. */}
          <p className="flex gap-6">
            <span>Privacy</span>
            <span>Terms</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
