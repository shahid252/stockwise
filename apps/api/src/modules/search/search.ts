import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { numberFromSearch, orderCode, purchaseOrderCode } from '../../common/codes';
import { trim } from '../../common/text';
import { PrismaService } from '../../database/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { stockStatus } from '../inventory/stock-rules';

const LIMIT = 5;

class SearchQueryDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type something to search for.' })
  @MaxLength(100)
  q: string;
}

export class SearchResultsView {
  products: { id: string; sku: string; name: string; stockStatus: string; quantityOnHand: number }[];
  orders: { id: string; code: string; customerName: string; status: string }[];
  purchaseOrders: { id: string; code: string; supplierName: string; status: string }[];
  suppliers: { id: string; name: string }[];
  customers: { id: string; name: string; email: string | null }[];
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Up to five matches of each kind, for the ⌘K palette. */
  async search(term: string): Promise<SearchResultsView> {
    const db = this.prisma.client;
    const contains = { contains: term, mode: 'insensitive' as const };
    const orderNumber = numberFromSearch(term, 'SO');
    const poNumber = numberFromSearch(term, 'PO');
    const [settings, products, orders, purchaseOrders, suppliers, customers] = await Promise.all([
      this.settings.load(),
      db.product.findMany({
        where: { OR: [{ name: contains }, { sku: contains }] },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
        take: LIMIT,
      }),
      db.salesOrder.findMany({
        where: { OR: [...(orderNumber !== null ? [{ number: orderNumber }] : []), { customer: { name: contains } }] },
        include: { customer: { select: { name: true } } },
        orderBy: { placedAt: 'desc' },
        take: LIMIT,
      }),
      db.purchaseOrder.findMany({
        where: { OR: [...(poNumber !== null ? [{ number: poNumber }] : []), { supplier: { name: contains } }] },
        include: { supplier: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: LIMIT,
      }),
      db.supplier.findMany({ where: { OR: [{ name: contains }, { contactName: contains }] }, orderBy: { name: 'asc' }, take: LIMIT }),
      db.customer.findMany({ where: { OR: [{ name: contains }, { email: contains }] }, orderBy: { name: 'asc' }, take: LIMIT }),
    ]);
    return {
      products: products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        quantityOnHand: p.quantityOnHand,
        stockStatus: stockStatus(p.quantityOnHand, p.reorderLevel, settings.defaultReorderThreshold),
      })),
      orders: orders.map((o) => ({ id: o.id, code: orderCode(o.number), customerName: o.customer?.name ?? 'Walk-in', status: o.status })),
      purchaseOrders: purchaseOrders.map((o) => ({ id: o.id, code: purchaseOrderCode(o.number), supplierName: o.supplier.name, status: o.status })),
      suppliers: suppliers.map((s) => ({ id: s.id, name: s.name })),
      customers: customers.map((c) => ({ id: c.id, name: c.name, email: c.email })),
    };
  }
}

@ApiTags('Search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Search products, orders, purchase orders, suppliers and customers' })
  search(@Query() query: SearchQueryDto): Promise<SearchResultsView> {
    return this.searchService.search(query.q);
  }
}

@Module({ controllers: [SearchController], providers: [SearchService] })
export class SearchModule {}
