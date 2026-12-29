import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { TimeZone } from '../../common/decorators';
import { AppError } from '../../common/errors';
import { num, round2 } from '../../common/money';
import { ListQueryDto, Page, pageArgs } from '../../common/pagination';
import { ApiData, ApiPage } from '../../common/swagger';
import { blankToNull, isPresent, lowerBlankToNull, trim } from '../../common/text';
import { dayStart, monthStart, today } from '../../common/time';
import { type Db, PrismaService } from '../../database/prisma.service';
import type { Customer, Prisma } from '../../generated/prisma/client';
import { workspaceContext } from '../../common/workspace-context';

export type CustomerType = 'NEW' | 'RETURNING';

export class CustomerView {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: Date | null;
  /** What the customer owes on udhaar now; null if they have never taken udhaar. */
  udhaarBalance: number | null;
  /** NEW = at most one order; RETURNING = two or more. Cancelled orders do not count. */
  type: CustomerType;
  createdAt: Date;
  updatedAt: Date;
}

export class CustomerStatsView {
  total: number;
  /** Share of customers with an order who have ordered more than once, 0–100. */
  returningPct: number | null;
  avgOrderValue: number | null;
  newThisMonth: number;
}

export function toCustomerView(customer: Customer, udhaarBalance: number | null = null): CustomerView {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    address: customer.address,
    notes: customer.notes,
    orderCount: customer.orderCount,
    totalSpent: num(customer.totalSpent),
    lastOrderAt: customer.lastOrderAt,
    udhaarBalance,
    type: customer.orderCount >= 2 ? 'RETURNING' : 'NEW',
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

/** Recompute a customer's order figures from their non-cancelled orders. */
export async function refreshCustomerTotals(db: Db, customerId: string): Promise<void> {
  const totals = await db.salesOrder.aggregate({
    where: { customerId, status: { not: 'CANCELLED' } },
    _count: { _all: true },
    _sum: { total: true },
    _max: { placedAt: true },
  });
  await db.customer.update({
    where: { id: customerId },
    data: {
      orderCount: totals._count._all,
      totalSpent: totals._sum.total ?? 0,
      lastOrderAt: totals._max.placedAt,
    },
  });
}

export class CustomerListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsIn(['name', 'orderCount', 'totalSpent', 'lastOrderAt', 'createdAt'])
  sort: 'name' | 'orderCount' | 'totalSpent' | 'lastOrderAt' | 'createdAt' = 'name';

  @IsOptional()
  @IsIn(['NEW', 'RETURNING'])
  type?: CustomerType;
}

export class UpdateCustomerDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the customer’s name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name?: string;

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

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(1000, { message: 'Keep the notes under 1,000 characters.' })
  notes?: string | null;
}

export class CreateCustomerDto extends UpdateCustomerDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the customer’s name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  declare name: string;
}

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: CustomerListQueryDto): Promise<Page<CustomerView>> {
    const where: Prisma.CustomerWhereInput = {
      ...(query.type === 'NEW' ? { orderCount: { lte: 1 } } : {}),
      ...(query.type === 'RETURNING' ? { orderCount: { gte: 2 } } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.CustomerOrderByWithRelationInput =
      query.sort === 'lastOrderAt'
        ? { lastOrderAt: { sort: query.order, nulls: 'last' } }
        : { [query.sort]: query.order };
    const [rows, total] = await Promise.all([
      this.prisma.client.customer.findMany({ where, orderBy: [orderBy, { id: 'asc' }], ...pageArgs(query) }),
      this.prisma.client.customer.count({ where }),
    ]);
    const sums = await this.prisma.client.customerLedgerEntry.groupBy({
      by: ['customerId'],
      where: { customerId: { in: rows.map((row) => row.id) } },
      _sum: { amount: true },
    });
    const owed = new Map(sums.map((row) => [row.customerId, round2(num(row._sum.amount))]));
    return new Page(rows.map((row) => toCustomerView(row, owed.get(row.id) ?? null)), total, query);
  }

  async get(id: string): Promise<CustomerView> {
    const customer = await this.prisma.client.customer.findUnique({ where: { id } });
    if (!customer) throw AppError.notFound('This customer');
    return toCustomerView(customer);
  }

  async stats(timeZone: string): Promise<CustomerStatsView> {
    const [total, withOrders, returning, orders, newThisMonth] = await Promise.all([
      this.prisma.client.customer.count(),
      this.prisma.client.customer.count({ where: { orderCount: { gte: 1 } } }),
      this.prisma.client.customer.count({ where: { orderCount: { gte: 2 } } }),
      this.prisma.client.salesOrder.aggregate({ where: { status: { not: 'CANCELLED' } }, _avg: { total: true } }),
      this.prisma.client.customer.count({
        where: { createdAt: { gte: dayStart(monthStart(today(timeZone)), timeZone) } },
      }),
    ]);
    const avg = orders._avg.total;
    return {
      total,
      returningPct: withOrders === 0 ? null : Math.round((returning / withOrders) * 1000) / 10,
      avgOrderValue: avg === null ? null : round2(num(avg)),
      newThisMonth,
    };
  }

  async create(dto: CreateCustomerDto): Promise<CustomerView> {
    if (dto.email) await this.assertEmailFree(dto.email);
    return toCustomerView(
      await this.prisma.client.customer.create({
        data: {
          workspaceId: workspaceContext.require(),
          name: dto.name,
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          address: dto.address ?? null,
          notes: dto.notes ?? null,
        },
      }),
    );
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<CustomerView> {
    await this.get(id);
    if (dto.email) await this.assertEmailFree(dto.email, id);
    return toCustomerView(
      await this.prisma.client.customer.update({
        where: { id },
        data: { name: dto.name, email: dto.email, phone: dto.phone, address: dto.address, notes: dto.notes },
      }),
    );
  }

  async remove(id: string): Promise<void> {
    const customer = await this.prisma.client.customer.findUnique({
      where: { id },
      include: { _count: { select: { orders: true } } },
    });
    if (!customer) throw AppError.notFound('This customer');
    if (customer._count.orders > 0) {
      throw AppError.conflict(`${customer.name} has orders on record, so they cannot be deleted.`);
    }
    await this.prisma.client.customer.delete({ where: { id } });
  }

  private async assertEmailFree(email: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.client.customer.findFirst({ where: { email }, select: { id: true } });
    if (clash && clash.id !== exceptId) {
      const message = 'Another customer already uses this email.';
      throw AppError.conflict(message, [{ field: 'email', message }]);
    }
  }
}

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'Customers with order counts and spend' })
  @ApiPage(CustomerView)
  list(@Query() query: CustomerListQueryDto): Promise<Page<CustomerView>> {
    return this.customers.list(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures for the customers page' })
  @ApiData(CustomerStatsView)
  stats(@TimeZone() timeZone: string): Promise<CustomerStatsView> {
    return this.customers.stats(timeZone);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One customer' })
  @ApiData(CustomerView)
  get(@Param('id', ParseUUIDPipe) id: string): Promise<CustomerView> {
    return this.customers.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Add a customer' })
  @ApiData(CustomerView, { status: 201 })
  create(@Body() dto: CreateCustomerDto): Promise<CustomerView> {
    return this.customers.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a customer' })
  @ApiData(CustomerView)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto): Promise<CustomerView> {
    return this.customers.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a customer who has no orders' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.customers.remove(id);
  }
}

@Module({ controllers: [CustomersController], providers: [CustomersService] })
export class CustomersModule {}
