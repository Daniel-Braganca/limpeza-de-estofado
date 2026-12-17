import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateMovementDto } from './dto/create-movement.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { ListMovementsDto } from './dto/list-movements.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const movementInclude = {
  product: { select: { id: true, name: true, unit: true, category: true } },
  workOrder: {
    select: {
      id: true,
      number: true,
      status: true,
      customer: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.StockMovementInclude;

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  async list(params: ListProductsDto) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 12));
    const search = (params.search || '').trim();
    const category = (params.category || '').trim();

    const baseWhere: Prisma.ProductWhereInput = {};
    if (search) {
      baseWhere.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { supplier: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) baseWhere.category = category;

    const where: Prisma.ProductWhereInput = { ...baseWhere };
    if (params.status === 'ACTIVE') where.active = true;
    if (params.status === 'INACTIVE') where.active = false;

    const [allRows, rows, categoryRows] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: baseWhere,
        select: { active: true, stockQty: true, minStock: true, cost: true },
      }),
      this.prisma.product.findMany({ where, orderBy: { name: 'asc' } }),
      this.prisma.product.findMany({
        where: { category: { not: null } },
        select: { category: true },
        distinct: ['category'],
        orderBy: { category: 'asc' },
      }),
    ]);

    const stats = {
      totalProducts: allRows.length,
      activeProducts: allRows.filter((row) => row.active).length,
      inactiveProducts: allRows.filter((row) => !row.active).length,
      lowStockCount: allRows.filter(
        (row) => row.active && Number(row.stockQty) <= Number(row.minStock),
      ).length,
      outOfStockCount: allRows.filter((row) => row.active && Number(row.stockQty) <= 0).length,
      stockValue: round2(
        allRows
          .filter((row) => row.active)
          .reduce((sum, row) => sum + Number(row.stockQty) * Number(row.cost ?? 0), 0),
      ),
    };

    const filtered = rows.filter((row) => {
      if (params.stock === 'LOW') return Number(row.stockQty) <= Number(row.minStock);
      if (params.stock === 'OUT') return Number(row.stockQty) <= 0;
      return true;
    });

    const total = filtered.length;
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      stats,
      categories: categoryRows.map((row) => row.category).filter(Boolean),
    };
  }

  async get(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        movements: {
          include: movementInclude,
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!product) throw new NotFoundException('Produto não encontrado.');
    return product;
  }

  async create(dto: CreateProductDto, createdById?: string) {
    const stockQty = dto.stockQty != null ? round2(Number(dto.stockQty)) : 0;
    if (stockQty < 0) throw new BadRequestException('O estoque inicial não pode ser negativo.');

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: dto.name.trim(),
          category: this.clean(dto.category),
          description: this.clean(dto.description),
          unit: this.clean(dto.unit),
          stockQty,
          minStock: dto.minStock != null ? round2(Number(dto.minStock)) : 0,
          cost: dto.cost != null ? round2(Number(dto.cost)) : null,
          supplier: this.clean(dto.supplier),
          active: dto.active ?? true,
        },
      });

      if (stockQty > 0) {
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: 'IN',
            quantity: stockQty,
            unitCost: dto.cost != null ? round2(Number(dto.cost)) : null,
            reason: 'Estoque inicial',
            createdById: createdById ?? null,
          },
        });
      }

      return product;
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    await this.ensureProduct(id);

    const data: Prisma.ProductUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.category !== undefined) data.category = this.clean(dto.category);
    if (dto.description !== undefined) data.description = this.clean(dto.description);
    if (dto.unit !== undefined) data.unit = this.clean(dto.unit);
    if (dto.minStock !== undefined) data.minStock = round2(Number(dto.minStock));
    if (dto.cost !== undefined) data.cost = dto.cost === null ? null : round2(Number(dto.cost));
    if (dto.supplier !== undefined) data.supplier = this.clean(dto.supplier);
    if (dto.active !== undefined) data.active = dto.active;

    return this.prisma.product.update({ where: { id }, data });
  }

  async remove(id: string) {
    await this.ensureProduct(id);
    const movements = await this.prisma.stockMovement.count({ where: { productId: id } });
    if (movements > 0) {
      throw new ConflictException(
        'Este produto possui movimentações de estoque e não pode ser excluído. Desative-o para manter o histórico.',
      );
    }
    await this.prisma.product.delete({ where: { id } });
    return { ok: true };
  }

  async listMovements(params: ListMovementsDto) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 15));
    const search = (params.search || '').trim();

    const where: Prisma.StockMovementWhereInput = {};
    if (params.type && params.type !== 'ALL') where.type = params.type;
    if (params.productId) where.productId = params.productId;
    if (params.workOrderId) where.workOrderId = params.workOrderId;
    if (search) {
      where.OR = [
        { product: { name: { contains: search, mode: 'insensitive' } } },
        { product: { category: { contains: search, mode: 'insensitive' } } },
        { reason: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (params.from || params.to) {
      const from = params.from ? new Date(params.from) : undefined;
      const to = params.to ? new Date(params.to) : undefined;
      if (from && Number.isNaN(from.getTime())) {
        throw new BadRequestException('Data inicial inválida.');
      }
      if (to && Number.isNaN(to.getTime())) {
        throw new BadRequestException('Data final inválida.');
      }
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lt: to } : {}),
      };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: movementInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    const grouped = await this.prisma.stockMovement.groupBy({
      by: ['type'],
      _sum: { quantity: true },
      _count: { _all: true },
      where,
    });

    const summary = {
      inCount: 0,
      outCount: 0,
      adjustCount: 0,
      totalIn: 0,
      totalOut: 0,
    };
    for (const row of grouped) {
      if (row.type === 'IN') {
        summary.inCount = row._count._all;
        summary.totalIn = round2(Number(row._sum.quantity ?? 0));
      } else if (row.type === 'OUT') {
        summary.outCount = row._count._all;
        summary.totalOut = round2(Number(row._sum.quantity ?? 0));
      } else {
        summary.adjustCount = row._count._all;
      }
    }

    return {
      items,
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      summary,
    };
  }

  async createMovement(productId: string, dto: CreateMovementDto, createdById?: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Produto não encontrado.');

    const quantity = round2(Number(dto.quantity));
    if (!Number.isFinite(quantity) || quantity === 0) {
      throw new BadRequestException('Informe uma quantidade válida.');
    }
    if (dto.type !== 'ADJUST' && quantity <= 0) {
      throw new BadRequestException('A quantidade deve ser maior que zero.');
    }
    if (dto.type === 'ADJUST' && quantity === 0) {
      throw new BadRequestException('O ajuste deve ter uma quantidade diferente de zero.');
    }

    const currentStock = Number(product.stockQty);
    let newStock = currentStock;
    if (dto.type === 'IN') newStock = round2(currentStock + quantity);
    else if (dto.type === 'OUT') newStock = round2(currentStock - quantity);
    else newStock = round2(currentStock + quantity);

    if (newStock < 0) {
      throw new ConflictException(
        `Estoque insuficiente. Disponível: ${currentStock.toLocaleString('pt-BR')} ${
          product.unit || 'un'
        }.`,
      );
    }

    let workOrderId: string | null = null;
    if (dto.workOrderId) {
      const workOrder = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
        select: { id: true, status: true, number: true },
      });
      if (!workOrder) throw new NotFoundException('Ordem de serviço não encontrada.');
      if (workOrder.status === 'CANCELED') {
        throw new ConflictException('Não é possível consumir produtos de uma OS cancelada.');
      }
      workOrderId = workOrder.id;
    }

    const unitCost = dto.unitCost != null ? round2(Number(dto.unitCost)) : null;
    const productCost =
      unitCost != null && dto.type === 'IN' ? unitCost : undefined;

    const [movement] = await this.prisma.$transaction([
      this.prisma.stockMovement.create({
        data: {
          productId,
          type: dto.type,
          quantity,
          unitCost: unitCost ?? null,
          reason: this.clean(dto.reason),
          workOrderId,
          createdById: createdById ?? null,
        },
        include: movementInclude,
      }),
      this.prisma.product.update({
        where: { id: productId },
        data: {
          stockQty: newStock,
          ...(productCost !== undefined ? { cost: productCost } : {}),
        },
      }),
    ]);

    return { movement, product: await this.get(productId) };
  }

  private async ensureProduct(id: string) {
    const exists = await this.prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Produto não encontrado.');
    return exists;
  }

  private clean(value?: string | null) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
}
