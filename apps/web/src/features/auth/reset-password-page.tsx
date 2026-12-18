import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { PasswordInput } from '@/components/common/password-input';
import { Button } from '@/components/ui/button';
import { useResetPassword } from '@/features/auth/api';
import { AuthShell } from '@/features/auth/auth-shell';
import { ApiError, errorMessage } from '@/lib/api-client';

const schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'The passwords do not match',
  });
type Values = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const reset = useResetPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await reset.mutateAsync({ token, newPassword: password });
      setDone(true);
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 429
          ? 'Too many attempts. Wait a minute, then try again.'
          : errorMessage(error),
      );
    }
  });

  if (done) {
    return (
      <AuthShell title="Password changed">
        <p className="-mt-3 text-[0.9375rem] text-muted-foreground" role="status">
          Your new password is ready. For your safety you were signed out on every device.
        </p>
        <Button asChild size="lg" className="mt-8 w-full">
          <Link to="/login">Sign in</Link>
        </Button>
      </AuthShell>
    );
  }

  if (!token) {
    return (
      <AuthShell
        title="This link is not valid"
        description="The reset link is incomplete. Open the link from your email again, or ask for a new one."
      >
        <Button asChild size="lg" className="w-full">
          <Link to="/forgot-password">Ask for a new link</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" description="Use at least 8 characters.">
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        <FormField label="New password" error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" autoFocus {...form.register('password')} />
        </FormField>
        <FormField label="Confirm new password" error={errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('confirm')} />
        </FormField>
        <FormError message={formError} />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Change password
        </Button>
      </form>
      {formError ? (
        <p className="mt-6 text-center text-[0.9375rem]">
          <Link
            to="/forgot-password"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Ask for a new link
          </Link>
        </p>
      ) : null}
    </AuthShell>
  );
}
