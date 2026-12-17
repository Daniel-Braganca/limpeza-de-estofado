import { Body, Controller, Get, Patch, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { UpdateWhatsAppTemplatesDto } from './dto/update-templates.dto';
import { WhatsAppService } from './whatsapp.service';

@Controller('whatsapp')
export class WhatsAppController {
  constructor(private readonly service: WhatsAppService) {}

  @Get('templates')
  templates() {
    return this.service.templates();
  }

  @Patch('templates')
  updateTemplates(@Body() dto: UpdateWhatsAppTemplatesDto) {
    return this.service.updateTemplates(dto.templates);
  }

  @Get('link')
  link(@Query('type') type: string, @Query('id') id: string, @Req() req: Request) {
    const origin = req?.get?.('host') ? `${req.protocol}://${req.get('host')}` : undefined;
    return this.service.link(type, id, origin);
  }
}
