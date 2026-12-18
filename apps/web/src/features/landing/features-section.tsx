import { Donut, Sparkline } from './shapes';

const TREND = [
  [0, 88],
  [14, 62],
  [30, 70],
  [50, 38],
  [70, 46],
  [86, 12],
  [100, 14],
] as const;

type Tone = 'dark' | 'tint' | 'emerald';
const TONES: Record<Tone, { card: string; body: string }> = {
  dark: { card: 'bg-(--lp-dark) text-white lp-on-dark', body: 'text-(--lp-on-dark)' },
  tint: { card: 'bg-(--lp-tint) text-(--lp-dark)', body: 'text-(--lp-muted)' },
  emerald: { card: 'bg-(--lp-emerald) text-white lp-on-dark', body: 'text-white' },
};

function Card({
  tone,
  title,
  text,
  id,
  children,
}: {
  tone: Tone;
  title: string;
  text: string;
  id?: string;
  children?: React.ReactNode;
}) {
  return (
    <article
      id={id}
      className={`flex min-h-[19rem] scroll-mt-28 flex-col rounded-3xl p-7 ${TONES[tone].card}`}
    >
      <h3 className="font-heading text-xl font-semibold">{title}</h3>
      <p className={`mt-2 max-w-sm leading-7 ${TONES[tone].body}`}>{text}</p>
      <div className="mt-auto pt-6">{children}</div>
    </article>
  );
}

const pill = (tone: 'low' | 'out', label: string) => (
  <span
    className={`rounded-full px-3 py-0.5 text-xs font-semibold ${tone === 'low' ? 'bg-[#fdecc8] text-[#6b4300]' : 'bg-[#fbdde2] text-[#8f1c30]'}`}
  >
    {label}
  </span>
);

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="lp-container scroll-mt-20 py-20"
    >
      <p className="text-sm font-semibold tracking-[0.16em] text-(--lp-emerald) uppercase">
        What Stockwise does
      </p>
      <h2
        id="features-title"
        className="mt-3 max-w-3xl font-heading text-4xl leading-tight font-semibold tracking-tight text-balance text-(--lp-dark) sm:text-5xl"
      >
        Everything your stock needs, in one calm workspace.
      </h2>
      <p className="mt-4 text-lg text-(--lp-muted)">
        The same tools you’ll find inside the app, built to show you what matters first.
      </p>

      <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Card
          tone="dark"
          title="Live inventory value"
          text="Track stock valuation day by day and see exactly how your week is trending."
        >
          <Sparkline points={TREND} className="h-24" />
        </Card>

        <Card
          tone="tint"
          title="Restock watchlist"
          text="Low and out-of-stock products rise to the top, with one-click reorder."
        >
          <ul className="grid gap-3 rounded-2xl bg-white p-4 text-sm font-medium text-(--lp-dark)">
            <li className="flex items-center justify-between gap-3">
              Canvas tote bag {pill('low', 'Low stock')}
            </li>
            <li className="flex items-center justify-between gap-3">
              Desk notebook {pill('out', 'Out of stock')}
            </li>
          </ul>
        </Card>

        <Card
          tone="emerald"
          title="Stock by category"
          text="See value across product groups: electronics, home, accessories and more."
        >
          <div className="flex items-center gap-5">
            <Donut
              className="size-24 shrink-0"
              slices={[
                { value: 36, color: 'var(--lp-dark)' },
                { value: 24, color: '#8fd4b0' },
                { value: 18, color: '#b8d8c6' },
                { value: 22, color: '#5e9d7c' },
              ]}
            />
            <ul className="grid gap-1 text-sm text-white">
              <li>Electronics 36%</li>
              <li>Home &amp; living 24%</li>
              <li>Accessories 18%</li>
            </ul>
          </div>
        </Card>

        <Card
          tone="tint"
          title="Orders & purchase orders"
          text="Fulfil customer orders and manage supplier purchases without switching tools."
        >
          <p className="text-xs tracking-wider text-(--lp-muted) uppercase">Orders today</p>
          <p className="font-heading text-4xl font-semibold">
            86 <span className="text-sm font-medium text-(--lp-emerald)">+10.2% vs yesterday</span>
          </p>
        </Card>

        <Card
          tone="tint"
          title="Stock adjustments"
          text="Log received goods, counts and damages, and keep a trail of every movement."
        >
          <dl className="divide-y divide-(--lp-line) border-t border-(--lp-line) text-sm font-medium">
            <div className="flex justify-between py-2">
              <dt>Stock received</dt>
              <dd className="text-(--lp-emerald)">+24 units</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt>Order fulfilled</dt>
              <dd className="text-[#a3213a]">−8 units</dd>
            </div>
          </dl>
        </Card>

        <Card
          id="plus"
          tone="dark"
          title="Analytics & reports"
          text="Understand suppliers, customers and trends. Go deeper with Stockwise Plus forecasts."
        >
          <dl className="divide-y divide-white/15 border-t border-white/15 text-sm">
            <div className="flex justify-between py-2">
              <dt>Pending reorders</dt>
              <dd className="font-semibold text-white">9</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt>Suppliers tracked</dt>
              <dd className="font-semibold text-(--lp-amber)">Plus forecasts</dd>
            </div>
          </dl>
        </Card>
      </div>
    </section>
  );
}
