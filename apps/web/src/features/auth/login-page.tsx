import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { PasswordInput } from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSignupEnabled } from '@/features/auth/api';
import { AuthShell } from '@/features/auth/auth-shell';
import { useAuth } from '@/features/auth/auth-context';
import { ApiError, errorMessage } from '@/lib/api-client';

const schema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginValues = z.infer<typeof schema>;

function signInError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'That email and password do not match. Check both and try again.';
    if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  }
  return errorMessage(error);
}

const link = 'font-medium text-primary underline-offset-4 hover:underline';

export default function LoginPage() {
  const { signIn } = useAuth();
  const signup = useSignupEnabled();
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
    <AuthShell title="Sign in" description="Use the email and password for your workspace account.">
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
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

      {signup.data?.enabled && (
        <div className="mt-6 border-t border-border pt-5">
          <p className="mb-3 text-sm text-muted-foreground">New to Stockwise?</p>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link to="/signup">Create an account</Link>
          </Button>
        </div>
      )}

      <p className="mt-4 text-sm text-muted-foreground">
        Forgot your password?{' '}
        <Link to="/forgot-password" className={link}>
          Reset it by email
        </Link>
      </p>
    </AuthShell>
  );
}
