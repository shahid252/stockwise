import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useSignupEnabled } from '@/features/auth/api';

const CATEGORIES = ['Home & living', 'Electronics', 'Accessories', 'Stationery', 'Other'];
const IMPORT_CHOICES = [
  ['csv', 'Upload a CSV'],
  ['manual', 'Add items manually'],
  ['sample', 'Start with sample data'],
] as const;

const field =
  'h-14 w-full rounded-xl border border-(--lp-line) bg-white px-4 text-base text-(--lp-dark) placeholder:text-[#6f8178] focus:border-(--lp-emerald)';
const label = 'mb-2 block text-xs font-semibold tracking-[0.12em] text-(--lp-emerald) uppercase';
const chip = (on: boolean) =>
  `rounded-full border px-5 py-3 text-[0.9375rem] transition-colors ${on ? 'border-(--lp-emerald) bg-(--lp-emerald) text-white' : 'border-(--lp-line) bg-white text-(--lp-dark) hover:border-(--lp-emerald)'}`;

const TITLES = ['Create your workspace', 'Import your products', 'Set restock levels'];
const NEXT = [
  'Next: import products · set restock levels',
  'Next: set restock levels',
  'Last step: create your login',
];

/**
 * The three-step "start free" form. The steps only collect answers.
 *
 * TODO(workspace setup): Stockwise has one workspace per deployment and its settings are admin-only, so there
 * is no API yet to save the store name, what you sell, the import choice or the restock level. When there
 * is, send them here before navigating. For now the email is carried to /signup, which creates the account
 * (a Staff account, when ALLOW_SIGNUP is on).
 */
