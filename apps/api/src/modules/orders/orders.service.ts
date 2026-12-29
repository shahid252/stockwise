import { Injectable } from '@nestjs/common';
import { nextNumber } from '../../common/numbers';
import { numberFromSearch, orderCode, PRODUCT_REF_SELECT, REF_SELECT } from '../../common/codes';
import { AppError, type ErrorDetail } from '../../common/errors';
import { changePct, lineTotal, num, round2 } from '../../common/money';
import { Page, pageArgs } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { addDays, dayStart, monthStart, optionalRange, today } from '../../common/time';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { Prisma, type SalesOrderStatus } from '../../generated/prisma/client';
import { refreshCustomerTotals } from '../customers/customers';
import { StockService } from '../inventory/stock.service';
import { committedQuantities } from '../products/products.service';
import type {
  CreateOrderDto,
  OrderListQueryDto,
  OrderStatsView,
  OrderSummaryView,
  OrderView,
} from './orders.dto';
import { workspaceContext } from '../../common/workspace-context';

const SUMMARY_INCLUDE = { customer: { select: REF_SELECT } } as const satisfies Prisma.SalesOrderInclude;
const DETAIL_INCLUDE = {
  customer: { select: REF_SELECT },
  createdBy: { select: REF_SELECT },
  ledgerEntry: { select: { amount: true, balanceAfter: true } },
  items: {
    include: { product: { select: { ...PRODUCT_REF_SELECT, quantityOnHand: true } } },
    orderBy: { id: 'asc' },
  },
} as const satisfies Prisma.SalesOrderInclude;

type SummaryRow = Prisma.SalesOrderGetPayload<{ include: typeof SUMMARY_INCLUDE }>;
type DetailRow = Prisma.SalesOrderGetPayload<{ include: typeof DETAIL_INCLUDE }>;

function toSummary(row: SummaryRow): OrderSummaryView {
  return {
    id: row.id,
    number: row.number,
    code: orderCode(row.number),
    customer: row.customer,
    status: row.status,
    itemCount: row.itemCount,
    total: num(row.total),
    placedAt: row.placedAt,
    fulfilledAt: row.fulfilledAt,
    cancelledAt: row.cancelledAt,
  };
}

function toDetail(row: DetailRow): OrderView {
  return {
    ...toSummary(row),
    subtotal: num(row.total) + num(row.discount),
    discount: num(row.discount),
    paymentType: row.paymentType,
    udhaar: row.ledgerEntry
      ? {
          previousBalance: round2(num(row.ledgerEntry.balanceAfter) - num(row.ledgerEntry.amount)),
          newBalance: num(row.ledgerEntry.balanceAfter),
        }
      : null,
    notes: row.notes,
    createdBy: row.createdBy,
    items: row.items.map((item) => ({
      id: item.id,
      product: item.product,
      quantity: item.quantity,
      unitPrice: num(item.unitPrice),
      lineTotal: num(item.lineTotal),
      discount: num(item.discount),
      note: item.note,
    })),
  };
}

/** What each action requires and leads to: Pending → Processing → Fulfilled, or Cancelled. */
const TRANSITIONS = {
  process: { from: ['PENDING'], to: 'PROCESSING' },
  fulfill: { from: ['PROCESSING'], to: 'FULFILLED' },
  cancel: { from: ['PENDING', 'PROCESSING'], to: 'CANCELLED' },
} as const satisfies Record<string, { from: SalesOrderStatus[]; to: SalesOrderStatus }>;

export type OrderAction = keyof typeof TRANSITIONS;

