import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ListQueryDto } from '../../common/pagination';
import type { User, UserRole, UserStatus } from '../../generated/prisma/client';

const ROLES = ['ADMIN', 'MANAGER', 'STAFF'] as const;
const STATUSES = ['ACTIVE', 'DISABLED'] as const;

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const lowerTrim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** A team member as the API returns it. The password hash is never part of this. */
export class UserView {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export function toUserView(user: User): UserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export class UserListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsIn(['name', 'email', 'role', 'lastLoginAt', 'createdAt'])
  sort: 'name' | 'email' | 'role' | 'lastLoginAt' | 'createdAt' = 'name';

  @IsOptional()
  @IsIn(ROLES)
  role?: UserRole;

  @IsOptional()
  @IsIn(STATUSES)
  status?: UserStatus;
}

export class CreateUserDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name: string;

  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsIn(ROLES, { message: 'Choose a role.' })
  role: UserRole;

  /** Initial password; the member changes it after signing in. */
  @IsString()
  @MinLength(PASSWORD_MIN, { message: `Use at least ${PASSWORD_MIN} characters.` })
  @MaxLength(PASSWORD_MAX, { message: `Use at most ${PASSWORD_MAX} characters.` })
  password: string;
}

export class UpdateUserDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a name.' })
  @MaxLength(120, { message: 'Keep the name under 120 characters.' })
  name?: string;

  @IsOptional()
  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsIn(ROLES, { message: 'Choose a role.' })
  role?: UserRole;

  @IsOptional()
  @IsIn(STATUSES)
  status?: UserStatus;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(PASSWORD_MIN, { message: `Use at least ${PASSWORD_MIN} characters.` })
  @MaxLength(PASSWORD_MAX, { message: `Use at most ${PASSWORD_MAX} characters.` })
  password: string;
}
