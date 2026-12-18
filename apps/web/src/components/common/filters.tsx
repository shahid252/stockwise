import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { SearchIcon, XIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

interface SearchInputProps {
  /** The committed search term (from the URL). */
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

/** Search box that commits what was typed after a short pause, so each keystroke is not a request. */
export function SearchInput({ value, onChange, placeholder, className }: SearchInputProps) {
  const [draft, setDraft] = useState(value);
  const debounced = useDebouncedValue(draft, 300);
  const committed = useRef(value);

  // Something else changed the term (back button, "Clear filters"): follow it.
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    const next = debounced.trim();
    if (next !== committed.current) {
      committed.current = next;
      onChange(next);
    }
  }, [debounced, onChange]);

  return (
    <div className={cn('relative min-w-0', className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft && (
        <button
          type="button"
          onClick={() => setDraft('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterChipsProps {
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/**
 * One-tap status filter. Scrolls sideways on narrow screens instead of wrapping, so it never
 * pushes the list down.
 */
export function FilterChips({ label, options, value, onChange, className }: FilterChipsProps) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('-mx-1 flex gap-2 overflow-x-auto px-1 py-1 no-scrollbar', className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-8 shrink-0 rounded-full px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30',
              active
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-secondary-foreground hover:bg-accent',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Radix Select cannot hold an empty value, so "no filter" travels as this sentinel. */
const ALL = '__all__';

interface FilterSelectProps {
  label: string;
  /** Text for the "no filter" choice, e.g. "All categories". */
  allLabel: string;
  options: FilterOption[];
  /** `''` means no filter. */
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function FilterSelect({
  label,
  allLabel,
  options,
  value,
  onChange,
  className,
}: FilterSelectProps) {
  return (
    <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? '' : next)}>
      <SelectTrigger aria-label={label} className={cn('w-full sm:w-44', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