export function SignupSection() {
  const navigate = useNavigate();
  const signup = useSignupEnabled();
  const uid = useId();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [store, setStore] = useState('');
  const [sells, setSells] = useState<string[]>(['Home & living']);
  const [importing, setImporting] = useState<(typeof IMPORT_CHOICES)[number][0]>('csv');
  const [threshold, setThreshold] = useState('10');
  const [alerts, setAlerts] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; store?: string; threshold?: string }>({});

  const closed = signup.data?.enabled === false;

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (step === 0) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
        next.email = 'Enter a valid work email address';
      if (!store.trim()) next.store = 'Enter your store name';
    }
    if (step === 2) {
      const n = Number(threshold);
      if (!Number.isInteger(n) || n < 0 || n > 500)
        next.threshold = 'Enter a whole number from 0 to 500';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    if (step < 2) return setStep(step + 1);
    void navigate(`/signup?email=${encodeURIComponent(email.trim())}`);
  };

  const toggle = (name: string) =>
    setSells((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    );

  return (
    <section id="signup" aria-labelledby="signup-title" className="lp-container scroll-mt-20 py-20">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <div>
          <p className="text-sm font-semibold tracking-[0.16em] text-(--lp-emerald) uppercase">
            Start free
          </p>
          <h2
            id="signup-title"
            className="mt-3 font-heading text-4xl leading-tight font-semibold tracking-tight text-balance text-(--lp-dark) sm:text-6xl"
          >
            Your stock, finally under control.
          </h2>
          <p className="mt-5 max-w-md text-lg leading-8 text-(--lp-muted)">
            Set up your workspace in minutes. No credit card, no contract.
          </p>
          <ul className="mt-8 grid gap-4 text-lg text-(--lp-dark)">
            {[
              'Live overview of value, orders and low stock',
              'One-click reorders from your restock watchlist',
              'Upgrade to Stockwise Plus for forecasts anytime',
            ].map((text) => (
              <li key={text} className="border-l-[3px] border-(--lp-amber) pl-4">
                {text}
              </li>
            ))}
          </ul>
          <figure className="lp-on-dark mt-10 max-w-lg rounded-3xl bg-(--lp-dark) px-7 py-6 text-white">
            <blockquote>“We cut stockouts in half in our first month.”</blockquote>
            <figcaption className="mt-1 text-sm text-(--lp-on-dark)">
              Store owner, sample testimonial
            </figcaption>
          </figure>
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          aria-labelledby={`${uid}-step-title`}
          className="rounded-[2rem] border border-(--lp-line) bg-(--lp-tint) p-7 sm:p-9"
        >
          <p className="text-[0.9375rem] text-(--lp-muted)">Step {step + 1} of 3</p>
          <h3
            id={`${uid}-step-title`}
            className="font-heading text-2xl font-semibold text-(--lp-dark)"
          >
            {TITLES[step]}
          </h3>
          <div
            role="progressbar"
            aria-label="Sign-up progress"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step + 1}
            aria-valuetext={`Step ${step + 1} of 3`}
            className="mt-5 grid grid-cols-3 gap-2"
          >
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={`h-1.5 rounded-full ${index <= step ? 'bg-(--lp-emerald)' : 'bg-[#cfe3d7]'}`}
              />
            ))}
          </div>

          <div className="mt-7 grid gap-6">
            {step === 0 && (
              <>
                <div>
                  <label htmlFor={`${uid}-email`} className={label}>
                    Work email
                  </label>
                  <input
                    id={`${uid}-email`}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@yourstore.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? `${uid}-email-err` : undefined}
                    className={field}
                  />
                  {errors.email && (
                    <p id={`${uid}-email-err`} role="alert" className="mt-2 text-sm text-[#a3213a]">
                      {errors.email}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor={`${uid}-store`} className={label}>
                    Store name
                  </label>
                  <input
                    id={`${uid}-store`}
                    type="text"
                    autoComplete="organization"
                    placeholder="e.g. Juniper Home Goods"
                    value={store}
                    onChange={(event) => setStore(event.target.value)}
                    aria-invalid={Boolean(errors.store)}
                    aria-describedby={errors.store ? `${uid}-store-err` : undefined}
                    className={field}
                  />
                  {errors.store && (
                    <p id={`${uid}-store-err`} role="alert" className="mt-2 text-sm text-[#a3213a]">
                      {errors.store}
                    </p>
                  )}
                </div>
                <fieldset>
                  <legend className={label}>What do you sell?</legend>
                  <div className="flex flex-wrap gap-2.5">
                    {CATEGORIES.map((name) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={sells.includes(name)}
                        onClick={() => toggle(name)}
                        className={chip(sells.includes(name))}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {step === 1 && (
              <fieldset>
                <legend className={label}>How will you add products?</legend>
                <div className="flex flex-wrap gap-2.5">
                  {IMPORT_CHOICES.map(([value, text]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={importing === value}
                      onClick={() => setImporting(value)}
                      className={chip(importing === value)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <p className="mt-4 text-sm leading-6 text-(--lp-muted)">
                  Categories are set up for you. You can change this any time from Inventory.
                </p>
              </fieldset>
            )}

            {step === 2 && (
              <>
                <div>
                  <label htmlFor={`${uid}-level`} className={label}>
                    Flag low stock at or below
                  </label>
                  <input
                    id={`${uid}-level`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={threshold}
                    onChange={(event) => setThreshold(event.target.value)}
                    aria-invalid={Boolean(errors.threshold)}
                    aria-describedby={`${uid}-level-hint`}
                    className={field}
                  />
                  <p
                    id={`${uid}-level-hint`}
                    className={`mt-2 text-sm ${errors.threshold ? 'text-[#a3213a]' : 'text-(--lp-muted)'}`}
                    role={errors.threshold ? 'alert' : undefined}
                  >
                    {errors.threshold ?? 'units on hand. Each product can set its own later.'}
                  </p>
                </div>
                <fieldset>
                  <legend className={label}>Low-stock alerts</legend>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      aria-pressed={alerts}
                      onClick={() => setAlerts(true)}
                      className={chip(alerts)}
                    >
                      Alert me
                    </button>
                    <button
                      type="button"
                      aria-pressed={!alerts}
                      onClick={() => setAlerts(false)}
                      className={chip(!alerts)}
                    >
                      No alerts
                    </button>
                  </div>
                </fieldset>
              </>
            )}
          </div>

          {step === 2 && closed && (
            <p role="status" className="mt-6 rounded-xl bg-white p-4 text-sm text-(--lp-dark)">
              Sign-up is turned off for this workspace. Ask a workspace admin to create your
              account.
            </p>
          )}

          <div className="mt-8 flex gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="h-14 rounded-xl border border-(--lp-line) bg-white px-6 font-semibold text-(--lp-dark) hover:border-(--lp-emerald)"
              >
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={step === 2 && closed}
              className="h-14 flex-1 rounded-xl bg-(--lp-emerald) text-base font-semibold text-white transition-colors hover:bg-(--lp-dark) disabled:cursor-not-allowed disabled:opacity-60"
            >
              {step < 2 ? 'Continue' : 'Create my account'}
            </button>
          </div>
          <p className="mt-4 text-center text-sm text-(--lp-muted)">{NEXT[step]}</p>
        </form>
      </div>
    </section>
  );
}
