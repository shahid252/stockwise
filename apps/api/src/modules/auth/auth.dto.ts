import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PASSWORD_MAX, PASSWORD_MIN, UserView } from '../users/user.dto';

/** The shop types offered on the sign-up screen. Keep in step with the web sign-up page. */
export const SHOP_CATEGORIES = [
  'Grocery & Supermarket',
  'Clothing & Fashion',
  'Footwear',
  'Mobile Repair',
  'Mobile Accessories',
  'Electronics & Appliances',
  'Pharmacy & Health',
  'Cosmetics & Beauty',
  'Hardware & Tools',
  'Stationery & Books',
  'Bakery & Sweets',
  'Fruits & Vegetables',
  'Meat & Poultry',
  'Furniture & Home Decor',
  'Toys & Baby Products',
  'Jewellery & Accessories',
  'Auto Parts & Accessories',
  'Sports & Fitness',
  'Wholesale & Distribution',
  'Others',
];

export class LoginDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(1, { message: 'Enter your password.' })
  @MaxLength(PASSWORD_MAX)
  password: string;
}

export class SignupDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Enter your name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(PASSWORD_MIN, { message: `Use at least ${PASSWORD_MIN} characters.` })
  @MaxLength(PASSWORD_MAX, { message: `Use at most ${PASSWORD_MAX} characters.` })
  password: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120, { message: 'Keep the company name under 120 characters.' })
  companyName?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\+?[0-9 ()-]{6,30}$/, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80)
  country?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SHOP_CATEGORIES.length)
  @IsIn(SHOP_CATEGORIES, { each: true, message: 'Choose from the listed shop types.' })
  shopCategories?: string[];
}

export class ForgotPasswordDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(20, { message: 'This reset link is not valid.' })
  @MaxLength(256, { message: 'This reset link is not valid.' })
  token: string;

  @IsString()
  @MinLength(PASSWORD_MIN, { message: `Use at least ${PASSWORD_MIN} characters.` })
  @MaxLength(PASSWORD_MAX, { message: `Use at most ${PASSWORD_MAX} characters.` })
  newPassword: string;
}

export class UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Enter a name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Enter your current password.' })
  @MaxLength(PASSWORD_MAX)
  currentPassword: string;

  @IsString()
  @MinLength(PASSWORD_MIN, { message: `Use at least ${PASSWORD_MIN} characters.` })
  @MaxLength(PASSWORD_MAX, { message: `Use at most ${PASSWORD_MAX} characters.` })
  newPassword: string;
}

/** Returned by sign-in and refresh. The refresh token itself travels only as an HttpOnly cookie. */
export class SessionView {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: UserView;
}
