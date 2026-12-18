import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useForgotPassword } from '@/features/auth/api';
import { AuthShell } from '@/features/auth/auth-shell';
import { ApiError, errorMessage } from '@/lib/api-client';

const schema = z.object({ email: z.email('Enter a valid email address') });
type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await forgot.mutateAsync({ email: email.trim() });
      setSentTo(email.trim());
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 429
          ? 'Too many attempts. Wait a minute, then try again.'
          : errorMessage(error),
      );
    }
  });

  if (sentTo) {
    return (
      <AuthShell title="Check your email">
        <p className="-mt-3 text-[0.9375rem] text-muted-foreground" role="status">
          If an account exists for <span className="font-medium text-foreground">{sentTo}</span>, we
          have sent a link to choose a new password. It works once and expires soon.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          Nothing arrived? Check your spam folder, or ask a workspace admin to reset it from
          Settings › Team.
        </p>
        <Button asChild variant="outline" size="lg" className="mt-8 w-full">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot your password?"
      description="Enter the email you sign in with and we will send you a link to choose a new one."
    >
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
        <FormError message={formError} />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Remembered it?{' '}
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
