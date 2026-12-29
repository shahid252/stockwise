import { Injectable } from '@nestjs/common';
import { AppError, type ErrorDetail } from '../../common/errors';
import { movingAverageCost } from '../../common/money';
import type { Tx } from '../../database/prisma.service';
import {
  type AdjustmentReason,
  Prisma,
  type StockMovementType,
} from '../../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { stockStatus } from './stock-rules';
import { workspaceContext } from '../../common/workspace-context';

export interface StockChange {
  productId: string;
  /** Signed: positive adds stock, negative removes it. Never zero. */
  quantity: number;
  type: StockMovementType;
  /** Purchase cost per unit. Required for PURCHASE_RECEIPT; ignored otherwise. */
  receiptUnitCost?: Prisma.Decimal | number;
  reason?: AdjustmentReason | null;
  salesOrderId?: string;
  purchaseOrderId?: string;
  adjustmentId?: string;
  userId: string | null;
}

/** Statuses whose lines claim stock that is still on hand. */
export const OPEN_ORDER_STATUSES = ['PENDING', 'PROCESSING'] as const;

/**
 * The only code that changes a product's stock.
 *
 * Every change runs inside the caller's transaction and, in one step: locks the product rows
 * (in id order, so concurrent changes cannot deadlock), refuses to take stock below zero,
 * updates the on-hand quantity (and the moving average cost on receipts), writes the ledger
 * entry with the resulting balance, and raises low-stock alerts when a product crosses its
 * reorder level. If anything fails, the whole transaction rolls back.
 */
@Injectable()
export class StockService {
  constructor(
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Lock product rows until the transaction ends. Later reads in `tx` see the latest values. */
  async lock(tx: Tx, productIds: string[]): Promise<void> {
    const ids = [...new Set(productIds)].sort();
    if (ids.length === 0) return;
    await tx.$queryRaw`
      SELECT id FROM products
      WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
        AND workspace_id = ${workspaceContext.require()}::uuid
      ORDER BY id
      FOR UPDATE`;
  }

  async apply(tx: Tx, changes: StockChange[]): Promise<void> {
    if (changes.length === 0) return;
    if (changes.some((change) => !Number.isInteger(change.quantity) || change.quantity === 0)) {
      throw new Error('StockService.apply: quantities must be non-zero integers');
    }

    const ids = changes.map((change) => change.productId);
    await this.lock(tx, ids);
    const settings = await this.settings.load(tx);
    const products = await tx.product.findMany({ where: { id: { in: ids } } });
    const byId = new Map(products.map((product) => [product.id, product]));

    // Check every change before writing anything, so the caller gets all shortages at once.
    const running = new Map(products.map((product) => [product.id, product.quantityOnHand]));
    const shortages: ErrorDetail[] = [];
    for (const change of changes) {
      const product = byId.get(change.productId);
      if (!product) throw AppError.notFound('A product in this request');
      const before = running.get(product.id)!;
      const after = before + change.quantity;
      if (after < 0) {
        shortages.push({
          productId: product.id,
          available: before,
          requested: -change.quantity,
          message: `Only ${before} of ${product.name} on hand; ${-change.quantity} needed.`,
        });
      }
      running.set(product.id, after);
    }
    if (shortages.length > 0) {
      throw AppError.insufficientStock(
        shortages.length === 1 ? shortages[0]!.message : 'Some products do not have enough stock.',
        shortages,
      );
    }

    for (const change of changes) {
      const product = byId.get(change.productId)!;
      const before = product.quantityOnHand;
      const after = before + change.quantity;

      const isReceipt = change.type === 'PURCHASE_RECEIPT' && change.quantity > 0;
      const receiptCost = new Prisma.Decimal(change.receiptUnitCost ?? product.costPrice);
      const costAfter = isReceipt
        ? movingAverageCost(before, product.costPrice, change.quantity, receiptCost)
        : product.costPrice;

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { quantityOnHand: after, ...(isReceipt ? { costPrice: costAfter } : {}) },
      });
      byId.set(product.id, updated);

      await tx.stockMovement.create({
        data: {
          workspaceId: product.workspaceId,
          productId: product.id,
          type: change.type,
          quantity: change.quantity,
          balanceAfter: after,
          unitCost: isReceipt ? receiptCost : product.costPrice,
          costAfter,
          reason: change.reason ?? null,
          salesOrderId: change.salesOrderId,
          purchaseOrderId: change.purchaseOrderId,
          adjustmentId: change.adjustmentId,
          createdById: change.userId,
        },
      });

      if (settings.lowStockAlertsEnabled && product.status === 'ACTIVE') {
        const was = stockStatus(before, product.reorderLevel, settings.defaultReorderThreshold);
        const now = stockStatus(after, product.reorderLevel, settings.defaultReorderThreshold);
        const level = product.reorderLevel ?? settings.defaultReorderThreshold;
        const link = `/inventory/${product.id}`;
        if (now === 'OUT_OF_STOCK' && was !== 'OUT_OF_STOCK') {
          await this.notifications.broadcast(tx, {
            type: 'OUT_OF_STOCK',
            title: `Out of stock: ${product.name}`,
            message: `${product.name} (${product.sku}) has run out. Reorder to restock it.`,
            link,
          });
        } else if (now === 'LOW_STOCK' && was === 'IN_STOCK') {
          await this.notifications.broadcast(tx, {
            type: 'LOW_STOCK',
            title: `Low stock: ${product.name}`,
            message: `${product.name} (${product.sku}) is down to ${after} on hand; its reorder level is ${level}.`,
            link,
          });
        }
      }
    }
  }
}
