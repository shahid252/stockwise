import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TimeZone } from '../../common/decorators';
import { changePct, num } from '../../common/money';
import { DateRangeQueryDto } from '../../common/pagination';
import { ApiData } from '../../common/swagger';
import { addDays, dayStart, listDays, localDate, monthStart, resolveRange, toDateOnly, today } from '../../common/time';
import { PrismaService } from '../../database/prisma.service';
import { AWAITING_DELIVERY_STATUSES, OPEN_PO_STATUSES, stockWhere } from '../inventory/stock-rules';
import { currentStockTotals } from '../inventory/valuation';
import { REPORTS } from '../reports/report-definitions';
import { SettingsService } from '../settings/settings.service';
import { stockHistory } from './stock-history';
import { workspaceContext } from '../../common/workspace-context';

type TurnoverRating = 'HEALTHY' | 'MODERATE' | 'SLOW';

class ValueChange {
  value: number;
  changePct: number | null;
}

export class OverviewView {
  inventoryValue: ValueChange;
  products: { total: number; addedThisMonth: number };
  lowStock: { count: number; outOfStock: number };
  ordersToday: { count: number; changePct: number | null };
  openPurchaseOrders: { count: number; dueSoon: number };
}

export class SummaryView {
  inventoryValue: ValueChange;
  unitsOnHand: { units: number; skus: number };
  /** Annualised cost of goods sold ÷ average inventory value. */
  turnover: { rate: number | null; rating: TurnoverRating | null };
  /** Units sold ÷ (units sold + units on hand at period end), 0–100. */
  sellThrough: { pct: number | null; unitsSold: number };
}

export class ValueTrendView {
  points: { date: string; value: number }[];
  current: number;
  changePct: number | null;
}

export class StockByCategoryView {
  total: number;
  categories: { categoryId: string; name: string; value: number; units: number; pct: number }[];
}

export class MovementSeriesView {
  days: { date: string; received: number; shipped: number }[];
  totals: { received: number; shipped: number };
}

export class WorkspaceSummaryView {
  lowStock: number;
  outOfStock: number;
  openPurchaseOrders: number;
  awaitingDelivery: number;
  activeSuppliers: number;
  customers: number;
  adjustmentsToday: number;
  adjustmentsAwaitingReview: number;
  reports: number;
  teamMembers: number;
}

