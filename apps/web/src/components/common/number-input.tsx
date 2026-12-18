import { useEffect, useState, type ComponentProps } from 'react';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';

interface NumberInputProps
  extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'prefix'> {
  /** null while the field is empty. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** Allow a decimal part (prices). Whole numbers only otherwise (quantities). */
  decimal?: boolean;
  /** Short text shown inside the field before the number, e.g. a currency symbol. */
  prefix?: string;
}

/**
 * A numeric text field that reports a number (or null when empty) instead of a string. It keeps
 * what the person typed while they type — "12." or "-" stay as they are — and only the parsed
 * value leaves the component.
 */
export function NumberInput({
  value,
  onChange,
  decimal = false,
  prefix,
  className,
  min,
  ...props
}: NumberInputProps) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const allowNegative = min === undefined || Number(min) < 0;

  // Follow outside changes (form reset, a stepper button) unless they match what is typed.
  useEffect(() => {
    setText((current) => {
      const parsed = current.trim() === '' ? null : Number(current);
      return parsed === value ? current : value === null ? '' : String(value);
    });
  }, [value]);

  const pattern = new RegExp(`^${allowNegative ? '-?' : ''}\\d*${decimal ? '(\\.\\d{0,2})?' : ''}$`);

  const input = (
    <Input
      {...props}
      type="text"
      inputMode={decimal ? 'decimal' : allowNegative ? 'text' : 'numeric'}
      autoComplete="off"
      value={text}
      onChange={(event) => {
        const next = event.target.value.replace(',', '.');
        if (!pattern.test(next)) return;
        setText(next);
        const parsed = Number(next);
        onChange(next.trim() === '' || next === '-' || Number.isNaN(parsed) ? null : parsed);
      }}
      className={cn('tabular-nums', prefix && 'pl-7', className)}
    />
  );

  if (!prefix) return input;
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
      >
        {prefix}
      </span>
      {input}
    </div>
  );
}
