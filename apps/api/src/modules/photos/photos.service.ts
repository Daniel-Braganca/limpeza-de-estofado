import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FilesService } from '../files/files.service';
import { CreatePhotoDto } from './dto/create-photo.dto';
import { UpdatePhotoDto } from './dto/update-photo.dto';

@Injectable()
export class PhotosService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  private async ensureWorkOrder(workOrderId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      select: { id: true },
    });
    if (!workOrder) throw new NotFoundException('Ordem de serviço não encontrada.');
    return workOrder;
  }

  async list(workOrderId: string) {
    await this.ensureWorkOrder(workOrderId);
    return this.prisma.workOrderPhoto.findMany({
      where: { workOrderId },
      orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(
    workOrderId: string,
    file: Express.Multer.File | undefined,
    dto: CreatePhotoDto,
    userId?: string,
  ) {
    await this.ensureWorkOrder(workOrderId);
    if (!file) throw new BadRequestException('Envie uma imagem no campo "file".');

    let takenAt: Date | null = null;
    if (dto.takenAt) {
      takenAt = new Date(dto.takenAt);
      if (Number.isNaN(takenAt.getTime())) {
        throw new BadRequestException('Data da foto inválida.');
      }
    }

    const saved = await this.files.save(file);
    return this.prisma.workOrderPhoto.create({
      data: {
        workOrderId,
        kind: dto.kind ?? 'BEFORE',
        url: saved.url,
        thumbnailUrl: saved.url,
        note: dto.note?.trim() || null,
        takenAt,
        uploadedById: userId ?? null,
      },
    });
  }

  async update(id: string, dto: UpdatePhotoDto) {
    const photo = await this.prisma.workOrderPhoto.findUnique({ where: { id } });
    if (!photo) throw new NotFoundException('Foto não encontrada.');

    const data: Prisma.WorkOrderPhotoUpdateInput = {};
    if (dto.kind !== undefined) data.kind = dto.kind;
    if (dto.note !== undefined) data.note = dto.note?.trim() || null;
    if (dto.takenAt !== undefined) {
      if (dto.takenAt === null) {
        data.takenAt = null;
      } else {
        const date = new Date(dto.takenAt);
        if (Number.isNaN(date.getTime())) {
          throw new BadRequestException('Data da foto inválida.');
        }
        data.takenAt = date;
      }
    }

    return this.prisma.workOrderPhoto.update({ where: { id }, data });
  }

  async remove(id: string) {
    const photo = await this.prisma.workOrderPhoto.findUnique({ where: { id } });
    if (!photo) throw new NotFoundException('Foto não encontrada.');

    await this.prisma.workOrderPhoto.delete({ where: { id } });
    await this.files.removeByUrl(photo.url);
    return { ok: true };
  }
}
