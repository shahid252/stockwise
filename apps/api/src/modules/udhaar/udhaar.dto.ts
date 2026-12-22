import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false } as const;

export class UdhaarListQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  q: string = '';
}

export class StatementQueryDto {
  /** `YYYY-MM`, in Pakistan time. Defaults to the current month. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Use a month like 2026-12.' })
  month?: string;
}

export class ReceivePaymentDto {
  @IsNumber(money, { message: 'Enter an amount with at most two decimals.' })
  amount: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;

  @Transform(trim)
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  idempotencyKey: string;
}

export class CorrectionDto {
  /** Positive adds to what is owed, negative takes away. */
  @IsNumber(money, { message: 'Enter an amount with at most two decimals.' })
  amount: number;

  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Write why the balance is being corrected.' })
  @MaxLength(300)
  reason: string;

  @Transform(trim)
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  idempotencyKey: string;
}

export class UdhaarCustomerView {
  id: string;
  name: string;
  phone: string | null;
  /** What this customer owes now. */
  balance: number;
}

export class UdhaarListView {
  customers: UdhaarCustomerView[];
  /** Everything owed by everyone (not only the rows matching the search). */
  totalOutstanding: number;
}

export class StatementEntryView {
  id: string;
  type: 'UDHAAR_SALE' | 'PAYMENT' | 'CORRECTION';
  /** Signed: sales and upward corrections are positive, payments negative. */
  amount: number;
  balanceAfter: number;
  note: string | null;
  at: Date;
  order: { id: string; code: string } | null;
  by: string | null;
}

export class StatementView {
  customer: { id: string; name: string; phone: string | null };
  month: string;
  /** Every month with activity up to now, newest first (always includes the current month). */
  months: string[];
  openingBalance: number;
  salesTotal: number;
  paymentsTotal: number;
  correctionsTotal: number;
  closingBalance: number;
  /** What the customer owes right now, whatever month is shown. */
  currentBalance: number;
  entries: StatementEntryView[];
}

export class LedgerResultView {
  id: string;
  previousBalance: number;
  newBalance: number;
}
