import type { Tx } from '../database/prisma.service';
import { workspaceContext } from './workspace-context';

/**
 * The next display number (SO-1001, PO-1001, ADJ-1001) for the current shop. Every shop counts
 * from 1001 on its own. The counter row is locked by the update, so two requests never get the same number.
 */
export async function nextNumber(
  tx: Tx,
  kind: 'salesOrder' | 'purchaseOrder' | 'adjustment',
): Promise<number> {
  const where = { id: workspaceContext.require() };
  const select = {
    nextSalesOrderNumber: true,
    nextPurchaseOrderNumber: true,
    nextAdjustmentNumber: true,
  } as const;
  if (kind === 'salesOrder') {
    const row = await tx.workspace.update({ where, data: { nextSalesOrderNumber: { increment: 1 } }, select });
    return row.nextSalesOrderNumber - 1;
  }
  if (kind === 'purchaseOrder') {
    const row = await tx.workspace.update({ where, data: { nextPurchaseOrderNumber: { increment: 1 } }, select });
    return row.nextPurchaseOrderNumber - 1;
  }
  const row = await tx.workspace.update({ where, data: { nextAdjustmentNumber: { increment: 1 } }, select });
  return row.nextAdjustmentNumber - 1;
}
