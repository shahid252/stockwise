import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { PasswordInput } from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSignupEnabled } from '@/features/auth/api';
import { AuthShell } from '@/features/auth/auth-shell';
import { useAuth } from '@/features/auth/auth-context';
import { ApiError, errorMessage } from '@/lib/api-client';

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter your name')
      .max(120, 'Keep the name under 120 characters'),
    email: z.email('Enter a valid email address'),
    password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'The passwords do not match',
  });

type SignupValues = z.infer<typeof schema>;

function signUpError(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return 'Too many attempts. Wait a minute, then try again.';
  return errorMessage(error);
}

export default function SignupPage() {
  const { signUp } = useAuth();
  const signup = useSignupEnabled();
  // The landing page's start-free form passes the email along.
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SignupValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: params.get('email') ?? '', password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  // On success the auth state flips and <PublicOnly> redirects; nothing to do here.
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signUp(values.name.trim(), values.email.trim(), values.password);
    } catch (error) {
      setFormError(signUpError(error));
    }
  });

  return (
    <AuthShell
      title="Create your account"
      description="New accounts start with Staff access. A workspace admin can change your role later."
    >
      {signup.data && !signup.data.enabled ? (
        <FormError message="Sign-up is turned off for this workspace. Ask an admin for an account." />
      ) : null}

      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        <FormField label="Name" error={errors.name?.message}>
          <Input autoComplete="name" autoFocus placeholder="Your name" {...form.register('name')} />
        </FormField>

        <FormField label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder="you@company.com"
            {...form.register('email')}
          />
        </FormField>

        <FormField label="Password" error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('password')} />
        </FormField>

        <FormField label="Confirm password" error={errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('confirm')} />
        </FormField>

        <FormError message={formError} />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
