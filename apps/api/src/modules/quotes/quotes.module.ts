import { Module } from '@nestjs/common';
import { QuotesController } from './quotes.controller';
import { QuotesPdfService } from './quotes-pdf.service';
import { QuotesService } from './quotes.service';

@Module({
  controllers: [QuotesController],
  providers: [QuotesService, QuotesPdfService],
})
export class QuotesModule {}
