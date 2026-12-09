export interface PreprocessImageOptions {
  maxDimension?: number;
  initialQuality?: number;
  minQuality?: number;
  maxBytes?: number;
}

export interface PreprocessedDocumentImage {
  blob: Blob;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  quality: number;
  originalBytes: number;
  processedBytes: number;
}

export interface ScaledDimensions {
  width: number;
  height: number;
  scale: number;
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension = 1600,
): ScaledDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(maxDimension) ||
    width <= 0 ||
    height <= 0 ||
    maxDimension <= 0
  ) {
    return { width: 0, height: 0, scale: 0 };
  }

  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return {
      width: Math.round(width),
      height: Math.round(height),
      scale: 1,
    };
  }

  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('خواندن فایل تصویر برای پردازش ناموفق بود.'));
    };
    img.src = objectUrl;
  });
}

function encodeCanvasToJpeg(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('تبدیل تصویر به فرمت JPEG ناموفق بود.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function preprocessDocumentImage(
  input: Blob | File,
  options: PreprocessImageOptions = {},
): Promise<PreprocessedDocumentImage> {
  const maxDimension = options.maxDimension ?? 1600;
  const initialQuality = options.initialQuality ?? 0.82;
  const minQuality = options.minQuality ?? 0.6;
  const maxBytes = options.maxBytes ?? 1_500_000;

  let source: CanvasImageSource;
  let srcWidth = 0;
  let srcHeight = 0;
  let bitmapToClose: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(input);
      bitmapToClose = bitmap;
      source = bitmap;
      srcWidth = bitmap.width;
      srcHeight = bitmap.height;
    } else {
      const img = await loadImageElement(input);
      source = img;
      srcWidth = img.naturalWidth || img.width;
      srcHeight = img.naturalHeight || img.height;
    }

    const scaled = computeScaledDimensions(srcWidth, srcHeight, maxDimension);
    if (scaled.width <= 0 || scaled.height <= 0) {
      throw new Error('ابعاد تصویر ورودی معتبر نیست.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = scaled.width;
    canvas.height = scaled.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ایجاد بوم گرافیکی برای پیش‌پردازش تصویر ممکن نیست.');
    }

    // Preserve full RGB color with white background (prevents black alpha artifacts)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, scaled.width, scaled.height);
    ctx.drawImage(source, 0, 0, scaled.width, scaled.height);

    let quality = Math.min(1, Math.max(minQuality, initialQuality));
    let encoded = await encodeCanvasToJpeg(canvas, quality);

    while (encoded.size > maxBytes && quality > minQuality + 0.001) {
      quality = Math.max(minQuality, Number((quality - 0.08).toFixed(2)));
      encoded = await encodeCanvasToJpeg(canvas, quality);
    }

    return {
      blob: encoded,
      mimeType: 'image/jpeg',
      width: scaled.width,
      height: scaled.height,
      quality,
      originalBytes: input.size,
      processedBytes: encoded.size,
    };
  } finally {
    if (bitmapToClose && typeof bitmapToClose.close === 'function') {
      bitmapToClose.close();
    }
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تبدیل فایل به Data URL ناموفق بود.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('خطا در خواندن تصویر.'));
    };
    reader.readAsDataURL(blob);
  });
}
