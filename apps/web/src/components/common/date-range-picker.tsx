import { useState } from 'react';
import { cn } from 'cn';
import { format, parseISO } from 'date-fns';
import { CalendarDaysIcon, CheckIcon } from 'lucide-react';
import type { DateRange as PickerRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DATE_RANGE_PRESETS, useDateRange } from '@/hooks/use-date-range';

const DAY = 'yyyy-MM-dd';

/** The reporting period: quick presets plus a calendar for a custom range. */
export function DateRangePicker({ className }: { className?: string }) {
  const { range, preset, label, setPreset, setCustomRange } = useDateRange();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PickerRange | undefined>();

  const selected: PickerRange = draft ?? { from: parseISO(range.from), to: parseISO(range.to) };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setDraft(undefined);
  };

  const handleSelect = (next: PickerRange | undefined) => {
    setDraft(next);
    // Commit once both ends are chosen; a single click only marks the start.
    if (next?.from && next.to) {
      setCustomRange({ from: format(next.from, DAY), to: format(next.to, DAY) });
      setDraft(undefined);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn('justify-start gap-2 font-medium tabular-nums', className)}
          aria-label={`Reporting period: ${label}`}
        >
          <CalendarDaysIcon className="text-muted-foreground" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)] gap-0 p-0 sm:flex-row">
        <div className="flex flex-row gap-1 overflow-x-auto border-b p-2 no-scrollbar sm:w-40 sm:flex-col sm:border-r sm:border-b-0">
          {DATE_RANGE_PRESETS.map((item) => {
            const active = preset === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setPreset(item.key);
                  handleOpenChange(false);
                }}
                className={cn(
                  'flex h-8 shrink-0 items-center justify-between gap-2 rounded-md px-2.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/30',
                  active && 'bg-accent font-medium text-accent-foreground',
                )}
              >
                {item.label}
                {active && <CheckIcon className="size-3.5 text-primary max-sm:hidden" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <Calendar
          mode="range"
          selected={selected}
          onSelect={handleSelect}
          defaultMonth={selected.from}
          disabled={{ after: new Date() }}
          numberOfMonths={1}
          className="[--cell-size:--spacing(9)]"
        />
      </PopoverContent>
    </Popover>
  );
}
