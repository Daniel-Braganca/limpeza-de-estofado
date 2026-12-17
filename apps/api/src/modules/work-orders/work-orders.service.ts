import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, WorkOrderStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { ListWorkOrdersDto } from './dto/list-work-orders.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { WorkOrderDetailsDto } from './dto/work-order-details.dto';
import { WorkOrderItemDto } from './dto/work-order-item.dto';

const workOrderInclude = {
  customer: true,
  quote: { select: { id: true, code: true, status: true, total: true } },
  appointment: { select: { id: true, startAt: true, status: true, serviceType: true } },
  items: { orderBy: { id: 'asc' } },
  details: true,
  photos: { orderBy: { createdAt: 'asc' } },
  stockMovements: {
    include: {
      product: { select: { id: true, name: true, unit: true, category: true, cost: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  receivable: { include: { payments: { orderBy: { paidAt: 'asc' } } } },
} satisfies Prisma.WorkOrderInclude;

const allStatuses: WorkOrderStatus[] = [
  'OPEN',
  'SCHEDULED',
  'IN_PROGRESS',
  'DONE',
  'CANCELED',
];

const STATUS_LABEL: Record<WorkOrderStatus, string> = {
  OPEN: 'Aberta',
  SCHEDULED: 'Agendada',
  IN_PROGRESS: 'Em execução',
  DONE: 'Concluída',
  CANCELED: 'Cancelada',
};

const ALLOWED_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  OPEN: ['SCHEDULED', 'IN_PROGRESS', 'CANCELED'],
  SCHEDULED: ['OPEN', 'IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['SCHEDULED', 'DONE', 'CANCELED'],
  DONE: ['IN_PROGRESS'],
  CANCELED: ['OPEN'],
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

@Injectable()
export class WorkOrdersService {
  constructor(private prisma: PrismaService) {}

  async list(params: ListWorkOrdersDto) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));
    const search = (params.search || '').trim();

    const baseWhere: Prisma.WorkOrderWhereInput = {};
    if (search) {
      const or: Prisma.WorkOrderWhereInput[] = [
        { customer: { name: { contains: search, mode: 'insensitive' } } },
        { customer: { phone: { contains: search, mode: 'insensitive' } } },
        { customer: { whatsapp: { contains: search, mode: 'insensitive' } } },
      ];
      const numeric = Number(search.replace(/\D/g, ''));
      if (numeric > 0) or.push({ number: numeric });
      baseWhere.OR = or;
    }

    const where: Prisma.WorkOrderWhereInput = {
      ...baseWhere,
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total, statusRows, aggregate] = await this.prisma.$transaction([
      this.prisma.workOrder.findMany({
        where,
        include: workOrderInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.workOrder.count({ where }),
      this.prisma.workOrder.findMany({ where: baseWhere, select: { status: true } }),
      this.prisma.workOrder.aggregate({
        _sum: { total: true },
        where: { ...baseWhere, status: { not: 'CANCELED' } },
      }),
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
      totalValue: Number(aggregate._sum.total ?? 0),
    };
  }

  async get(id: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id },
      include: workOrderInclude,
    });
    if (!workOrder) throw new NotFoundException('Ordem de serviço não encontrada.');
    return workOrder;
  }

  async create(dto: CreateWorkOrderDto, createdById?: string) {
    const [quote, appointment] = await Promise.all([
      dto.quoteId
        ? this.prisma.quote.findUnique({
            where: { id: dto.quoteId },
            include: { customer: true, items: true, workOrder: { select: { id: true } } },
          })
        : null,
      dto.appointmentId
        ? this.prisma.appointment.findUnique({
            where: { id: dto.appointmentId },
            include: { customer: true, workOrder: { select: { id: true } } },
          })
        : null,
    ]);

    if (dto.quoteId && !quote) throw new NotFoundException('Orçamento não encontrado.');
    if (quote?.workOrder) {
      throw new ConflictException(
        `O orçamento #${String(quote.code).padStart(4, '0')} já possui uma ordem de serviço.`,
      );
    }
    if (quote && (quote.status === 'REJECTED' || quote.status === 'EXPIRED')) {
      throw new BadRequestException(
        'Não é possível gerar OS de um orçamento recusado ou expirado.',
      );
    }

    if (dto.appointmentId && !appointment) {
      throw new NotFoundException('Agendamento não encontrado.');
    }
    if (appointment?.workOrderId) {
      throw new ConflictException('Este agendamento já possui uma ordem de serviço.');
    }

    let customerId = dto.customerId || quote?.customerId || appointment?.customerId;
    if (!customerId) throw new BadRequestException('Selecione o cliente da ordem de serviço.');
    if (quote && customerId !== quote.customerId) {
      throw new BadRequestException('O orçamento pertence a outro cliente.');
    }
    if (appointment && customerId !== appointment.customerId) {
      throw new BadRequestException('O agendamento pertence a outro cliente.');
    }

    const customer = await this.ensureCustomer(customerId);

    let baseItems: WorkOrderItemDto[] | undefined = dto.items;
    if ((!baseItems || baseItems.length === 0) && quote) {
      baseItems = quote.items.map((item) => ({
        serviceId: item.serviceId,
        description: item.description,
        upholsteryType: item.upholsteryType,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
      }));
    }
    if ((!baseItems || baseItems.length === 0) && appointment) {
      baseItems = [
        {
          description: appointment.serviceType || 'Serviço de higienização',
          quantity: 1,
          unitPrice: Number(appointment.expectedValue ?? 0),
        },
      ];
    }
    if (!baseItems || baseItems.length === 0) {
      throw new BadRequestException('Adicione pelo menos um item à ordem de serviço.');
    }

    const items = this.buildItems(baseItems);
    const subtotal = this.sumItems(items);
    const discount = round2(
      Number(dto.discount !== undefined ? dto.discount : quote ? quote.discount : 0),
    );
    const total = Math.max(0, round2(subtotal - discount));
    const scheduledAt = dto.scheduledAt
      ? new Date(dto.scheduledAt)
      : appointment?.startAt ?? null;
    const status: WorkOrderStatus = dto.status ?? (scheduledAt ? 'SCHEDULED' : 'OPEN');
    const paymentMethod =
      dto.paymentMethod !== undefined
        ? dto.paymentMethod
        : quote?.expectedPaymentMethod ?? null;
    const technicalNotes =
      dto.technicalNotes !== undefined
        ? this.clean(dto.technicalNotes)
        : quote?.notes ?? null;

    const addressSnapshot = this.addressSnapshot(customer);

    const created = await this.prisma.$transaction(async (tx) => {
      const workOrder = await tx.workOrder.create({
        data: {
          customerId: customer.id,
          quoteId: quote?.id ?? null,
          appointmentId: appointment?.id ?? null,
          scheduledAt,
          addressSnapshot,
          status,
          subtotal,
          discount,
          total,
          paymentMethod,
          technicalNotes,
          createdById: createdById ?? null,
          items: { create: items },
          ...(dto.details
            ? { details: { create: this.detailData(dto.details) } }
            : {}),
        },
      });

      if (quote && quote.status !== 'APPROVED') {
        await tx.quote.update({ where: { id: quote.id }, data: { status: 'APPROVED' } });
      }

      if (appointment) {
        await tx.appointment.update({
          where: { id: appointment.id },
          data: { workOrderId: workOrder.id, ...(quote ? { quoteId: quote.id } : {}) },
        });
      }

      if (total > 0) {
        await tx.receivable.create({
          data: {
            workOrderId: workOrder.id,
            customerId: customer.id,
            dueDate: scheduledAt ?? null,
            amountTotal: total,
            balance: total,
            status: 'PENDING',
          },
        });
      }

      return workOrder;
    });

    return this.get(created.id);
  }

  async update(id: string, dto: UpdateWorkOrderDto) {
    const current = await this.prisma.workOrder.findUnique({
      where: { id },
      include: { receivable: { include: { payments: true } } },
    });
    if (!current) throw new NotFoundException('Ordem de serviço não encontrada.');

    let customerId = current.customerId;
    if (dto.customerId && dto.customerId !== current.customerId) {
      const customer = await this.ensureCustomer(dto.customerId);
      customerId = customer.id;
    }

    let subtotal = Number(current.subtotal);
    if (dto.items) {
      if (dto.items.length === 0) {
        throw new BadRequestException('Adicione pelo menos um item à ordem de serviço.');
      }
      const items = this.buildItems(dto.items);
      subtotal = this.sumItems(items);
    }

    const discount =
      dto.discount !== undefined ? round2(Number(dto.discount)) : Number(current.discount);
    const total = Math.max(0, round2(subtotal - discount));

    if (dto.status !== undefined && dto.status !== current.status) {
      this.assertTransition(current.status, dto.status);
      const paid = current.receivable
        ? current.receivable.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
        : 0;
      if (dto.status === 'CANCELED' && paid > 0) {
        throw new ConflictException(
          'Esta OS já possui pagamentos registrados e não pode ser cancelada.',
        );
      }
    }

    const data: Prisma.WorkOrderUpdateInput = {
      subtotal,
      discount,
      total,
    };

    if (dto.customerId) data.customer = { connect: { id: customerId } };
    if (dto.scheduledAt !== undefined) {
      data.scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    }
    if (dto.executedAt !== undefined) {
      data.executedAt = dto.executedAt ? new Date(dto.executedAt) : null;
    }
    if (dto.paymentMethod !== undefined) {
      data.paymentMethod = dto.paymentMethod ?? null;
    }
    if (dto.technicalNotes !== undefined) {
      data.technicalNotes = this.clean(dto.technicalNotes);
    }
    if (dto.items) {
      data.items = { deleteMany: {}, create: this.buildItems(dto.items) };
    }
    if (dto.details !== undefined) {
      data.details = { deleteMany: {}, create: this.detailData(dto.details) };
    }

    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'DONE' && !current.executedAt && dto.executedAt === undefined) {
        data.executedAt = new Date();
      }
    }

    const nextStatus = (dto.status ?? current.status) as WorkOrderStatus;

    await this.prisma.$transaction(async (tx) => {
      await tx.workOrder.update({ where: { id }, data });
      await this.syncReceivable(tx, id, total, customerId, nextStatus, current);
    });

    return this.get(id);
  }

  async setStatus(id: string, status: WorkOrderStatus) {
    return this.update(id, { status });
  }

  async remove(id: string) {
    const current = await this.prisma.workOrder.findUnique({
      where: { id },
      include: {
        receivable: { include: { payments: { select: { id: true } } } },
        appointment: { select: { id: true } },
      },
    });
    if (!current) throw new NotFoundException('Ordem de serviço não encontrada.');

    if (current.status !== 'OPEN' && current.status !== 'CANCELED') {
      throw new ConflictException(
        'Apenas ordens de serviço abertas ou canceladas podem ser excluídas. Use o cancelamento para preservar o histórico.',
      );
    }
    if (current.receivable && current.receivable.payments.length > 0) {
      throw new ConflictException(
        'Esta OS possui pagamentos registrados e não pode ser excluída.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (current.receivable) {
        await tx.receivable.delete({ where: { workOrderId: current.id } });
      }
      if (current.appointment) {
        await tx.appointment.update({
          where: { id: current.appointment.id },
          data: { workOrderId: null },
        });
      }
      await tx.workOrder.delete({ where: { id: current.id } });
    });

    return { ok: true };
  }

  private async syncReceivable(
    tx: Prisma.TransactionClient,
    workOrderId: string,
    total: number,
    customerId: string,
    status: WorkOrderStatus,
    current: {
      receivable: { id: string; payments: { amount: Prisma.Decimal }[] } | null;
    },
  ) {
    const paid = current.receivable
      ? current.receivable.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
      : 0;

    if (!current.receivable) {
      if (total > 0 && status !== 'CANCELED') {
        await tx.receivable.create({
          data: {
            workOrderId,
            customerId,
            dueDate: null,
            amountTotal: total,
            balance: total,
            status: 'PENDING',
          },
        });
      }
      return;
    }

    if (status === 'CANCELED') {
      await tx.receivable.update({
        where: { workOrderId },
        data: { amountTotal: total, balance: 0, status: 'CANCELED' },
      });
      return;
    }

    if (total <= 0 && paid === 0) {
      await tx.receivable.delete({ where: { workOrderId } });
      return;
    }

    const balance = Math.max(0, round2(total - paid));
    const receivableStatus =
      paid <= 0 ? 'PENDING' : paid >= total ? 'PAID' : 'PARTIAL';

    await tx.receivable.update({
      where: { workOrderId },
      data: { amountTotal: total, balance, status: receivableStatus },
    });
  }

  private buildItems(items: WorkOrderItemDto[]) {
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
    });
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    return customer;
  }

  private addressSnapshot(customer: {
    street?: string | null;
    number?: string | null;
    complement?: string | null;
    neighborhood?: string | null;
    city?: string | null;
    state?: string | null;
    cep?: string | null;
  }) {
    const full = [
      [customer.street, customer.number].filter(Boolean).join(', '),
      customer.complement,
      customer.neighborhood,
      [customer.city, customer.state].filter(Boolean).join(' - '),
      customer.cep,
    ]
      .filter(Boolean)
      .join(', ');

    return {
      street: customer.street ?? null,
      number: customer.number ?? null,
      complement: customer.complement ?? null,
      neighborhood: customer.neighborhood ?? null,
      city: customer.city ?? null,
      state: customer.state ?? null,
      cep: customer.cep ?? null,
      full,
    } as Prisma.InputJsonValue;
  }

  private detailData(dto: WorkOrderDetailsDto) {
    return {
      upholsteryType: this.clean(dto.upholsteryType),
      seatsQty: dto.seatsQty ?? null,
      condition: this.clean(dto.condition),
      stains: this.clean(dto.stains),
      fabricNotes: this.clean(dto.fabricNotes),
      productsUsed: this.clean(dto.productsUsed),
      procedures: this.clean(dto.procedures),
    };
  }

  private assertTransition(from: WorkOrderStatus, to: WorkOrderStatus) {
    if (from === to) return;
    if (!ALLOWED_TRANSITIONS[from]?.includes(to)) {
      throw new BadRequestException(
        `Não é possível alterar a OS de "${STATUS_LABEL[from]}" para "${STATUS_LABEL[to]}".`,
      );
    }
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
