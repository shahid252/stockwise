import { Module } from '@nestjs/common';
import { OrdersService } from '../orders/orders.service';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({ controllers: [SalesController], providers: [SalesService, OrdersService] })
export class SalesModule {}
