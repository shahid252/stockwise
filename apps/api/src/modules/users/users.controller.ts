import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/decorators';
import type { Page } from '../../common/pagination';
import type { AuthUser } from '../../common/request-context';
import { ApiData, ApiPage } from '../../common/swagger';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto, UserListQueryDto, UserView } from './user.dto';
import { UsersService } from './users.service';

@ApiTags('Team')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List team members (admin)' })
  @ApiPage(UserView)
  list(@Query() query: UserListQueryDto): Promise<Page<UserView>> {
    return this.users.list(query);
  }

  @Post()
  @ApiOperation({ summary: 'Add a team member with an initial password (admin)' })
  @ApiData(UserView, { status: 201 })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthUser): Promise<UserView> {
    return this.users.create(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change a member’s name, email, role or status (admin)' })
  @ApiData(UserView)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserView> {
    return this.users.update(id, dto, actor);
  }

  @Post(':id/reset-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Set a new password for a member and sign them out everywhere (admin)' })
  @ApiNoContentResponse()
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    return this.users.resetPassword(id, dto.password, actor);
  }
}
