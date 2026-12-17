import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

@Injectable()
export class ServicesService {
  constructor(private prisma: PrismaService) {}

  list(includeInactive = false) {
    return this.prisma.service.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateServiceDto) {
    return this.prisma.service.create({
      data: {
        name: dto.name.trim(),
        description: this.clean(dto.description),
        category: this.clean(dto.category),
        basePrice: round2(Number(dto.basePrice)),
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async update(id: string, dto: UpdateServiceDto) {
    const exists = await this.prisma.service.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Serviço não encontrado.');

    const data: Prisma.ServiceUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = this.clean(dto.description);
    if (dto.category !== undefined) data.category = this.clean(dto.category);
    if (dto.basePrice !== undefined) data.basePrice = round2(Number(dto.basePrice));
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.active !== undefined) data.active = dto.active;

    return this.prisma.service.update({ where: { id }, data });
  }

  async remove(id: string) {
    const exists = await this.prisma.service.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Serviço não encontrado.');
    await this.prisma.service.update({ where: { id }, data: { active: false } });
    return { ok: true };
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
