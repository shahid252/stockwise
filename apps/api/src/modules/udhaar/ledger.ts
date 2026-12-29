import { Prisma, type LedgerEntryType } from '../../generated/prisma/client';
import type { Tx } from '../../database/prisma.service';
import { workspaceContext } from '../../common/workspace-context';

export const toCents = (value: Prisma.Decimal | number | null | undefined): number =>
  Math.round(Number(value ?? 0) * 100);
export const fromCents = (cents: number): Prisma.Decimal => new Prisma.Decimal(cents).div(100);

/**
 * Lock the customer row until the transaction ends, so two sales or payments for the same
 * customer line up one after the other and each sees the balance the previous one left.
 * Returns false when the customer does not exist.
 */
export async function lockCustomer(tx: Tx, customerId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM customers
    WHERE id = ${customerId}::uuid AND workspace_id = ${workspaceContext.require()}::uuid
    FOR UPDATE`;
  return rows.length > 0;
}

/** What the customer owes, in cents: the sum of every line of their account. */
export async function balanceCents(
  db: Pick<Tx, 'customerLedgerEntry'>,
  customerId: string,
): Promise<number> {
  const sum = await db.customerLedgerEntry.aggregate({
    where: { customerId },
    _sum: { amount: true },
  });
  return toCents(sum._sum.amount);
}

/** Add one line to the account (call with the customer locked). Returns the balance before and after. */
export async function appendEntry(
  tx: Tx,
  entry: {
    customerId: string;
    type: LedgerEntryType;
    amountCents: number;
    salesOrderId?: string;
    note?: string | null;
    idempotencyKey?: string;
    createdById?: string;
  },
): Promise<{ id: string; before: number; after: number }> {
  const before = await balanceCents(tx, entry.customerId);
  const after = before + entry.amountCents;
  const row = await tx.customerLedgerEntry.create({
    data: {
      workspaceId: workspaceContext.require(),
      customerId: entry.customerId,
      type: entry.type,
      amount: fromCents(entry.amountCents),
      balanceAfter: fromCents(after),
      salesOrderId: entry.salesOrderId,
      note: entry.note ?? null,
      idempotencyKey: entry.idempotencyKey,
      createdById: entry.createdById,
    },
    select: { id: true },
  });
  return { id: row.id, before, after };
}