const REFUSAL: Record<OrderAction, Partial<Record<SalesOrderStatus, string>>> = {
  process: { PROCESSING: 'This order is already being processed.' },
  fulfill: { PENDING: 'Start processing this order before fulfilling it.' },
  cancel: { FULFILLED: 'A fulfilled order cannot be cancelled. Record a customer return as a stock adjustment instead.' },
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
  ) {}

  async list(query: OrderListQueryDto, timeZone: string): Promise<Page<OrderSummaryView>> {
    const placedAt = optionalRange(query, timeZone);
    const number = query.search ? numberFromSearch(query.search, 'SO') : null;
    const where: Prisma.SalesOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(placedAt ? { placedAt } : {}),
      ...(query.search
        ? {
            OR: [
              ...(number !== null ? [{ number }] : []),
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.salesOrder.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [{ [query.sort]: query.order }, { number: query.order }],
        ...pageArgs(query),
      }),
      this.prisma.client.salesOrder.count({ where }),
    ]);
    return new Page(rows.map(toSummary), total, query);
  }

  async get(id: string): Promise<OrderView> {
    const row = await this.prisma.client.salesOrder.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!row) throw AppError.notFound('This order');
    return toDetail(row);
  }

  async stats(timeZone: string): Promise<OrderStatsView> {
    const day = today(timeZone);
    const todayStart = dayStart(day, timeZone);
    const tomorrowStart = dayStart(addDays(day, 1), timeZone);
    const yesterdayStart = dayStart(addDays(day, -1), timeZone);
    const notCancelled: Prisma.SalesOrderWhereInput = { status: { not: 'CANCELLED' } };
    const [todayCount, yesterdayCount, pending, processing, fulfilledThisMonth] = await Promise.all([
      this.prisma.client.salesOrder.count({ where: { ...notCancelled, placedAt: { gte: todayStart, lt: tomorrowStart } } }),
      this.prisma.client.salesOrder.count({ where: { ...notCancelled, placedAt: { gte: yesterdayStart, lt: todayStart } } }),
      this.prisma.client.salesOrder.count({ where: { status: 'PENDING' } }),
      this.prisma.client.salesOrder.count({ where: { status: 'PROCESSING' } }),
      this.prisma.client.salesOrder.count({
        where: { status: 'FULFILLED', fulfilledAt: { gte: dayStart(monthStart(day), timeZone) } },
      }),
    ]);
    return {
      today: todayCount,
      todayChangePct: changePct(yesterdayCount, todayCount),
      pending,
      processing,
      fulfilledThisMonth,
    };
  }

  /**
   * Create an order. Stock is not deducted yet (that happens at fulfilment), but each line may
   * only claim what is available: on hand minus what other open orders have already claimed.
   * The product rows are locked while checking, so two orders cannot claim the same units.
   */
  async create(dto: CreateOrderDto, user: AuthUser): Promise<OrderView> {
    const ids = dto.items.map((item) => item.productId);
    if (new Set(ids).size !== ids.length) {
      throw AppError.field('items', 'Each product can appear only once. Combine the quantities into one line.');
    }

    const id = await this.prisma.transaction(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id: dto.customerId }, select: { id: true } });
      if (!customer) throw AppError.field('customerId', 'Choose an existing customer.');

      await this.stock.lock(tx, ids);
      const products = await tx.product.findMany({ where: { id: { in: ids } } });
      const byId = new Map(products.map((product) => [product.id, product]));
      const committed = await committedQuantities(tx, ids);

      const problems: ErrorDetail[] = [];
      dto.items.forEach((item, index) => {
        const product = byId.get(item.productId);
        if (!product) {
          problems.push({ field: `items.${index}.productId`, productId: item.productId, message: 'This product no longer exists.' });
          return;
        }
        if (product.status !== 'ACTIVE') {
          problems.push({ field: `items.${index}.productId`, productId: product.id, message: `${product.name} is archived and cannot be ordered.` });
          return;
        }
        const available = Math.max(0, product.quantityOnHand - (committed.get(product.id) ?? 0));
        if (item.quantity > available) {
          problems.push({
            field: `items.${index}.quantity`,
            productId: product.id,
            available,
            requested: item.quantity,
            message: `Only ${available} of ${product.name} available.`,
          });
        }
      });
      if (problems.length > 0) {
        const stock = problems.every((problem) => problem.available !== undefined);
        const message = problems.length === 1 ? problems[0]!.message : 'Some lines cannot be supplied. Check the quantities.';
        throw stock ? AppError.insufficientStock(message, problems) : AppError.badRequest(message, problems);
      }

      const lines = dto.items.map((item) => {
        const price = byId.get(item.productId)!.unitPrice;
        return { productId: item.productId, quantity: item.quantity, unitPrice: price, lineTotal: lineTotal(price, item.quantity) };
      });
      const total = lines.reduce((sum, line) => sum.add(line.lineTotal), new Prisma.Decimal(0));

      const workspaceId = workspaceContext.require();
      const order = await tx.salesOrder.create({
        data: {
          workspaceId,
          number: await nextNumber(tx, 'salesOrder'),
          customerId: dto.customerId,
          notes: dto.notes ?? null,
          itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
          total,
          createdById: user.id,
          items: { create: lines.map((line) => ({ ...line, workspaceId })) },
        },
      });
      await refreshCustomerTotals(tx, dto.customerId);
      return order.id;
    });
    return this.get(id);
  }

  async act(id: string, action: OrderAction, user: AuthUser): Promise<OrderView> {
    const transition = TRANSITIONS[action];
    await this.prisma.transaction(async (tx) => {
      const now = new Date();
      // The status check and the change are one statement, so two people pressing the same
      // button cannot both succeed.
      const { count } = await tx.salesOrder.updateMany({
        where: { id, status: { in: [...transition.from] } },
        data: {
          status: transition.to,
          ...(action === 'process' ? { processedAt: now } : {}),
          ...(action === 'fulfill' ? { fulfilledAt: now } : {}),
          ...(action === 'cancel' ? { cancelledAt: now } : {}),
        },
      });
      if (count === 0) await this.refuse(tx, id, action);

      const order = await tx.salesOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
      if (action === 'fulfill') {
        await this.stock.apply(
          tx,
          order.items.map((item) => ({
            productId: item.productId,
            quantity: -item.quantity,
            type: 'SALE' as const,
            salesOrderId: order.id,
            userId: user.id,
          })),
        );
      }
      if (action === 'cancel' && order.customerId) await refreshCustomerTotals(tx, order.customerId);
    });
    return this.get(id);
  }

  private async refuse(tx: Tx, id: string, action: OrderAction): Promise<never> {
    const order = await tx.salesOrder.findUnique({ where: { id }, select: { status: true } });
    if (!order) throw AppError.notFound('This order');
    throw AppError.invalidState(
      REFUSAL[action][order.status] ?? `This order is ${order.status.toLowerCase()} and can no longer be changed.`,
    );
  }
}
