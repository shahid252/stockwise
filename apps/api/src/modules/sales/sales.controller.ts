import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators';
import type { AuthUser } from '../../common/request-context';
import { ApiData } from '../../common/swagger';
import { OrderView } from '../orders/orders.dto';
import { CreateSaleDto, SaleProductQueryDto, SaleProductView } from './sales.dto';
import { SalesService } from './sales.service';

@ApiTags('Sales (counter)')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get('products')
  @ApiOperation({
    summary: 'Search products by name or SKU for the counter (any signed-in member)',
  })
  searchProducts(@Query() query: SaleProductQueryDto): Promise<SaleProductView[]> {
    return this.sales.searchProducts(query);
  }

  @Post()
  @ApiOperation({
    summary:
      'Make a counter sale: fulfilled at once, stock deducted, all or nothing (any signed-in member)',
  })
  @ApiData(OrderView, { status: 201 })
  create(@Body() dto: CreateSaleDto, @CurrentUser() user: AuthUser): Promise<OrderView> {
    return this.sales.create(dto, user);
  }
}
