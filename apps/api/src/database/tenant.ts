import { workspaceContext } from '../common/workspace-context';

/** Prisma models whose rows belong to one shop. Every one of them has a `workspaceId`. */
export const TENANT_MODELS: ReadonlySet<string> = new Set([
  'User',
  'StoreSettings',
  'Category',
  'Supplier',
  'Product',
  'Customer',
  'CustomerLedgerEntry',
  'SalesOrder',
  'SalesOrderItem',
  'PurchaseOrder',
  'PurchaseOrderItem',
  'StockAdjustment',
  'StockMovement',
]);

const UNIQUE_WHERE = new Set(['findUnique', 'findUniqueOrThrow', 'update', 'delete']);
const MANY_WHERE = new Set([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'updateMany',
  'updateManyAndReturn',
  'deleteMany',
]);

interface QueryArgs {
  where?: Record<string, unknown>;
  data?: unknown;
  create?: Record<string, unknown>;
  update?: unknown;
}

/**
 * The rule that keeps shops apart. Reads, updates and deletes are limited to the caller's
 * workspace; creates are stamped with it. Without a workspace in context the call is refused.
 * (Nested writes, like `items: { create: [...] }`, are not seen here and must set `workspaceId` themselves.)
 */
export function scopeToWorkspace(model: string, operation: string, args: QueryArgs): QueryArgs {
  if (!TENANT_MODELS.has(model)) return args;
  const workspaceId = workspaceContext.current();
  if (!workspaceId) {
    throw new Error(`Refused ${model}.${operation}: no workspace in context.`);
  }
  const next: QueryArgs = { ...args };
  if (UNIQUE_WHERE.has(operation)) {
    next.where = { ...args.where, workspaceId };
  } else if (MANY_WHERE.has(operation)) {
    next.where = { AND: [args.where ?? {}, { workspaceId }] };
  } else if (operation === 'create') {
    next.data = { ...(args.data as object), workspaceId };
  } else if (operation === 'createMany' || operation === 'createManyAndReturn') {
    const data = args.data;
    next.data = Array.isArray(data)
      ? data.map((row: object) => ({ ...row, workspaceId }))
      : { ...(data as object), workspaceId };
  } else if (operation === 'upsert') {
    next.where = { ...args.where, workspaceId };
    next.create = { ...args.create, workspaceId };
  } else {
    throw new Error(`Refused ${model}.${operation}: not allowed on shop data.`);
  }
  return next;
}
