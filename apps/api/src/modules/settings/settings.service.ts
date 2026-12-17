import { Injectable } from '@nestjs/common';
import { CompanySettings, Prisma } from '@prisma/client';
import { normalizeWhatsAppTemplates } from '../../common/constants/whatsapp-templates';
import { PrismaService } from '../../prisma/prisma.service';
import { FilesService } from '../files/files.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const STRING_FIELDS = [
  'name',
  'tradeName',
  'phone',
  'whatsapp',
  'email',
  'instagram',
  'cep',
  'street',
  'number',
  'complement',
  'neighborhood',
  'city',
  'state',
  'document',
  'pixKey',
  'paymentInfo',
  'defaultTerms',
  'defaultQuoteNotes',
] as const;

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  private present(settings: CompanySettings) {
    return {
      ...settings,
      whatsappTemplates: normalizeWhatsAppTemplates(settings.whatsappTemplates),
    };
  }

  private ensure() {
    return this.prisma.companySettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
  }

  async get() {
    return this.present(await this.ensure());
  }

  /** Retorna apenas o registro cru (usado por PDFs e WhatsApp). */
  async raw() {
    return this.ensure();
  }

  async update(dto: UpdateSettingsDto) {
    await this.ensure();
    const data: Prisma.CompanySettingsUpdateInput = {};
    for (const field of STRING_FIELDS) {
      if (dto[field] !== undefined) data[field] = dto[field];
    }
    if (dto.whatsappTemplates !== undefined) {
      const current = await this.ensure();
      data.whatsappTemplates = normalizeWhatsAppTemplates({
        ...(current.whatsappTemplates as Record<string, unknown> | null),
        ...(dto.whatsappTemplates as Record<string, unknown>),
      });
    }

    const settings = await this.prisma.companySettings.update({
      where: { id: 'default' },
      data,
    });
    return this.present(settings);
  }

  async setTemplates(templates: Record<string, unknown>) {
    return this.update({ whatsappTemplates: templates as Prisma.InputJsonValue });
  }

  async setLogo(file: Express.Multer.File | null) {
    const current = await this.ensure();
    const previousLogo = current.logoUrl;

    let logoUrl: string | null = null;
    if (file) {
      const saved = await this.files.save(file);
      logoUrl = saved.url;
    }

    const settings = await this.prisma.companySettings.update({
      where: { id: 'default' },
      data: { logoUrl },
    });
    if (previousLogo && previousLogo !== logoUrl) {
      await this.files.removeByUrl(previousLogo);
    }
    return this.present(settings);
  }
}
