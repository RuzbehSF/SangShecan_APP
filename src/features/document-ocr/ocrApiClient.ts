import axios from 'axios';
import {
  apiClient,
  getApiBaseUrl,
  isLocalDemoMode,
  JWT_STORAGE_KEY,
} from '@/shared/api/client';
import { ApiError } from '@/shared/api/types';
import { preprocessDocumentImage, type PreprocessedDocumentImage } from './imagePreprocessor';
import { getMockOcrPayload } from './mockFixtures';
import type {
  OcrDocumentType,
  OcrReviewSummary,
  ValidatedExtractionByType,
} from './types';
import { countPendingReviewIssues, validateOcrExtraction } from './validator';

export type OcrClientErrorCode =
  | 'NETWORK_OFFLINE'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_RESPONSE'
  | 'SERVER_ERROR'
  | 'CANCELLED';

export interface OcrClientErrorOptions {
  code: OcrClientErrorCode;
  retryable: boolean;
  messageFa: string;
  statusCode?: number;
  cause?: unknown;
}

export class OcrClientError extends Error {
  readonly code: OcrClientErrorCode;
  readonly retryable: boolean;
  readonly statusCode?: number;
  readonly messageFa: string;
  override readonly cause?: unknown;

  constructor(options: OcrClientErrorOptions) {
    super(options.messageFa);
    this.name = 'OcrClientError';
    this.code = options.code;
    this.retryable = options.retryable;
    this.statusCode = options.statusCode;
    this.messageFa = options.messageFa;
    this.cause = options.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isGoogleAppsScriptUrl(baseUrl: string): boolean {
  const normalized = baseUrl.trim().replace(/\/+$/, '').toLowerCase();
  if (!normalized) return false;
  return normalized.includes('script.google.com') || normalized.endsWith('/exec');
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

export function classifyOcrHttpError(
  error: unknown,
  fallbackMessage?: string,
): OcrClientError {
  if (error instanceof OcrClientError) {
    return error;
  }

  const record =
    error && typeof error === 'object' ? (error as Record<string, unknown>) : {};
  const name = typeof record.name === 'string' ? record.name : '';
  const errCode = typeof record.code === 'string' ? record.code : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof record.message === 'string'
        ? record.message
        : fallbackMessage ?? '';

  if (
    axios.isCancel(error) ||
    name === 'AbortError' ||
    name === 'CanceledError' ||
    errCode === 'ERR_CANCELED'
  ) {
    return new OcrClientError({
      code: 'CANCELLED',
      retryable: false,
      messageFa: 'پردازش تصویر توسط کاربر لغو شد.',
      cause: error,
    });
  }

  if (
    errCode === 'ECONNABORTED' ||
    errCode === 'ETIMEDOUT' ||
    /timeout/i.test(rawMessage)
  ) {
    return new OcrClientError({
      code: 'TIMEOUT',
      retryable: true,
      messageFa: 'زمان پاسخ‌گویی سرویس OCR به پایان رسید. لطفاً دوباره تلاش کنید.',
      cause: error,
    });
  }

  let statusCode: number | undefined;
  if (typeof error === 'number') {
    statusCode = error;
  } else if (error instanceof ApiError) {
    statusCode = error.statusCode;
  } else if (typeof record.statusCode === 'number') {
    statusCode = record.statusCode;
  } else if (record.response && typeof record.response === 'object') {
    const resp = record.response as Record<string, unknown>;
    if (typeof resp.status === 'number') {
      statusCode = resp.status;
    }
  }

  if (statusCode !== undefined) {
    if (statusCode === 401 || statusCode === 403) {
      return new OcrClientError({
        code: 'UNAUTHORIZED',
        retryable: false,
        statusCode,
        messageFa: 'دسترسی به سرویس OCR مجاز نیست. لطفاً دوباره وارد حساب کاربری شوید.',
        cause: error,
      });
    }
    if (statusCode === 413) {
      return new OcrClientError({
        code: 'PAYLOAD_TOO_LARGE',
        retryable: false,
        statusCode,
        messageFa: 'حجم تصویر ارسالی بیش از حد مجاز سرور است.',
        cause: error,
      });
    }
    if (statusCode === 429) {
      return new OcrClientError({
        code: 'RATE_LIMITED',
        retryable: true,
        statusCode,
        messageFa: 'تعداد درخواست‌های OCR بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.',
        cause: error,
      });
    }
    if (statusCode >= 500) {
      return new OcrClientError({
        code: 'SERVER_ERROR',
        retryable: true,
        statusCode,
        messageFa: 'خطای موقت در سرور OCR رخ داد. درخواست در صف قابل تکرار است.',
        cause: error,
      });
    }
    return new OcrClientError({
      code: 'INVALID_RESPONSE',
      retryable: false,
      statusCode,
      messageFa: 'درخواست یا خروجی سرویس OCR نامعتبر است.',
      cause: error,
    });
  }

  return new OcrClientError({
    code: 'NETWORK_OFFLINE',
    retryable: true,
    messageFa: 'اتصال به سرور برقرار نیست. لطفاً اینترنت خود را بررسی کنید.',
    cause: error,
  });
}

export interface ExtractDocumentParams<T extends OcrDocumentType> {
  docType: T;
  image: Blob | File;
  preprocessed?: PreprocessedDocumentImage;
  signal?: AbortSignal;
  timeoutMs?: number;
  mode?: 'auto' | 'server' | 'mock';
  mockDelayMs?: number;
}

export interface OcrExtractionMeta {
  source: 'server' | 'mock';
  latencyMs: number;
  provider?: string;
  model?: string;
  requestId?: string;
}

export interface OcrExtractionResult<T extends OcrDocumentType> {
  docType: T;
  validated: ValidatedExtractionByType<T>;
  reviewSummary: OcrReviewSummary;
  meta: OcrExtractionMeta;
}

interface ServerOcrEnvelope {
  data?: unknown;
  meta?: {
    provider?: string;
    model?: string;
    requestId?: string;
    latencyMs?: number;
  };
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new OcrClientError({
      code: 'CANCELLED',
      retryable: false,
      messageFa: 'پردازش تصویر توسط کاربر لغو شد.',
    });
  }
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(
        new OcrClientError({
          code: 'CANCELLED',
          retryable: false,
          messageFa: 'پردازش تصویر توسط کاربر لغو شد.',
        }),
      );
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function extractDocumentWithOcr<T extends OcrDocumentType>(
  params: ExtractDocumentParams<T>,
): Promise<OcrExtractionResult<T>> {
  const startedAt = Date.now();
  assertNotAborted(params.signal);

  const useMock =
    params.mode === 'mock' || (params.mode !== 'server' && isLocalDemoMode());

  if (useMock) {
    await waitWithSignal(params.mockDelayMs ?? 0, params.signal);
    assertNotAborted(params.signal);
    const rawPayload = getMockOcrPayload(params.docType);
    const validated = validateOcrExtraction(params.docType, rawPayload);
    const reviewSummary = countPendingReviewIssues(validated);
    return {
      docType: params.docType,
      validated,
      reviewSummary,
      meta: {
        source: 'mock',
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  try {
    const prepared = params.preprocessed ?? (await preprocessDocumentImage(params.image));
    assertNotAborted(params.signal);

    const baseUrl = getApiBaseUrl();
    let rawBody: unknown;

    if (isGoogleAppsScriptUrl(baseUrl)) {
      const gasUrl = baseUrl.trim().replace(/\/+$/, '');
      const imageBase64 = await blobToBase64(prepared.blob);
      assertNotAborted(params.signal);

      let apiSecret: string | undefined;
      try {
        apiSecret = localStorage.getItem(JWT_STORAGE_KEY)?.trim() || undefined;
      } catch {
        apiSecret = undefined;
      }

      const fileName =
        params.image instanceof File && params.image.name
          ? params.image.name
          : 'scan.jpg';

      const gasPayload = JSON.stringify({
        action: 'extract',
        docType: params.docType,
        schemaVersion: '1.0',
        mimeType: prepared.mimeType || 'image/jpeg',
        fileName,
        imageBase64,
        ...(apiSecret ? { apiSecret } : {}),
      });

      const gasResponse = await axios.post<unknown>(gasUrl, gasPayload, {
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        timeout: params.timeoutMs ?? 60_000,
        signal: params.signal,
      });

      let parsedGasBody: unknown = gasResponse.data;
      if (typeof parsedGasBody === 'string') {
        const trimmedText = parsedGasBody.trim();
        if (
          /<html|<!doctype|ServiceLogin|accounts\.google\.com/i.test(trimmedText)
        ) {
          throw new OcrClientError({
            code: 'UNAUTHORIZED',
            retryable: false,
            statusCode: 401,
            messageFa:
              'دسترسی به وب‌اپ Google Apps Script عمومی نیست (Who has access باید روی Anyone باشد).',
          });
        }
        try {
          parsedGasBody = JSON.parse(trimmedText) as unknown;
        } catch (parseErr) {
          throw new OcrClientError({
            code: 'INVALID_RESPONSE',
            retryable: false,
            messageFa: 'پاسخ وب‌اپ Google Apps Script در قالب JSON معتبر نیست.',
            cause: parseErr,
          });
        }
      }

      if (isPlainRecord(parsedGasBody) && parsedGasBody.ok === false) {
        const gasErr = isPlainRecord(parsedGasBody.error) ? parsedGasBody.error : {};
        const httpStatus =
          typeof gasErr.httpStatus === 'number' ? gasErr.httpStatus : 500;
        const msg =
          typeof gasErr.message === 'string' ? gasErr.message : undefined;
        throw classifyOcrHttpError(httpStatus, msg);
      }

      rawBody = parsedGasBody;
    } else {
      const formData = new FormData();
      formData.append('file', prepared.blob, 'document.jpg');
      formData.append('docType', params.docType);
      formData.append('schemaVersion', '1');

      const response = await apiClient.post<ServerOcrEnvelope | Record<string, unknown>>(
        '/ocr/extract',
        formData,
        {
          timeout: params.timeoutMs ?? 45_000,
          signal: params.signal,
          skipGlobalErrorToast: true,
        },
      );
      rawBody = response.data;
    }

    const body = rawBody;
    if (!isPlainRecord(body)) {
      throw new OcrClientError({
        code: 'INVALID_RESPONSE',
        retryable: false,
        messageFa: 'ساختار پاسخ سرویس OCR نامعتبر است.',
      });
    }

    const hasEnvelopeData = 'data' in body && body.data !== undefined;
    const rawPayload = hasEnvelopeData ? body.data : body;
    if (!isPlainRecord(rawPayload)) {
      throw new OcrClientError({
        code: 'INVALID_RESPONSE',
        retryable: false,
        messageFa: 'داده استخراج‌شده از سرویس OCR خالی یا نامعتبر است.',
      });
    }

    const envelopeMeta = isPlainRecord(body.meta)
      ? (body.meta as ServerOcrEnvelope['meta'])
      : undefined;

    const validated = validateOcrExtraction(params.docType, rawPayload);
    const reviewSummary = countPendingReviewIssues(validated);

    return {
      docType: params.docType,
      validated,
      reviewSummary,
      meta: {
        source: 'server',
        latencyMs: envelopeMeta?.latencyMs ?? Date.now() - startedAt,
        provider: envelopeMeta?.provider,
        model: envelopeMeta?.model,
        requestId: envelopeMeta?.requestId,
      },
    };
  } catch (error) {
    throw classifyOcrHttpError(error);
  }
}
