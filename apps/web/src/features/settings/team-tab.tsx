import { useEffect, useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  KeyRoundIcon,
  PencilIcon,
  UserCheckIcon,
  UserPlusIcon,
  UserRoundIcon,
  UserXIcon,
  UsersRoundIcon,
} from 'lucide-react';
import { Controller, useForm, type UseFormSetError } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { FilterSelect, SearchInput } from '@/components/common/filters';
import { FormError, FormField } from '@/components/common/form-field';
import { FormSheet } from '@/components/common/form-sheet';
import { ListCard } from '@/components/common/list-card';
import { Pagination } from '@/components/common/pagination';
import { RowActions } from '@/components/common/row-actions';
import { EmptyState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAuth } from '@/features/auth/auth-context';
import {
  newPasswordSchema,
  PASSWORD_HINT,
  PasswordInput,
} from '@/components/common/password-input';
import {
  useCreateUser,
  useResetUserPassword,
  useUpdateUser,
  useUsers,
} from '@/features/settings/team-api';
import { useListParams } from '@/hooks/use-list-params';
import { ApiError, errorMessage } from '@/lib/api-client';
import { applyServerErrors } from '@/lib/forms';
import { formatDate, formatTimeAgo, initials } from '@/lib/format';
import { USER_ROLE, USER_STATUS } from '@/lib/status';
import type { User, UserRole, UserStatus } from '@/types/api';

const ROLES: UserRole[] = ['ADMIN', 'MANAGER', 'STAFF'];
const STATUSES: UserStatus[] = ['ACTIVE', 'DISABLED'];

const ROLE_FILTERS = ROLES.map((role) => ({ value: role, label: USER_ROLE[role].label }));
const STATUS_FILTERS = STATUSES.map((status) => ({ value: status, label: USER_STATUS[status].label }));

// ── Add / edit member ────────────────────────────────────────────────────────

const memberFields = {
  name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep the name under 80 characters'),
  email: z
    .string()
    .trim()
    .min(1, 'Enter an email address')
    .max(254, 'That email address is too long')
    .pipe(z.email('Enter a valid email address')),
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']),
};

/** A new member needs an initial password; editing never touches the password. */
const createSchema = z.object({ ...memberFields, password: newPasswordSchema });
const editSchema = z.object({ ...memberFields, password: z.string() });

type MemberValues = z.infer<typeof createSchema>;

const MEMBER_FIELDS = ['name', 'email', 'role', 'password'] as const;

function toMemberValues(member: User | null | undefined): MemberValues {
  return {
    name: member?.name ?? '',
    email: member?.email ?? '',
    role: member?.role ?? 'STAFF',
    password: '',
  };
}

/**
 * Attach the API's messages to the form. A duplicate email comes back as a 409; when the API
 * does not name the field, the message is still shown next to the email input.
 */
function memberFormError(error: unknown, setError: UseFormSetError<MemberValues>): string | null {
  const message = applyServerErrors(error, setError, MEMBER_FIELDS);
  if (message && error instanceof ApiError && error.status === 409 && /e-?mail/i.test(message)) {
    setError('email', { type: 'server', message }, { shouldFocus: true });
    return null;
  }
  return message;
}

