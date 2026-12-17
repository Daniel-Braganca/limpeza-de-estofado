import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import PDFDocument = require('pdfkit');
import { FilesService } from '../files/files.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportsPeriodDto } from './dto/reports-period.dto';

const METHOD_LABEL: Record<string, string> = {
  PIX: 'Pix',
  CASH: 'Dinheiro',
  CREDIT: 'Cartão de crédito',
  DEBIT: 'Cartão de débito',
  TRANSFER: 'Transferência',
};

const QUOTE_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho',
  SENT: 'Enviado',
  WAITING_APPROVAL: 'Aguardando aprovação',
  APPROVED: 'Aprovado',
  REJECTED: 'Recusado',
  EXPIRED: 'Expirado',
};

const WORK_ORDER_STATUS_LABEL: Record<string, string> = {
  OPEN: 'Aberta',
  SCHEDULED: 'Agendada',
  IN_PROGRESS: 'Em execução',
  DONE: 'Concluída',
  CANCELED: 'Cancelada',
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const pad = (value: number) => String(value).padStart(2, '0');

/** Interpreta "YYYY-MM-DD" no fuso local (evita deslocamento do parse UTC). */
function parseLocalDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(value);
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  private period(params: ReportsPeriodDto) {
    const now = new Date();
    let from = params.from ? parseLocalDate(params.from) : new Date(now.getFullYear(), now.getMonth(), 1);
    let to = params.to ? parseLocalDate(params.to) : now;

    if (Number.isNaN(from.getTime())) throw new BadRequestException('Data inicial inválida.');
    if (Number.isNaN(to.getTime())) throw new BadRequestException('Data final inválida.');

    if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to)) {
      to = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999);
    }
    if (from > to) throw new BadRequestException('A data inicial deve ser anterior à data final.');

    return { from, to };
  }

  async overview(params: ReportsPeriodDto) {
    const { from, to } = this.period(params);
    const range = { gte: from, lte: to };
    const activeWorkOrderWhere: Prisma.WorkOrderWhereInput = {
      createdAt: range,
      status: { not: 'CANCELED' },
    };

    const [
      payments,
      expenses,
      workOrders,
      appointments,
      receivables,
      stockMovements,
    ] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where: { paidAt: range },
        select: { amount: true, method: true, paidAt: true },
      }),
      this.prisma.expense.findMany({
        where: { paidAt: range },
        select: { amount: true, category: true, paidAt: true },
      }),
      this.prisma.workOrder.findMany({
        where: { createdAt: range },
        select: { id: true, total: true, status: true, createdAt: true, executedAt: true },
      }),
      this.prisma.appointment.count({
        where: { startAt: range, status: { not: 'CANCELED' } },
      }),
      this.prisma.receivable.aggregate({
        _sum: { balance: true },
        _count: { _all: true },
        where: { status: { in: ['PENDING', 'PARTIAL'] } },
      }),
      this.prisma.stockMovement.findMany({
        where: { createdAt: range, type: 'OUT', workOrderId: { not: null } },
        select: { quantity: true, unitCost: true, product: { select: { cost: true } } },
      }),
    ]);

    const paymentByMethod = await this.prisma.payment.groupBy({
      by: ['method'],
      where: { paidAt: range },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const expensesByCategory = await this.prisma.expense.groupBy({
      by: ['category'],
      where: { paidAt: range },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const quotesByStatus = await this.prisma.quote.groupBy({
      by: ['status'],
      where: { createdAt: range },
      _sum: { total: true },
      _count: { _all: true },
    });
    const topServicesRaw = await this.prisma.workOrderItem.groupBy({
      by: ['description'],
      where: { workOrder: activeWorkOrderWhere },
      _sum: { total: true, quantity: true },
      _count: { _all: true },
      orderBy: { _sum: { total: 'desc' } },
      take: 8,
    });
    const topCustomersRaw = await this.prisma.workOrder.groupBy({
      by: ['customerId'],
      where: activeWorkOrderWhere,
      _sum: { total: true },
      _count: { _all: true },
      orderBy: { _sum: { total: 'desc' } },
      take: 8,
    });
    const customerIds = topCustomersRaw.map((row) => row.customerId);
    const customers = customerIds.length
      ? await this.prisma.customer.findMany({
          where: { id: { in: customerIds } },
          select: { id: true, name: true },
        })
      : [];
    const customerMap = new Map(customers.map((customer) => [customer.id, customer.name]));

    const received = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const spent = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    const billed = workOrders
      .filter((order) => order.status !== 'CANCELED')
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    const doneOrders = workOrders.filter((order) => order.status === 'DONE');
    const doneTotal = doneOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const quotesCreated = quotesByStatus.reduce((sum, row) => sum + row._count._all, 0);
    const quotesApproved = quotesByStatus
      .filter((row) => row.status === 'APPROVED')
      .reduce((sum, row) => sum + row._count._all, 0);
    const stockCost = stockMovements.reduce(
      (sum, movement) =>
        sum +
        Math.abs(Number(movement.quantity || 0)) *
          Number(movement.unitCost ?? movement.product?.cost ?? 0),
      0,
    );

    const byMethod = paymentByMethod
      .map((row) => ({
        method: row.method,
        label: METHOD_LABEL[row.method] || row.method,
        count: row._count._all,
        total: round2(Number(row._sum.amount || 0)),
      }))
      .sort((a, b) => b.total - a.total);

    const byCategory = expensesByCategory
      .map((row) => ({
        category: row.category,
        count: row._count._all,
        total: round2(Number(row._sum.amount || 0)),
      }))
      .sort((a, b) => b.total - a.total);

    const topServices = topServicesRaw.map((row) => ({
      description: row.description,
      quantity: Number(row._sum.quantity || 0),
      count: row._count._all,
      total: round2(Number(row._sum.total || 0)),
    }));

    const topCustomers = topCustomersRaw.map((row) => ({
      customerId: row.customerId,
      name: customerMap.get(row.customerId) || 'Cliente removido',
      count: row._count._all,
      total: round2(Number(row._sum.total || 0)),
    }));

    const quoteStatuses = quotesByStatus
      .map((row) => ({
        status: row.status,
        label: QUOTE_STATUS_LABEL[row.status] || row.status,
        count: row._count._all,
        total: round2(Number(row._sum.total || 0)),
      }))
      .sort((a, b) => b.count - a.count);

    const workOrderStatuses = Object.entries(
      workOrders.reduce<Record<string, number>>((acc, order) => {
        acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
      }, {}),
    ).map(([status, count]) => ({
      status,
      label: WORK_ORDER_STATUS_LABEL[status] || status,
      count,
    }));

    const days = Math.max(
      1,
      Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)) + 1,
    );
    const monthly = days > 62;
    const keys: string[] = [];
    if (monthly) {
      const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
      const last = new Date(to.getFullYear(), to.getMonth(), 1);
      while (cursor <= last) {
        keys.push(monthKey(cursor));
        cursor.setMonth(cursor.getMonth() + 1);
      }
    } else {
      const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
      const last = new Date(to.getFullYear(), to.getMonth(), to.getDate());
      while (cursor <= last) {
        keys.push(dayKey(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const receivedMap = new Map(keys.map((key) => [key, 0]));
    const spentMap = new Map(keys.map((key) => [key, 0]));
    for (const payment of payments) {
      const date = new Date(payment.paidAt);
      const key = monthly ? monthKey(date) : dayKey(date);
      if (receivedMap.has(key)) {
        receivedMap.set(key, (receivedMap.get(key) || 0) + Number(payment.amount || 0));
      }
    }
    for (const expense of expenses) {
      const date = new Date(expense.paidAt);
      const key = monthly ? monthKey(date) : dayKey(date);
      if (spentMap.has(key)) {
        spentMap.set(key, (spentMap.get(key) || 0) + Number(expense.amount || 0));
      }
    }

    const series = keys.map((key) => {
      const [year, month, day] = key.split('-').map(Number);
      const label = monthly ? `${MONTHS[month - 1]}/${String(year).slice(2)}` : `${pad(day)}/${pad(month)}`;
      return {
        key,
        label,
        recebido: round2(receivedMap.get(key) || 0),
        despesas: round2(spentMap.get(key) || 0),
        saldo: round2((receivedMap.get(key) || 0) - (spentMap.get(key) || 0)),
      };
    });

    return {
      range: { from: from.toISOString(), to: to.toISOString(), monthly, days },
      cards: {
        received: round2(received),
        expenses: round2(spent),
        profit: round2(received - spent),
        billed: round2(billed),
        doneTotal: round2(doneTotal),
        doneOrders: doneOrders.length,
        workOrders: workOrders.filter((order) => order.status !== 'CANCELED').length,
        canceledOrders: workOrders.filter((order) => order.status === 'CANCELED').length,
        ticketAverage: doneOrders.length ? round2(doneTotal / doneOrders.length) : 0,
        appointments,
        quotesCreated,
        quotesApproved,
        conversionRate: quotesCreated ? round2((quotesApproved / quotesCreated) * 100) : 0,
        stockCost: round2(stockCost),
        outstanding: round2(Number(receivables._sum.balance || 0)),
        outstandingCount: receivables._count._all,
        paymentsCount: payments.length,
        expensesCount: expenses.length,
      },
      paymentByMethod: byMethod,
      expensesByCategory: byCategory,
      topServices,
      topCustomers,
      quoteStatuses,
      workOrderStatuses,
      series,
    };
  }

  async buildPdf(params: ReportsPeriodDto) {
    const data = await this.overview(params);
    const company = await this.prisma.companySettings.findUnique({ where: { id: 'default' } });
    const logo = await this.files.resolveImageSource(company?.logoUrl);
    return buildReportPdf(data, company, logo);
  }
}

// ── PDF ────────────────────────────────────────────────────────
const NAVY = '#102A43';
const BLUE = '#2563EB';
const INK = '#1E293B';
const MUTED = '#64748B';
const LINE = '#E2E8F0';
const SOFT = '#F5F7FA';

function fmtMoney(value: unknown) {
  return Number(value ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtDate(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function buildReportPdf(
  data: Awaited<ReturnType<ReportsService['overview']>>,
  company: { name?: string | null; tradeName?: string | null; logoUrl?: string | null; phone?: string | null; email?: string | null; instagram?: string | null; pixKey?: string | null } | null,
  logo: string | Buffer | null,
): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageWidth = doc.page.width;
  const left = 40;
  const right = pageWidth - 40;
  const width = right - left;

  doc.rect(0, 0, pageWidth, 100).fill(NAVY);
  if (logo) {
    try {
      doc.image(logo, left, 22, { fit: [140, 56] });
    } catch {
      /* logo opcional */
    }
  }
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(17)
    .text(company?.tradeName || company?.name || 'Bragança Higi&Clean', left, 56, {
      width,
      align: 'right',
    });
  const contact = [company?.phone, company?.email, company?.instagram].filter(Boolean).join('  •  ');
  if (contact) {
    doc.font('Helvetica').fontSize(8.5).fillColor('#CBD5E1').text(contact, left, 80, { width, align: 'right' });
  }

  let y = 120;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text('Relatório gerencial', left, y);
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(MUTED)
    .text(`Período: ${fmtDate(data.range.from)} a ${fmtDate(data.range.to)}`, left, y + 18);
  y += 44;

  const cardW = (width - 12) / 3;
  const cards: Array<[string, string]> = [
    ['Recebido', fmtMoney(data.cards.received)],
    ['Despesas', fmtMoney(data.cards.expenses)],
    ['Lucro', fmtMoney(data.cards.profit)],
    ['Faturamento emitido', fmtMoney(data.cards.billed)],
    ['Ticket médio', fmtMoney(data.cards.ticketAverage)],
    ['A receber (total)', fmtMoney(data.cards.outstanding)],
  ];
  cards.forEach(([label, value], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = left + col * (cardW + 6);
    const cy = y + row * 48;
    doc.roundedRect(x, cy, cardW, 42, 6).fillAndStroke(SOFT, LINE);
    doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(label.toUpperCase(), x + 8, cy + 6, { width: cardW - 16 });
    doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(value, x + 8, cy + 19, { width: cardW - 16 });
  });
  y += 112;

  const sectionTitle = (title: string, extra?: string) => {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(title, left, y);
    if (extra) {
      doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(extra, left, y + 14);
    }
    y += extra ? 30 : 20;
    doc.moveTo(left, y - 6).lineTo(right, y - 6).strokeColor(LINE).lineWidth(1).stroke();
  };

  const line = (label: string, value: string, bold = false) => {
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(9)
      .fillColor(bold ? INK : MUTED)
      .text(label, left, y, { width: width - 110 });
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(INK)
      .text(value, right - 110, y, { width: 110, align: 'right' });
    y += 15;
  };

  sectionTitle('Resumo operacional');
  line('Ordens de serviço (não canceladas)', String(data.cards.workOrders));
  line('OS concluídas no período (criadas)', String(data.cards.doneOrders));
  line('Agendamentos realizados', String(data.cards.appointments));
  line('Orçamentos criados', String(data.cards.quotesCreated));
  line('Orçamentos aprovados', String(data.cards.quotesApproved));
  line('Taxa de conversão', `${data.cards.conversionRate}%`);
  line('Custo de produtos consumidos', fmtMoney(data.cards.stockCost));
  y += 10;

  sectionTitle('Recebimentos por forma de pagamento');
  if (!data.paymentByMethod.length) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Nenhum recebimento no período.', left, y);
    y += 20;
  } else {
    data.paymentByMethod.forEach((row) => line(`${row.label} (${row.count})`, fmtMoney(row.total)));
  }
  y += 10;

  sectionTitle('Despesas por categoria');
  if (!data.expensesByCategory.length) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Nenhuma despesa no período.', left, y);
    y += 20;
  } else {
    data.expensesByCategory.slice(0, 10).forEach((row) =>
      line(`${row.category} (${row.count})`, fmtMoney(row.total)),
    );
  }
  y += 10;

  if (y > 620) {
    doc.addPage();
    y = 60;
  }

  sectionTitle('Serviços mais vendidos');
  if (!data.topServices.length) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Nenhum serviço no período.', left, y);
    y += 20;
  } else {
    data.topServices.forEach((row, index) =>
      line(`${index + 1}. ${row.description} (${row.quantity}x)`, fmtMoney(row.total)),
    );
  }
  y += 10;

  sectionTitle('Principais clientes');
  if (!data.topCustomers.length) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Nenhum cliente no período.', left, y);
    y += 20;
  } else {
    data.topCustomers.forEach((row, index) =>
      line(`${index + 1}. ${row.name} (${row.count} OS)`, fmtMoney(row.total)),
    );
  }

  if (y > 700) {
    doc.addPage();
    y = 60;
  }

  y += 10;
  sectionTitle('Fluxo do período');
  const step = Math.max(1, Math.ceil(data.series.length / 18));
  data.series
    .filter((_, index) => index % step === 0)
    .forEach((row) => line(row.label, `${fmtMoney(row.recebido)}  |  -${fmtMoney(row.despesas)}`));

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor(MUTED)
    .text(
      `${company?.pixKey ? `Pix: ${company.pixKey}  •  ` : ''}Relatório gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
      left,
      doc.page.height - 50,
      { width, align: 'center' },
    );

  doc.end();
  return done;
}
