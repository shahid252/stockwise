import { Global, Module } from '@nestjs/common';
import { ENV, loadEnv } from './env';

/** Makes the validated environment injectable everywhere as `@Inject(ENV)`. */
@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class ConfigModule {}
