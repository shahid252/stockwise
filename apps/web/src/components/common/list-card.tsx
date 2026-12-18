import type { ReactNode } from 'react';
import { cn } from 'cn';
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface ListCardProps {
  title: string;
  description?: string;
  /** The primary action for the list, e.g. "Add product". */
  action?: ReactNode;
  /** Search and filters, shown between the header and the table. */
  toolbar?: ReactNode;
  /** The table and its pagination. */
  children: ReactNode;
  className?: string;
}

/** The main surface of a module page: a titled card that holds one table. */
export function ListCard({ title, description, action, toolbar, children, className }: ListCardProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      {toolbar && (
        <div className="flex flex-col gap-3 px-(--card-spacing) pb-4 md:flex-row md:items-center">
          {toolbar}
        </div>
      )}
      {children}
    </Card>
  );
}

/** Label / value pairs on detail pages. */
export function DetailList({
  items,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="eyebrow text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 text-sm break-words text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
