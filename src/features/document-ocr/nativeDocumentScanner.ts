import { generateUuid } from '@/features/site-reports/validation/persianNumber';

export type NativeScanErrorCode =
  | 'UNAVAILABLE'
  | 'CANCELLED'
  | 'BUSY'
  | 'TIMEOUT'
  | 'READ_FAILED'
  | 'SCANNER_FAILED';

export class NativeScanError extends Error {
  readonly code: NativeScanErrorCode;
  readonly messageFa: string;

  constructor(code: NativeScanErrorCode, messageFa: string) {
    super(messageFa);
    this.name = 'NativeScanError';
    this.code = code;
    this.messageFa = messageFa;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface NativeScannerCallbackPayload {
  requestId: string;
  status: 'ok' | 'cancelled' | 'error';
  scanToken?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  code?: string;
  message?: string;
}

export interface OrbitNativeScannerBridge {
  isAvailable(): boolean;
  startScan(requestId: string): void;
  consumeScanBase64(scanToken: string): string | null;
}

declare global {
  interface Window {
    OrbitNativeScanner?: OrbitNativeScannerBridge;
    __orbitNativeScannerCallback?: (payload: NativeScannerCallbackPayload) => void;
  }
}

export interface NativeScanResult {
  file: File;
  width: number;
  height: number;
  sizeBytes: number;
}

export function isNativeDocumentScannerAvailable(): boolean {
  if (typeof window === 'undefined' || !window.OrbitNativeScanner) {
    return false;
  }
  try {
    return window.OrbitNativeScanner.isAvailable() === true;
  } catch {
    return false;
  }
}

export function base64ToBlob(base64: string, mimeType = 'image/jpeg'): Blob {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!clean) {
    throw new NativeScanError('READ_FAILED', 'داده تصویر دریافت‌شده از اسکنر خالی است.');
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

interface PendingScan {
  requestId: string;
  resolve: (result: NativeScanResult) => void;
  reject: (error: NativeScanError) => void;
  timerId: ReturnType<typeof setTimeout>;
}

let activePendingScan: PendingScan | null = null;

function clearPendingScan(): void {
  if (activePendingScan) {
    clearTimeout(activePendingScan.timerId);
    activePendingScan = null;
  }
}

export function scanDocumentWithNativeScanner(
  options: { timeoutMs?: number } = {},
): Promise<NativeScanResult> {
  if (!isNativeDocumentScannerAvailable() || !window.OrbitNativeScanner) {
    return Promise.reject(
      new NativeScanError(
        'UNAVAILABLE',
        'اسکنر هوشمند روی این دستگاه در دسترس نیست؛ از دوربین یا گالری استفاده کنید.',
      ),
    );
  }

  if (activePendingScan) {
    return Promise.reject(
      new NativeScanError('BUSY', 'یک عملیات اسکن در حال انجام است؛ لطفاً صبر کنید.'),
    );
  }

  const bridge = window.OrbitNativeScanner;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const requestId = generateUuid();

  return new Promise<NativeScanResult>((resolve, reject) => {
    const timerId = setTimeout(() => {
      if (activePendingScan?.requestId === requestId) {
        clearPendingScan();
        reject(
          new NativeScanError(
            'TIMEOUT',
            'زمان عملیات اسکن به پایان رسید؛ لطفاً دوباره تلاش کنید یا از دوربین عادی استفاده کنید.',
          ),
        );
      }
    }, timeoutMs);

    activePendingScan = { requestId, resolve, reject, timerId };

    window.__orbitNativeScannerCallback = (payload: NativeScannerCallbackPayload) => {
      if (!activePendingScan || payload.requestId !== activePendingScan.requestId) {
        return;
      }

      const pending = activePendingScan;
      clearPendingScan();

      if (payload.status === 'cancelled') {
        pending.reject(new NativeScanError('CANCELLED', 'اسکن برگه لغو شد.'));
        return;
      }

      if (payload.status === 'error') {
        const errCode: NativeScanErrorCode =
          payload.code === 'BUSY'
            ? 'BUSY'
            : payload.code === 'UNAVAILABLE'
              ? 'UNAVAILABLE'
              : 'SCANNER_FAILED';
        pending.reject(
          new NativeScanError(
            errCode,
            'خطا در اجرای اسکنر هوشمند؛ می‌توانید از دوربین یا گالری عادی استفاده کنید.',
          ),
        );
        return;
      }

      const token = payload.scanToken;
      if (!token) {
        pending.reject(
          new NativeScanError('READ_FAILED', 'شناسه فایل اسکن‌شده از اسکنر دریافت نشد.'),
        );
        return;
      }

      let base64: string | null = null;
      try {
        base64 = bridge.consumeScanBase64(token);
      } catch {
        base64 = null;
      }

      if (!base64) {
        pending.reject(
          new NativeScanError('READ_FAILED', 'خواندن تصویر اسکن‌شده از حافظه موقت ناموفق بود.'),
        );
        return;
      }

      try {
        const mimeType = payload.mimeType || 'image/jpeg';
        const blob = base64ToBlob(base64, mimeType);
        const file = new File([blob], 'scanned-document.jpg', { type: mimeType });
        pending.resolve({
          file,
          width: payload.width ?? 0,
          height: payload.height ?? 0,
          sizeBytes: payload.sizeBytes ?? file.size,
        });
      } catch (err) {
        pending.reject(
          err instanceof NativeScanError
            ? err
            : new NativeScanError('READ_FAILED', 'تبدیل تصویر اسکن‌شده با خطا مواجه شد.'),
        );
      }
    };

    try {
      bridge.startScan(requestId);
    } catch {
      clearPendingScan();
      reject(
        new NativeScanError(
          'SCANNER_FAILED',
          'شروع اسکنر هوشمند با خطا مواجه شد؛ از دوربین یا گالری استفاده کنید.',
        ),
      );
    }
  });
}
