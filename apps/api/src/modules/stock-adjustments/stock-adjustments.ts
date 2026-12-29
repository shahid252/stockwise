import { Body, Controller, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, IntersectionType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, NotEquals, ValidateIf } from 'class-validator';
import { adjustmentCode, numberFromSearch, PRODUCT_REF_SELECT, ProductRefView, REF_SELECT, RefView } from '../../common/codes';
import { CurrentUser, MANAGERS, Roles, TimeZone } from '../../common/decorators';
import { AppError } from '../../common/errors';
import { DateRangeQueryDto, ListQueryDto, Page, pageArgs } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { ApiData, ApiPage } from '../../common/swagger';
import { blankToNull, isPresent } from '../../common/text';
import { addDays, dayStart, optionalRange, resolveRange, today } from '../../common/time';
import { PrismaService, type Tx } from '../../database/prisma.service';
import type { AdjustmentReason, AdjustmentStatus, Prisma } from '../../generated/prisma/client';
import { StockService } from '../inventory/stock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { nextNumber } from '../../common/numbers';

const REASONS = ['STOCK_RECEIVED', 'DAMAGED_GOODS', 'COUNT_CORRECTION', 'CUSTOMER_RETURN', 'THEFT_OR_LOSS', 'OTHER'] as const;

/** Which reasons fit which direction. Count corrections and "other" go either way. */
const ADDS: AdjustmentReason[] = ['STOCK_RECEIVED', 'CUSTOMER_RETURN', 'COUNT_CORRECTION', 'OTHER'];
const REMOVES: AdjustmentReason[] = ['DAMAGED_GOODS', 'THEFT_OR_LOSS', 'COUNT_CORRECTION', 'OTHER'];

export class AdjustmentView {
  id: string;
  number: number;
  /** Display reference, e.g. ADJ-1090. */
  code: string;
  product: ProductRefView;
  reason: AdjustmentReason;
  /** Signed: positive adds stock, negative removes it. */
  quantity: number;
  note: string | null;
  /** PENDING waits for a manager; APPROVED has changed stock; REJECTED never will. */
  status: AdjustmentStatus;
  createdBy: RefView | null;
  reviewedBy: RefView | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export class AdjustmentStatsView {
  /** Recorded today, any status. */
  today: number;
  /** Units added by approved adjustments recorded in the period. */
  unitsAdded: number;
  /** Units removed by approved adjustments recorded in the period (a positive number). */
  unitsRemoved: number;
  awaitingReview: number;
}

export class AdjustmentListQueryDto extends IntersectionType(ListQueryDto, DateRangeQueryDto) {
  @IsOptional()
  @IsIn(['number', 'createdAt', 'quantity'])
  sort: 'number' | 'createdAt' | 'quantity' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  override order: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'])
  status?: AdjustmentStatus;

  @IsOptional()
  @IsIn(REASONS)
  reason?: AdjustmentReason;

  @IsOptional()
  @IsUUID()
  productId?: string;
}

export class CreateAdjustmentDto {
  @IsUUID('all', { message: 'Choose a product.' })
  productId: string;

  @IsIn(REASONS, { message: 'Choose a reason.' })
  reason: AdjustmentReason;

