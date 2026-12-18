import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { TimeZone } from '../../common/decorators';
import { DateRangeQueryDto, ListQueryDto, Page, pageArgs } from '../../common/pagination';
import { ApiPage } from '../../common/swagger';
import { optionalRange } from '../../common/time';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma, StockMovementType } from '../../generated/prisma/client';
import { MOVEMENT_INCLUDE, StockMovementView, toMovementView } from './movement.view';

const TYPES = ['OPENING_BALANCE', 'PURCHASE_RECEIPT', 'SALE', 'ADJUSTMENT'] as const;

export class MovementListQueryDto extends IntersectionType(ListQueryDto, DateRangeQueryDto) {
  @IsOptional()
  @IsIn(['createdAt'])
  sort = 'createdAt' as const;

  /** Newest first unless asked otherwise. */
  @IsOptional()
  @IsIn(['asc', 'desc'])
  override order: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsIn(TYPES)
  type?: StockMovementType;
}

/** Ledger reads shared by `/stock-movements` and `/products/:id/movements`. */
export async function listMovements(
  prisma: PrismaService,
  query: MovementListQueryDto,
  timeZone: string,
): Promise<Page<StockMovementView>> {
  const createdAt = optionalRange(query, timeZone);
  const where: Prisma.StockMovementWhereInput = {
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.client.stockMovement.findMany({
      where,
      include: MOVEMENT_INCLUDE,
      orderBy: [{ createdAt: query.order }, { id: query.order }],
      ...pageArgs(query),
    }),
    prisma.client.stockMovement.count({ where }),
  ]);
  return new Page(rows.map(toMovementView), total, query);
}

@ApiTags('Stock')
@ApiBearerAuth()
@Controller('stock-movements')
export class StockMovementsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'The stock ledger: every change to every product, filterable' })
  @ApiPage(StockMovementView)
  list(@Query() query: MovementListQueryDto, @TimeZone() timeZone: string): Promise<Page<StockMovementView>> {
    return listMovements(this.prisma, query, timeZone);
  }
}
