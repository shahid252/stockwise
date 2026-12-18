import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { AppError, type ErrorDetail } from './errors';

/** Flatten nested validation errors into `{ field: 'items.0.quantity', message }` entries. */
function flatten(errors: ValidationError[], parent = ''): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).slice(0, 1).map((message) => ({ field, message }));
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

/**
 * One validation pipe for the whole API: unknown properties are rejected, values are converted
 * to their declared types, and failures use the standard error envelope with per-field details.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errors) => {
      const details = flatten(errors);
      const message =
        details.length === 1 ? details[0]!.message : 'Some fields need attention. Check them and try again.';
      return AppError.badRequest(message, details);
    },
  });
}
