import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRightIcon, ChartColumnIcon, PackageIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { PasswordInput } from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { ApiError, errorMessage } from '@/lib/api-client';

const schema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginValues = z.infer<typeof schema>;

const HIGHLIGHTS = [
  { icon: PackageIcon, text: 'Every product, stock level and reorder point in one place' },
  { icon: ArrowLeftRightIcon, text: 'A traceable reason behind every stock change' },
  { icon: ChartColumnIcon, text: 'Inventory value, turnover and sell-through at a glance' },
];

function signInError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'That email and password do not match. Check both and try again.';
    if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  }
  return errorMessage(error);
}

export default function LoginPage() {
  const { signIn } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  // On success the auth state flips and <PublicOnly> redirects; nothing to do here.
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signIn(values.email.trim(), values.password);
    } catch (error) {
      setFormError(signInError(error));
      form.setFocus('password');
    }
  });

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between bg-forest p-12 text-forest-foreground lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-lg bg-primary font-heading text-lg font-semibold text-white"
          >
            S
          </span>
          <span className="font-heading text-xl font-semibold tracking-tight text-white">stockwise</span>
        </div>

        <div className="max-w-md">
          <p className="eyebrow text-signal">Inventory, in focus</p>
          <h2 className="mt-4 text-4xl leading-[1.15] font-medium text-balance text-white">
            Know what you have, what is moving, and what needs attention.
          </h2>
          <ul className="mt-10 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3.5 text-[0.9375rem] text-forest-foreground/85">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/8">
                  <Icon className="size-4 text-signal" aria-hidden="true" />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-forest-foreground/60">Inventory management for growing stores.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-lg bg-primary font-heading text-lg font-semibold text-white"
            >
              S
            </span>
            <span className="font-heading text-xl font-semibold tracking-tight text-forest">stockwise</span>
          </div>

          <h1 className="text-[1.75rem] leading-9 font-medium">Sign in</h1>
          <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">
            Use the email and password for your workspace account.
          </p>

          <form onSubmit={(event) => void onSubmit(event)} noValidate className="mt-8 space-y-5">
            <FormField label="Email" error={errors.email?.message}>
              <Input
                type="email"
                autoComplete="username"
                inputMode="email"
                autoFocus
                placeholder="you@company.com"
                {...form.register('email')}
              />
            </FormField>

            <FormField label="Password" error={errors.password?.message}>
              <PasswordInput autoComplete="current-password" {...form.register('password')} />
            </FormField>

            <FormError message={formError} />

            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted-foreground">
            Forgot your password? A workspace admin can reset it from Settings › Team.
          </p>
        </div>
      </main>
    </div>
  );
}
