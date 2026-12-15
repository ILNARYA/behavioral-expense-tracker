export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

const MAX_DIM = 1200;
const JPEG_QUALITY = 0.8;

export async function fileToBase64(file: File): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return { dataUrl, base64, mimeType: file.type || 'image/jpeg' };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось загрузить изображение'));
    img.src = src;
  });
}

function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  if (w <= max && h <= max) return { width: w, height: h };
  const scale = Math.min(max / w, max / h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/** Сжатие изображения до ~1200px и JPEG ~0.8 перед отправкой в Vision API. */
export async function compressImage(
  file: File,
  maxDim: number = MAX_DIM,
  quality: number = JPEG_QUALITY,
): Promise<CompressedImage> {
  const original = await fileToBase64(file);
  const nonDrawable =
    !file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml';
  if (nonDrawable) return { ...original, width: 0, height: 0 };

  try {
    const img = await loadImage(original.dataUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const { width, height } = fitWithin(srcW, srcH, maxDim);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ...original, width: srcW, height: srcH };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { dataUrl, base64, mimeType, width, height };
  } catch {
    return { ...original, width: 0, height: 0 };
  }
}
