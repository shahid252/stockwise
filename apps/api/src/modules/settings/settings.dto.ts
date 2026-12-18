import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { StoreSettings } from '../../generated/prisma/client';

/** Blank text means "not set": stored as null. */
const blankToNull = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

/** 200 KB of image data is about 273,000 base64 characters; the limit leaves room for the prefix. */
export const LOGO_MAX_CHARS = 280_000;
export const LOGO_MAX_BYTES = 200 * 1024;
export const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export class SettingsView {
  storeName: string;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
  logoDataUrl: string | null;
  lowStockAlertsEnabled: boolean;
  defaultReorderThreshold: number;
  updatedAt: Date;
}

export function toSettingsView(settings: StoreSettings): SettingsView {
  return {
    storeName: settings.storeName,
    contactEmail: settings.contactEmail,
    phone: settings.phone,
    address: settings.address,
    currency: settings.currency,
    logoDataUrl: settings.logoDataUrl,
    lowStockAlertsEnabled: settings.lowStockAlertsEnabled,
    defaultReorderThreshold: settings.defaultReorderThreshold,
    updatedAt: settings.updatedAt,
  };
}

/** Every field is optional: send only what changes. */
export class UpdateSettingsDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Enter a store name.' })
  @MaxLength(80, { message: 'Keep the store name under 80 characters.' })
  storeName?: string;

  @Transform(blankToNull)
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  contactEmail?: string | null;

  @Transform(blankToNull)
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(40, { message: 'Keep the phone number under 40 characters.' })
  phone?: string | null;

  @Transform(blankToNull)
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(300, { message: 'Keep the address under 300 characters.' })
  address?: string | null;

  /** ISO 4217 code, e.g. USD. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/, { message: 'Choose a currency.' })
  currency?: string;

  /** PNG, JPEG or WebP as a data URL (200 KB at most), or null to remove the logo. */
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(LOGO_MAX_CHARS, { message: 'The logo must be 200 KB or smaller.' })
  @Matches(LOGO_PATTERN, { message: 'The logo must be a PNG, JPEG or WebP image.' })
  logoDataUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  lowStockAlertsEnabled?: boolean;

  @IsOptional()
  @IsInt({ message: 'Use a whole number.' })
  @Min(0, { message: 'The threshold cannot be negative.' })
  @Max(100_000, { message: 'The threshold cannot exceed 100,000.' })
  defaultReorderThreshold?: number;
}
