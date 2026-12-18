import { IntersectionType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ProductRefView, RefView } from '../../common/codes';
import { DATE_PATTERN, DateRangeQueryDto, ListQueryDto } from '../../common/pagination';
import { blankToNull, isPresent } from '../../common/text';
import type { PurchaseOrderStatus } from '../../generated/prisma/client';

const STATUSES = ['DRAFT', 'CONFIRMED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'] as const;

export class PurchaseOrderSummaryView {
  id: string;
  number: number;
  /** Display reference, e.g. PO-1048. */
  code: string;
  supplier: RefView;
  status: PurchaseOrderStatus;
  /** Total units ordered across all lines. */
  itemCount: number;
  total: number;
  /** Expected delivery date, `YYYY-MM-DD`. */
  expectedAt: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  receivedAt: Date | null;
  cancelledAt: Date | null;
}

export class PurchaseOrderItemView {
  id: string;
  product: ProductRefView;
  quantity: number;
  receivedQuantity: number;
  unitCost: number;
  lineTotal: number;
}

export class PurchaseOrderView extends PurchaseOrderSummaryView {
  notes: string | null;
  items: PurchaseOrderItemView[];
  createdBy: RefView | null;
}

export class PurchaseOrderStatsView {
  /** Draft, confirmed or in transit. */
  open: number;
  suppliersWithOpen: number;
  /** Confirmed or in transit. */
  awaitingDelivery: number;
  /** Awaiting delivery and expected within the next 7 days (overdue included). */
  dueThisWeek: number;
  unitsOnOrder: number;
  /** Total of purchase orders confirmed this month and not cancelled. */
  spendThisMonth: number;
}

export class PurchaseOrderListQueryDto extends IntersectionType(ListQueryDto, DateRangeQueryDto) {
  @IsOptional()
  @IsIn(['number', 'createdAt', 'expectedAt', 'total', 'itemCount'])
  sort: 'number' | 'createdAt' | 'expectedAt' | 'total' | 'itemCount' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  override order: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @IsIn(STATUSES)
  status?: PurchaseOrderStatus;

  @IsOptional()
  @IsUUID()
  supplierId?: string;
}

export class PurchaseOrderLineDto {
  @IsUUID('all', { message: 'Choose a product.' })
  productId: string;

  @IsInt({ message: 'Use a whole number.' })
  @Min(1, { message: 'Quantity must be at least 1.' })
  @Max(1_000_000, { message: 'That quantity is too large.' })
  quantity: number;

  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }, { message: 'Enter a cost with at most two decimals.' })
  @Min(0, { message: 'The cost cannot be negative.' })
  @Max(9_999_999.99, { message: 'That cost is too large.' })
  unitCost: number;
}

export class SavePurchaseOrderDto {
  @IsUUID('all', { message: 'Choose a supplier.' })
  supplierId: string;

  /** Expected delivery date, `YYYY-MM-DD`. */
  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @Matches(DATE_PATTERN, { message: 'Enter the expected date as YYYY-MM-DD.' })
  expectedAt?: string | null;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(1000, { message: 'Keep the notes under 1,000 characters.' })
  notes?: string | null;

  /** On update the lines replace the existing ones. */
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product.' })
  @ArrayMaxSize(200, { message: 'A purchase order can have at most 200 lines.' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderLineDto)
  items: PurchaseOrderLineDto[];
}

export class ReceiveLineDto {
  @IsUUID()
  itemId: string;

  @IsInt({ message: 'Use a whole number.' })
  @Min(0, { message: 'The received quantity cannot be negative.' })
  @Max(1_000_000)
  receivedQuantity: number;
}

export class ReceivePurchaseOrderDto {
  /** Quantity that arrived per line. Lines left out are received in full. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  items: ReceiveLineDto[] = [];
}
