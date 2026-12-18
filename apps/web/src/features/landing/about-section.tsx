const VALUES = [
  [
    'Clarity first',
    'Every screen answers one question: what needs my attention right now?',
    'tint',
  ],
  [
    'Made for growing stores',
    'From a single shelf to several warehouses, the workspace grows with you.',
    'tint',
  ],
  [
    'Honest and simple',
    'No hidden fees, no clutter. Upgrade to Plus only when you want forecasts.',
    'emerald',
  ],
] as const;

const FIGURES = [
  ['48.3k', 'sample inventory value tracked in the demo workspace', true],
  ['1,284', 'products in the sample store', false],
  ['86', 'orders handled on a typical day', false],
] as const;

export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-title" className="lp-container scroll-mt-20 py-20">
      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="lg:pt-8">
          <p className="text-sm font-semibold tracking-[0.16em] text-(--lp-emerald) uppercase">
            About us
          </p>
          <h2
            id="about-title"
            className="mt-3 max-w-2xl font-heading text-4xl leading-tight font-semibold tracking-tight text-balance text-(--lp-dark) sm:text-5xl"
          >
            We built Stockwise for people who count stock by hand.
          </h2>
          <p className="mt-6 max-w-xl text-[1.0625rem] leading-8 text-(--lp-muted)">
            Most small stores run on spreadsheets, memory and last-minute calls to suppliers.
            Stockwise replaces that with one calm workspace that shows what is moving, what is low
            and what needs attention, before it becomes a problem.
          </p>
          <p className="mt-4 max-w-xl text-[1.0625rem] leading-8 text-(--lp-muted)">
            We keep it simple on purpose: clear numbers, plain language and a dashboard you can read
            in ten seconds.
          </p>
        </div>

        <ul className="lp-on-dark rounded-3xl bg-(--lp-dark) p-8 text-white sm:p-10">
          {FIGURES.map(([value, label, accent], index) => (
            <li key={label} className={index > 0 ? 'mt-6 border-t border-white/15 pt-6' : ''}>
              <p
                className={`font-heading text-5xl font-semibold ${accent ? 'text-(--lp-amber)' : ''}`}
              >
                {value}
              </p>
              <p className="mt-1 text-(--lp-on-dark)">{label}</p>
            </li>
          ))}
        </ul>
      </div>

      <ul className="mt-8 grid gap-5 md:grid-cols-3">
        {VALUES.map(([title, text, tone]) => (
          <li
            key={title}
            className={`rounded-3xl p-7 ${tone === 'emerald' ? 'lp-on-dark bg-(--lp-emerald) text-white' : 'bg-(--lp-tint) text-(--lp-dark)'}`}
          >
            <h3 className="font-heading text-xl font-semibold">{title}</h3>
            <p
              className={`mt-2 leading-7 ${tone === 'emerald' ? 'text-white' : 'text-(--lp-muted)'}`}
            >
              {text}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
