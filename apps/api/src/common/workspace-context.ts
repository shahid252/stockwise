import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Which shop the current request belongs to. It is set once per request, after the user is
 * authenticated, and read by the database layer: every query on a shop-owned table is limited to
 * this workspace automatically. If it is missing the query is refused, never run unscoped.
 */
const storage = new AsyncLocalStorage<{ workspaceId: string }>();

export const workspaceContext = {
  run<T>(workspaceId: string, fn: () => T): T {
    return storage.run({ workspaceId }, fn);
  },
  current(): string | undefined {
    return storage.getStore()?.workspaceId;
  },
  require(): string {
    const id = storage.getStore()?.workspaceId;
    if (!id) throw new Error('No workspace in context: this code must run for a signed-in user.');
    return id;
  },
};
