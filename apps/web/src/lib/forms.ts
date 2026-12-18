import { z } from 'zod';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { errorDetails, errorMessage } from '@/lib/api-client';

/**
 * Put the API's field-level messages next to their inputs. Returns the message to show at form
 * level: null when every problem was attached to a field, otherwise the general error text.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  /** The form's field names; messages for other fields fall back to the form-level message. */
  fields: readonly Path<T>[],
): string | null {
  const details = errorDetails(error).filter((detail) => detail.field);
  let attached = 0;
  for (const detail of details) {
    const field = fields.find((name) => name === detail.field);
    if (field) {
      setError(field, { type: 'server', message: detail.message }, { shouldFocus: attached === 0 });
      attached += 1;
    }
  }
  return attached > 0 && attached === details.length ? null : errorMessage(error);
}

/** An optional text field: trimmed, and null when left empty, as the API expects. */
export function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * A required number field for a `NumberInput`, whose value is `null` while empty. Chain rules
 * with `.pipe(z.number().min(...))`.
 */
export function requiredNumber(message: string) {
  return z
    .number()
    .nullable()
    .transform((value, ctx) => {
      if (value === null) {
        ctx.addIssue(message);
        return z.NEVER;
      }
      return value;
    });
}

/** Rules shared by every money field. */
export const MAX_MONEY = 9_999_999.99;
export const MAX_QUANTITY = 1_000_000;
