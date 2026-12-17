import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReceivableStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { ListReceivablesDto } from './dto/list-receivables.dto';
import { UpdateReceivableDto } from './dto/update-receivable.dto';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const receivableInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      whatsapp: true,
      email: true,
      city: true,
      state: true,
    },
  },
  workOrder: {
    select: {
      id: true,
      number: true,
      status: true,
      total: true,
      paymentMethod: true,
      scheduledAt: true,
      executedAt: true,
      createdAt: true,
    },
  },
  payments: { orderBy: { paidAt: 'desc' } },
} satisfies Prisma.ReceivableInclude;

const OPEN_STATUSES: ReceivableStatus[] = ['PENDING', 'PARTIAL'];

@Injectable()
export class FinanceService {
  constructor(private prisma: PrismaService) {}

  async listReceivables(params: ListReceivablesDto) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));
    const search = (params.search || '').trim();

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const dueFrom = params.dueFrom ? new Date(params.dueFrom) : undefined;
    const dueTo = params.dueTo ? new Date(params.dueTo) : undefined;
    const dueFilter: Prisma.DateTimeNullableFilter = {
      ...(dueFrom ? { gte: dueFrom } : {}),
      ...(dueTo ? { lt: dueTo } : {}),
    };

    const baseWhere: Prisma.ReceivableWhereInput = {};
    if (search) {
      const or: Prisma.ReceivableWhereInput[] = [
        { customer: { name: { contains: search, mode: 'insensitive' } } },
        { customer: { phone: { contains: search, mode: 'insensitive' } } },
        { customer: { whatsapp: { contains: search, mode: 'insensitive' } } },
      ];
      const numeric = Number(search.replace(/\D/g, ''));
      if (numeric > 0) or.push({ workOrder: { number: numeric } });
      baseWhere.OR = or;
    }
    if (Object.keys(dueFilter).length > 0) baseWhere.dueDate = dueFilter;

    const where: Prisma.ReceivableWhereInput = { ...baseWhere };
    if (params.status === 'OVERDUE') {
      const overdueLimit =
        dueTo && dueTo.getTime() < startOfToday.getTime() ? dueTo : startOfToday;
      where.status = { in: OPEN_STATUSES };
      where.dueDate = { ...dueFilter, lt: overdueLimit };
    } else if (params.status) {
      where.status = params.status;
    }

    const [items, total, baseRows, openAggregate] = await this.prisma.$transaction([
      this.prisma.receivable.findMany({
        where,
        include: receivableInclude,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.receivable.count({ where }),
      this.prisma.receivable.findMany({
        where: baseWhere,
        select: { status: true, balance: true, dueDate: true },
      }),
      this.prisma.receivable.aggregate({
        _sum: { balance: true },
        where: { ...baseWhere, status: { in: OPEN_STATUSES } },
      }),
    ]);

    const counts = { PENDING: 0, PARTIAL: 0, PAID: 0, CANCELED: 0, OVERDUE: 0 };
    let totalOverdue = 0;
    for (const row of baseRows) {
      if (row.status in counts) counts[row.status] += 1;
      if (
        OPEN_STATUSES.includes(row.status) &&
        row.dueDate &&
        row.dueDate.getTime() < startOfToday.getTime()
      ) {
        counts.OVERDUE += 1;
        totalOverdue += Number(row.balance);
      }
    }

    return {
      items,
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      counts,
      totalOpen: Number(openAggregate._sum.balance ?? 0),
      totalOverdue: round2(totalOverdue),
    };
  }

  async getReceivable(id: string) {
    const receivable = await this.prisma.receivable.findUnique({
      where: { id },
      include: receivableInclude,
    });
    if (!receivable) throw new NotFoundException('Conta a receber não encontrada.');
    return receivable;
  }

  async updateReceivable(id: string, dto: UpdateReceivableDto) {
    await this.ensureReceivable(id);
    if (dto.dueDate !== undefined) {
      await this.prisma.receivable.update({
        where: { id },
        data: { dueDate: dto.dueDate ? new Date(dto.dueDate) : null },
      });
    }
    return this.getReceivable(id);
  }

  async addPayment(id: string, dto: CreatePaymentDto, createdById?: string) {
    const receivable = await this.prisma.receivable.findUnique({
      where: { id },
      include: { payments: { select: { amount: true } } },
    });
    if (!receivable) throw new NotFoundException('Conta a receber não encontrada.');
    if (receivable.status === 'CANCELED') {
      throw new ConflictException('Esta conta está cancelada e não aceita recebimentos.');
    }

    const amount = round2(Number(dto.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Informe um valor de recebimento válido.');
    }

    const paid = receivable.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = round2(Number(receivable.amountTotal) - paid);
    if (balance <= 0) {
      throw new ConflictException('Esta conta já está totalmente recebida.');
    }
    if (amount > balance + 0.001) {
      throw new BadRequestException(
        `O valor recebido não pode ser maior que o saldo devedor (R$ ${balance
          .toFixed(2)
          .replace('.', ',')}).`,
      );
    }

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) throw new BadRequestException('Data de recebimento inválida.');

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          receivableId: receivable.id,
          workOrderId: receivable.workOrderId,
          customerId: receivable.customerId,
          amount,
          method: dto.method,
          paidAt,
          notes: this.clean(dto.notes),
          reference: this.clean(dto.reference),
          createdById: createdById ?? null,
        },
      });

      const newPaid = round2(paid + amount);
      const newBalance = Math.max(0, round2(Number(receivable.amountTotal) - newPaid));
      await tx.receivable.update({
        where: { id: receivable.id },
        data: {
          amountPaid: newPaid,
          balance: newBalance,
          status: newBalance <= 0 ? 'PAID' : 'PARTIAL',
        },
      });
    });

    return this.getReceivable(id);
  }

  async removePayment(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { receivable: true },
    });
    if (!payment) throw new NotFoundException('Recebimento não encontrado.');

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id } });

      const aggregate = await tx.payment.aggregate({
        _sum: { amount: true },
        where: { receivableId: payment.receivableId },
      });
      const paid = round2(Number(aggregate._sum.amount ?? 0));
      const total = Number(payment.receivable.amountTotal);
      const balance = Math.max(0, round2(total - paid));
      const canceled = payment.receivable.status === 'CANCELED';
      const status: ReceivableStatus = canceled
        ? 'CANCELED'
        : paid <= 0
          ? 'PENDING'
          : balance <= 0
            ? 'PAID'
            : 'PARTIAL';

      await tx.receivable.update({
        where: { id: payment.receivableId },
        data: {
          amountPaid: paid,
          balance: canceled ? 0 : balance,
          status,
        },
      });
    });

    return { ok: true };
  }

  async summary(params: { from?: string; to?: string }) {
    const { start, end } = this.period(params);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [open, overdue, received, expenses] = await this.prisma.$transaction([
      this.prisma.receivable.aggregate({
        _sum: { balance: true },
        _count: { _all: true },
        where: { status: { in: OPEN_STATUSES } },
      }),
      this.prisma.receivable.aggregate({
        _sum: { balance: true },
        _count: { _all: true },
        where: {
          status: { in: OPEN_STATUSES },
          dueDate: { lt: startOfToday },
        },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        _count: { _all: true },
        where: { paidAt: { gte: start, lt: end } },
      }),
      this.prisma.expense.aggregate({
        _sum: { amount: true },
        _count: { _all: true },
        where: { paidAt: { gte: start, lt: end } },
      }),
    ]);

    const methods = await this.prisma.payment.groupBy({
      by: ['method'],
      _sum: { amount: true },
      _count: { _all: true },
      where: { paidAt: { gte: start, lt: end } },
    });

    const receivedTotal = round2(Number(received._sum.amount ?? 0));
    const expensesTotal = round2(Number(expenses._sum.amount ?? 0));

    return {
      period: { from: start.toISOString(), to: end.toISOString() },
      openAmount: round2(Number(open._sum.balance ?? 0)),
      openCount: open._count._all,
      overdueAmount: round2(Number(overdue._sum.balance ?? 0)),
      overdueCount: overdue._count._all,
      received: receivedTotal,
      receivedCount: received._count._all,
      expenses: expensesTotal,
      expensesCount: expenses._count._all,
      net: round2(receivedTotal - expensesTotal),
      byMethod: methods
        .map((row) => ({
          method: row.method,
          total: round2(Number(row._sum.amount ?? 0)),
          count: row._count._all,
        }))
        .sort((a, b) => b.total - a.total),
    };
  }

  async cashFlow(params: { from?: string; to?: string }) {
    const { start, end } = this.period(params);

    const [payments, expenses] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where: { paidAt: { gte: start, lt: end } },
        select: { paidAt: true, amount: true, method: true },
        orderBy: { paidAt: 'asc' },
      }),
      this.prisma.expense.findMany({
        where: { paidAt: { gte: start, lt: end } },
        select: { paidAt: true, amount: true, category: true },
        orderBy: { paidAt: 'asc' },
      }),
    ]);

    const dayMap = new Map<string, { received: number; expenses: number }>();
    const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (cursor.getTime() < end.getTime()) {
      dayMap.set(this.dateKey(cursor), { received: 0, expenses: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const payment of payments) {
      const key = this.dateKey(new Date(payment.paidAt));
      const day = dayMap.get(key);
      if (day) day.received = round2(day.received + Number(payment.amount));
    }
    for (const expense of expenses) {
      const key = this.dateKey(new Date(expense.paidAt));
      const day = dayMap.get(key);
      if (day) day.expenses = round2(day.expenses + Number(expense.amount));
    }

    const days = [...dayMap.entries()].map(([date, values]) => ({
      date,
      received: values.received,
      expenses: values.expenses,
      balance: round2(values.received - values.expenses),
    }));

    const totalReceived = round2(days.reduce((sum, day) => sum + day.received, 0));
    const totalExpenses = round2(days.reduce((sum, day) => sum + day.expenses, 0));

    return {
      period: { from: start.toISOString(), to: end.toISOString() },
      days,
      totalReceived,
      totalExpenses,
      balance: round2(totalReceived - totalExpenses),
    };
  }

  private period(params: { from?: string; to?: string }) {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), 1);
    let end = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    if (params.from) {
      start = new Date(params.from);
      if (Number.isNaN(start.getTime())) throw new BadRequestException('Data inicial inválida.');
    }
    if (params.to) {
      end = new Date(params.to);
      if (Number.isNaN(end.getTime())) throw new BadRequestException('Data final inválida.');
    }
    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException('A data final deve ser maior que a data inicial.');
    }
    return { start, end };
  }

  private dateKey(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private async ensureReceivable(id: string) {
    const exists = await this.prisma.receivable.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Conta a receber não encontrada.');
    return exists;
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
