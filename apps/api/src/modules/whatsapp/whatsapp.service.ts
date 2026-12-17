import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  normalizeWhatsAppTemplates,
  WHATSAPP_TEMPLATE_LABELS,
} from '../../common/constants/whatsapp-templates';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

export type WhatsAppLinkType = 'QUOTE' | 'WORK_ORDER' | 'APPOINTMENT' | 'RECEIVABLE' | 'PHOTOS';

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'aberta',
  SCHEDULED: 'agendada',
  IN_PROGRESS: 'em execução',
  DONE: 'concluída',
  CANCELED: 'cancelada',
};

function fmtMoney(value: unknown) {
  return Number(value ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtDate(value?: Date | string | null) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function fmtTime(value?: Date | string | null) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizePhone(raw?: string | null) {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 11) return `55${digits}`;
  return digits;
}

function render(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    values[key] !== undefined ? values[key] : match,
  );
}

@Injectable()
export class WhatsAppService {
  constructor(
    private prisma: PrismaService,
    private settings: SettingsService,
  ) {}

  async templates() {
    const settings = await this.settings.raw();
    return {
      templates: normalizeWhatsAppTemplates(settings.whatsappTemplates),
      defaults: DEFAULT_WHATSAPP_TEMPLATES,
      labels: WHATSAPP_TEMPLATE_LABELS,
    };
  }

  async updateTemplates(templates: Record<string, string>) {
    const settings = await this.settings.setTemplates(templates);
    return {
      templates: settings.whatsappTemplates,
      defaults: DEFAULT_WHATSAPP_TEMPLATES,
      labels: WHATSAPP_TEMPLATE_LABELS,
    };
  }

  async link(type: string, id: string, requestOrigin?: string) {
    if (!type || !id) {
      throw new BadRequestException('Informe o tipo e o identificador do registro.');
    }

    const settings = await this.settings.raw();
    const templates = normalizeWhatsAppTemplates(settings.whatsappTemplates);
    const companyName = settings.tradeName || settings.name || 'Bragança Higi&Clean';

    if ((type as WhatsAppLinkType) === 'QUOTE') {
      const quote = await this.prisma.quote.findUnique({
        where: { id },
        include: { customer: true },
      });
      if (!quote) throw new NotFoundException('Orçamento não encontrado.');
      const phone = normalizePhone(quote.customer.whatsapp || quote.customer.phone);
      const message = render(templates.quote, {
        cliente: quote.customer.name,
        empresa: companyName,
        numero: String(quote.code).padStart(4, '0'),
        valor: fmtMoney(quote.total),
        data: fmtDate(quote.issuedAt),
        pix: settings.pixKey || '',
      });
      return { type, phone, message, url: this.buildUrl(phone, message) };
    }

    if ((type as WhatsAppLinkType) === 'WORK_ORDER' || (type as WhatsAppLinkType) === 'PHOTOS') {
      const workOrder = await this.prisma.workOrder.findUnique({
        where: { id },
        include: {
          customer: true,
          photos: { orderBy: { createdAt: 'asc' } },
        },
      });
      if (!workOrder) throw new NotFoundException('Ordem de serviço não encontrada.');
      const phone = normalizePhone(workOrder.customer.whatsapp || workOrder.customer.phone);
      const base = (process.env.API_PUBLIC_URL || requestOrigin || '').replace(/\/$/, '');
      const photoLinks =
        type === 'PHOTOS' && base && workOrder.photos.length
          ? `\n\nFotos:\n${workOrder.photos
              .slice(0, 6)
              .map((photo) => {
                const u = photo.url.startsWith('http') ? photo.url : `${base}${photo.url.startsWith('/') ? '' : '/'}${photo.url}`;
                return u;
              })
              .join('\n')}`
          : '';
      const message =
        render(type === 'PHOTOS' ? templates.photos : templates.workOrder, {
          cliente: workOrder.customer.name,
          empresa: companyName,
          numero: String(workOrder.number).padStart(4, '0'),
          valor: fmtMoney(workOrder.total),
          status: STATUS_LABEL[workOrder.status] || workOrder.status,
          data: fmtDate(workOrder.scheduledAt || workOrder.createdAt),
          hora: fmtTime(workOrder.scheduledAt),
          pix: settings.pixKey || '',
        }) + photoLinks;
      return { type, phone, message, url: this.buildUrl(phone, message) };
    }

    if ((type as WhatsAppLinkType) === 'APPOINTMENT') {
      const appointment = await this.prisma.appointment.findUnique({
        where: { id },
        include: { customer: true },
      });
      if (!appointment) throw new NotFoundException('Agendamento não encontrado.');
      const phone = normalizePhone(appointment.customer.whatsapp || appointment.customer.phone);
      const message = render(templates.appointment, {
        cliente: appointment.customer.name,
        empresa: companyName,
        numero: '',
        valor: fmtMoney(appointment.expectedValue ?? 0),
        servico: appointment.serviceType || 'Higienização',
        data: fmtDate(appointment.startAt),
        hora: fmtTime(appointment.startAt),
        endereco: this.addressOf(appointment.customer),
        pix: settings.pixKey || '',
      });
      return { type, phone, message, url: this.buildUrl(phone, message) };
    }

    if ((type as WhatsAppLinkType) === 'RECEIVABLE') {
      const receivable = await this.prisma.receivable.findUnique({
        where: { id },
        include: { customer: true, workOrder: true },
      });
      if (!receivable) throw new NotFoundException('Lançamento financeiro não encontrado.');
      const phone = normalizePhone(receivable.customer.whatsapp || receivable.customer.phone);
      const message = render(templates.receivable, {
        cliente: receivable.customer.name,
        empresa: companyName,
        numero: String(receivable.workOrder.number).padStart(4, '0'),
        valor: fmtMoney(receivable.balance),
        vencimento: fmtDate(receivable.dueDate),
        pix: settings.pixKey || '',
      });
      return { type, phone, message, url: this.buildUrl(phone, message) };
    }

    throw new BadRequestException('Tipo de mensagem inválido.');
  }

  private buildUrl(phone: string, message: string) {
    if (!phone) {
      throw new BadRequestException('Cliente sem telefone/WhatsApp cadastrado.');
    }
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }

  private addressOf(customer: {
    street?: string | null;
    number?: string | null;
    neighborhood?: string | null;
    city?: string | null;
    state?: string | null;
  }) {
    return [
      [customer.street, customer.number].filter(Boolean).join(', '),
      customer.neighborhood,
      [customer.city, customer.state].filter(Boolean).join(' - '),
    ]
      .filter(Boolean)
      .join(', ');
  }
}
