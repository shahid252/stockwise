import { Global, Module } from '@nestjs/common';
import { StockMovementsController } from './stock-movements.controller';
import { StockService } from './stock.service';

@Global()
@Module({ controllers: [StockMovementsController], providers: [StockService], exports: [StockService] })
export class InventoryModule {}
