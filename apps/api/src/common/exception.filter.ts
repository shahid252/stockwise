import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppError, ErrorCode, type ErrorCodeValue, type ErrorDetail } from './errors';

interface ErrorBody {
  code: ErrorCodeValue;
  message: string;
  details?: ErrorDetail[];
}

const STATUS_CODES: Record<number, ErrorCodeValue> = {
  400: ErrorCode.VALIDATION_ERROR,
  401: ErrorCode.UNAUTHENTICATED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.VALIDATION_ERROR,
  429: ErrorCode.RATE_LIMITED,
};

const INTERNAL: ErrorBody = {
  code: ErrorCode.INTERNAL_ERROR,
  message: 'Something went wrong on our side. Please try again.',
};

interface DatabaseError {
  code?: string;
  name?: string;
  message?: string;
  meta?: { target?: unknown };
}

function isDatabaseError(error: unknown): error is DatabaseError {
  return typeof error === 'object' && error !== null && typeof (error as DatabaseError).code === 'string';
}

/**
 * Turns every error into the standard envelope `{ error: { code, message, details?, requestId } }`.
 * Unknown errors are logged with their stack and returned as an opaque 500, so internals
 * (SQL, stack traces, file paths) never reach a client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorBody = INTERNAL;

    if (exception instanceof AppError) {
      status = exception.getStatus();
      body = { code: exception.code, message: exception.message, details: exception.details };
    } else if (exception instanceof ThrottlerException) {
      status = HttpStatus.TOO_MANY_REQUESTS;
      body = { code: ErrorCode.RATE_LIMITED, message: 'Too many requests. Wait a moment and try again.' };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      if (status < 500) {
        body = {
          code: STATUS_CODES[status] ?? ErrorCode.REQUEST_FAILED,
          message:
            status === 413
              ? 'The request is too large.'
              : status === 404
                ? 'This address does not exist.'
                : exception.message,
        };
      }
    } else if (isDatabaseError(exception)) {
      // Constraint violations that slipped past the service checks (usually a race).
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        body = { code: ErrorCode.CONFLICT, message: 'A record with these details already exists.' };
      } else if (exception.code === 'P2003') {
        status = HttpStatus.CONFLICT;
        body = { code: ErrorCode.CONFLICT, message: 'This record is still used elsewhere and cannot be changed this way.' };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = { code: ErrorCode.NOT_FOUND, message: 'The record was not found.' };
      }
    }

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.path} failed (id=${request.requestId})`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({ error: { ...body, requestId: request.requestId } });
  }
}