function MemberForm({
  open,
  onOpenChange,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The member to edit. Leave out to add a new one. */
  member: User | null;
}) {
  const { user: currentUser, setUser } = useAuth();
  const editing = member !== null;
  const isSelf = editing && member.id === currentUser?.id;
  const create = useCreateUser();
  const update = useUpdateUser();
  const roleLabelId = useId();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<MemberValues>({
    resolver: zodResolver(editing ? editSchema : createSchema),
    defaultValues: toMemberValues(member),
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset(toMemberValues(member));
    setFormError(null);
  }, [open, member, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (editing) {
        const updated = await update.mutateAsync({
          id: member.id,
          name: values.name,
          email: values.email,
          // Nobody changes their own role: it could lock the workspace out of admin access.
          ...(isSelf ? {} : { role: values.role }),
        });
        if (isSelf) setUser(updated);
        toast.success(`${updated.name} saved`);
      } else {
        const created = await create.mutateAsync(values);
        toast.success(`${created.name} added to the team`);
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(memberFormError(error, form.setError));
    }
  });

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit member' : 'Add member'}
      description={
        editing
          ? 'Change their name, sign-in email or role.'
          : 'Create an account and share the sign-in details with them.'
      }
      onSubmit={(event) => void onSubmit(event)}
      submitLabel={editing ? 'Save changes' : 'Add member'}
      submitting={isSubmitting}
      error={formError}
    >
      <FormField label="Name" error={errors.name?.message}>
        <Input autoFocus={!editing} autoComplete="off" placeholder="e.g. Jordan Davis" {...form.register('name')} />
      </FormField>

      <FormField label="Email" error={errors.email?.message} hint="They sign in with this address.">
        <Input
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="name@company.com"
          {...form.register('email')}
        />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <span id={roleLabelId} className="text-sm leading-none font-medium">
          Role
        </span>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <RadioGroup
              aria-labelledby={roleLabelId}
              value={field.value}
              onValueChange={field.onChange}
              disabled={isSelf}
            >
              {ROLES.map((role) => (
                <label
                  key={role}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
                >
                  <RadioGroupItem value={role} className="mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {USER_ROLE[role].label}
                    </span>
                    <span className="mt-0.5 block text-[0.8125rem] text-pretty text-muted-foreground">
                      {USER_ROLE[role].description}
                    </span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
        {isSelf && (
          <p className="text-[0.8125rem] text-muted-foreground">
            You cannot change your own role. Another admin can do it for you.
          </p>
        )}
      </div>

      {!editing && (
        <FormField
          label="Initial password"
          error={errors.password?.message}
          hint={`${PASSWORD_HINT} Ask them to change it after they first sign in.`}
        >
          <PasswordInput autoComplete="new-password" {...form.register('password')} />
        </FormField>
      )}
    </FormSheet>
  );
}

// ── Reset password ───────────────────────────────────────────────────────────

const resetSchema = z
  .object({
    password: newPasswordSchema,
    confirm: z.string().min(1, 'Enter the password again'),
  })
  .refine((values) => values.confirm === '' || values.confirm === values.password, {
    path: ['confirm'],
    message: 'The passwords do not match',
  });

type ResetValues = z.infer<typeof resetSchema>;

function ResetPasswordDialog({
  member,
  onOpenChange,
}: {
  /** The member whose password is being reset; null keeps the dialog closed. */
  member: User | null;
  onOpenChange: (open: boolean) => void;
}) {
  const reset = useResetUserPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirm: '' },
  });
  const { errors } = form.formState;
  const open = member !== null;

  useEffect(() => {
    if (!open) return;
    form.reset({ password: '', confirm: '' });
    setFormError(null);
  }, [open, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!member) return;
    setFormError(null);
    try {
      await reset.mutateAsync({ id: member.id, password: values.password });
      toast.success(`Password reset for ${member.name}. They have been signed out everywhere.`);
      onOpenChange(false);
    } catch (error) {
      setFormError(applyServerErrors(error, form.setError, ['password']));
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !reset.isPending && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Reset password</DialogTitle>
            <DialogDescription>
              Set a new password for {member?.name ?? 'this member'}. They are signed out on every
              device and sign in again with the new password, so share it with them securely.
            </DialogDescription>
          </DialogHeader>
          <FormField label="New password" error={errors.password?.message} hint={PASSWORD_HINT}>
            <PasswordInput autoFocus autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label="Confirm new password" error={errors.confirm?.message}>
            <PasswordInput autoComplete="new-password" {...form.register('confirm')} />
          </FormField>
          <FormError message={formError} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={reset.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={reset.isPending}>
              Reset password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

function MemberAvatar({ name }: { name: string }) {
  return (
    <Avatar aria-hidden="true">
      <AvatarFallback className="bg-muted text-xs font-semibold text-forest">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export default function TeamTab() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const list = useListParams({ sort: 'name', order: 'asc', filters: { role: '', status: '' } });
  const users = useUsers(list.query);
  const setStatus = useUpdateUser();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [toggling, setToggling] = useState<User | null>(null);

  const openForm = (member: User | null) => {
    setEditing(member);
    setFormOpen(true);
  };

  const deactivating = toggling?.status === 'ACTIVE';

  const confirmToggle = () => {
    if (!toggling) return;
    setStatus.mutate(
      { id: toggling.id, status: deactivating ? 'DISABLED' : 'ACTIVE' },
      {
        onSuccess: () => {
          toast.success(deactivating ? `${toggling.name} deactivated` : `${toggling.name} reactivated`);
          setToggling(null);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const isSelf = (member: User) => member.id === currentUser?.id;

  const identity = (member: User) => (
    <div className="flex min-w-0 items-center gap-3">
      <MemberAvatar name={member.name} />
      <div className="min-w-0">
        <p className="flex items-center gap-2">
          <span className="truncate font-medium text-foreground">{member.name}</span>
          {isSelf(member) && (
            <Badge variant="secondary" className="shrink-0">
              You
            </Badge>
          )}
        </p>
        <p className="truncate text-[0.8125rem] text-muted-foreground">{member.email}</p>
      </div>
    </div>
  );

  const lastSignIn = (member: User) => (member.lastLoginAt ? formatTimeAgo(member.lastLoginAt) : 'Never');

  // Role, access and password changes to your own account go through the Account tab.
  const actions = (member: User) => (
    <RowActions
      label={`Actions for ${member.name}`}
      actions={[
        { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(member) },
        {
          label: 'Account settings',
          icon: UserRoundIcon,
          onSelect: () => void navigate('/settings/account'),
          hidden: !isSelf(member),
        },
        {
          label: 'Reset password',
          icon: KeyRoundIcon,
          onSelect: () => setResetting(member),
          hidden: isSelf(member),
        },
        {
          label: 'Reactivate',
          icon: UserCheckIcon,
          onSelect: () => setToggling(member),
          hidden: isSelf(member) || member.status === 'ACTIVE',
        },
        {
          label: 'Deactivate',
          icon: UserXIcon,
          onSelect: () => setToggling(member),
          destructive: true,
          hidden: isSelf(member) || member.status !== 'ACTIVE',
        },
      ]}
    />
  );

  const columns: Column<User>[] = [
    { id: 'member', header: 'Member', sortKey: 'name', cell: identity },
    { id: 'role', header: 'Role', sortKey: 'role', cell: (member) => USER_ROLE[member.role].label },
    {
      id: 'status',
      header: 'Status',
      cell: (member) => <StatusBadge meta={USER_STATUS[member.status]} />,
    },
    {
      id: 'lastSignIn',
      header: 'Last sign-in',
      sortKey: 'lastLoginAt',
      hideBelow: 'lg',
      cell: (member) => <span className="text-muted-foreground">{lastSignIn(member)}</span>,
    },
    {
      id: 'added',
      header: 'Added',
      sortKey: 'createdAt',
      hideBelow: 'xl',
      cell: (member) => formatDate(member.createdAt),
    },
    { id: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: actions },
  ];

  const addButton = (
    <Button onClick={() => openForm(null)}>
      <UserPlusIcon />
      Add member
    </Button>
  );

  return (
    <>
      <ListCard
        title="Team members"
        description="Who can sign in to this workspace and what they can do."
        action={addButton}
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-2 md:flex-row md:items-center">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by name or email"
              className="md:max-w-xs md:flex-1"
            />
            <div className="grid grid-cols-2 gap-2 md:ml-auto md:flex">
              <FilterSelect
                label="Role"
                allLabel="All roles"
                options={ROLE_FILTERS}
                value={list.filters.role}
                onChange={(value) => list.setFilter('role', value)}
              />
              <FilterSelect
                label="Status"
                allLabel="All statuses"
                options={STATUS_FILTERS}
                value={list.filters.status}
                onChange={(value) => list.setFilter('status', value)}
              />
            </div>
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={users.data?.data}
          rowKey={(member) => member.id}
          isLoading={users.isLoading}
          isFetching={users.isFetching}
          error={users.error}
          onRetry={() => void users.refetch()}
          sort={{ key: list.sort, order: list.order }}
          onSort={list.toggleSort}
          skeletonRows={4}
          empty={
            list.isFiltered ? (
              <EmptyState
                icon={UsersRoundIcon}
                title="No team members match"
                description="Try a different search, or clear the filters to see the whole team."
                action={
                  <Button variant="outline" onClick={list.clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={UsersRoundIcon}
                title="No team members yet"
                description="Add the people who manage stock, orders and purchasing with you."
                action={addButton}
              />
            )
          }
          mobileCard={(member) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                {identity(member)}
                <div className="-mt-1 -mr-2 shrink-0">{actions(member)}</div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm text-muted-foreground">
                  {USER_ROLE[member.role].label} · Last sign-in {lastSignIn(member).toLowerCase()}
                </p>
                <StatusBadge meta={USER_STATUS[member.status]} className="shrink-0" />
              </div>
            </div>
          )}
        />
        <Pagination
          meta={users.data?.meta}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          noun="members"
        />
      </ListCard>

      <MemberForm open={formOpen} onOpenChange={setFormOpen} member={editing} />
      <ResetPasswordDialog member={resetting} onOpenChange={(open) => !open && setResetting(null)} />
      <ConfirmDialog
        open={toggling !== null}
        onOpenChange={(open) => !open && setToggling(null)}
        title={deactivating ? 'Deactivate this member?' : 'Reactivate this member?'}
        description={
          deactivating
            ? `${toggling?.name ?? 'This member'} will be signed out and can no longer sign in. Their orders, adjustments and history are kept, and you can reactivate them at any time.`
            : `${toggling?.name ?? 'This member'} will be able to sign in again with their existing password and role.`
        }
        confirmLabel={deactivating ? 'Deactivate member' : 'Reactivate member'}
        destructive={deactivating}
        loading={setStatus.isPending}
        onConfirm={confirmToggle}
      />
    </>
  );
}
