/**
 * Compressão de imagens no navegador antes do upload.
 *
 * Redimensiona para no máximo `maxDimension` (lado maior) e reencoda em JPEG,
 * reduzindo o peso das fotos guardadas no banco (driver db em produção).
 * GIFs (possível animação) e HEIC (sem suporte canvas em vários navegadores)
 * são enviados sem alteração.
 */

const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type CompressImageOptions = {
  /** Lado maior máximo em pixels. Padrão: 1920. */
  maxDimension?: number;
  /** Qualidade JPEG (0–1). Padrão: 0.82. */
  quality?: number;
  /** Se o arquivo já for menor que isso e não precisar redimensionar, mantém original. */
  maxBytes?: number;
};

export async function compressImage(
  file: File,
  options: CompressImageOptions = {},
): Promise<File> {
  const { maxDimension = 1920, quality = 0.82, maxBytes = 1_200_000 } = options;

  if (!file.type || !COMPRESSIBLE.has(file.type.toLowerCase())) return file;

  try {
    const image = await loadImage(file);
    const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));

    if (scale >= 1 && file.size <= maxBytes) return file;

    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // Fundo branco evita áreas pretas ao converter PNG com transparência em JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob) return file;

    // Nunca piorar: se o JPEG ficou maior, mantém o original.
    if (blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

function loadImage(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bitmap) => bitmap as ImageBitmap);
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler a imagem.'));
    };
    img.src = url;
  });
}
