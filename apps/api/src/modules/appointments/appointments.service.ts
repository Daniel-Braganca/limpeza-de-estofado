import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';

const DEFAULT_DURATION_MINUTES = 60;

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  whatsapp: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  city: true,
  state: true,
} satisfies Prisma.CustomerSelect;

const statusCountBase: Record<AppointmentStatus, number> = {
  SCHEDULED: 0,
  CONFIRMED: 0,
  EN_ROUTE: 0,
  IN_PROGRESS: 0,
  DONE: 0,
  CANCELED: 0,
};

@Injectable()
export class AppointmentsService {
  constructor(private prisma: PrismaService) {}

  async list(params: {
    from?: string;
    to?: string;
    status?: AppointmentStatus;
    search?: string;
  }) {
    const where: Prisma.AppointmentWhereInput = {};

    if (params.from || params.to) {
      const from = params.from ? new Date(params.from) : undefined;
      const to = params.to ? new Date(params.to) : undefined;
      if (from && isNaN(from.getTime())) throw new BadRequestException('Data inicial inválida.');
      if (to && isNaN(to.getTime())) throw new BadRequestException('Data final inválida.');
      where.startAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lt: to } : {}),
      };
    }

    if (params.status) where.status = params.status;

    const search = (params.search || '').trim();
    if (search) {
      where.customer = {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { whatsapp: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const items = await this.prisma.appointment.findMany({
      where,
      orderBy: { startAt: 'asc' },
      include: { customer: { select: customerSelect } },
    });

    const counts: Record<AppointmentStatus, number> = { ...statusCountBase };
    let expectedValue = 0;
    for (const item of items) {
      counts[item.status] += 1;
      if (item.status !== 'CANCELED' && item.expectedValue != null) {
        expectedValue += Number(item.expectedValue);
      }
    }

    return {
      items,
      total: items.length,
      counts,
      expectedValue: Number(expectedValue.toFixed(2)),
    };
  }

  async get(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { customer: { select: customerSelect } },
    });
    if (!appointment) throw new NotFoundException('Agendamento não encontrado.');
    return appointment;
  }

  async create(dto: CreateAppointmentDto) {
    const customer = await this.ensureCustomer(dto.customerId);

    const startAt = new Date(dto.startAt);
    if (isNaN(startAt.getTime())) throw new BadRequestException('Data/hora inválida.');

    const duration =
      dto.durationMinutes ??
      (dto.endAt
        ? Math.max(15, Math.round((new Date(dto.endAt).getTime() - startAt.getTime()) / 60000))
        : DEFAULT_DURATION_MINUTES);
    const endAt = dto.endAt ? new Date(dto.endAt) : new Date(startAt.getTime() + duration * 60000);

    await this.ensureNoConflict(startAt, endAt);

    const created = await this.prisma.appointment.create({
      data: {
        customerId: customer.id,
        startAt,
        endAt,
        serviceType: this.clean(dto.serviceType),
        expectedValue: dto.expectedValue ?? null,
        status: dto.status ?? 'SCHEDULED',
        notes: this.clean(dto.notes),
        addressSnapshot: this.snapshot(customer),
      },
      include: { customer: { select: customerSelect } },
    });

    return created;
  }

  async update(id: string, dto: UpdateAppointmentDto) {
    const current = await this.prisma.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Agendamento não encontrado.');

    const customer =
      dto.customerId && dto.customerId !== current.customerId
        ? await this.ensureCustomer(dto.customerId)
        : await this.ensureCustomer(current.customerId);

    const startAt = dto.startAt ? new Date(dto.startAt) : current.startAt;
    if (isNaN(startAt.getTime())) throw new BadRequestException('Data/hora inválida.');

    const currentEnd = current.endAt
      ? current.endAt.getTime()
      : current.startAt.getTime() + DEFAULT_DURATION_MINUTES * 60000;
    const currentDuration = Math.max(15, Math.round((currentEnd - current.startAt.getTime()) / 60000));

    const endAt = dto.endAt
      ? new Date(dto.endAt)
      : new Date(startAt.getTime() + (dto.durationMinutes ?? currentDuration) * 60000);

    await this.ensureNoConflict(startAt, endAt, id);

    return this.prisma.appointment.update({
      where: { id },
      data: {
        customerId: customer.id,
        startAt,
        endAt,
        serviceType: dto.serviceType !== undefined ? this.clean(dto.serviceType) : undefined,
        expectedValue: dto.expectedValue !== undefined ? dto.expectedValue : undefined,
        status: dto.status ?? undefined,
        notes: dto.notes !== undefined ? this.clean(dto.notes) : undefined,
        addressSnapshot: this.snapshot(customer),
      },
      include: { customer: { select: customerSelect } },
    });
  }

  async setStatus(id: string, status: AppointmentStatus) {
    await this.ensureExists(id);
    return this.prisma.appointment.update({
      where: { id },
      data: { status },
      include: { customer: { select: customerSelect } },
    });
  }

  async remove(id: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment) throw new NotFoundException('Agendamento não encontrado.');

    // Agendamentos já vinculados a uma OS são preservados como histórico.
    if (appointment.workOrderId) {
      await this.prisma.appointment.update({ where: { id }, data: { status: 'CANCELED' } });
      return { ok: true, canceled: true };
    }

    await this.prisma.appointment.delete({ where: { id } });
    return { ok: true, deleted: true };
  }

  private async ensureCustomer(customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, active: true },
      select: customerSelect,
    });
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    return customer;
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.appointment.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Agendamento não encontrado.');
  }

  private async ensureNoConflict(startAt: Date, endAt: Date, ignoreId?: string) {
    const dayStart = new Date(startAt);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const sameDay = await this.prisma.appointment.findMany({
      where: {
        startAt: { gte: dayStart, lt: dayEnd },
        status: { not: 'CANCELED' },
        ...(ignoreId ? { id: { not: ignoreId } } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    const conflict = sameDay.find((item) => {
      const itemStart = item.startAt.getTime();
      const itemEnd = item.endAt
        ? item.endAt.getTime()
        : itemStart + DEFAULT_DURATION_MINUTES * 60000;
      return itemStart < endAt.getTime() && itemEnd > startAt.getTime();
    });

    if (conflict) {
      const hour = conflict.startAt.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      throw new ConflictException(
        `Já existe um agendamento nesse horário (${hour} — ${conflict.customer.name}). Escolha outro horário.`,
      );
    }
  }

  private snapshot(customer: {
    street: string | null;
    number: string | null;
    complement: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
  }) {
    return {
      street: customer.street,
      number: customer.number,
      complement: customer.complement,
      neighborhood: customer.neighborhood,
      city: customer.city,
      state: customer.state,
    } as Prisma.InputJsonValue;
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
