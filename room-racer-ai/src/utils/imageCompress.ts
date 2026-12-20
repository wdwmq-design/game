export interface CompressedImage {
  base64: string;
  mediaType: 'image/jpeg';
  /** Full data URL, handy for thumbnails / the SOURCE REALITY PiP. */
  dataUrl: string;
  width: number;
  height: number;
}

export interface CompressResult {
  images: CompressedImage[];
  hash: string;
}

export const MAX_IMAGES = 3;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_EDGE_PX = 1024;
export const JPEG_QUALITY = 0.8;

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

/** 32-bit FNV-1a over a string, returned as 8 hex chars. */
export function fnv1a(input: string, seed = 0x811c9dc5): string {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function validateFiles(files: File[]): void {
  if (files.length < 1 || files.length > MAX_IMAGES) {
    throw new Error(`Select between 1 and ${MAX_IMAGES} images.`);
  }
  for (const file of files) {
    const typeOk = ALLOWED_TYPES.has(file.type.toLowerCase()) || (!file.type && ALLOWED_EXT.test(file.name));
    if (!typeOk) throw new Error(`"${file.name}" is not a JPG, PNG or WEBP image.`);
    if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" exceeds the 15MB limit.`);
  }
}

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // fall through to <img> decoding
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressOne(file: File): Promise<CompressedImage> {
  const bmp = await loadBitmap(file);
  try {
    if (bmp.width < 1 || bmp.height < 1) throw new Error(`"${file.name}" could not be decoded.`);
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(bmp.width, bmp.height));
    const width = Math.max(1, Math.round(bmp.width * scale));
    const height = Math.max(1, Math.round(bmp.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    // JPEG has no alpha: flatten transparent PNG/WEBP onto dark graphite.
    ctx.fillStyle = '#0B0D11';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp.source, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return { base64, mediaType: 'image/jpeg', dataUrl, width, height };
  } finally {
    bmp.close();
  }
}

/**
 * Validates and compresses 1-3 images (max 1024px, JPEG q=0.8) and returns a
 * deterministic combined FNV-1a hash of the compressed payloads for caching.
 */
export async function compressImages(files: File[]): Promise<CompressResult> {
  validateFiles(files);
  const images = await Promise.all(files.map(compressOne));
  const parts = images.map((img) => `${fnv1a(img.base64)}${fnv1a(img.base64, 0x1b873593)}${img.base64.length.toString(16)}`);
  const hash = `rr-${images.length}-${fnv1a(parts.join('|'))}`;
  return { images, hash };
}
