const STEPS = [
  ['Create your workspace', 'Name your store and pick your currency and business type.'],
  ['Import your products', 'Upload a CSV or add items manually. Categories are set up for you.'],
  ['Set restock levels', 'Choose low-stock thresholds and connect your suppliers.'],
  ['Watch it work', 'Your Overview fills with value trends, alerts and activity.'],
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="lp-container scroll-mt-20 py-20"
    >
      <p className="text-sm font-semibold tracking-[0.16em] text-(--lp-emerald) uppercase">
        Get started in minutes
      </p>
      <h2
        id="how-title"
        className="mt-3 max-w-3xl font-heading text-4xl leading-tight font-semibold tracking-tight text-balance text-(--lp-dark) sm:text-5xl"
      >
        From spreadsheet chaos to a clear overview.
      </h2>
      <p className="mt-4 text-lg text-(--lp-muted)">
        Four simple steps and your dashboard is live with your own products.
      </p>

      <ol className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([title, text], index) => (
          <li
            key={title}
            className="min-h-[15rem] rounded-3xl border border-(--lp-line) bg-white p-7"
          >
            <span
              aria-hidden="true"
              className="flex size-14 items-center justify-center rounded-full bg-(--lp-dark) font-heading text-xl font-semibold text-(--lp-amber)"
            >
              {index + 1}
            </span>
            <h3 className="mt-6 font-heading text-xl font-semibold text-(--lp-dark)">
              <span className="sr-only">Step {index + 1}: </span>
              {title}
            </h3>
            <p className="mt-2 leading-7 text-(--lp-muted)">{text}</p>
          </li>
        ))}
      </ol>

      <ul className="lp-on-dark mt-6 grid gap-y-8 rounded-3xl bg-(--lp-dark) p-8 text-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-white/15 lg:p-10">
        {[
          ['10', ' min', 'average setup time'],
          ['17 to 0', '', 'low-stock surprises, with alerts'],
          ['1 view', '', 'for stock, orders and suppliers'],
          ['+12.5%', '', 'sample weekly value growth'],
        ].map(([value, unit, label], index) => (
          <li key={label} className={index > 0 ? 'lg:pl-8 lg:pr-6' : 'lg:pr-6'}>
            <p className="font-heading text-4xl font-semibold sm:text-5xl">
              {value}
              {unit ? <span className="text-(--lp-amber)">{unit}</span> : null}
            </p>
            <p className="mt-1 text-(--lp-on-dark)">{label}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
