import { Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, MANAGERS, Roles, TimeZone } from '../../common/decorators';
import type { Page } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { ApiData, ApiPage } from '../../common/swagger';
import { PrismaService } from '../../database/prisma.service';
import { StockMovementView } from '../inventory/movement.view';
import { listMovements, MovementListQueryDto } from '../inventory/stock-movements.controller';
import {
  CreateProductDto,
  ProductDetailView,
  ProductListQueryDto,
  ProductStatsView,
  ProductView,
  UpdateProductDto,
} from './products.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Product catalog with stock status; filter by stock, category, supplier, status' })
  @ApiPage(ProductView)
  list(@Query() query: ProductListQueryDto): Promise<Page<ProductView>> {
    return this.products.list(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures for the inventory page' })
  @ApiData(ProductStatsView)
  stats(): Promise<ProductStatsView> {
    return this.products.stats();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One product with committed, available and on-order quantities' })
  @ApiData(ProductDetailView)
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ProductDetailView> {
    return this.products.get(id);
  }

  @Get(':id/movements')
  @ApiOperation({ summary: 'Stock history of one product, newest first' })
  @ApiPage(StockMovementView)
  async movements(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MovementListQueryDto,
    @TimeZone() timeZone: string,
  ): Promise<Page<StockMovementView>> {
    await this.products.get(id); // 404 for an unknown product rather than an empty list
    return listMovements(this.prisma, { ...query, productId: id }, timeZone);
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Add a product, optionally with opening stock (manager)' })
  @ApiData(ProductDetailView, { status: 201 })
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser): Promise<ProductDetailView> {
    return this.products.create(dto, user.id);
  }

  @Patch(':id')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Edit, archive or restore a product; stock is not edited here (manager)' })
  @ApiData(ProductDetailView)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto): Promise<ProductDetailView> {
    return this.products.update(id, dto);
  }

  @Delete(':id')
  @Roles(...MANAGERS)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a product that has no order, purchase or adjustment history (manager)' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.products.remove(id);
  }
}

@Module({ controllers: [ProductsController], providers: [ProductsService], exports: [ProductsService] })
export class ProductsModule {}
