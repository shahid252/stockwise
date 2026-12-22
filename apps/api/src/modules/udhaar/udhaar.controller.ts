import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, MANAGERS, Roles } from '../../common/decorators';
import type { AuthUser } from '../../common/request-context';
import { ApiData } from '../../common/swagger';
import {
  CorrectionDto,
  LedgerResultView,
  ReceivePaymentDto,
  StatementQueryDto,
  StatementView,
  UdhaarCustomerView,
  UdhaarListQueryDto,
  UdhaarListView,
} from './udhaar.dto';
import { UdhaarService } from './udhaar.service';

@ApiTags('Udhaar (customer credit)')
@ApiBearerAuth()
@Controller('udhaar')
export class UdhaarController {
  constructor(private readonly udhaar: UdhaarService) {}

  @Get('customers')
  @ApiOperation({ summary: 'Customers who owe money now, with the total owed' })
  @ApiData(UdhaarListView)
  list(@Query() query: UdhaarListQueryDto): Promise<UdhaarListView> {
    return this.udhaar.list(query.q);
  }

  @Get('customer-search')
  @ApiOperation({ summary: 'Find a customer by name or phone for an udhaar sale' })
  @ApiData(UdhaarCustomerView, { isArray: true })
  search(@Query() query: UdhaarListQueryDto): Promise<UdhaarCustomerView[]> {
    return this.udhaar.searchCustomers(query.q);
  }

  @Get('customers/:id/statement')
  @ApiOperation({ summary: "One month of a customer's udhaar account (Pakistan-time months)" })
  @ApiData(StatementView)
  statement(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: StatementQueryDto,
  ): Promise<StatementView> {
    return this.udhaar.statement(id, query.month);
  }

  @Post('customers/:id/payments')
  @ApiOperation({
    summary: 'Receive a payment against what a customer owes (any signed-in member)',
  })
  @ApiData(LedgerResultView, { status: 201 })
  receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceivePaymentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<LedgerResultView> {
    return this.udhaar.receivePayment(id, dto, user);
  }

  @Post('customers/:id/corrections')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'Correct a balance with a written reason (admin or manager)' })
  @ApiData(LedgerResultView, { status: 201 })
  correct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorrectionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<LedgerResultView> {
    return this.udhaar.correct(id, dto, user);
  }
}