/** Turnover bands (times a year). An assumption recorded in plan.md. */
function rate(turnover: number | null): TurnoverRating | null {
  if (turnover === null) return null;
  if (turnover >= 4) return 'HEALTHY';
  if (turnover >= 2) return 'MODERATE';
  return 'SLOW';
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  async overview(query: DateRangeQueryDto, timeZone: string): Promise<OverviewView> {
    const range = resolveRange(query, timeZone);
    const settings = await this.settings.load();
    const field = this.db.product.fields.reorderLevel;
    const day = today(timeZone);
    const todayStart = dayStart(day, timeZone);
    const notCancelled = { status: { not: 'CANCELLED' as const } };

    const [history, total, addedThisMonth, low, out, ordersToday, ordersYesterday, openPos, dueSoon] = await Promise.all([
      stockHistory(this.db, range, timeZone),
      this.db.product.count({ where: { status: 'ACTIVE' } }),
      this.db.product.count({ where: { status: 'ACTIVE', createdAt: { gte: dayStart(monthStart(day), timeZone) } } }),
      this.db.product.count({ where: { AND: [{ status: 'ACTIVE' }, stockWhere('LOW_STOCK', settings.defaultReorderThreshold, field)] } }),
      this.db.product.count({ where: { AND: [{ status: 'ACTIVE' }, stockWhere('OUT_OF_STOCK', settings.defaultReorderThreshold, field)] } }),
      this.db.salesOrder.count({ where: { ...notCancelled, placedAt: { gte: todayStart, lt: dayStart(addDays(day, 1), timeZone) } } }),
      this.db.salesOrder.count({ where: { ...notCancelled, placedAt: { gte: dayStart(addDays(day, -1), timeZone), lt: todayStart } } }),
      this.db.purchaseOrder.count({ where: { status: { in: [...OPEN_PO_STATUSES] } } }),
      this.db.purchaseOrder.count({
        where: { status: { in: [...AWAITING_DELIVERY_STATUSES] }, expectedAt: { lte: toDateOnly(addDays(day, 6)) } },
      }),
    ]);

    return {
      inventoryValue: { value: history.closing.value, changePct: changePct(history.opening.value, history.closing.value) },
      products: { total, addedThisMonth },
      lowStock: { count: low, outOfStock: out },
      ordersToday: { count: ordersToday, changePct: changePct(ordersYesterday, ordersToday) },
      openPurchaseOrders: { count: openPos, dueSoon },
    };
  }

  async summary(query: DateRangeQueryDto, timeZone: string): Promise<SummaryView> {
    const range = resolveRange(query, timeZone);
    const [history, live, skus, sales] = await Promise.all([
      stockHistory(this.db, range, timeZone),
      currentStockTotals(this.db),
      this.db.product.count({ where: { status: 'ACTIVE' } }),
      this.db.stockMovement.findMany({
        where: { type: 'SALE', createdAt: { gte: range.start, lt: range.end } },
        select: { quantity: true, unitCost: true },
      }),
    ]);

    const unitsSold = sales.reduce((sum, sale) => sum - sale.quantity, 0);
    const cogs = sales.reduce((sum, sale) => sum + -sale.quantity * num(sale.unitCost), 0);
    const averageValue =
      history.days.length > 0 ? history.days.reduce((sum, d) => sum + d.value, 0) / history.days.length : history.closing.value;
    const turnover = averageValue > 0 ? Math.round(((cogs * 365) / range.days / averageValue) * 10) / 10 : null;
    const sellThroughBase = unitsSold + history.closing.units;

    return {
      inventoryValue: { value: history.closing.value, changePct: changePct(history.opening.value, history.closing.value) },
      unitsOnHand: { units: live.units, skus },
      turnover: { rate: turnover, rating: rate(turnover) },
      sellThrough: {
        pct: sellThroughBase > 0 ? Math.round((unitsSold / sellThroughBase) * 1000) / 10 : null,
        unitsSold,
      },
    };
  }

  async valueTrend(query: DateRangeQueryDto, timeZone: string): Promise<ValueTrendView> {
    const history = await stockHistory(this.db, resolveRange(query, timeZone), timeZone);
    return {
      points: history.days.map((day) => ({ date: day.date, value: day.value })),
      current: history.closing.value,
      changePct: changePct(history.opening.value, history.closing.value),
    };
  }

  async stockByCategory(): Promise<StockByCategoryView> {
    const rows = await this.db.$queryRaw<{ id: string; name: string; value: string; units: string }[]>`
      SELECT c.id, c.name,
             SUM(p.quantity_on_hand * p.cost_price)::numeric(16, 2)::text AS value,
             SUM(p.quantity_on_hand)::bigint::text AS units
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.quantity_on_hand > 0 AND p.workspace_id = ${workspaceContext.require()}::uuid
      GROUP BY c.id, c.name
      ORDER BY SUM(p.quantity_on_hand * p.cost_price) DESC, c.name`;
    const total = rows.reduce((sum, row) => sum + Number(row.value), 0);
    return {
      total: Math.round(total * 100) / 100,
      categories: rows.map((row) => ({
        categoryId: row.id,
        name: row.name,
        value: Number(row.value),
        units: Number(row.units),
        pct: total > 0 ? Math.round((Number(row.value) / total) * 1000) / 10 : 0,
      })),
    };
  }

  /**
   * Units in (purchase receipts and positive adjustments) and out (fulfilled orders and
   * negative adjustments) per day. Opening balances are neither.
   */
  async stockMovement(query: DateRangeQueryDto, timeZone: string): Promise<MovementSeriesView> {
    const range = resolveRange(query, timeZone);
    const movements = await this.db.stockMovement.findMany({
      where: { type: { not: 'OPENING_BALANCE' }, createdAt: { gte: range.start, lt: range.end } },
      select: { quantity: true, createdAt: true },
    });
    const byDay = new Map(listDays(range.from, range.to).map((date) => [date, { date, received: 0, shipped: 0 }]));
    for (const movement of movements) {
      const bucket = byDay.get(localDate(movement.createdAt, timeZone));
      if (!bucket) continue;
      if (movement.quantity > 0) bucket.received += movement.quantity;
      else bucket.shipped -= movement.quantity;
    }
    const days = [...byDay.values()];
    return {
      days,
      totals: {
        received: days.reduce((sum, day) => sum + day.received, 0),
        shipped: days.reduce((sum, day) => sum + day.shipped, 0),
      },
    };
  }

  async workspaceSummary(timeZone: string): Promise<WorkspaceSummaryView> {
    const settings = await this.settings.load();
    const field = this.db.product.fields.reorderLevel;
    const day = today(timeZone);
    const [lowStock, outOfStock, openPurchaseOrders, awaitingDelivery, activeSuppliers, customers, adjustmentsToday, awaitingReview, teamMembers] =
      await Promise.all([
        // Low (not yet out) and out of stock are counted separately; the sidebar adds them up.
        this.db.product.count({ where: { AND: [{ status: 'ACTIVE' }, stockWhere('LOW_STOCK', settings.defaultReorderThreshold, field)] } }),
        this.db.product.count({ where: { AND: [{ status: 'ACTIVE' }, stockWhere('OUT_OF_STOCK', settings.defaultReorderThreshold, field)] } }),
        this.db.purchaseOrder.count({ where: { status: { in: [...OPEN_PO_STATUSES] } } }),
        this.db.purchaseOrder.count({ where: { status: { in: [...AWAITING_DELIVERY_STATUSES] } } }),
        this.db.supplier.count({ where: { status: 'ACTIVE' } }),
        this.db.customer.count(),
        this.db.stockAdjustment.count({ where: { createdAt: { gte: dayStart(day, timeZone), lt: dayStart(addDays(day, 1), timeZone) } } }),
        this.db.stockAdjustment.count({ where: { status: 'PENDING' } }),
        this.db.user.count({ where: { status: 'ACTIVE' } }),
      ]);
    return {
      lowStock,
      outOfStock,
      openPurchaseOrders,
      awaitingDelivery,
      activeSuppliers,
      customers,
      adjustmentsToday,
      adjustmentsAwaitingReview: awaitingReview,
      reports: REPORTS.length,
      teamMembers,
    };
  }
}

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Overview page figures for the period (`from` / `to`, default the last 7 days)' })
  @ApiData(OverviewView)
  overview(@Query() query: DateRangeQueryDto, @TimeZone() timeZone: string): Promise<OverviewView> {
    return this.analytics.overview(query, timeZone);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Inventory value, units, turnover and sell-through for the period' })
  @ApiData(SummaryView)
  summary(@Query() query: DateRangeQueryDto, @TimeZone() timeZone: string): Promise<SummaryView> {
    return this.analytics.summary(query, timeZone);
  }

  @Get('inventory-value-trend')
  @ApiOperation({ summary: 'Inventory value at the end of each day, rebuilt from the ledger' })
  @ApiData(ValueTrendView)
  valueTrend(@Query() query: DateRangeQueryDto, @TimeZone() timeZone: string): Promise<ValueTrendView> {
    return this.analytics.valueTrend(query, timeZone);
  }

  @Get('stock-by-category')
  @ApiOperation({ summary: 'Current stock value by category' })
  @ApiData(StockByCategoryView)
  stockByCategory(): Promise<StockByCategoryView> {
    return this.analytics.stockByCategory();
  }

  @Get('stock-movement')
  @ApiOperation({ summary: 'Units received and shipped per day' })
  @ApiData(MovementSeriesView)
  stockMovement(@Query() query: DateRangeQueryDto, @TimeZone() timeZone: string): Promise<MovementSeriesView> {
    return this.analytics.stockMovement(query, timeZone);
  }

  @Get('workspace-summary')
  @ApiOperation({ summary: 'Live counts for navigation badges and the mobile hub' })
  @ApiData(WorkspaceSummaryView)
  workspaceSummary(@TimeZone() timeZone: string): Promise<WorkspaceSummaryView> {
    return this.analytics.workspaceSummary(timeZone);
  }
}

@Module({ controllers: [AnalyticsController], providers: [AnalyticsService] })
export class AnalyticsModule {}
