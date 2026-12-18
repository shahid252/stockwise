import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Page } from './pagination';

/**
 * Wraps every successful JSON response as `{ data }`, or `{ data, meta }` for a page. File
 * downloads and empty (204) responses pass through untouched.
 */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value === undefined || value instanceof StreamableFile) return value;
        if (value instanceof Page) return { data: value.items, meta: value.meta };
        return { data: value };
      }),
    );
  }
}
