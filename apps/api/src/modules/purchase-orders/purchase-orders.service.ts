import { Injectable } from '@nestjs/common';
import { numberFromSearch, PRODUCT_REF_SELECT, purchaseOrderCode, REF_SELECT } from '../../common/codes';
import { AppError, type ErrorDetail } from '../../common/errors';
import { lineTotal, num } from '../../common/money';
import { Page, pageArgs } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { addDays, dateOnly, dayStart, isRealDate, monthStart, optionalRange, toDateOnly, today } from '../../common/time';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { Prisma, type PurchaseOrderStatus } from '../../generated/prisma/client';
import { StockService } from '../inventory/stock.service';
import { AWAITING_DELIVERY_STATUSES, OPEN_PO_STATUSES } from '../inventory/stock-rules';
import type {
  PurchaseOrderListQueryDto,
  PurchaseOrderStatsView,
  PurchaseOrderSummaryView,
  PurchaseOrderView,
  ReceivePurchaseOrderDto,
  SavePurchaseOrderDto,
} from './purchase-orders.dto';
import { workspaceContext } from '../../common/workspace-context';
import { nextNumber } from '../../common/numbers';

const SUMMARY_INCLUDE = { supplier: { select: REF_SELECT } } as const satisfies Prisma.PurchaseOrderInclude;
const DETAIL_INCLUDE = {
  supplier: { select: REF_SELECT },
  createdBy: { select: REF_SELECT },
  items: { include: { product: { select: PRODUCT_REF_SELECT } }, orderBy: { id: 'asc' } },
} as const satisfies Prisma.PurchaseOrderInclude;

type SummaryRow = Prisma.PurchaseOrderGetPayload<{ include: typeof SUMMARY_INCLUDE }>;
type DetailRow = Prisma.PurchaseOrderGetPayload<{ include: typeof DETAIL_INCLUDE }>;

function toSummary(row: SummaryRow): PurchaseOrderSummaryView {
  return {
    id: row.id,
    number: row.number,
    code: purchaseOrderCode(row.number),
    supplier: row.supplier,
    status: row.status,
    itemCount: row.itemCount,
    total: num(row.total),
    expectedAt: dateOnly(row.expectedAt),
    createdAt: row.createdAt,
    confirmedAt: row.confirmedAt,
    receivedAt: row.receivedAt,
    cancelledAt: row.cancelledAt,
  };
}

function toDetail(row: DetailRow): PurchaseOrderView {
  return {
    ...toSummary(row),
    notes: row.notes,
    createdBy: row.createdBy,
    items: row.items.map((item) => ({
      id: item.id,
      product: item.product,
      quantity: item.quantity,
      receivedQuantity: item.receivedQuantity,
      unitCost: num(item.unitCost),
      lineTotal: num(item.lineTotal),
    })),
  };
}

/** Draft → Confirmed → In transit → Received, or Cancelled before receipt. */
const TRANSITIONS = {
  confirm: { from: ['DRAFT'], to: 'CONFIRMED' },
  ship: { from: ['CONFIRMED'], to: 'IN_TRANSIT' },
  cancel: { from: ['DRAFT', 'CONFIRMED', 'IN_TRANSIT'], to: 'CANCELLED' },
} as const satisfies Record<string, { from: PurchaseOrderStatus[]; to: PurchaseOrderStatus }>;

