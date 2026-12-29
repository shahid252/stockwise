import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { MANAGERS, Roles, TimeZone } from '../../common/decorators';
import { AppError } from '../../common/errors';
import { ListQueryDto, Page, pageArgs } from '../../common/pagination';
import { ApiData, ApiPage } from '../../common/swagger';
import { blankToNull, isPresent, lowerBlankToNull, trim } from '../../common/text';
import { addDays, toDateOnly, today } from '../../common/time';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma, Supplier, SupplierStatus } from '../../generated/prisma/client';
import { SettingsService } from '../settings/settings.service';
import { AWAITING_DELIVERY_STATUSES, OPEN_PO_STATUSES, stockWhere } from '../inventory/stock-rules';
import { workspaceContext } from '../../common/workspace-context';

export class SupplierView {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  leadTimeDays: number | null;
  status: SupplierStatus;
  notes: string | null;
  productCount: number;
  openPurchaseOrderCount: number;
  lastDeliveryAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class SupplierStatsView {
  active: number;
  total: number;
  openPurchaseOrders: number;
  /** Awaiting delivery and expected within the next 7 days (overdue included). */
  arrivingSoon: number;
  avgLeadTimeDays: number | null;
  /** Active products at or below their reorder level that have a supplier. */
  productsDueToReorder: number;
}

export class SupplierListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsIn(['name', 'leadTimeDays', 'productCount', 'createdAt'])
  sort: 'name' | 'leadTimeDays' | 'productCount' | 'createdAt' = 'name';

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: SupplierStatus;
}

export class UpdateSupplierDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the supplier name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name?: string;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(120, { message: 'Keep the contact name under 120 characters.' })
  contactName?: string | null;

  @Transform(lowerBlankToNull)
  @ValidateIf(isPresent)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email?: string | null;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(40, { message: 'Keep the phone number under 40 characters.' })
  phone?: string | null;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(300, { message: 'Keep the address under 300 characters.' })
  address?: string | null;

  @ValidateIf(isPresent)
  @IsInt({ message: 'Use a whole number of days.' })
  @Min(0, { message: 'Lead time cannot be negative.' })
  @Max(365, { message: 'Lead time cannot exceed 365 days.' })
  leadTimeDays?: number | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: SupplierStatus;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(1000, { message: 'Keep the notes under 1,000 characters.' })
  notes?: string | null;
}

