import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors';
import { num } from '../../common/money';
import { Page, pageArgs } from '../../common/pagination';
import { type Db, PrismaService } from '../../database/prisma.service';
import type { Prisma, StoreSettings } from '../../generated/prisma/client';
import { OPEN_ORDER_STATUSES, StockService } from '../inventory/stock.service';
import {
  AWAITING_DELIVERY_STATUSES,
  effectiveReorderLevel,
  OPEN_PO_STATUSES,
  stockStatus,
  stockWhere,
} from '../inventory/stock-rules';
import { currentStockTotals } from '../inventory/valuation';
import { SettingsService } from '../settings/settings.service';
import type {
  CreateProductDto,
  ProductDetailView,
  ProductListQueryDto,
  ProductStatsView,
  ProductView,
  UpdateProductDto,
} from './products.dto';
import { workspaceContext } from '../../common/workspace-context';

export const PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
} as const satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;

/** Units claimed by open orders, per product. */
export async function committedQuantities(db: Db, productIds: string[]): Promise<Map<string, number>> {
  if (productIds.length === 0) return new Map();
  const rows = await db.salesOrderItem.groupBy({
    by: ['productId'],
    where: { productId: { in: productIds }, order: { status: { in: [...OPEN_ORDER_STATUSES] } } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.productId, row._sum.quantity ?? 0]));
}

