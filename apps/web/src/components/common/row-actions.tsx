import type { ComponentType } from 'react';
import { EllipsisVerticalIcon, type LucideProps } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface RowAction {
  label: string;
  icon: ComponentType<LucideProps>;
  onSelect: () => void;
  /** Destructive actions are separated from the rest and shown in red. */
  destructive?: boolean;
  disabled?: boolean;
  /** Leave the action out, e.g. when the role does not allow it. */
  hidden?: boolean;
}

/** The "more" menu at the end of a table row. Renders nothing when no action applies. */
export function RowActions({ label, actions }: { label: string; actions: RowAction[] }) {
  const visible = actions.filter((action) => !action.hidden);
  if (visible.length === 0) return null;
  const regular = visible.filter((action) => !action.destructive);
  const destructive = visible.filter((action) => action.destructive);

  const item = (action: RowAction) => (
    <DropdownMenuItem
      key={action.label}
      disabled={action.disabled}
      variant={action.destructive ? 'destructive' : 'default'}
      onSelect={action.onSelect}
    >
      <action.icon aria-hidden="true" />
      {action.label}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} className="text-muted-foreground">
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {regular.map(item)}
        {regular.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
        {destructive.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
