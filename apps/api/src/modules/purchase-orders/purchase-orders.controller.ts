import { Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, MANAGERS, Roles, TimeZone } from '../../common/decorators';
import type { Page } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { ApiData, ApiPage } from '../../common/swagger';
import {
  PurchaseOrderListQueryDto,
  PurchaseOrderStatsView,
  PurchaseOrderSummaryView,
  PurchaseOrderView,
  ReceivePurchaseOrderDto,
  SavePurchaseOrderDto,
} from './purchase-orders.dto';
import { PurchaseOrdersService } from './purchase-orders.service';

@ApiTags('Purchase orders')
@ApiBearerAuth()
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrders: PurchaseOrdersService) {}

  @Get()
  @ApiOperation({ summary: 'Purchase orders; filter by status, supplier and created date' })
  @ApiPage(PurchaseOrderSummaryView)
  list(@Query() query: PurchaseOrderListQueryDto, @TimeZone() timeZone: string): Promise<Page<PurchaseOrderSummaryView>> {
    return this.purchaseOrders.list(query, timeZone);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Headline figures for the purchase orders page' })
  @ApiData(PurchaseOrderStatsView)
  stats(@TimeZone() timeZone: string): Promise<PurchaseOrderStatsView> {
    return this.purchaseOrders.stats(timeZone);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One purchase order with its lines' })
  @ApiData(PurchaseOrderView)
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PurchaseOrderView> {
    return this.purchaseOrders.get(id);
  }

  @Post()
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Create a draft purchase order (manager)' })
  @ApiData(PurchaseOrderView, { status: 201 })
  create(@Body() dto: SavePurchaseOrderDto, @CurrentUser() user: AuthUser): Promise<PurchaseOrderView> {
    return this.purchaseOrders.create(dto, user);
  }

  @Patch(':id')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Replace a draft’s supplier, date, notes and lines (manager)' })
  @ApiData(PurchaseOrderView)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SavePurchaseOrderDto): Promise<PurchaseOrderView> {
    return this.purchaseOrders.update(id, dto);
  }

  @Delete(':id')
  @Roles(...MANAGERS)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a draft (manager)' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.purchaseOrders.remove(id);
  }

  @Post(':id/confirm')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Draft → Confirmed (manager)' })
  @ApiData(PurchaseOrderView)
  confirm(@Param('id', ParseUUIDPipe) id: string): Promise<PurchaseOrderView> {
    return this.purchaseOrders.act(id, 'confirm');
  }

  @Post(':id/ship')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirmed → In transit (manager)' })
  @ApiData(PurchaseOrderView)
  ship(@Param('id', ParseUUIDPipe) id: string): Promise<PurchaseOrderView> {
    return this.purchaseOrders.act(id, 'ship');
  }

  @Post(':id/receive')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Record the delivery: adds stock, updates average cost, writes the ledger (manager)' })
  @ApiData(PurchaseOrderView)
  receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceivePurchaseOrderDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PurchaseOrderView> {
    return this.purchaseOrders.receive(id, dto, user);
  }

  @Post(':id/cancel')
  @Roles(...MANAGERS)
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a purchase order that has not been received (manager)' })
  @ApiData(PurchaseOrderView)
  cancel(@Param('id', ParseUUIDPipe) id: string): Promise<PurchaseOrderView> {
    return this.purchaseOrders.act(id, 'cancel');
  }
}

@Module({ controllers: [PurchaseOrdersController], providers: [PurchaseOrdersService] })
export class PurchaseOrdersModule {}
