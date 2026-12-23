export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_ANALYSIS_DIMENSION = 1280;
const ANALYSIS_JPEG_QUALITY = 0.86;
const MAX_THUMBNAIL_DIMENSION = 360;
const THUMBNAIL_JPEG_QUALITY = 0.78;

export interface ProcessedMealImage {
  analysisDataUrl: string;
  thumbnailDataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  approxBytes: number;
}

export function validateImageFile(
  file: Pick<File, 'type' | 'size'>
): { valid: true } | { valid: false; error: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Formato não suportado. Envie uma imagem JPEG, PNG ou WebP.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'O arquivo selecionado está vazio.',
    };
  }
  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    return {
      valid: false,
      error: 'A imagem excede o limite de 10 MB. Selecione uma foto menor.',
    };
  }
  return { valid: true };
}

export function hasValidImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;

  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  return isJpeg || isPng || isWebp;
}

export async function verifyImageFileSignature(file: Blob): Promise<boolean> {
  if (typeof file.slice !== 'function') return false;
  const headerBlob = file.slice(0, 12);
  let buffer: ArrayBuffer;
  if (typeof headerBlob.arrayBuffer === 'function') {
    buffer = await headerBlob.arrayBuffer();
  } else {
    buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Falha ao ler cabeçalho da imagem.'));
        }
      };
      reader.onerror = () => reject(new Error('Erro ao ler cabeçalho da imagem.'));
      reader.readAsArrayBuffer(headerBlob);
    });
  }
  return hasValidImageMagicBytes(new Uint8Array(buffer));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo da imagem.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
    img.src = dataUrl;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste dispositivo.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width,
    height,
  };
}

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.floor((base64.length * 3) / 4);
}

export async function processImageForAnalysis(input: File | string): Promise<ProcessedMealImage> {
  let sourceDataUrl: string;

  if (typeof input === 'string') {
    if (
      !input.startsWith('data:image/jpeg;base64,') &&
      !input.startsWith('data:image/png;base64,') &&
      !input.startsWith('data:image/webp;base64,')
    ) {
      throw new Error('Formato de imagem inválido para processamento.');
    }
    if (estimateBase64Bytes(input) > MAX_IMAGE_INPUT_BYTES) {
      throw new Error('A imagem excede o limite de 10 MB.');
    }
    sourceDataUrl = input;
  } else {
    const check = validateImageFile(input);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const validSignature = await verifyImageFileSignature(input);
    if (!validSignature) {
      throw new Error('O conteúdo do arquivo não corresponde a uma imagem JPEG, PNG ou WebP válida.');
    }
    sourceDataUrl = await readFileAsDataUrl(input);
  }

  const img = await loadImage(sourceDataUrl);
  const analysis = renderResizedJpeg(img, MAX_ANALYSIS_DIMENSION, ANALYSIS_JPEG_QUALITY);
  const thumbnail = renderResizedJpeg(img, MAX_THUMBNAIL_DIMENSION, THUMBNAIL_JPEG_QUALITY);

  return {
    analysisDataUrl: analysis.dataUrl,
    thumbnailDataUrl: thumbnail.dataUrl,
    mimeType: 'image/jpeg',
    width: analysis.width,
    height: analysis.height,
    approxBytes: estimateBase64Bytes(analysis.dataUrl),
  };
}
