import { createContext, use } from 'react';

export interface FieldControlProps {
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/**
 * Wiring from `<FormField>` to its control. `FormField` also passes these props to its direct
 * child, but a control rendered inside a react-hook-form `<Controller>` is not that child, so
 * controls read them from here too. Props passed explicitly always win.
 */
export const FieldContext = createContext<FieldControlProps | null>(null);

type AnyFieldProps = { id?: string; 'aria-invalid'?: unknown; 'aria-describedby'?: string };

export function useFieldControl<P extends AnyFieldProps>(props: P): P {
  const field = use(FieldContext);
  if (!field) return props;
  return {
    ...props,
    id: props.id ?? field.id,
    'aria-invalid': (props['aria-invalid'] ?? field['aria-invalid']) as P['aria-invalid'],
    'aria-describedby': props['aria-describedby'] ?? field['aria-describedby'],
  };
}
