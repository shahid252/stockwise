import { LogOutIcon, SettingsIcon, UserRoundIcon, UsersRoundIcon } from 'lucide-react';
import { Link } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/features/auth/auth-context';
import { initials } from '@/lib/format';
import { USER_ROLE } from '@/lib/status';

/** The amber avatar from the prototype, opening the account menu. */
export function UserMenu() {
  const { user, signOut, can } = useAuth();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${user.name}`}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-signal font-heading text-[0.8125rem] font-semibold text-signal-foreground transition-shadow outline-none hover:ring-4 hover:ring-signal/25 focus-visible:ring-4 focus-visible:ring-ring/30 aria-expanded:ring-4 aria-expanded:ring-signal/25"
      >
        {initials(user.name)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="px-2 py-2 font-normal">
          <span className="block truncate text-sm font-medium text-foreground">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          <span className="mt-1.5 inline-flex rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-medium text-secondary-foreground">
            {USER_ROLE[user.role].label}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/settings/account">
              <UserRoundIcon />
              Account settings
            </Link>
          </DropdownMenuItem>
          {can('settings.manage') && (
            <DropdownMenuItem asChild>
              <Link to="/settings">
                <SettingsIcon />
                Workspace settings
              </Link>
            </DropdownMenuItem>
          )}
          {can('team.manage') && (
            <DropdownMenuItem asChild>
              <Link to="/settings/team">
                <UsersRoundIcon />
                Team
              </Link>
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
