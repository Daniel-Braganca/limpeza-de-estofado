import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async summary() {
    const now = new Date();
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [paidAgg, pendingAgg, expensesAgg, appointmentsMonth, pendingQuotes, upcoming, paymentsForChart, billedAgg] =
      await this.prisma.$transaction([
        this.prisma.payment.aggregate({ _sum: { amount: true }, where: { paidAt: { gte: startMonth, lt: endMonth } } }),
        this.prisma.receivable.aggregate({ _sum: { balance: true }, where: { status: { in: ['PENDING', 'PARTIAL'] } } }),
        this.prisma.expense.aggregate({ _sum: { amount: true }, where: { paidAt: { gte: startMonth, lt: endMonth } } }),
        this.prisma.appointment.count({ where: { startAt: { gte: startMonth, lt: endMonth }, status: { not: 'CANCELED' } } }),
        this.prisma.quote.count({ where: { status: { in: ['SENT', 'WAITING_APPROVAL'] } } }),
        this.prisma.appointment.findMany({
          where: { startAt: { gte: now }, status: { in: ['SCHEDULED', 'CONFIRMED', 'EN_ROUTE'] } },
          orderBy: { startAt: 'asc' },
          take: 5,
          include: { customer: { select: { name: true, phone: true, whatsapp: true, street: true, number: true, neighborhood: true, city: true } } },
        }),
        this.prisma.payment.findMany({
          where: { paidAt: { gte: sixMonthsAgo, lt: endMonth } },
          select: { paidAt: true, amount: true },
        }),
        this.prisma.workOrder.aggregate({
          _sum: { total: true },
          where: { status: { in: ['DONE', 'SCHEDULED', 'IN_PROGRESS', 'OPEN'] }, createdAt: { gte: startMonth, lt: endMonth } },
        }),
      ]);

    const monthKeys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const monthMap = new Map<string, number>(monthKeys.map((k) => [k, 0]));
    for (const p of paymentsForChart) {
      const d = new Date(p.paidAt);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap.has(k)) monthMap.set(k, (monthMap.get(k) || 0) + Number(p.amount || 0));
    }
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const revenueByMonth = monthKeys.map((k) => {
      const [, m] = k.split('-').map(Number);
      return { mes: monthNames[m - 1], valor: Number((monthMap.get(k) || 0).toFixed(2)) };
    });

    const totalReceived = Number(paidAgg._sum.amount || 0);
    const pendingAmount = Number(pendingAgg._sum.balance || 0);
    const expensesMonth = Number(expensesAgg._sum.amount || 0);
    const billedMonth = Number(billedAgg._sum.total || 0);

    return {
      cards: {
        billedMonth,
        totalReceived,
        pendingAmount,
        expensesMonth,
        estimatedProfit: Number((totalReceived - expensesMonth).toFixed(2)),
        appointmentsMonth,
        pendingQuotes,
        upcomingCount: upcoming.length,
      },
      revenueByMonth,
      upcoming: upcoming.map((a) => ({
        id: a.id,
        customerName: a.customer.name,
        time: a.startAt,
        serviceType: a.serviceType || 'Atendimento',
        address: [a.customer.street, a.customer.number, a.customer.neighborhood, a.customer.city].filter(Boolean).join(', ') || 'Endereço não informado',
        whatsapp: a.customer.whatsapp || a.customer.phone || null,
        status: a.status,
      })),
    };
  }
}