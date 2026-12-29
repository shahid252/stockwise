import { IntersectionType, OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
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
  MinLength,
  ValidateIf,
} from 'class-validator';
import { RefView } from '../../common/codes';
import { ListQueryDto } from '../../common/pagination';
import { blankToNull, isPresent, trim } from '../../common/text';
import type { ProductStatus } from '../../generated/prisma/client';
import type { StockFilter, StockStatus } from '../inventory/stock-rules';

export const MAX_MONEY = 9_999_999.99;
export const MAX_QUANTITY = 1_000_000;

export class ProductView {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  category: RefView;
  supplier: RefView | null;
  unitPrice: number;
  costPrice: number;
  quantityOnHand: number;
  /** Units claimed by pending or processing orders. */
  committedQuantity: number;
  /** On hand minus committed: what a new order can still take. */
  availableQuantity: number;
  reorderLevel: number | null;
  effectiveReorderLevel: number;
  stockStatus: StockStatus;
  status: ProductStatus;
  createdAt: Date;
  updatedAt: Date;
}

export class ProductDetailView extends ProductView {
  /** Units on confirmed or in-transit purchase orders. */
  onOrderQuantity: number;
  /** On hand × average cost. */
  stockValue: number;
}

export class ProductStatsView {
  products: number;
  categories: number;
  lowStock: number;
  outOfStock: number;
  /** Active products at or below reorder level that no open purchase order covers. */
  notOnOrder: number;
  inventoryValue: number;
}

export class ProductListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsIn(['name', 'sku', 'quantityOnHand', 'unitPrice', 'createdAt'])
  sort: 'name' | 'sku' | 'quantityOnHand' | 'unitPrice' | 'createdAt' = 'name';

  /** Stock status; `ATTENTION` = low or out of stock. */
  @IsOptional()
  @IsIn(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'ATTENTION'])
  stock?: StockFilter;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'ARCHIVED'])
  status?: ProductStatus;
}

const money = { allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 };

export class UpdateProductDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1, { message: 'Enter a SKU.' })
  @MaxLength(40, { message: 'Keep the SKU under 40 characters.' })
  @Matches(/^[A-Z0-9][A-Z0-9._-]*$/, {
    message: 'Use letters, numbers, dots, dashes or underscores.',
  })
  sku?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a product name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name?: string;

  @Transform(blankToNull)
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(1000, { message: 'Keep the description under 1,000 characters.' })
  description?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a category.' })
  categoryId?: string;

  @ValidateIf(isPresent)
  @IsUUID('all', { message: 'Choose a supplier.' })
  supplierId?: string | null;

  @IsOptional()
  @IsNumber(money, { message: 'Enter a price with at most two decimals.' })
  @Min(0, { message: 'The price cannot be negative.' })
  @Max(MAX_MONEY, { message: 'That price is too large.' })
  unitPrice?: number;

  @IsOptional()
  @IsNumber(money, { message: 'Enter a cost with at most two decimals.' })
  @Min(0, { message: 'The cost cannot be negative.' })
  @Max(MAX_MONEY, { message: 'That cost is too large.' })
  costPrice?: number;

  /** null = follow the workspace default threshold. */
  @ValidateIf(isPresent)
  @IsInt({ message: 'Use a whole number.' })
  @Min(0, { message: 'The reorder level cannot be negative.' })
  @Max(MAX_QUANTITY, { message: 'That reorder level is too large.' })
  reorderLevel?: number | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'ARCHIVED'])
  status?: ProductStatus;
}

class RequiredProductFields {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1, { message: 'Enter a SKU.' })
  @MaxLength(40, { message: 'Keep the SKU under 40 characters.' })
  @Matches(/^[A-Z0-9][A-Z0-9._-]*$/, {
    message: 'Use letters, numbers, dots, dashes or underscores.',
  })
  sku: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a product name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name: string;

  @IsUUID('all', { message: 'Choose a category.' })
  categoryId: string;

  @IsNumber(money, { message: 'Enter a price with at most two decimals.' })
  @Min(0, { message: 'The price cannot be negative.' })
  @Max(MAX_MONEY, { message: 'That price is too large.' })
  unitPrice: number;

  @IsNumber(money, { message: 'Enter a cost with at most two decimals.' })
  @Min(0, { message: 'The cost cannot be negative.' })
  @Max(MAX_MONEY, { message: 'That cost is too large.' })
  costPrice: number;

  /** Opening stock, recorded in the ledger as an opening balance. */
  @IsOptional()
  @IsInt({ message: 'Use a whole number.' })
  @Min(0, { message: 'Opening stock cannot be negative.' })
  @Max(MAX_QUANTITY, { message: 'That quantity is too large.' })
  initialQuantity?: number;
}

/**
 * On create these fields are required. They are left out of the update rules first, because the
 * update versions carry `@IsOptional()`, which would silently cancel the required check.
 */
export class CreateProductDto extends IntersectionType(
  OmitType(UpdateProductDto, ['sku', 'name', 'categoryId', 'unitPrice', 'costPrice'] as const),
  RequiredProductFields,
) {}
