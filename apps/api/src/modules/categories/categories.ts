import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { MANAGERS, Roles } from '../../common/decorators';
import { AppError } from '../../common/errors';
import { ListQueryDto, Page, pageArgs } from '../../common/pagination';
import { ApiData, ApiPage } from '../../common/swagger';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import { workspaceContext } from '../../common/workspace-context';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

export class CategoryView {
  id: string;
  name: string;
  description: string | null;
  productCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export class CategoryListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsIn(['name', 'productCount', 'createdAt'])
  sort: 'name' | 'productCount' | 'createdAt' = 'name';
}

export class CreateCategoryDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a category name.' })
  @MaxLength(60, { message: 'Keep the name under 60 characters.' })
  name: string;

  @Transform(blankToNull)
  @ValidateIf((_o, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(300, { message: 'Keep the description under 300 characters.' })
  description?: string | null;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a category name.' })
  @MaxLength(60, { message: 'Keep the name under 60 characters.' })
  name?: string;

  @Transform(blankToNull)
  @ValidateIf((_o, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(300, { message: 'Keep the description under 300 characters.' })
  description?: string | null;
}

const INCLUDE = { _count: { select: { products: true } } } as const;
type CategoryRow = Prisma.CategoryGetPayload<{ include: typeof INCLUDE }>;

const toView = (row: CategoryRow): CategoryView => ({
  id: row.id,
  name: row.name,
  description: row.description,
  productCount: row._count.products,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: CategoryListQueryDto): Promise<Page<CategoryView>> {
    const where: Prisma.CategoryWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {};
    const orderBy: Prisma.CategoryOrderByWithRelationInput =
      query.sort === 'productCount' ? { products: { _count: query.order } } : { [query.sort]: query.order };
    const [rows, total] = await Promise.all([
      this.prisma.client.category.findMany({ where, include: INCLUDE, orderBy: [orderBy, { id: 'asc' }], ...pageArgs(query) }),
      this.prisma.client.category.count({ where }),
    ]);
    return new Page(rows.map(toView), total, query);
  }

  async create(dto: CreateCategoryDto): Promise<CategoryView> {
    await this.assertNameFree(dto.name);
    return toView(
      await this.prisma.client.category.create({ data: { workspaceId: workspaceContext.require(), name: dto.name, description: dto.description ?? null }, include: INCLUDE }),
    );
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryView> {
    const existing = await this.prisma.client.category.findUnique({ where: { id } });
    if (!existing) throw AppError.notFound('This category');
    if (dto.name !== undefined) await this.assertNameFree(dto.name, id);
    return toView(
      await this.prisma.client.category.update({
        where: { id },
        data: { name: dto.name, description: dto.description },
        include: INCLUDE,
      }),
    );
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.client.category.findUnique({ where: { id }, include: INCLUDE });
    if (!existing) throw AppError.notFound('This category');
    if (existing._count.products > 0) {
      throw AppError.conflict(
        `${existing.name} still has ${existing._count.products} product${existing._count.products === 1 ? '' : 's'}. Move them to another category first.`,
      );
    }
    await this.prisma.client.category.delete({ where: { id } });
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.client.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) {
      const message = 'A category with this name already exists.';
      throw AppError.conflict(message, [{ field: 'name', message }]);
    }
  }
}

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List categories with their product counts' })
  @ApiPage(CategoryView)
  list(@Query() query: CategoryListQueryDto): Promise<Page<CategoryView>> {
    return this.categories.list(query);
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Create a category (manager)' })
  @ApiData(CategoryView, { status: 201 })
  create(@Body() dto: CreateCategoryDto): Promise<CategoryView> {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Rename or describe a category (manager)' })
  @ApiData(CategoryView)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto): Promise<CategoryView> {
    return this.categories.update(id, dto);
  }

  @Delete(':id')
  @Roles(...MANAGERS)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an empty category (manager)' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.categories.remove(id);
  }
}

@Module({ controllers: [CategoriesController], providers: [CategoriesService] })
export class CategoriesModule {}
