import { IntersectionType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ProductRefView, RefView } from '../../common/codes';
import { DateRangeQueryDto, ListQueryDto } from '../../common/pagination';
import { blankToNull, isPresent } from '../../common/text';
import type { SalesOrderStatus } from '../../generated/prisma/client';

const STATUSES = ['PENDING', 'PROCESSING', 'FULFILLED', 'CANCELLED'] as const;

export class OrderSummaryView {
  id: string;
  number: number;
  /** Display reference, e.g. SO-1042. */
  code: string;
  /** Empty for a walk-in cash sale. */
  customer: RefView | null;
  status: SalesOrderStatus;
  /** Total units across all lines. */
  itemCount: number;
  /** What the customer pays: the lines minus the bill discount. */
  total: number;
  placedAt: Date;
  fulfilledAt: Date | null;
  cancelledAt: Date | null;
}

export class OrderItemProductView extends ProductRefView {
  quantityOnHand: number;
}

export class OrderItemView {
  id: string;
  product: OrderItemProductView;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** This line's share of the bill discount. */
  discount: number;
  /** Serial number, IMEI or a note typed at the counter. */
  note: string | null;
}

export class OrderView extends OrderSummaryView {
  /** The lines added up, before the bill discount. */
  subtotal: number;
  discount: number;
  /** Set for counter sales. */
  paymentType: 'CASH' | 'UDHAAR' | null;
  /** For an udhaar sale: what the customer owed before and after it. */
  udhaar: { previousBalance: number; newBalance: number } | null;
  notes: string | null;
  items: OrderItemView[];
  createdBy: RefView | null;
}

export class OrderStatsView {
  /** Orders placed today (not cancelled), in the viewer's time zone. */
  today: number;
  todayChangePct: number | null;
  pending: number;
  processing: number;
  fulfilledThisMonth: number;
}

export class OrderListQueryDto extends IntersectionType(ListQueryDto, DateRangeQueryDto) {
  @IsOptional()
  @IsIn(['number', 'placedAt', 'total', 'itemCount'])
  sort: 'number' | 'placedAt' | 'total' | 'itemCount' = 'placedAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  override order: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @IsIn(STATUSES)
  status?: SalesOrderStatus;

  @IsOptional()
  @IsUUID()
  customerId?: string;
}

export class OrderLineDto {
  @IsUUID('all', { message: 'Choose a product.' })
  productId: string;

  @IsInt({ message: 'Use a whole number.' })
  @Min(1, { message: 'Quantity must be at least 1.' })
  @Max(1_000_000, { message: 'That quantity is too large.' })
  quantity: number;
}

export class CreateOrderDto {
  @IsUUID('all', { message: 'Choose a customer.' })
  customerId: string;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(1000, { message: 'Keep the notes under 1,000 characters.' })
  notes?: string | null;

  /** One line per product; the price is the product's price at the moment of ordering. */
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product.' })
  @ArrayMaxSize(200, { message: 'An order can have at most 200 lines.' })
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items: OrderLineDto[];
}
