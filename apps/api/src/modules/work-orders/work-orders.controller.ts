import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { ListWorkOrdersDto } from './dto/list-work-orders.dto';
import { UpdateWorkOrderStatusDto } from './dto/update-work-order-status.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { WorkOrdersPdfService } from './work-orders-pdf.service';
import { WorkOrdersService } from './work-orders.service';

type AuthUser = { id: string; name?: string; email?: string };

@Controller('work-orders')
export class WorkOrdersController {
  constructor(
    private readonly service: WorkOrdersService,
    private readonly pdf: WorkOrdersPdfService,
  ) {}

  @Get()
  list(@Query() query: ListWorkOrdersDto) {
    return this.service.list(query);
  }

  @Get(':id/pdf')
  async generatePdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.pdf.build(id);
    const workOrder = await this.service.get(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="os-${String(workOrder.number).padStart(4, '0')}.pdf"`,
      'Content-Length': String(buffer.length),
    });
    return new StreamableFile(buffer);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }

  @Post()
  create(@Body() dto: CreateWorkOrderDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user?.id);
  }

  @Patch(':id/status')
  setStatus(@Param('id') id: string, @Body() dto: UpdateWorkOrderStatusDto) {
    return this.service.setStatus(id, dto.status);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateWorkOrderDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
