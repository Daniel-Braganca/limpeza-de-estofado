import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ListExpensesDto } from './dto/list-expenses.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

@Injectable()
export class ExpensesService {
  constructor(private prisma: PrismaService) {}

  async list(params: ListExpensesDto) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));
    const search = (params.search || '').trim();
    const category = (params.category || '').trim();

    const where: Prisma.ExpenseWhereInput = {};
    if (search) {
      where.OR = [
        { description: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { notes: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;

    if (params.from || params.to) {
      const from = params.from ? new Date(params.from) : undefined;
      const to = params.to ? new Date(params.to) : undefined;
      if (from && Number.isNaN(from.getTime())) {
        throw new BadRequestException('Data inicial inválida.');
      }
      if (to && Number.isNaN(to.getTime())) {
        throw new BadRequestException('Data final inválida.');
      }
      where.paidAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lt: to } : {}),
      };
    }

    const [items, total, aggregate] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.aggregate({ _sum: { amount: true }, where }),
    ]);

    const byCategory = await this.prisma.expense.groupBy({
      by: ['category'],
      _sum: { amount: true },
      _count: { _all: true },
      where,
    });

    return {
      items,
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      totalAmount: round2(Number(aggregate._sum.amount ?? 0)),
      byCategory: byCategory
        .map((row) => ({
          category: row.category,
          total: round2(Number(row._sum.amount ?? 0)),
          count: row._count._all,
        }))
        .sort((a, b) => b.total - a.total),
    };
  }

  async get(id: string) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new NotFoundException('Despesa não encontrada.');
    return expense;
  }

  create(dto: CreateExpenseDto, createdById?: string) {
    return this.prisma.expense.create({
      data: {
        description: dto.description.trim(),
        category: dto.category.trim(),
        amount: round2(Number(dto.amount)),
        paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
        method: dto.method ?? null,
        notes: this.clean(dto.notes),
        createdById: createdById ?? null,
      },
    });
  }

  async update(id: string, dto: UpdateExpenseDto) {
    await this.ensureExists(id);

    const data: Prisma.ExpenseUpdateInput = {};
    if (dto.description !== undefined) data.description = dto.description.trim();
    if (dto.category !== undefined) data.category = dto.category.trim();
    if (dto.amount !== undefined) data.amount = round2(Number(dto.amount));
    if (dto.paidAt !== undefined) data.paidAt = new Date(dto.paidAt);
    if (dto.method !== undefined) data.method = dto.method ?? null;
    if (dto.notes !== undefined) data.notes = this.clean(dto.notes);

    return this.prisma.expense.update({ where: { id }, data });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.expense.delete({ where: { id } });
    return { ok: true };
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.expense.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Despesa não encontrada.');
    return exists;
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
