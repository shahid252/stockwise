import { Controller, Get, Injectable, Module, Param, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { MANAGERS, Roles, TimeZone } from '../../common/decorators';
import { AppError } from '../../common/errors';
import { toCsv } from '../../common/csv';
import { changePct, num } from '../../common/money';
import { DateRangeQueryDto } from '../../common/pagination';
import { ApiData } from '../../common/swagger';
import { addDays, dayStart, diffDays, localDateTime, monthStart, previousMonthStart, resolveRange, today } from '../../common/time';
import { PrismaService } from '../../database/prisma.service';
import { stockWhere } from '../inventory/stock-rules';
import { currentStockTotals } from '../inventory/valuation';
import { SettingsService } from '../settings/settings.service';
import { renderPdf } from './pdf';
import { REPORTS, type ReportDefinition, type ReportFormat } from './report-definitions';
import { REPORT_BUILDERS, toPrintTable } from './report-tables';

class ReportDefinitionView {
  key: string;
  name: string;
  description: string;
  usesDateRange: boolean;
  formats: ReportFormat[];
  /** When the data behind the report last changed. */
  updatedAt: Date | null;
}

export class ReportsOverviewView {
  reports: ReportDefinitionView[];
  stats: {
    reportCount: number;
    inventoryValue: number;
    lowStockItems: number;
    /** Revenue from orders fulfilled this month so far. */
    salesThisMonth: number;
    /** Against the same days of last month. */
    salesChangePct: number | null;
  };
}

export class DownloadQueryDto extends DateRangeQueryDto {
  @IsIn(['csv', 'pdf'])
  format: ReportFormat;
}

class ExportQueryDto extends IntersectionType(DateRangeQueryDto) {
  @IsOptional()
  @IsIn(['csv'])
  format?: 'csv';
}

const DATASETS = ['products', 'suppliers', 'customers', 'orders', 'purchase-orders'] as const;
type Dataset = (typeof DATASETS)[number];

function file(content: Buffer | string, filename: string, type: string): StreamableFile {
  return new StreamableFile(typeof content === 'string' ? Buffer.from(content, 'utf8') : content, {
    type,
    disposition: `attachment; filename="${filename}"`,
  });
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async overview(timeZone: string): Promise<ReportsOverviewView> {
    const db = this.prisma.client;
    const settings = await this.settings.load();
    const day = today(timeZone);
    const thisMonth = dayStart(monthStart(day), timeZone);
    const lastMonth = previousMonthStart(day);
    // Month to date against the same number of days last month (capped at last month's length).
    const elapsed = diffDays(monthStart(day), day) + 1;
    const lastMonthDays = diffDays(lastMonth, monthStart(day));
    const lastMonthEnd = dayStart(addDays(lastMonth, Math.min(elapsed, lastMonthDays)), timeZone);

    const [products, sales, orders, purchaseOrders, movements, customers, adjustments, totals, lowStockItems, salesNow, salesBefore] =
      await Promise.all([
        db.product.aggregate({ _max: { updatedAt: true } }),
        db.salesOrder.aggregate({ _max: { fulfilledAt: true } }),
        db.purchaseOrder.aggregate({ _max: { receivedAt: true } }),
        db.purchaseOrder.aggregate({ _max: { updatedAt: true } }),
        db.stockMovement.aggregate({ _max: { createdAt: true } }),
        db.customer.aggregate({ _max: { updatedAt: true } }),
        db.stockAdjustment.aggregate({ _max: { updatedAt: true } }),
        currentStockTotals(db),
        db.product.count({
          where: { AND: [{ status: 'ACTIVE' }, stockWhere('LOW_STOCK', settings.defaultReorderThreshold, db.product.fields.reorderLevel)] },
        }),
        db.salesOrder.aggregate({ where: { status: 'FULFILLED', fulfilledAt: { gte: thisMonth } }, _sum: { total: true } }),
        db.salesOrder.aggregate({
          where: { status: 'FULFILLED', fulfilledAt: { gte: dayStart(lastMonth, timeZone), lt: lastMonthEnd } },
          _sum: { total: true },
        }),
      ]);

    const updatedAt: Record<string, Date | null> = {
      'inventory-valuation': products._max.updatedAt,
      'low-stock': products._max.updatedAt,
      'sales-by-product': sales._max.fulfilledAt,
      'supplier-deliveries': orders._max.receivedAt,
      'stock-ledger': movements._max.createdAt,
      'purchase-orders': purchaseOrders._max.updatedAt,
      customers: customers._max.updatedAt,
      'stock-adjustments': adjustments._max.updatedAt,
    };
    const now = num(salesNow._sum.total);
    return {
      reports: REPORTS.map((report) => ({ ...report, updatedAt: updatedAt[report.key] ?? null })),
      stats: {
        reportCount: REPORTS.length,
        inventoryValue: totals.value,
        lowStockItems,
        salesThisMonth: now,
        salesChangePct: changePct(num(salesBefore._sum.total), now),
      },
    };
  }

  async download(key: string, query: DownloadQueryDto, timeZone: string): Promise<StreamableFile> {
    const definition: ReportDefinition | undefined = REPORTS.find((report) => report.key === key);
    const build = REPORT_BUILDERS[key];
    if (!definition || !build) throw AppError.notFound('This report');

    const settings = await this.settings.load();
    const range = definition.usesDateRange ? resolveRange(query, timeZone) : undefined;
    const data = await build({ db: this.prisma.client, range, timeZone, settings });
    const stamp = range ? `${range.from}-to-${range.to}` : today(timeZone);
    const filename = `stockwise-${key}-${stamp}.${query.format}`;

    if (query.format === 'csv') {
      const rows = data.totals ? [...data.rows, data.totals] : data.rows;
      return file(toCsv(data.columns.map((column) => column.header), rows), filename, 'text/csv; charset=utf-8');
    }
    const pdf = await renderPdf(toPrintTable(data, settings.currency), {
      storeName: settings.storeName,
      title: definition.name,
      scope: range ? `${range.from} to ${range.to}` : `Snapshot`,
      generatedAt: `${localDateTime(new Date(), timeZone)} (${timeZone})`,
    });
    return file(pdf, filename, 'application/pdf');
  }

  /** The whole dataset as CSV, for backups and spreadsheets. */
  async export(dataset: Dataset, timeZone: string): Promise<StreamableFile> {
    const db = this.prisma.client;
    const at = (value: Date | null) => (value ? localDateTime(value, timeZone) : null);
    let headers: string[];
    let rows: (string | number | null)[][];

    switch (dataset) {
      case 'products': {
        const products = await db.product.findMany({
          include: { category: { select: { name: true } }, supplier: { select: { name: true } } },
          orderBy: { sku: 'asc' },
        });
        headers = ['SKU', 'Name', 'Category', 'Supplier', 'Unit price', 'Cost price', 'On hand', 'Reorder level', 'Status', 'Description', 'Created'];
        rows = products.map((p) => [p.sku, p.name, p.category.name, p.supplier?.name ?? null, num(p.unitPrice), num(p.costPrice), p.quantityOnHand, p.reorderLevel, p.status, p.description, at(p.createdAt)]);
        break;
      }
      case 'suppliers': {
        const suppliers = await db.supplier.findMany({ orderBy: { name: 'asc' } });
        headers = ['Name', 'Contact', 'Email', 'Phone', 'Address', 'Lead time (days)', 'Status', 'Notes', 'Created'];
        rows = suppliers.map((s) => [s.name, s.contactName, s.email, s.phone, s.address, s.leadTimeDays, s.status, s.notes, at(s.createdAt)]);
        break;
      }
      case 'customers': {
        const customers = await db.customer.findMany({ orderBy: { name: 'asc' } });
        headers = ['Name', 'Email', 'Phone', 'Address', 'Orders', 'Total spent', 'Last order', 'Notes', 'Created'];
        rows = customers.map((c) => [c.name, c.email, c.phone, c.address, c.orderCount, num(c.totalSpent), at(c.lastOrderAt), c.notes, at(c.createdAt)]);
        break;
      }
      case 'orders': {
        const orders = await db.salesOrder.findMany({
          include: { customer: { select: { name: true } }, items: { include: { product: { select: { sku: true, name: true } } } } },
          orderBy: { number: 'asc' },
        });
        headers = ['Order', 'Customer', 'Status', 'Placed', 'Fulfilled', 'Cancelled', 'SKU', 'Product', 'Quantity', 'Unit price', 'Line total', 'Order total'];
        rows = orders.flatMap((o) =>
          o.items.map((item) => [`SO-${o.number}`, o.customer?.name ?? 'Walk-in', o.status, at(o.placedAt), at(o.fulfilledAt), at(o.cancelledAt), item.product.sku, item.product.name, item.quantity, num(item.unitPrice), num(item.lineTotal), num(o.total)]),
        );
        break;
      }
      case 'purchase-orders': {
        const orders = await db.purchaseOrder.findMany({
          include: { supplier: { select: { name: true } }, items: { include: { product: { select: { sku: true, name: true } } } } },
          orderBy: { number: 'asc' },
        });
        headers = ['Purchase order', 'Supplier', 'Status', 'Created', 'Expected', 'Received', 'SKU', 'Product', 'Quantity', 'Received quantity', 'Unit cost', 'Line total', 'Order total'];
        rows = orders.flatMap((o) =>
          o.items.map((item) => [`PO-${o.number}`, o.supplier.name, o.status, at(o.createdAt), o.expectedAt?.toISOString().slice(0, 10) ?? null, at(o.receivedAt), item.product.sku, item.product.name, item.quantity, item.receivedQuantity, num(item.unitCost), num(item.lineTotal), num(o.total)]),
        );
        break;
      }
    }
    return file(toCsv(headers, rows), `stockwise-${dataset}-${today(timeZone)}.csv`, 'text/csv; charset=utf-8');
  }
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('reports')
  @ApiOperation({ summary: 'The reports library with headline figures' })
  @ApiData(ReportsOverviewView)
  overview(@TimeZone() timeZone: string): Promise<ReportsOverviewView> {
    return this.reports.overview(timeZone);
  }

  @Get('reports/:key/download')
  @Roles(...MANAGERS)
  @ApiProduces('text/csv', 'application/pdf')
  @ApiOperation({ summary: 'Download a report as CSV or PDF; period reports use `from` / `to` (manager)' })
  download(@Param('key') key: string, @Query() query: DownloadQueryDto, @TimeZone() timeZone: string): Promise<StreamableFile> {
    return this.reports.download(key, query, timeZone);
  }

  @Get('exports/:dataset')
  @Roles(...MANAGERS)
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export a whole dataset as CSV: products, suppliers, customers, orders, purchase-orders (manager)' })
  export(@Param('dataset') dataset: string, @Query() _query: ExportQueryDto, @TimeZone() timeZone: string): Promise<StreamableFile> {
    if (!DATASETS.includes(dataset as Dataset)) throw AppError.notFound('This export');
    return this.reports.export(dataset as Dataset, timeZone);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
