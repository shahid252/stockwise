import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { EnvelopeInterceptor } from './common/envelope.interceptor';
import { WorkspaceInterceptor } from './common/workspace.interceptor';
import { AllExceptionsFilter } from './common/exception.filter';
import { createValidationPipe } from './common/validation';
import { ConfigModule } from './config/config.module';
import { ENV, type Env } from './config/env';
import { DatabaseModule } from './database/database.module';
import { AnalyticsModule } from './modules/analytics/analytics';
import { AuthModule } from './modules/auth/auth.module';
import { MailModule } from './modules/mail/mail.module';
import { CategoriesModule } from './modules/categories/categories';
import { CustomersModule } from './modules/customers/customers';
import { InventoryModule } from './modules/inventory/inventory.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrdersModule } from './modules/orders/orders.controller';
import { ProductsModule } from './modules/products/products.controller';
import { PurchaseOrdersModule } from './modules/purchase-orders/purchase-orders.controller';
import { ReportsModule } from './modules/reports/reports';
import { SalesModule } from './modules/sales/sales.module';
import { UdhaarModule } from './modules/udhaar/udhaar.module';
import { SearchModule } from './modules/search/search';
import { StockAdjustmentsModule } from './modules/stock-adjustments/stock-adjustments';
import { SuppliersModule } from './modules/suppliers/suppliers';
import { HealthController } from './modules/health/health.controller';
import { SettingsModule } from './modules/settings/settings.module';
import { SetupGuideModule } from './modules/setup-guide/setup-guide.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        // A generous ceiling per client IP; sign-in has its own, much lower limit.
        throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
        skipIf: () => !env.RATE_LIMIT_ENABLED,
      }),
    }),
    MailModule,
    AuthModule,
    SettingsModule,
    SalesModule,
    UdhaarModule,
    SetupGuideModule,
    UsersModule,
    NotificationsModule,
    InventoryModule,
    CategoriesModule,
    SuppliersModule,
    ProductsModule,
    CustomersModule,
    OrdersModule,
    PurchaseOrdersModule,
    StockAdjustmentsModule,
    AnalyticsModule,
    ReportsModule,
    SearchModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: WorkspaceInterceptor },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
