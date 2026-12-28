import { Module } from '@nestjs/common';
import { UdhaarController } from './udhaar.controller';
import { UdhaarService } from './udhaar.service';

@Module({ controllers: [UdhaarController], providers: [UdhaarService] })
export class UdhaarModule {}
