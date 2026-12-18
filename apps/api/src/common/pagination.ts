import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export const MAX_PAGE_SIZE = 100;

/** Query parameters every list endpoint accepts. Modules extend this with `sort` and filters. */
export class ListQueryDto {
  /** Page number, starting at 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;

  /** Rows per page (at most 100). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize: number = 20;

  /** Sort direction. */
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'asc';

  /** Free-text search. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** An inclusive date range in the viewer's time zone (see the `X-Timezone` header). */
export class DateRangeQueryDto {
  /** First day, `YYYY-MM-DD`. */
  @IsOptional()
  @Matches(DATE, { message: 'from must be a date in YYYY-MM-DD format' })
  from?: string;

  /** Last day, `YYYY-MM-DD`. */
  @IsOptional()
  @Matches(DATE, { message: 'to must be a date in YYYY-MM-DD format' })
  to?: string;
}

export const DATE_PATTERN = DATE;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** A page of results. The response interceptor sends it as `{ data, meta }`. */
export class Page<T> {
  readonly meta: PageMeta;

  constructor(
    readonly items: T[],
    total: number,
    query: { page: number; pageSize: number },
  ) {
    this.meta = {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }
}

/** `skip` / `take` for Prisma from a list query. */
export function pageArgs(query: { page: number; pageSize: number }): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}
