import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, MANAGERS, Roles, TimeZone } from '../../common/decorators';
import type { Page } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { ApiData, ApiPage } from '../../common/swagger';
import { CreateOrderDto, OrderListQueryDto, OrderStatsView, OrderSummaryView, OrderView } from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'Customer orders; filter by status, customer and order date' })
  @ApiPage(OrderSummaryView)
  list(@Query() query: OrderListQueryDto, @TimeZone() timeZone: string): Promise<Page<OrderSummaryView>> {
    return this.orders.list(query, timeZone);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures for the orders page' })
  @ApiData(OrderStatsView)
  stats(@TimeZone() timeZone: string): Promise<OrderStatsView> {
    return this.orders.stats(timeZone);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One order with its lines' })
  @ApiData(OrderView)
  get(@Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.orders.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create an order; quantities must be available (on hand minus other open orders)' })
  @ApiData(OrderView, { status: 201 })
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser): Promise<OrderView> {
    return this.orders.create(dto, user);
  }

  @Post(':id/process')
  @HttpCode(200)
  @ApiOperation({ summary: 'Pending → Processing' })
  @ApiData(OrderView)
  process(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<OrderView> {
    return this.orders.act(id, 'process', user);
  }

  @Post(':id/fulfill')
  @HttpCode(200)
  @ApiOperation({ summary: 'Processing → Fulfilled; deducts the stock and writes the ledger' })
  @ApiData(OrderView)
  fulfill(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<OrderView> {
    return this.orders.act(id, 'fulfill', user);
  }

  @Post(':id/cancel')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a pending or processing order (manager)' })
  @ApiData(OrderView)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<OrderView> {
    return this.orders.act(id, 'cancel', user);
  }
}

@Module({ controllers: [OrdersController], providers: [OrdersService] })
export class OrdersModule {}
