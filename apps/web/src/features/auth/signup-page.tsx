import { useId, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import {
  BuildingIcon,
  ChevronDownIcon,
  GlobeIcon,
  KeyRoundIcon,
  MailIcon,
  PhoneIcon,
  UserIcon,
} from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { FormError } from '@/components/common/form-field';
import { PasswordInput } from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSignupEnabled } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import { AuthShell } from '@/features/auth/auth-shell';
import { ApiError, errorMessage } from '@/lib/api-client';

const COUNTRIES = [
  { name: 'Pakistan', dial: '+92' },
  { name: 'India', dial: '+91' },
  { name: 'Bangladesh', dial: '+880' },
  { name: 'United Arab Emirates', dial: '+971' },
  { name: 'Saudi Arabia', dial: '+966' },
  { name: 'Qatar', dial: '+974' },
  { name: 'United Kingdom', dial: '+44' },
  { name: 'United States', dial: '+1' },
  { name: 'Canada', dial: '+1' },
  { name: 'Australia', dial: '+61' },
  { name: 'Germany', dial: '+49' },
  { name: 'France', dial: '+33' },
  { name: 'Turkey', dial: '+90' },
  { name: 'Singapore', dial: '+65' },
  { name: 'Malaysia', dial: '+60' },
  { name: 'South Africa', dial: '+27' },
  { name: 'Other', dial: '+' },
];
const DIAL_CODES = [...new Set(COUNTRIES.map((c) => c.dial))];

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(120, 'Keep the name under 120 characters'),
  companyName: z
    .string()
    .trim()
    .min(1, 'Enter your company name')
    .max(120, 'Keep the company name under 120 characters'),
  email: z.email('Enter a valid email address'),
  dial: z.string(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9 ()-]{6,20}$/, 'Enter a valid phone number'),
  password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
  country: z.string().min(1, 'Choose your country'),
  agree: z.boolean().refine((v) => v, 'Accept the terms to continue'),
});

type SignupValues = z.infer<typeof schema>;

function signUpError(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return 'Too many attempts. Wait a minute, then try again.';
  return errorMessage(error);
}

/** Box-style control: leading icon, placeholder instead of a label, rounded outline. */
const BOX =
  'h-12 rounded-xl border-border bg-card pl-11 text-base shadow-none placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:ring-primary/20 md:text-base';

function BoxField({
  icon,
  label,
  error,
  children,
}: {
  icon: ReactNode;
  label: string;
  error?: string;
  children: (props: { id: string; 'aria-label': string; 'aria-invalid'?: true }) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-4 z-10 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
        {children({ id, 'aria-label': label, 'aria-invalid': error ? true : undefined })}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default function SignupPage() {
  const { signUp } = useAuth();
  const signup = useSignupEnabled();
  // The landing page's start-free form passes the email along.
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SignupValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      companyName: '',
      email: params.get('email') ?? '',
      dial: '+92',
      phone: '',
      password: '',
      country: 'Pakistan',
      agree: false,
    },
  });
  const { errors, isSubmitting } = form.formState;

  // On success the auth state flips and <PublicOnly> redirects; nothing to do here.
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signUp({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        companyName: values.companyName.trim(),
        phone: `${values.dial} ${values.phone.trim()}`,
        country: values.country,
      });
    } catch (error) {
      setFormError(signUpError(error));
    }
  });

  return (
    <AuthShell title="Let's get started">
      {signup.data && !signup.data.enabled ? (
        <FormError message="Sign-up is turned off for this workspace. Ask an admin for an account." />
      ) : null}

      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <BoxField icon={<UserIcon />} label="Your name" error={errors.name?.message}>
          {(a) => (
            <Input
              {...a}
              autoComplete="name"
              autoFocus
              placeholder="Your name"
              className={BOX}
              {...form.register('name')}
            />
          )}
        </BoxField>

        <BoxField icon={<BuildingIcon />} label="Company name" error={errors.companyName?.message}>
          {(a) => (
            <Input
              {...a}
              autoComplete="organization"
              placeholder="Company name"
              className={BOX}
              {...form.register('companyName')}
            />
          )}
        </BoxField>

        <BoxField icon={<MailIcon />} label="Email address" error={errors.email?.message}>
          {(a) => (
            <Input
              {...a}
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="Email address"
              className={BOX}
              {...form.register('email')}
            />
          )}
        </BoxField>

        <BoxField icon={<PhoneIcon />} label="Phone number" error={errors.phone?.message}>
          {(a) => (
            <>
              <div className="pointer-events-none absolute top-1/2 left-11 z-10 flex -translate-y-1/2 items-center gap-1 text-muted-foreground">
                <span className="text-base">{form.watch('dial')}</span>
                <ChevronDownIcon className="size-4" aria-hidden="true" />
              </div>
              <select
                aria-label="Country calling code"
                className="absolute top-0 left-9 z-20 h-12 w-20 cursor-pointer opacity-0"
                {...form.register('dial')}
              >
                {DIAL_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
              <Input
                {...a}
                type="tel"
                autoComplete="tel-national"
                inputMode="tel"
                placeholder="Phone number"
                className={cn(BOX, 'pl-[6.5rem]')}
                {...form.register('phone')}
              />
            </>
          )}
        </BoxField>

        <BoxField icon={<KeyRoundIcon />} label="Password" error={errors.password?.message}>
          {(a) => (
            <PasswordInput
              {...a}
              autoComplete="new-password"
              placeholder="Password"
              className={BOX}
              {...form.register('password')}
            />
          )}
        </BoxField>

        <BoxField icon={<GlobeIcon />} label="Country" error={errors.country?.message}>
          {(a) => (
            <>
              <select
                {...a}
                autoComplete="country-name"
                className={cn(
                  BOX,
                  'w-full cursor-pointer appearance-none border pr-10 outline-none focus-visible:ring-3',
                )}
                {...form.register('country', {
                  onChange: (event: { target: { value: string } }) => {
                    const match = COUNTRIES.find((c) => c.name === event.target.value);
                    if (match && match.dial !== '+') form.setValue('dial', match.dial);
                  },
                })}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </>
          )}
        </BoxField>

        <div>
          <Controller
            control={form.control}
            name="agree"
            render={({ field }) => (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={field.value}
                  onChange={(event) => field.onChange(event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                {/* TODO: link these to real Terms and Privacy pages once they exist. */}
                <span>
                  I agree to the <span className="underline">Terms of Service</span> and{' '}
                  <span className="underline">Privacy Policy</span>.
                </span>
              </label>
            )}
          />
          {errors.agree ? (
            <p role="alert" className="mt-1.5 text-sm text-destructive">
              {errors.agree.message}
            </p>
          ) : null}
        </div>

        <FormError message={formError} />

        <Button type="submit" size="lg" className="h-12 w-full rounded-xl" loading={isSubmitting}>
          Create your account
        </Button>
        <p className="text-sm text-muted-foreground">*No credit card required</p>
      </form>

      <div className="mt-6 border-t border-border pt-5 text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </div>
    </AuthShell>
  );
}
