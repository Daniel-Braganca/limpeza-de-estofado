import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'fs';
import { unlink, writeFile } from 'fs/promises';
import { basename, join } from 'path';
import {
  ensureUploadsDir,
  STORAGE_DRIVER,
  UPLOADS_DIR,
  uploadFilename,
} from '../../common/storage';
import { PrismaService } from '../../prisma/prisma.service';

const STATIC_LOGO_CANDIDATES = [
  join(process.cwd(), 'assets', 'logo.png'),
  join(process.cwd(), '..', '..', 'apps', 'api', 'assets', 'logo.png'),
  join(__dirname, '..', '..', '..', 'assets', 'logo.png'),
  join(__dirname, '..', '..', '..', '..', 'apps', 'api', 'assets', 'logo.png'),
];

export type SavedFile = { filename: string; url: string };

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  readonly driver = STORAGE_DRIVER;

  constructor(private prisma: PrismaService) {}

  async save(file: Express.Multer.File): Promise<SavedFile> {
    const filename = uploadFilename(file.originalname || '', file.mimetype || 'image/jpeg');

    if (this.driver === 'db') {
      await this.prisma.storedFile.create({
        data: {
          filename,
          mimeType: file.mimetype || 'image/jpeg',
          size: file.size ?? file.buffer?.length ?? 0,
          data: new Uint8Array(file.buffer),
        },
      });
      return { filename, url: `/uploads/${filename}` };
    }

    ensureUploadsDir();
    await writeFile(join(UPLOADS_DIR, filename), file.buffer);
    return { filename, url: `/uploads/${filename}` };
  }

  find(filename: string) {
    return this.prisma.storedFile.findUnique({ where: { filename } });
  }

  async removeByUrl(url?: string | null) {
    if (!url || !url.startsWith('/uploads/')) return;
    const filename = basename(url);
    if (this.driver === 'db') {
      await this.prisma.storedFile.deleteMany({ where: { filename } });
      return;
    }
    await unlink(join(UPLOADS_DIR, filename)).catch(() => undefined);
  }

  /**
   * Devolve um caminho em disco ou um Buffer pronto para o pdfkit.
   * Prioriza a logo enviada em Configurações e cai para assets/logo.png.
   */
  async resolveImageSource(url?: string | null): Promise<string | Buffer | null> {
    if (url && url.startsWith('/uploads/')) {
      const filename = basename(url);
      if (this.driver === 'db') {
        const stored = await this.find(filename);
        if (stored) return Buffer.from(stored.data);
      } else {
        const path = join(UPLOADS_DIR, filename);
        if (existsSync(path)) return path;
      }
    }
    return STATIC_LOGO_CANDIDATES.find((path) => existsSync(path)) ?? null;
  }
}
