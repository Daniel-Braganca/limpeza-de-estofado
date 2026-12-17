import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { ListQuotesDto } from './dto/list-quotes.dto';
import { UpdateQuoteStatusDto } from './dto/update-quote-status.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { QuotesPdfService } from './quotes-pdf.service';
import { QuotesService } from './quotes.service';

type AuthUser = { id: string; name?: string; email?: string };

@Controller('quotes')
export class QuotesController {
  constructor(
    private readonly service: QuotesService,
    private readonly pdf: QuotesPdfService,
  ) {}

  @Get()
  list(@Query() query: ListQuotesDto) {
    return this.service.list(query);
  }

  @Get(':id/pdf')
  async generatePdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.pdf.build(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="orcamento-${id}.pdf"`,
      'Content-Length': String(buffer.length),
    });
    return new StreamableFile(buffer);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }

  @Post()
  create(@Body() dto: CreateQuoteDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user?.id);
  }

  @Patch(':id/status')
  setStatus(@Param('id') id: string, @Body() dto: UpdateQuoteStatusDto) {
    return this.service.setStatus(id, dto.status);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateQuoteDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
