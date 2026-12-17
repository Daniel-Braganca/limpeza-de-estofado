import { ValidationPipe } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { basename } from 'path';
import type { Response } from 'express';
import { AppModule } from './app.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ensureUploadsDir, STORAGE_DRIVER, UPLOADS_DIR } from './common/storage';
import { FilesService } from './modules/files/files.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const prefix = process.env.API_PREFIX || '/api/v1';
  app.setGlobalPrefix(prefix.replace(/^\//, ''));
  app.enableCors({
    origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalGuards(new JwtAuthGuard(app.get(Reflector)));
  app.set('trust proxy', 1);

  ensureUploadsDir();
  app.useStaticAssets(UPLOADS_DIR, { prefix: '/uploads', maxAge: '7d' });

  // Driver de banco: arquivos ficam no PostgreSQL e são servidos em /uploads/:arquivo.
  if (STORAGE_DRIVER === 'db') {
    const files = app.get(FilesService);
    const serveUpload = async (req: { path: string }, res: Response, next: () => void) => {
      try {
        const filename = basename(req.path || '');
        if (!filename) return next();
        const file = await files.find(filename);
        if (!file) return next();
        res.setHeader('Content-Type', file.mimeType);
        res.setHeader('Content-Length', String(file.size));
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.send(Buffer.from(file.data));
      } catch {
        next();
      }
    };
    // Suporta /uploads/... e /api/v1/uploads/... (API_PUBLIC_URL pode incluir o prefixo).
    app.use('/uploads', serveUpload);
    app.use(`/${prefix.replace(/^\//, '')}/uploads`, serveUpload);
  }

  const port = Number(process.env.PORT || process.env.API_PORT || 3001);
  await app.listen(port);
  console.log(`API running on http://localhost:${port}${prefix}`);
  console.log(`Uploads (${STORAGE_DRIVER}) em ${STORAGE_DRIVER === 'db' ? 'PostgreSQL' : UPLOADS_DIR}`);
}
bootstrap();