  /** Signed and never zero: positive adds stock, negative removes it. */
  @IsInt({ message: 'Use a whole number.' })
  @NotEquals(0, { message: 'The quantity cannot be zero.' })
  @Min(-1_000_000, { message: 'That quantity is too large.' })
  @Max(1_000_000, { message: 'That quantity is too large.' })
  quantity: number;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(500, { message: 'Keep the note under 500 characters.' })
  note?: string | null;
}

const INCLUDE = {
  product: { select: PRODUCT_REF_SELECT },
  createdBy: { select: REF_SELECT },
  reviewedBy: { select: REF_SELECT },
} as const satisfies Prisma.StockAdjustmentInclude;
type AdjustmentRow = Prisma.StockAdjustmentGetPayload<{ include: typeof INCLUDE }>;

const toView = (row: AdjustmentRow): AdjustmentView => ({
  id: row.id,
  number: row.number,
  code: adjustmentCode(row.number),
  product: row.product,
  reason: row.reason,
  quantity: row.quantity,
  note: row.note,
  status: row.status,
  createdBy: row.createdBy,
  reviewedBy: row.reviewedBy,
  reviewedAt: row.reviewedAt,
  createdAt: row.createdAt,
});

@Injectable()
export class StockAdjustmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: AdjustmentListQueryDto, timeZone: string): Promise<Page<AdjustmentView>> {
    const createdAt = optionalRange(query, timeZone);
    const number = query.search ? numberFromSearch(query.search, 'ADJ') : null;
    const where: Prisma.StockAdjustmentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.reason ? { reason: query.reason } : {}),
      ...(query.productId ? { productId: query.productId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.search
        ? {
            OR: [
              ...(number !== null ? [{ number }] : []),
              { product: { name: { contains: query.search, mode: 'insensitive' } } },
              { product: { sku: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.stockAdjustment.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ [query.sort]: query.order }, { number: query.order }],
        ...pageArgs(query),
      }),
      this.prisma.client.stockAdjustment.count({ where }),
    ]);
    return new Page(rows.map(toView), total, query);
  }

  async stats(query: DateRangeQueryDto, timeZone: string): Promise<AdjustmentStatsView> {
    const range = resolveRange(query, timeZone);
    const day = today(timeZone);
    const approvedInRange: Prisma.StockAdjustmentWhereInput = {
      status: 'APPROVED',
      createdAt: { gte: range.start, lt: range.end },
    };
    const [todayCount, added, removed, awaitingReview] = await Promise.all([
      this.prisma.client.stockAdjustment.count({
        where: { createdAt: { gte: dayStart(day, timeZone), lt: dayStart(addDays(day, 1), timeZone) } },
      }),
      this.prisma.client.stockAdjustment.aggregate({ where: { ...approvedInRange, quantity: { gt: 0 } }, _sum: { quantity: true } }),
      this.prisma.client.stockAdjustment.aggregate({ where: { ...approvedInRange, quantity: { lt: 0 } }, _sum: { quantity: true } }),
      this.prisma.client.stockAdjustment.count({ where: { status: 'PENDING' } }),
    ]);
    return {
      today: todayCount,
      unitsAdded: added._sum.quantity ?? 0,
      unitsRemoved: Math.abs(removed._sum.quantity ?? 0),
      awaitingReview,
    };
  }

  /**
   * Record an adjustment. Managers and admins change stock at once; staff adjustments wait for
   * a manager's review and change nothing until approved.
   */
  async create(dto: CreateAdjustmentDto, user: AuthUser): Promise<AdjustmentView> {
    const allowed = dto.quantity > 0 ? ADDS : REMOVES;
    if (!allowed.includes(dto.reason)) {
      throw AppError.field('reason', dto.quantity > 0 ? 'This reason only applies when removing stock.' : 'This reason only applies when adding stock.');
    }
    const appliesNow = MANAGERS.includes(user.role);

    const id = await this.prisma.transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: dto.productId } });
      if (!product) throw AppError.field('productId', 'Choose an existing product.');
      if (product.status !== 'ACTIVE') throw AppError.field('productId', `${product.name} is archived. Restore it before adjusting its stock.`);
      // Refuse an impossible removal now rather than at review time.
      if (dto.quantity < 0 && product.quantityOnHand + dto.quantity < 0) {
        throw AppError.insufficientStock(`Only ${product.quantityOnHand} of ${product.name} on hand.`, [
          { field: 'quantity', productId: product.id, available: product.quantityOnHand, requested: -dto.quantity, message: `Only ${product.quantityOnHand} on hand.` },
        ]);
      }

      const adjustment = await tx.stockAdjustment.create({
        data: {
          workspaceId: product.workspaceId,
          number: await nextNumber(tx, 'adjustment'),
          productId: product.id,
          reason: dto.reason,
          quantity: dto.quantity,
          note: dto.note ?? null,
          createdById: user.id,
          status: appliesNow ? 'APPROVED' : 'PENDING',
          ...(appliesNow ? { reviewedById: user.id, reviewedAt: new Date() } : {}),
        },
      });

      if (appliesNow) {
        await this.applyStock(tx, adjustment.id, user.id);
      } else {
        await this.notifications.broadcast(
          tx,
          {
            type: 'ADJUSTMENT_REVIEW',
            title: `${adjustmentCode(adjustment.number)} needs review`,
            message: `${user.name} recorded ${dto.quantity > 0 ? '+' : ''}${dto.quantity} for ${product.name}.`,
            link: `/stock-adjustments?status=PENDING`,
          },
          { roles: MANAGERS, exceptUserId: user.id },
        );
      }
      return adjustment.id;
    });
    return this.get(id);
  }

  async review(id: string, decision: 'approve' | 'reject', user: AuthUser): Promise<AdjustmentView> {
    await this.prisma.transaction(async (tx) => {
      const { count } = await tx.stockAdjustment.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: decision === 'approve' ? 'APPROVED' : 'REJECTED', reviewedById: user.id, reviewedAt: new Date() },
      });
      if (count === 0) {
        const existing = await tx.stockAdjustment.findUnique({ where: { id }, select: { status: true } });
        if (!existing) throw AppError.notFound('This adjustment');
        throw AppError.invalidState(`This adjustment was already ${existing.status === 'APPROVED' ? 'approved' : 'rejected'}.`);
      }
      if (decision === 'approve') await this.applyStock(tx, id, user.id);
    });
    return this.get(id);
  }

  private async get(id: string): Promise<AdjustmentView> {
    const row = await this.prisma.client.stockAdjustment.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw AppError.notFound('This adjustment');
    return toView(row);
  }

  private async applyStock(tx: Tx, adjustmentId: string, userId: string): Promise<void> {
    const adjustment = await tx.stockAdjustment.findUniqueOrThrow({ where: { id: adjustmentId } });
    await this.stock.apply(tx, [
      {
        productId: adjustment.productId,
        quantity: adjustment.quantity,
        type: 'ADJUSTMENT',
        reason: adjustment.reason,
        adjustmentId: adjustment.id,
        userId,
      },
    ]);
  }
}

