import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { memoryStorage } from 'multer';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { basename, extname, join, resolve } from 'path';

/**
 * Pasta de uploads (driver local). Em produção pode ser sobrescrita por UPLOAD_DIR.
 * Com STORAGE_DRIVER=db os arquivos ficam no PostgreSQL e esta pasta não é usada.
 */
export const UPLOADS_DIR = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR)
  : join(__dirname, '..', '..', 'uploads');

export const STORAGE_DRIVER = (process.env.STORAGE_DRIVER || 'local').toLowerCase();

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export function ensureUploadsDir() {
  if (!existsSync(UPLOADS_DIR)) mkdirSync(UPLOADS_DIR, { recursive: true });
  return UPLOADS_DIR;
}

/** Caminho em disco para URLs locais (/uploads/...). Não resolve arquivos do driver db. */
export function uploadedFilePath(url?: string | null) {
  if (!url || !url.startsWith('/uploads/')) return null;
  return join(UPLOADS_DIR, basename(url));
}

const IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

/**
 * Arquivos são mantidos em memória e persistidos pelo FilesService
 * (disco no driver local, PostgreSQL no driver db).
 */
export const imageUploadOptions: MulterOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!IMAGE_MIME.has((file.mimetype || '').toLowerCase())) {
      cb(new BadRequestException('Envie um arquivo de imagem (JPG, PNG, WEBP ou GIF).'), false);
      return;
    }
    cb(null, true);
  },
};

export const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.heic',
  '.heif',
]);

export function safeImageExtension(originalName: string, mimeType: string) {
  const ext = (extname(originalName || '') || '').toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) return ext;
  if (mimeType === 'image/png') return '.png';
  if (mimeType === 'image/webp') return '.webp';
  if (mimeType === 'image/gif') return '.gif';
  if (mimeType === 'image/heic' || mimeType === 'image/heif') return '.heic';
  return '.jpg';
}

export function uploadFilename(originalName: string, mimeType: string) {
  return `${Date.now()}-${randomUUID().slice(0, 8)}${safeImageExtension(originalName, mimeType)}`;
}
