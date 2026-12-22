import { Module } from '@nestjs/common';
import { SetupGuideController } from './setup-guide.controller';
import { SetupGuideService } from './setup-guide.service';

@Module({ controllers: [SetupGuideController], providers: [SetupGuideService] })
export class SetupGuideModule {}