@ApiTags('Stock adjustments')
@ApiBearerAuth()
@Controller('stock-adjustments')
export class StockAdjustmentsController {
  constructor(private readonly adjustments: StockAdjustmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Adjustment log; filter by status, reason, product and date' })
  @ApiPage(AdjustmentView)
  list(@Query() query: AdjustmentListQueryDto, @TimeZone() timeZone: string): Promise<Page<AdjustmentView>> {
    return this.adjustments.list(query, timeZone);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures; units added / removed cover the period' })
  @ApiData(AdjustmentStatsView)
  stats(@Query() query: DateRangeQueryDto, @TimeZone() timeZone: string): Promise<AdjustmentStatsView> {
    return this.adjustments.stats(query, timeZone);
  }

  @Post()
  @ApiOperation({ summary: 'Record an adjustment (applies at once for managers; staff adjustments wait for review)' })
  @ApiData(AdjustmentView, { status: 201 })
  create(@Body() dto: CreateAdjustmentDto, @CurrentUser() user: AuthUser): Promise<AdjustmentView> {
    return this.adjustments.create(dto, user);
  }

  @Post(':id/approve')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve a pending adjustment and apply it to stock (manager)' })
  @ApiData(AdjustmentView)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<AdjustmentView> {
    return this.adjustments.review(id, 'approve', user);
  }

  @Post(':id/reject')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject a pending adjustment; stock is not changed (manager)' })
  @ApiData(AdjustmentView)
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<AdjustmentView> {
    return this.adjustments.review(id, 'reject', user);
  }
}

@Module({ controllers: [StockAdjustmentsController], providers: [StockAdjustmentsService] })
export class StockAdjustmentsModule {}
