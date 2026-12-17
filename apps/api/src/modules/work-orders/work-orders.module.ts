import { Module } from '@nestjs/common';
import { WorkOrdersPdfService } from './work-orders-pdf.service';
import { WorkOrdersController } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';

@Module({
  controllers: [WorkOrdersController],
  providers: [WorkOrdersService, WorkOrdersPdfService],
  exports: [WorkOrdersService],
})
export class WorkOrdersModule {}
