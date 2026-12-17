import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ReportsPeriodDto } from './dto/reports-period.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('overview')
  overview(@Query() query: ReportsPeriodDto) {
    return this.service.overview(query);
  }

  @Get('export')
  async export(@Query() query: ReportsPeriodDto, @Res({ passthrough: true }) res: Response) {
    const buffer = await this.service.buildPdf(query);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="relatorio-gerencial.pdf"',
      'Content-Length': String(buffer.length),
    });
    return new StreamableFile(buffer);
  }
}
