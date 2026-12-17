import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService) {}

  async list(params: { search?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));
    const search = (params.search || '').trim();

    const where: Prisma.CustomerWhereInput = {
      active: true,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { whatsapp: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return { items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async get(id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, active: true },
      include: {
        quotes: { orderBy: { createdAt: 'desc' }, take: 10 },
        appointments: { orderBy: { startAt: 'desc' }, take: 10 },
        workOrders: { orderBy: { createdAt: 'desc' }, take: 10, include: { receivable: true } },
        payments: { orderBy: { paidAt: 'desc' }, take: 10 },
      },
    });
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    return customer;
  }

  create(dto: CreateCustomerDto) {
    return this.prisma.customer.create({ data: this.normalize(dto) });
  }

  async update(id: string, dto: UpdateCustomerDto) {
    await this.ensureExists(id);
    return this.prisma.customer.update({ where: { id }, data: this.normalize(dto) });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.customer.update({ where: { id }, data: { active: false } });
    return { ok: true };
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.customer.findFirst({ where: { id, active: true }, select: { id: true } });
    if (!exists) throw new NotFoundException('Cliente não encontrado.');
  }

  private normalize(dto: Partial<CreateCustomerDto>) {
    const clean = (v?: string) => {
      if (v === undefined) return undefined;
      const t = v.trim();
      return t === '' ? null : t;
    };
    return {
      ...dto,
      name: dto.name?.trim(),
      phone: clean(dto.phone),
      whatsapp: clean(dto.whatsapp),
      cpf: clean(dto.cpf),
      email: clean(dto.email)?.toLowerCase(),
      cep: clean(dto.cep),
      street: clean(dto.street),
      number: clean(dto.number),
      complement: clean(dto.complement),
      neighborhood: clean(dto.neighborhood),
      city: clean(dto.city),
      state: clean(dto.state)?.toUpperCase(),
      notes: clean(dto.notes),
    } as Prisma.CustomerUncheckedCreateInput;
  }
}