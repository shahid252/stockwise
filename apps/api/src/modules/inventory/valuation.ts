import type { Db } from '../../database/prisma.service';
import { workspaceContext } from '../../common/workspace-context';

/** Current inventory value at cost and units on hand, across every product. */
export async function currentStockTotals(db: Db): Promise<{ value: number; units: number }> {
  const [row] = await db.$queryRaw<{ value: string; units: string }[]>`
    SELECT COALESCE(SUM(quantity_on_hand * cost_price), 0)::numeric(16, 2)::text AS value,
           COALESCE(SUM(quantity_on_hand), 0)::bigint::text AS units
    FROM products
    WHERE workspace_id = ${workspaceContext.require()}::uuid`;
  return { value: Number(row?.value ?? 0), units: Number(row?.units ?? 0) };
}
