import { type DayRange, dayStart, addDays, listDays, today } from '../../common/time';
import type { Db } from '../../database/prisma.service';
import { currentStockTotals } from '../inventory/valuation';
import { workspaceContext } from '../../common/workspace-context';

export interface DayTotals {
  date: string;
  value: number;
  units: number;
}

export interface StockHistory {
  /** Inventory value and units at the end of each day of the range (up to today). */
  days: DayTotals[];
  /** Totals at the end of the day before the range starts. */
  opening: { value: number; units: number };
  /** Totals at the end of the range (live figures when the range ends today). */
  closing: { value: number; units: number };
}

interface Position {
  balance: number;
  cost: number;
}

/**
 * Rebuild inventory value and units for every day of a range from the stock ledger.
 *
 * Each movement stores the balance and the average cost right after it, so a product's
 * position at any moment is its last movement before that moment. The opening position comes
 * from one indexed query; movements inside the range are then replayed in order.
 *
 * A manual edit of a product's cost does not write a ledger entry, so days before such an edit
 * are valued at the cost then on record. Today is always the live figure.
 */
export async function stockHistory(
  db: Db,
  range: DayRange,
  timeZone: string,
): Promise<StockHistory> {
  const opening = await db.$queryRaw<
    { product_id: string; balance_after: number; cost_after: string }[]
  >`
    SELECT DISTINCT ON (product_id) product_id, balance_after, cost_after::text AS cost_after
    FROM stock_movements
    WHERE created_at < ${range.start} AND workspace_id = ${workspaceContext.require()}::uuid
    ORDER BY product_id, created_at DESC, id DESC`;

  const positions = new Map<string, Position>();
  let value = 0;
  let units = 0;
  for (const row of opening) {
    const position = { balance: row.balance_after, cost: Number(row.cost_after) };
    positions.set(row.product_id, position);
    value += position.balance * position.cost;
    units += position.balance;
  }
  const openingTotals = { value: round(value), units };

  const lastDay = today(timeZone) < range.to ? today(timeZone) : range.to;
  const movements = await db.stockMovement.findMany({
    where: { createdAt: { gte: range.start, lt: range.end } },
    select: { productId: true, balanceAfter: true, costAfter: true, createdAt: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const days: DayTotals[] = [];
  let cursor = 0;
  for (const date of listDays(range.from, lastDay)) {
    const dayEnd = dayStart(addDays(date, 1), timeZone);
    while (cursor < movements.length && movements[cursor]!.createdAt < dayEnd) {
      const movement = movements[cursor]!;
      const previous = positions.get(movement.productId);
      if (previous) {
        value -= previous.balance * previous.cost;
        units -= previous.balance;
      }
      const next = { balance: movement.balanceAfter, cost: Number(movement.costAfter) };
      positions.set(movement.productId, next);
      value += next.balance * next.cost;
      units += next.balance;
      cursor += 1;
    }
    days.push({ date, value: round(value), units });
  }

  let closing =
    days.length > 0 ? { value: days.at(-1)!.value, units: days.at(-1)!.units } : openingTotals;
  if (range.to >= today(timeZone)) {
    closing = await currentStockTotals(db);
    if (days.length > 0) days[days.length - 1] = { date: days.at(-1)!.date, ...closing };
  }
  return { days, opening: openingTotals, closing };
}

const round = (value: number): number => Math.round(value * 100) / 100;
