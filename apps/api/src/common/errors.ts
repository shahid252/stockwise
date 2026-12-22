import { HttpException, HttpStatus } from '@nestjs/common';

/** Machine-readable error codes returned in `error.code`. */
export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INVALID_STATE: 'INVALID_STATE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  PRICE_CHANGED: 'PRICE_CHANGED',
  RATE_LIMITED: 'RATE_LIMITED',
  REQUEST_FAILED: 'REQUEST_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/** One entry of `error.details`: a field-level message, or a per-product stock problem. */
export interface ErrorDetail {
  field?: string;
  message: string;
  productId?: string;
  available?: number;
  requested?: number;
  /** For PRICE_CHANGED: the price the screen showed, and the price now. */
  expectedPrice?: number;
  currentPrice?: number;
}

/**
 * An error with a message that is safe and useful to show to a person. Everything a service
 * refuses on purpose is thrown as one of these.
 */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCodeValue,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message, status);
  }

  static badRequest(message: string, details?: ErrorDetail[]): AppError {
    return new AppError(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_ERROR, message, details);
  }

  /** A validation failure tied to one request field. */
  static field(field: string, message: string): AppError {
    return AppError.badRequest(message, [{ field, message }]);
  }

  static unauthenticated(message = 'Sign in to continue.'): AppError {
    return new AppError(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED, message);
  }

  static forbidden(message = 'You do not have permission to do this.'): AppError {
    return new AppError(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, message);
  }

  static notFound(what: string): AppError {
    return new AppError(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, `${what} was not found.`);
  }

  static conflict(message: string, details?: ErrorDetail[]): AppError {
    return new AppError(HttpStatus.CONFLICT, ErrorCode.CONFLICT, message, details);
  }

  /** The record is not in a state that allows the requested action. */
  static invalidState(message: string): AppError {
    return new AppError(HttpStatus.CONFLICT, ErrorCode.INVALID_STATE, message);
  }

  /** A price changed between the moment it was shown and the moment of the sale. */
  static priceChanged(message: string, details: ErrorDetail[]): AppError {
    return new AppError(HttpStatus.CONFLICT, ErrorCode.PRICE_CHANGED, message, details);
  }

  static insufficientStock(message: string, details: ErrorDetail[]): AppError {
    return new AppError(HttpStatus.CONFLICT, ErrorCode.INSUFFICIENT_STOCK, message, details);
  }
}