export class CreateSupplierDto extends UpdateSupplierDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the supplier name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  declare name: string;
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private async views(suppliers: Supplier[]): Promise<SupplierView[]> {
    const ids = suppliers.map((supplier) => supplier.id);
    if (ids.length === 0) return [];
    const [products, openPos, deliveries] = await Promise.all([
      this.prisma.client.product.groupBy({ by: ['supplierId'], where: { supplierId: { in: ids } }, _count: { _all: true } }),
      this.prisma.client.purchaseOrder.groupBy({
        by: ['supplierId'],
        where: { supplierId: { in: ids }, status: { in: [...OPEN_PO_STATUSES] } },
        _count: { _all: true },
      }),
      this.prisma.client.purchaseOrder.groupBy({
        by: ['supplierId'],
        where: { supplierId: { in: ids }, status: 'RECEIVED' },
        _max: { receivedAt: true },
      }),
    ]);
    const productCount = new Map(products.map((row) => [row.supplierId, row._count._all]));
    const openCount = new Map(openPos.map((row) => [row.supplierId, row._count._all]));
    const lastDelivery = new Map(deliveries.map((row) => [row.supplierId, row._max.receivedAt]));
    return suppliers.map((supplier) => ({
      id: supplier.id,
      name: supplier.name,
      contactName: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
      leadTimeDays: supplier.leadTimeDays,
      status: supplier.status,
      notes: supplier.notes,
      productCount: productCount.get(supplier.id) ?? 0,
      openPurchaseOrderCount: openCount.get(supplier.id) ?? 0,
      lastDeliveryAt: lastDelivery.get(supplier.id) ?? null,
      createdAt: supplier.createdAt,
      updatedAt: supplier.updatedAt,
    }));
  }

  async list(query: SupplierListQueryDto): Promise<Page<SupplierView>> {
    const where: Prisma.SupplierWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { contactName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.SupplierOrderByWithRelationInput =
      query.sort === 'productCount'
        ? { products: { _count: query.order } }
        : query.sort === 'leadTimeDays'
          ? { leadTimeDays: { sort: query.order, nulls: 'last' } }
          : { [query.sort]: query.order };
    const [rows, total] = await Promise.all([
      this.prisma.client.supplier.findMany({ where, orderBy: [orderBy, { id: 'asc' }], ...pageArgs(query) }),
      this.prisma.client.supplier.count({ where }),
    ]);
    return new Page(await this.views(rows), total, query);
  }

  async get(id: string): Promise<SupplierView> {
    const supplier = await this.prisma.client.supplier.findUnique({ where: { id } });
    if (!supplier) throw AppError.notFound('This supplier');
    return (await this.views([supplier]))[0]!;
  }

  async stats(timeZone: string): Promise<SupplierStatsView> {
    const settings = await this.settings.load();
    const soon = toDateOnly(addDays(today(timeZone), 7));
    const [active, total, openPurchaseOrders, arrivingSoon, lead, productsDueToReorder] = await Promise.all([
      this.prisma.client.supplier.count({ where: { status: 'ACTIVE' } }),
      this.prisma.client.supplier.count(),
      this.prisma.client.purchaseOrder.count({ where: { status: { in: [...OPEN_PO_STATUSES] } } }),
      this.prisma.client.purchaseOrder.count({
        where: { status: { in: [...AWAITING_DELIVERY_STATUSES] }, expectedAt: { lte: soon } },
      }),
      this.prisma.client.supplier.aggregate({
        where: { status: 'ACTIVE', leadTimeDays: { not: null } },
        _avg: { leadTimeDays: true },
      }),
      this.prisma.client.product.count({
        where: {
          status: 'ACTIVE',
          supplierId: { not: null },
          ...stockWhere('ATTENTION', settings.defaultReorderThreshold, this.prisma.client.product.fields.reorderLevel),
        },
      }),
    ]);
    const avg = lead._avg.leadTimeDays;
    return {
      active,
      total,
      openPurchaseOrders,
      arrivingSoon,
      avgLeadTimeDays: avg === null ? null : Math.round(avg * 10) / 10,
      productsDueToReorder,
    };
  }

  async create(dto: CreateSupplierDto): Promise<SupplierView> {
    await this.assertNameFree(dto.name);
    const supplier = await this.prisma.client.supplier.create({
      data: {
        workspaceId: workspaceContext.require(),
        name: dto.name,
        contactName: dto.contactName ?? null,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        leadTimeDays: dto.leadTimeDays ?? null,
        status: dto.status ?? 'ACTIVE',
        notes: dto.notes ?? null,
      },
    });
    return (await this.views([supplier]))[0]!;
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierView> {
    const existing = await this.prisma.client.supplier.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('This supplier');
    if (dto.name !== undefined) await this.assertNameFree(dto.name, id);
    const supplier = await this.prisma.client.supplier.update({
      where: { id },
      data: {
        name: dto.name,
        contactName: dto.contactName,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
        leadTimeDays: dto.leadTimeDays,
        status: dto.status,
        notes: dto.notes,
      },
    });
    return (await this.views([supplier]))[0]!;
  }

  async remove(id: string): Promise<void> {
    const supplier = await this.prisma.client.supplier.findUnique({
      where: { id },
      include: { _count: { select: { purchaseOrders: true } } },
    });
    if (!supplier) throw AppError.notFound('This supplier');
    if (supplier._count.purchaseOrders > 0) {
      throw AppError.conflict(
        `${supplier.name} has purchase orders on record and cannot be deleted. Deactivate the supplier instead.`,
      );
    }
    // Products keep existing; they simply no longer have a preferred supplier.
    await this.prisma.client.supplier.delete({ where: { id } });
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.client.supplier.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) {
      const message = 'A supplier with this name already exists.';
      throw AppError.conflict(message, [{ field: 'name', message }]);
    }
  }
}

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: 'Supplier directory' })
  @ApiPage(SupplierView)
  list(@Query() query: SupplierListQueryDto): Promise<Page<SupplierView>> {
    return this.suppliers.list(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures for the suppliers page' })
  @ApiData(SupplierStatsView)
  stats(@TimeZone() timeZone: string): Promise<SupplierStatsView> {
    return this.suppliers.stats(timeZone);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One supplier' })
  @ApiData(SupplierView)
  get(@Param('id', ParseUUIDPipe) id: string): Promise<SupplierView> {
    return this.suppliers.get(id);
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Add a supplier (manager)' })
  @ApiData(SupplierView, { status: 201 })
  create(@Body() dto: CreateSupplierDto): Promise<SupplierView> {
    return this.suppliers.create(dto);
  }

  @Patch(':id')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Edit, deactivate or reactivate a supplier (manager)' })
  @ApiData(SupplierView)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto): Promise<SupplierView> {
    return this.suppliers.update(id, dto);
  }

  @Delete(':id')
  @Roles(...MANAGERS)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a supplier with no purchase orders (manager)' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.suppliers.remove(id);
  }
}

@Module({ controllers: [SuppliersController], providers: [SuppliersService] })
export class SuppliersModule {}
