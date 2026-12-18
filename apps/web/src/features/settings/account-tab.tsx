import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormError, FormField } from '@/components/common/form-field';
import { DetailList } from '@/components/common/list-card';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useChangePassword, useUpdateProfile } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import {
  newPasswordSchema,
  PASSWORD_HINT,
  PasswordInput,
} from '@/components/common/password-input';
import { ApiError, errorDetails } from '@/lib/api-client';
import { applyServerErrors } from '@/lib/forms';
import { formatDate } from '@/lib/format';
import { USER_ROLE } from '@/lib/status';
import type { User } from '@/types/api';

// ── Profile ──────────────────────────────────────────────────────────────────

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80, 'Keep the name under 80 characters'),
});

type ProfileValues = z.infer<typeof profileSchema>;

function ProfileCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const update = useUpdateProfile();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name },
  });
  const { errors, isDirty, isSubmitting } = form.formState;

  // The name can change elsewhere (an admin edits it, the session refreshes): follow it, but
  // keep what is being typed.
  useEffect(() => {
    form.reset({ name: user.name }, { keepDirtyValues: true });
  }, [user.name, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const updated = await update.mutateAsync({ name: values.name });
      setUser(updated);
      form.reset({ name: updated.name });
      toast.success('Profile saved');
    } catch (error) {
      const message = applyServerErrors(error, form.setError, ['name']);
      setFormError(message);
      toast.error(message ?? 'Check the highlighted field and try again.');
    }
  });

  return (
    <Card>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>How you appear to your team on orders, adjustments and history.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <FormField label="Name" error={errors.name?.message} className="sm:max-w-sm">
            <Input autoComplete="name" {...form.register('name')} />
          </FormField>

          <div className="border-t pt-5">
            <DetailList
              items={[
                { label: 'Email', value: user.email },
                { label: 'Role', value: USER_ROLE[user.role].label },
                { label: 'Member since', value: formatDate(user.createdAt) },
              ]}
              className="sm:grid-cols-3"
            />
            <p className="mt-4 text-[0.8125rem] text-muted-foreground">
              Your email and role are managed by a workspace admin.
            </p>
          </div>

          <FormError message={formError} />
        </CardContent>
        <CardFooter className="justify-end bg-muted/40">
          <Button type="submit" disabled={!isDirty} loading={isSubmitting}>
            Save changes
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ── Change password ──────────────────────────────────────────────────────────

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Enter the new password again'),
  })
  .superRefine((values, ctx) => {
    if (values.newPassword !== '' && values.newPassword === values.currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'Choose a password that differs from your current one',
      });
    }
    if (values.confirmPassword !== '' && values.confirmPassword !== values.newPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'The passwords do not match',
      });
    }
  });

type PasswordValues = z.infer<typeof passwordSchema>;

const EMPTY_PASSWORDS: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** True when the API refused the request because the current password was wrong. */
function isWrongCurrentPassword(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 401 || error.status === 403) return true;
  // A 400 without field details is not a validation problem with the new password.
  return error.status === 400 && errorDetails(error).every((detail) => !detail.field);
}

function ChangePasswordCard() {
  const change = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: EMPTY_PASSWORDS,
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await change.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      form.reset(EMPTY_PASSWORDS);
      toast.success('Password changed. Other devices have been signed out.');
    } catch (error) {
      if (isWrongCurrentPassword(error)) {
        form.setError(
          'currentPassword',
          { type: 'server', message: 'That is not your current password. Check it and try again.' },
          { shouldFocus: true },
        );
        return;
      }
      setFormError(applyServerErrors(error, form.setError, ['currentPassword', 'newPassword']));
    }
  });

  return (
    <Card>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>
            Changing your password signs you out on your other devices. This one stays signed in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <FormField
            label="Current password"
            error={errors.currentPassword?.message}
            className="sm:max-w-sm"
          >
            <PasswordInput autoComplete="current-password" {...form.register('currentPassword')} />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="New password" error={errors.newPassword?.message} hint={PASSWORD_HINT}>
              <PasswordInput autoComplete="new-password" {...form.register('newPassword')} />
            </FormField>
            <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
              <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
            </FormField>
          </div>
          <FormError message={formError} />
        </CardContent>
        <CardFooter className="justify-end bg-muted/40">
          <Button type="submit" loading={isSubmitting}>
            Change password
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

/** The signed-in member's own profile and password. Available to every role. */
export default function AccountTab() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="max-w-3xl space-y-6">
      <ProfileCard user={user} />
      <ChangePasswordCard />
    </div>
  );
}
