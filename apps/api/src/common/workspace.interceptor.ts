import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { workspaceContext } from './workspace-context';

/**
 * Runs the whole request (validation, controller, services) inside the signed-in user's
 * workspace, so the database layer can keep every query within that shop.
 */
@Injectable()
export class WorkspaceInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const workspaceId = context.switchToHttp().getRequest<Request>().user?.workspaceId;
    if (!workspaceId) return next.handle();
    return new Observable((subscriber) =>
      workspaceContext.run(workspaceId, () => next.handle().subscribe(subscriber)),
    );
  }
}
