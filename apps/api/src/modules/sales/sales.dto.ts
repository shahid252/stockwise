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
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MAX_MONEY = 9_999_999.99;
const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false } as const;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SaleItemDto {
  @IsUUID()
  productId: string;

  @IsInt({ message: 'Enter a whole number of units.' })
  @Min(1, { message: 'Sell at least 1 unit.' })
  @Max(100_000, { message: 'That quantity is too large.' })
  quantity: number;

  /** The price the screen showed. The sale is refused if the product's price has changed since. */
  @IsNumber(money, { message: 'Enter a price with at most two decimals.' })
  @Min(0)
  @Max(MAX_MONEY)
  expectedUnitPrice: number;

  /** Serial number, IMEI or a note for this line. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200, { message: 'Keep the note under 200 characters.' })
  note?: string;
}

export class CreateSaleDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product to the cart.' })
  @ArrayMaxSize(100, { message: 'A sale can have at most 100 different products.' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items: SaleItemDto[];

  /** Discount on the whole bill, in rupees. */
  @IsOptional()
  @IsNumber(money, { message: 'Enter a discount with at most two decimals.' })
  @Min(0, { message: 'The discount cannot be negative.' })
  @Max(MAX_MONEY)
  discount?: number;

  @IsIn(['CASH', 'UDHAAR'], { message: 'Choose how the customer is paying.' })
  paymentType: 'CASH' | 'UDHAAR';

  /** Required for udhaar; a cash sale is a walk-in sale and needs no customer. */
  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** Made by the screen once per sale. Sending the same key again returns the same sale. */
  @Transform(trim)
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  idempotencyKey: string;
}

export class SaleProductQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  q: string = '';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit: number = 12;
}

/** What the counter needs to know about a product. */
export class SaleProductView {
  id: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantityOnHand: number;
  /** On hand minus what open orders have already claimed: what can be sold right now. */
  available: number;
}
