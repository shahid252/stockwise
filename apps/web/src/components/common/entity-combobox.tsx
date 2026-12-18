import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useFieldControl } from '@/components/common/field-context';
import { ChevronsUpDownIcon, Loader2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

interface EntityComboboxProps<T> {
  /** The selected record itself, so its label is known without another request. */
  value: T | null;
  onChange: (value: T | null) => void;
  /** Loads matches for what was typed (an empty term returns the first page). */
  search: (term: string) => Promise<T[]>;
  /** Cache key for the results, e.g. `['products', 'picker']`. */
  queryKey: readonly unknown[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  renderItem?: (item: T) => ReactNode;
  isItemDisabled?: (item: T) => boolean;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  disabled?: boolean;
  className?: string;
  // Supplied by <FormField>.
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** A searchable picker for records that are too many for a plain select (products, customers…). */
export function EntityCombobox<T>(rawProps: EntityComboboxProps<T>) {
  const {
  value,
  onChange,
  search,
  queryKey,
  getId,
  getLabel,
  renderItem,
  isItemDisabled,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled,
  className,
  id,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
} = useFieldControl(rawProps);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const debouncedTerm = useDebouncedValue(term, 250);

  const results = useQuery({
    queryKey: [...queryKey, debouncedTerm],
    queryFn: () => search(debouncedTerm),
    enabled: open,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });

  const selectedId = value ? getId(value) : null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTerm('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          className={cn(
            'w-full justify-between border-input px-3 font-normal',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">{value ? getLabel(value) : placeholder}</span>
          <ChevronsUpDownIcon className="text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 gap-0 p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput value={term} onValueChange={setTerm} placeholder={searchPlaceholder} />
          <CommandList>
            {results.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                Searching…
              </div>
            ) : results.isError ? (
              <p className="px-3 py-6 text-center text-sm text-danger">
                Results could not be loaded. Try again.
              </p>
            ) : (
              <>
                <CommandEmpty>{emptyText}</CommandEmpty>
                <CommandGroup>
                  {results.data?.map((item) => {
                    const itemId = getId(item);
                    return (
                      <CommandItem
                        key={itemId}
                        value={itemId}
                        data-checked={itemId === selectedId}
                        disabled={isItemDisabled?.(item)}
                        onSelect={() => {
                          onChange(itemId === selectedId ? null : item);
                          setOpen(false);
                          setTerm('');
                        }}
                      >
                        {renderItem ? renderItem(item) : <span className="truncate">{getLabel(item)}</span>}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
