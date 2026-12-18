import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators';
import { ApiData } from '../../common/swagger';
import { SettingsView, UpdateSettingsDto } from './settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Workspace settings (any signed-in member)' })
  @ApiData(SettingsView)
  get(): Promise<SettingsView> {
    return this.settings.get();
  }

  @Patch()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update workspace settings (admin)' })
  @ApiData(SettingsView)
  update(@Body() dto: UpdateSettingsDto): Promise<SettingsView> {
    return this.settings.update(dto);
  }
}