export type PurchaseOrderAction = keyof typeof TRANSITIONS;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
  ) {}

  async list(query: PurchaseOrderListQueryDto, timeZone: string): Promise<Page<PurchaseOrderSummaryView>> {
    const createdAt = optionalRange(query, timeZone);
    const number = query.search ? numberFromSearch(query.search, 'PO') : null;
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.search
        ? {
            OR: [
              ...(number !== null ? [{ number }] : []),
              { supplier: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.PurchaseOrderOrderByWithRelationInput =
      query.sort === 'expectedAt'
        ? { expectedAt: { sort: query.order, nulls: 'last' } }
        : { [query.sort]: query.order };
    const [rows, total] = await Promise.all([
      this.prisma.client.purchaseOrder.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [orderBy, { number: query.order }],
        ...pageArgs(query),
      }),
      this.prisma.client.purchaseOrder.count({ where }),
    ]);
    return new Page(rows.map(toSummary), total, query);
  }

  async get(id: string): Promise<PurchaseOrderView> {
    const row = await this.prisma.client.purchaseOrder.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!row) throw AppError.notFound('This purchase order');
    return toDetail(row);
  }

  async stats(timeZone: string): Promise<PurchaseOrderStatsView> {
    const day = today(timeZone);
    const open: Prisma.PurchaseOrderWhereInput = { status: { in: [...OPEN_PO_STATUSES] } };
    const awaiting: Prisma.PurchaseOrderWhereInput = { status: { in: [...AWAITING_DELIVERY_STATUSES] } };
    const [openCount, suppliers, awaitingDelivery, dueThisWeek, units, spend] = await Promise.all([
      this.prisma.client.purchaseOrder.count({ where: open }),
      this.prisma.client.purchaseOrder.groupBy({ by: ['supplierId'], where: open }),
      this.prisma.client.purchaseOrder.count({ where: awaiting }),
      this.prisma.client.purchaseOrder.count({ where: { ...awaiting, expectedAt: { lte: toDateOnly(addDays(day, 6)) } } }),
      this.prisma.client.purchaseOrderItem.aggregate({ where: { purchaseOrder: awaiting }, _sum: { quantity: true } }),
      this.prisma.client.purchaseOrder.aggregate({
        where: { status: { not: 'CANCELLED' }, confirmedAt: { gte: dayStart(monthStart(day), timeZone) } },
        _sum: { total: true },
      }),
    ]);
    return {
      open: openCount,
      suppliersWithOpen: suppliers.length,
      awaitingDelivery,
      dueThisWeek,
      unitsOnOrder: units._sum.quantity ?? 0,
      spendThisMonth: num(spend._sum.total),
    };
  }

  async create(dto: SavePurchaseOrderDto, user: AuthUser): Promise<PurchaseOrderView> {
    const id = await this.prisma.transaction(async (tx) => {
      const data = await this.prepare(tx, dto);
      const workspaceId = workspaceContext.require();
      const order = await tx.purchaseOrder.create({
        data: {
          ...data.order,
          workspaceId,
          number: await nextNumber(tx, 'purchaseOrder'),
          createdById: user.id,
          items: { create: data.lines.map((line) => ({ ...line, workspaceId })) },
        },
      });
      return order.id;
    });
    return this.get(id);
  }

  /** Drafts only: replaces the supplier, date, notes and every line. */
  async update(id: string, dto: SavePurchaseOrderDto): Promise<PurchaseOrderView> {
    await this.prisma.transaction(async (tx) => {
      await this.requireStatus(tx, id, ['DRAFT'], 'Only a draft can be edited. Cancel this purchase order and create a new one instead.');
      const data = await this.prepare(tx, dto);
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      await tx.purchaseOrder.update({ where: { id }, data: { ...data.order, items: { create: data.lines.map((line) => ({ ...line, workspaceId: workspaceContext.require() })) } } });
    });
    return this.get(id);
  }

  /** Drafts only. Anything that was sent to a supplier is cancelled instead, to keep the record. */
  async remove(id: string): Promise<void> {
    await this.prisma.transaction(async (tx) => {
      await this.requireStatus(tx, id, ['DRAFT'], 'Only a draft can be deleted. Cancel this purchase order instead.');
      await tx.purchaseOrder.delete({ where: { id } });
    });
  }

  async act(id: string, action: PurchaseOrderAction): Promise<PurchaseOrderView> {
    const transition = TRANSITIONS[action];
    const now = new Date();
    await this.prisma.transaction(async (tx) => {
      const { count } = await tx.purchaseOrder.updateMany({
        where: { id, status: { in: [...transition.from] } },
        data: {
          status: transition.to,
          ...(action === 'confirm' ? { confirmedAt: now } : {}),
          ...(action === 'ship' ? { shippedAt: now } : {}),
          ...(action === 'cancel' ? { cancelledAt: now } : {}),
        },
      });
      if (count === 0) {
        const message = {
          confirm: 'Only a draft can be confirmed.',
          ship: 'Only a confirmed purchase order can be marked as shipped.',
          cancel: 'A received or cancelled purchase order cannot be cancelled.',
        }[action];
        await this.requireStatus(tx, id, [...transition.from], message);
      }
    });
    return this.get(id);
  }

  /**
   * Record the delivery in one step: each line's received quantity is added to stock at the
   * line's unit cost (updating the moving average cost), and the order becomes Received.
   */
  async receive(id: string, dto: ReceivePurchaseOrderDto, user: AuthUser): Promise<PurchaseOrderView> {
    await this.prisma.transaction(async (tx) => {
      const { count } = await tx.purchaseOrder.updateMany({
        where: { id, status: { in: [...AWAITING_DELIVERY_STATUSES] } },
        data: { status: 'RECEIVED', receivedAt: new Date() },
      });
      if (count === 0) {
        await this.requireStatus(tx, id, [...AWAITING_DELIVERY_STATUSES], 'Confirm this purchase order before receiving it.');
      }

      const items = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: id } });
      const itemIds = new Set(items.map((item) => item.id));
      const received = new Map<string, number>();
      const problems: ErrorDetail[] = [];
      dto.items.forEach((line, index) => {
        if (!itemIds.has(line.itemId)) {
          problems.push({ field: `items.${index}.itemId`, message: 'This line is not on the purchase order.' });
        }
        received.set(line.itemId, line.receivedQuantity);
      });
      for (const item of items) {
        const quantity = received.get(item.id);
        if (quantity !== undefined && quantity > item.quantity) {
          problems.push({
            field: `items.${dto.items.findIndex((line) => line.itemId === item.id)}.receivedQuantity`,
            productId: item.productId,
            message: `At most ${item.quantity} can be received on this line.`,
          });
        }
      }
      if (problems.length > 0) throw AppError.badRequest(problems[0]!.message, problems);

      const quantities = items.map((item) => ({ item, quantity: received.get(item.id) ?? item.quantity }));
      if (quantities.every(({ quantity }) => quantity === 0)) {
        throw AppError.badRequest('Nothing was received. Cancel the purchase order if the delivery will not arrive.');
      }

      for (const { item, quantity } of quantities) {
        await tx.purchaseOrderItem.update({ where: { id: item.id }, data: { receivedQuantity: quantity } });
      }
      await this.stock.apply(
        tx,
        quantities
          .filter(({ quantity }) => quantity > 0)
          .map(({ item, quantity }) => ({
            productId: item.productId,
            quantity,
            type: 'PURCHASE_RECEIPT' as const,
            receiptUnitCost: item.unitCost,
            purchaseOrderId: id,
            userId: user.id,
          })),
      );
    });
    return this.get(id);
  }

  /** Validate a create / update body and turn it into rows. */
  private async prepare(tx: Tx, dto: SavePurchaseOrderDto) {
    const supplier = await tx.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) throw AppError.field('supplierId', 'Choose an existing supplier.');
    if (supplier.status !== 'ACTIVE') {
      throw AppError.field('supplierId', `${supplier.name} is inactive. Reactivate the supplier or choose another.`);
    }
    if (dto.expectedAt && !isRealDate(dto.expectedAt)) {
      throw AppError.field('expectedAt', 'Enter a real calendar date.');
    }

    const ids = dto.items.map((item) => item.productId);
    if (new Set(ids).size !== ids.length) {
      throw AppError.field('items', 'Each product can appear only once. Combine the quantities into one line.');
    }
    const products = await tx.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, status: true } });
    const byId = new Map(products.map((product) => [product.id, product]));
    const problems: ErrorDetail[] = [];
    dto.items.forEach((item, index) => {
      const product = byId.get(item.productId);
      if (!product) problems.push({ field: `items.${index}.productId`, productId: item.productId, message: 'This product no longer exists.' });
      else if (product.status !== 'ACTIVE') {
        problems.push({ field: `items.${index}.productId`, productId: product.id, message: `${product.name} is archived and cannot be ordered.` });
      }
    });
    if (problems.length > 0) throw AppError.badRequest(problems[0]!.message, problems);

    const lines = dto.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitCost: item.unitCost,
      lineTotal: lineTotal(item.unitCost, item.quantity),
    }));
    return {
      order: {
        supplierId: dto.supplierId,
        expectedAt: dto.expectedAt ? toDateOnly(dto.expectedAt) : null,
        notes: dto.notes ?? null,
        itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
        total: lines.reduce((sum, line) => sum.add(line.lineTotal), new Prisma.Decimal(0)),
      },
      lines,
    };
  }

  private async requireStatus(tx: Tx, id: string, allowed: PurchaseOrderStatus[], message: string): Promise<void> {
    const order = await tx.purchaseOrder.findUnique({ where: { id }, select: { status: true } });
    if (!order) throw AppError.notFound('This purchase order');
    if (!allowed.includes(order.status)) throw AppError.invalidState(message);
  }
}
