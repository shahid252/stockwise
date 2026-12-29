import { Injectable } from '@nestjs/common';
import { AppError, type ErrorDetail } from '../../common/errors';
import { allocateDiscountCents, lineTotal, num } from '../../common/money';
import type { AuthUser } from '../../common/request-context';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { refreshCustomerTotals } from '../customers/customers';
import { StockService } from '../inventory/stock.service';
import type { OrderView } from '../orders/orders.dto';
import { OrdersService } from '../orders/orders.service';
import { committedQuantities } from '../products/products.service';
import { appendEntry, lockCustomer, toCents } from '../udhaar/ledger';
import type { CreateSaleDto, SaleProductQueryDto, SaleProductView } from './sales.dto';
import { workspaceContext } from '../../common/workspace-context';
import { nextNumber } from '../../common/numbers';

const cents = (value: Prisma.Decimal | number): number => Math.round(Number(value) * 100);

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly orders: OrdersService,
  ) {}

  /** Search for the counter: by name or SKU, active products only, exact SKU first. */
  async searchProducts(query: SaleProductQueryDto): Promise<SaleProductView[]> {
    const term = query.q.trim();
    const rows = await this.prisma.client.product.findMany({
      where: {
        status: 'ACTIVE',
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { sku: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ name: 'asc' }],
      take: term ? 60 : query.limit,
    });
    const committed = await committedQuantities(
      this.prisma.client,
      rows.map((row) => row.id),
    );
    const upper = term.toUpperCase();
    return rows
      .sort((a, b) => Number(b.sku === upper) - Number(a.sku === upper))
      .slice(0, query.limit)
      .map((row) => ({
        id: row.id,
        sku: row.sku,
        name: row.name,
        unitPrice: num(row.unitPrice),
        quantityOnHand: row.quantityOnHand,
        available: Math.max(0, row.quantityOnHand - (committed.get(row.id) ?? 0)),
      }));
  }

  /**
   * One counter sale, all or nothing: the order (already fulfilled), its lines, the stock
   * deduction, the ledger entries and the customer's totals are written in one transaction.
   * Sending the same idempotency key again returns the sale that was already made.
   */
  async create(dto: CreateSaleDto, user: AuthUser): Promise<OrderView> {
    const existing = await this.prisma.client.salesOrder.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      select: { id: true },
    });
    if (existing) return this.orders.get(existing.id);

    if (dto.paymentType === 'UDHAAR' && !dto.customerId) {
      throw AppError.field('customerId', 'Choose the customer who is taking this as an installment.');
    }
    if (dto.paymentType === 'CASH' && dto.customerId) {
      throw AppError.field('customerId', 'A cash sale is a walk-in sale. Leave the customer out.');
    }
    const ids = dto.items.map((item) => item.productId);
    if (new Set(ids).size !== ids.length) {
      throw AppError.field(
        'items',
        'Each product can appear only once. Combine the quantities into one line.',
      );
    }

    try {
      const id = await this.prisma.transaction(async (tx) => {
        if (dto.customerId && !(await lockCustomer(tx, dto.customerId))) {
          throw AppError.field('customerId', 'Choose an existing customer.');
        }

        await this.stock.lock(tx, ids);
        const products = await tx.product.findMany({ where: { id: { in: ids } } });
        const byId = new Map(products.map((product) => [product.id, product]));
        const committed = await committedQuantities(tx, ids);

        const stockProblems: ErrorDetail[] = [];
        const priceProblems: ErrorDetail[] = [];
        const otherProblems: ErrorDetail[] = [];
        dto.items.forEach((item, index) => {
          const product = byId.get(item.productId);
          if (!product) {
            otherProblems.push({
              field: `items.${index}.productId`,
              productId: item.productId,
              message: 'This product no longer exists.',
            });
            return;
          }
          if (product.status !== 'ACTIVE') {
            otherProblems.push({
              field: `items.${index}.productId`,
              productId: product.id,
              message: `${product.name} is archived and cannot be sold.`,
            });
            return;
          }
          if (cents(product.unitPrice) !== cents(item.expectedUnitPrice)) {
            priceProblems.push({
              field: `items.${index}.expectedUnitPrice`,
              productId: product.id,
              expectedPrice: item.expectedUnitPrice,
              currentPrice: num(product.unitPrice),
              message: `The price of ${product.name} changed to ${num(product.unitPrice)}. Check the bill and confirm again.`,
            });
          }
          const available = Math.max(0, product.quantityOnHand - (committed.get(product.id) ?? 0));
          if (item.quantity > available) {
            stockProblems.push({
              field: `items.${index}.quantity`,
              productId: product.id,
              available,
              requested: item.quantity,
              message: `Only ${available} of ${product.name} available.`,
            });
          }
        });
        if (otherProblems.length > 0)
          throw AppError.badRequest(otherProblems[0]!.message, otherProblems);
        if (priceProblems.length > 0) {
          throw AppError.priceChanged(
            priceProblems.length === 1
              ? priceProblems[0]!.message
              : 'Some prices changed. Check the bill and confirm again.',
            priceProblems,
          );
        }
        if (stockProblems.length > 0) {
          throw AppError.insufficientStock(
            stockProblems.length === 1
              ? stockProblems[0]!.message
              : 'Some products do not have enough stock.',
            stockProblems,
          );
        }

        const lines = dto.items.map((item) => {
          const price = byId.get(item.productId)!.unitPrice;
          return { item, price, total: lineTotal(price, item.quantity) };
        });
        const subtotalCents = lines.reduce((sum, line) => sum + cents(line.total), 0);
        const discountCents = cents(dto.discount ?? 0);
        if (discountCents > subtotalCents) {
          throw AppError.field('discount', 'The discount cannot be more than the bill.');
        }
        const shares = allocateDiscountCents(
          lines.map((line) => cents(line.total)),
          discountCents,
        );

        const workspaceId = workspaceContext.require();
        const now = new Date();
        const order = await tx.salesOrder.create({
          data: {
            workspaceId,
            number: await nextNumber(tx, 'salesOrder'),
            customerId: dto.customerId ?? null,
            status: 'FULFILLED',
            paymentType: dto.paymentType,
            idempotencyKey: dto.idempotencyKey,
            itemCount: lines.reduce((sum, line) => sum + line.item.quantity, 0),
            total: new Prisma.Decimal(subtotalCents - discountCents).div(100),
            discount: new Prisma.Decimal(discountCents).div(100),
            placedAt: now,
            processedAt: now,
            fulfilledAt: now,
            createdById: user.id,
            items: {
              create: lines.map((line, index) => ({
                workspaceId,
                productId: line.item.productId,
                quantity: line.item.quantity,
                unitPrice: line.price,
                lineTotal: line.total,
                discount: new Prisma.Decimal(shares[index]!).div(100),
                note: line.item.note || null,
              })),
            },
          },
        });

        await this.stock.apply(
          tx,
          lines.map((line) => ({
            productId: line.item.productId,
            quantity: -line.item.quantity,
            type: 'SALE' as const,
            salesOrderId: order.id,
            userId: user.id,
          })),
        );
        if (dto.paymentType === 'UDHAAR' && dto.customerId) {
          await appendEntry(tx, {
            customerId: dto.customerId,
            type: 'UDHAAR_SALE',
            amountCents: toCents(new Prisma.Decimal(subtotalCents - discountCents).div(100)),
            salesOrderId: order.id,
            createdById: user.id,
          });
        }
        if (dto.customerId) await refreshCustomerTotals(tx, dto.customerId);
        return order.id;
      });
      return await this.orders.get(id);
    } catch (error) {
      // Two requests with the same key at the same moment: the loser returns the winner's sale.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.client.salesOrder.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          select: { id: true },
        });
        if (winner) return this.orders.get(winner.id);
      }
      throw error;
    }
  }
}
