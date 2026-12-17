import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, QuoteStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateQuoteDto, QuoteItemDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  whatsapp: true,
  email: true,
  cpf: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  city: true,
  state: true,
} satisfies Prisma.CustomerSelect;

const quoteInclude = {
  customer: { select: customerSelect },
  items: { orderBy: { id: 'asc' } },
  workOrder: { select: { id: true, number: true, status: true } },
} satisfies Prisma.QuoteInclude;

const allStatuses: QuoteStatus[] = [
  'DRAFT',
  'SENT',
  'WAITING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
];

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

@Injectable()
export class QuotesService {
  constructor(private prisma: PrismaService) {}

  async list(params: { search?: string; status?: QuoteStatus; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));
    const search = (params.search || '').trim();

    const baseWhere: Prisma.QuoteWhereInput = {};
    if (search) {
      const or: Prisma.QuoteWhereInput[] = [
        { customer: { name: { contains: search, mode: 'insensitive' } } },
        { customer: { phone: { contains: search, mode: 'insensitive' } } },
        { customer: { whatsapp: { contains: search, mode: 'insensitive' } } },
      ];
      const numeric = Number(search.replace(/\D/g, ''));
      if (numeric > 0) or.push({ code: numeric });
      baseWhere.OR = or;
    }

    const where: Prisma.QuoteWhereInput = {
      ...baseWhere,
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total, statusRows] = await this.prisma.$transaction([
      this.prisma.quote.findMany({
        where,
        include: quoteInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.quote.count({ where }),
      this.prisma.quote.findMany({ where: baseWhere, select: { status: true } }),
    ]);

    const counts = allStatuses.reduce<Record<string, number>>((acc, status) => {
      acc[status] = 0;
      return acc;
    }, {});
    for (const row of statusRows) counts[row.status] += 1;

    return {
      items,
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      counts,
    };
  }

  async get(id: string) {
    const quote = await this.prisma.quote.findUnique({ where: { id }, include: quoteInclude });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    return quote;
  }

  async create(dto: CreateQuoteDto, createdById?: string) {
    const customer = await this.ensureCustomer(dto.customerId);
    const items = this.buildItems(dto.items);
    const subtotal = this.sumItems(items);
    const discount = round2(dto.discount ?? 0);
    const total = Math.max(0, round2(subtotal - discount));

    return this.prisma.quote.create({
      data: {
        customerId: customer.id,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        discount,
        subtotal,
        total,
        expectedPaymentMethod: dto.expectedPaymentMethod ?? null,
        status: dto.status ?? 'DRAFT',
        notes: this.clean(dto.notes),
        terms: this.clean(dto.terms),
        createdById: createdById ?? null,
        items: { create: items },
      },
      include: quoteInclude,
    });
  }

  async update(id: string, dto: UpdateQuoteDto) {
    const current = await this.prisma.quote.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Orçamento não encontrado.');

    if (dto.customerId && dto.customerId !== current.customerId) {
      await this.ensureCustomer(dto.customerId);
    }

    const data: Prisma.QuoteUpdateInput = {};

    if (dto.customerId) data.customer = { connect: { id: dto.customerId } };
    if (dto.validUntil !== undefined) {
      data.validUntil = dto.validUntil ? new Date(dto.validUntil) : null;
    }
    if (dto.expectedPaymentMethod !== undefined) {
      data.expectedPaymentMethod = dto.expectedPaymentMethod ?? null;
    }
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = this.clean(dto.notes);
    if (dto.terms !== undefined) data.terms = this.clean(dto.terms);

    let subtotal = Number(current.subtotal);
    if (dto.items) {
      const items = this.buildItems(dto.items);
      subtotal = this.sumItems(items);
      data.items = { deleteMany: {}, create: items };
    }

    const discount = dto.discount !== undefined ? round2(dto.discount) : Number(current.discount);
    data.discount = discount;
    data.subtotal = subtotal;
    data.total = Math.max(0, round2(subtotal - discount));

    return this.prisma.quote.update({ where: { id }, data, include: quoteInclude });
  }

  async setStatus(id: string, status: QuoteStatus) {
    const exists = await this.prisma.quote.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Orçamento não encontrado.');
    return this.prisma.quote.update({ where: { id }, data: { status }, include: quoteInclude });
  }

  async remove(id: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id },
      select: { id: true, workOrder: { select: { id: true } } },
    });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    if (quote.workOrder) {
      throw new ConflictException(
        'Este orçamento já está vinculado a uma ordem de serviço e não pode ser excluído.',
      );
    }
    await this.prisma.quote.delete({ where: { id } });
    return { ok: true };
  }

  private buildItems(items: QuoteItemDto[]) {
    if (!items.length) throw new BadRequestException('Adicione pelo menos um item ao orçamento.');

    return items.map((item) => {
      const description = (item.description || '').trim();
      if (!description) throw new BadRequestException('Todo item precisa de uma descrição.');
      if (Number(item.quantity) < 1) {
        throw new BadRequestException('A quantidade deve ser maior que zero.');
      }
      if (Number(item.unitPrice) < 0) {
        throw new BadRequestException('O preço unitário não pode ser negativo.');
      }

      const quantity = Math.round(Number(item.quantity));
      const unitPrice = round2(Number(item.unitPrice));

      return {
        serviceId: item.serviceId || null,
        description,
        upholsteryType: this.clean(item.upholsteryType),
        quantity,
        unitPrice,
        total: round2(quantity * unitPrice),
      };
    });
  }

  private sumItems(items: { total: number }[]) {
    return round2(items.reduce((sum, item) => sum + Number(item.total), 0));
  }

  private async ensureCustomer(customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, active: true },
      select: { id: true },
    });
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    return customer;
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
