import { Link } from 'react-router';
import { jumpTo } from './scroll';
import { Sparkline } from './shapes';

const SIDEBAR = [
  'Overview',
  'Inventory',
  'Orders',
  'Purchase orders',
  'Suppliers',
  'Customers',
  'Analytics',
];
const TREND = [
  [0, 86],
  [16, 70],
  [32, 76],
  [50, 52],
  [68, 60],
  [84, 30],
  [100, 33],
] as const;

/** Static markup of the real Overview screen: the hero preview. Decorative, so hidden from screen readers. */
function OverviewPreview() {
  return (
    <div aria-hidden="true" className="relative">
      <div className="rounded-[2rem] bg-(--lp-tint) p-4 sm:p-8">
        <div className="grid overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-24px_rgb(27_58_45/0.35)] sm:grid-cols-[9.5rem_1fr]">
          <div className="hidden border-r border-(--lp-line) bg-(--lp-tint) p-4 sm:block">
            <p className="mb-4 font-heading text-base font-semibold text-(--lp-dark)">stockwise</p>
            <ul className="grid gap-1 text-[0.8125rem] text-(--lp-muted)">
              {SIDEBAR.map((item, index) => (
                <li
                  key={item}
                  className={`rounded-lg px-3 py-2 ${index === 0 ? 'bg-(--lp-emerald) font-medium text-white' : ''}`}
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 p-4 sm:p-5">
            <p className="text-[0.625rem] font-semibold tracking-[0.14em] text-(--lp-emerald) uppercase">
              Workspace / Overview
            </p>
            <p className="font-heading text-2xl font-semibold text-(--lp-dark)">Overview</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-(--lp-emerald) p-3 text-white">
                <p className="text-[0.5625rem] tracking-wider uppercase">Inventory value</p>
                <p className="font-heading text-lg font-semibold sm:text-xl">$48,290</p>
              </div>
              <div className="rounded-xl bg-(--lp-tint) p-3">
                <p className="text-[0.5625rem] tracking-wider text-(--lp-muted) uppercase">
                  Low stock
                </p>
                <p className="font-heading text-lg font-semibold text-(--lp-dark) sm:text-xl">17</p>
              </div>
              <div className="rounded-xl bg-(--lp-tint) p-3">
                <p className="text-[0.5625rem] tracking-wider text-(--lp-muted) uppercase">
                  Orders today
                </p>
                <p className="font-heading text-lg font-semibold text-(--lp-dark) sm:text-xl">86</p>
              </div>
            </div>
            <div className="mt-3 rounded-2xl bg-(--lp-dark) p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-heading text-sm font-semibold text-white">
                    Inventory value trend
                  </p>
                  <p className="text-[0.625rem] text-(--lp-on-dark)">
                    Stock valuation across the selected week
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-(--lp-amber) px-2 py-0.5 text-[0.625rem] font-semibold text-(--lp-dark)">
                  +12.5% vs last week
                </span>
              </div>
              <Sparkline points={TREND} className="mt-4 h-28 sm:h-36" />
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 grid justify-items-start gap-3 sm:contents">
        <div className="max-w-[14rem] rounded-2xl bg-white p-3.5 shadow-lg ring-1 ring-(--lp-line) sm:absolute sm:-bottom-5 sm:left-0">
          <span className="rounded-full bg-[#fdecc8] px-2 py-0.5 text-[0.6875rem] font-semibold text-[#6b4300]">
            Low stock
          </span>
          <p className="mt-1.5 font-heading text-sm font-semibold text-(--lp-dark)">
            Ceramic coffee mug
          </p>
          <p className="text-xs text-(--lp-muted)">8 on hand · Reorder suggested</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-lg ring-1 ring-(--lp-line) sm:absolute sm:right-0 sm:-bottom-9">
          <p className="text-xs text-(--lp-muted)">Recent activity</p>
          <p className="font-heading text-sm font-semibold text-(--lp-emerald)">
            +24 units received
          </p>
        </div>
      </div>
    </div>
  );
}

const STATS = [
  ['10 min', 'to set up'],
  ['1,284+', 'products tracked per store'],
  ['No card', 'required'],
];

export function HeroSection() {
  return (
    <section aria-labelledby="hero-title" className="lp-container pt-8 pb-24 lg:pt-14">
      <div className="grid items-center gap-16 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-(--lp-line) bg-(--lp-tint) px-4 py-1.5 text-sm text-(--lp-dark)">
            <span aria-hidden="true" className="size-2 rounded-full bg-(--lp-amber)" />
            Inventory management for growing stores
          </p>
          <h1
            id="hero-title"
            className="mt-6 font-heading text-[2.75rem] leading-[1.05] font-semibold tracking-tight text-balance text-(--lp-dark) sm:text-6xl"
          >
            Know what’s moving, what’s low, and{' '}
            <span className="text-(--lp-emerald)">what needs you.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-(--lp-muted)">
            Stockwise gives you one clear view of inventory, orders and suppliers, so you restock on
            time and stop guessing.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/signup"
              className="inline-flex h-12 items-center rounded-xl bg-(--lp-emerald) px-6 font-semibold text-white transition-colors hover:bg-(--lp-dark)"
            >
              Start free trial
            </Link>
            {/* TODO: link to the real 90-second tour once it exists. Until then it shows how setup works. */}
            <a
              href="#how-it-works"
              onClick={jumpTo('how-it-works')}
              className="inline-flex h-12 items-center rounded-xl border border-(--lp-line) bg-(--lp-tint) px-6 font-semibold text-(--lp-dark) transition-colors hover:border-(--lp-emerald)"
            >
              Watch 90-sec tour
            </a>
          </div>
          <ul className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
            {STATS.map(([value, label]) => (
              <li key={value}>
                <p className="font-heading text-2xl font-semibold text-(--lp-dark)">{value}</p>
                <p className="text-sm text-(--lp-muted)">{label}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-(--lp-muted)">Sample figures shown for illustration.</p>
        </div>
        <OverviewPreview />
      </div>
    </section>
  );
}
