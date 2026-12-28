import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators';
import type { AuthUser } from '../../common/request-context';
import { ApiData } from '../../common/swagger';
import { GuideView, UpdateGuideDto } from './setup-guide.dto';
import { SetupGuideService } from './setup-guide.service';

@ApiTags('Setup guide')
@ApiBearerAuth()
@Controller('setup-guide')
export class SetupGuideController {
  constructor(private readonly guide: SetupGuideService) {}

  @Get()
  @ApiOperation({
    summary: 'Your "How to use Stockwise" guide: panel state and which steps are done',
  })
  @ApiData(GuideView)
  get(@CurrentUser() user: AuthUser): Promise<GuideView> {
    return this.guide.get(user.id);
  }

  @Patch()
  @ApiOperation({
    summary: 'Open, minimise or close the guide, remember the open step, or tick a step by hand',
  })
  @ApiData(GuideView)
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateGuideDto): Promise<GuideView> {
    return this.guide.update(user.id, dto);
  }
}