export function toProductView(row: ProductRow, settings: StoreSettings, committed: number): ProductView {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    category: row.category,
    supplier: row.supplier,
    unitPrice: num(row.unitPrice),
    costPrice: num(row.costPrice),
    quantityOnHand: row.quantityOnHand,
    committedQuantity: committed,
    availableQuantity: row.quantityOnHand - committed,
    reorderLevel: row.reorderLevel,
    effectiveReorderLevel: effectiveReorderLevel(row.reorderLevel, settings.defaultReorderThreshold),
    stockStatus: stockStatus(row.quantityOnHand, row.reorderLevel, settings.defaultReorderThreshold),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly stock: StockService,
  ) {}

  private get reorderLevelField() {
    return this.prisma.client.product.fields.reorderLevel;
  }

  async list(query: ProductListQueryDto): Promise<Page<ProductView>> {
    const settings = await this.settings.load();
    const where: Prisma.ProductWhereInput = {
      AND: [
        query.status ? { status: query.status } : {},
        query.categoryId ? { categoryId: query.categoryId } : {},
        query.supplierId ? { supplierId: query.supplierId } : {},
        query.stock ? stockWhere(query.stock, settings.defaultReorderThreshold, this.reorderLevelField) : {},
        query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { sku: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.product.findMany({
        where,
        include: PRODUCT_INCLUDE,
        orderBy: [{ [query.sort]: query.order }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.client.product.count({ where }),
    ]);
    const committed = await committedQuantities(this.prisma.client, rows.map((row) => row.id));
    return new Page(
      rows.map((row) => toProductView(row, settings, committed.get(row.id) ?? 0)),
      total,
      query,
    );
  }

  async get(id: string): Promise<ProductDetailView> {
    const [row, settings] = await Promise.all([
      this.prisma.client.product.findUnique({ where: { id }, include: PRODUCT_INCLUDE }),
      this.settings.load(),
    ]);
    if (!row) throw AppError.notFound('This product');
    const [committed, onOrder] = await Promise.all([
      committedQuantities(this.prisma.client, [id]),
      this.prisma.client.purchaseOrderItem.aggregate({
        where: { productId: id, purchaseOrder: { status: { in: [...AWAITING_DELIVERY_STATUSES] } } },
        _sum: { quantity: true },
      }),
    ]);
    return {
      ...toProductView(row, settings, committed.get(id) ?? 0),
      onOrderQuantity: onOrder._sum.quantity ?? 0,
      stockValue: Math.round(row.quantityOnHand * num(row.costPrice) * 100) / 100,
    };
  }

  async stats(): Promise<ProductStatsView> {
    const settings = await this.settings.load();
    const threshold = settings.defaultReorderThreshold;
    const field = this.reorderLevelField;
    const active: Prisma.ProductWhereInput = { status: 'ACTIVE' };
    const [products, categories, lowStock, outOfStock, notOnOrder, totals] = await Promise.all([
      this.prisma.client.product.count({ where: active }),
      this.prisma.client.category.count(),
      this.prisma.client.product.count({ where: { AND: [active, stockWhere('LOW_STOCK', threshold, field)] } }),
      this.prisma.client.product.count({ where: { AND: [active, stockWhere('OUT_OF_STOCK', threshold, field)] } }),
      this.prisma.client.product.count({
        where: {
          AND: [
            active,
            stockWhere('ATTENTION', threshold, field),
            { purchaseOrderItems: { none: { purchaseOrder: { status: { in: [...OPEN_PO_STATUSES] } } } } },
          ],
        },
      }),
      currentStockTotals(this.prisma.client),
    ]);
    return { products, categories, lowStock, outOfStock, notOnOrder, inventoryValue: totals.value };
  }

  async create(dto: CreateProductDto, userId: string): Promise<ProductDetailView> {
    await this.assertReferences(dto.categoryId, dto.supplierId);
    await this.assertSkuFree(dto.sku);

    const id = await this.prisma.transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          workspaceId: workspaceContext.require(),
          sku: dto.sku,
          name: dto.name,
          description: dto.description ?? null,
          categoryId: dto.categoryId,
          supplierId: dto.supplierId ?? null,
          unitPrice: dto.unitPrice,
          costPrice: dto.costPrice,
          reorderLevel: dto.reorderLevel ?? null,
          status: dto.status ?? 'ACTIVE',
        },
      });
      if (dto.initialQuantity && dto.initialQuantity > 0) {
        await this.stock.apply(tx, [
          { productId: product.id, quantity: dto.initialQuantity, type: 'OPENING_BALANCE', userId },
        ]);
      }
      return product.id;
    });
    return this.get(id);
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductDetailView> {
    const existing = await this.prisma.client.product.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('This product');
    await this.assertReferences(dto.categoryId, dto.supplierId);
    if (dto.sku !== undefined) await this.assertSkuFree(dto.sku, id);

    // On-hand stock is deliberately not editable here: it changes only through the ledger.
    await this.prisma.client.product.update({
      where: { id },
      data: {
        sku: dto.sku,
        name: dto.name,
        description: dto.description,
        categoryId: dto.categoryId,
        supplierId: dto.supplierId,
        unitPrice: dto.unitPrice,
        costPrice: dto.costPrice,
        reorderLevel: dto.reorderLevel,
        status: dto.status,
      },
    });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const product = await this.prisma.client.product.findUnique({
      where: { id },
      include: { _count: { select: { salesOrderItems: true, purchaseOrderItems: true, adjustments: true } } },
    });
    if (!product) throw AppError.notFound('This product');
    const { salesOrderItems, purchaseOrderItems, adjustments } = product._count;
    if (salesOrderItems + purchaseOrderItems + adjustments > 0) {
      throw AppError.conflict(
        `${product.name} appears on orders, purchase orders or adjustments, so its history must be kept. Archive it instead.`,
      );
    }
    // Only an opening balance can exist at this point; it is removed with the product.
    await this.prisma.client.product.delete({ where: { id } });
  }

  private async assertReferences(categoryId?: string, supplierId?: string | null): Promise<void> {
    if (categoryId) {
      const category = await this.prisma.client.category.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!category) throw AppError.field('categoryId', 'Choose an existing category.');
    }
    if (supplierId) {
      const supplier = await this.prisma.client.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
      if (!supplier) throw AppError.field('supplierId', 'Choose an existing supplier.');
    }
  }

  private async assertSkuFree(sku: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.client.product.findFirst({ where: { sku }, select: { id: true } });
    if (clash && clash.id !== exceptId) {
      const message = 'Another product already uses this SKU.';
      throw AppError.conflict(message, [{ field: 'sku', message }]);
    }
  }
}
