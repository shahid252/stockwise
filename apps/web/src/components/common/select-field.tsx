import { cn } from 'cn';
import { useFieldControl } from '@/components/common/field-context';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface SelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; description?: string }[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  // Supplied by <FormField>.
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** A form select that takes its label wiring from `<FormField>` like any other control. */
export function SelectField(rawProps: SelectFieldProps) {
  const {
  value,
  onChange,
  options,
  placeholder = 'Select…',
  disabled,
  className,
  id,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
} = useFieldControl(rawProps);
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn('w-full', className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
