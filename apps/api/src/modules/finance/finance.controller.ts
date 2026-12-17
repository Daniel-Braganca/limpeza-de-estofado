import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { FinancePeriodDto } from './dto/finance-period.dto';
import { ListReceivablesDto } from './dto/list-receivables.dto';
import { UpdateReceivableDto } from './dto/update-receivable.dto';
import { FinanceService } from './finance.service';

type AuthUser = { id: string; name?: string; email?: string };

@Controller('finance')
export class FinanceController {
  constructor(private readonly service: FinanceService) {}

  @Get('summary')
  summary(@Query() query: FinancePeriodDto) {
    return this.service.summary(query);
  }

  @Get('cash-flow')
  cashFlow(@Query() query: FinancePeriodDto) {
    return this.service.cashFlow(query);
  }

  @Get('receivables')
  list(@Query() query: ListReceivablesDto) {
    return this.service.listReceivables(query);
  }

  @Get('receivables/:id')
  get(@Param('id') id: string) {
    return this.service.getReceivable(id);
  }

  @Patch('receivables/:id')
  update(@Param('id') id: string, @Body() dto: UpdateReceivableDto) {
    return this.service.updateReceivable(id, dto);
  }

  @Post('receivables/:id/payments')
  addPayment(
    @Param('id') id: string,
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.addPayment(id, dto, user?.id);
  }

  @Delete('payments/:id')
  removePayment(@Param('id') id: string) {
    return this.service.removePayment(id);
  }
}
