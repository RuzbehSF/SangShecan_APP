import {
  classifyOcrHttpError,
  extractDocumentWithOcr,
  type ExtractDocumentParams,
  type OcrExtractionResult,
} from './ocrApiClient';
import { getDocumentFileStore, type DocumentFileStore } from './storage/documentFileStore';
import { getOcrQueueRepository, type OcrQueueRepository } from './storage/ocrQueueRepository';
import type { OcrDocumentType } from './types';

export const OCR_QUEUE_CHANGED_EVENT = 'orbit:ocr-queue-changed';

export function notifyOcrQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OCR_QUEUE_CHANGED_EVENT));
  }
}

export interface ProcessOcrQueueDeps {
  repo?: OcrQueueRepository;
  fileStore?: DocumentFileStore;
  extractor?: <T extends OcrDocumentType>(
    params: ExtractDocumentParams<T>,
  ) => Promise<OcrExtractionResult<T>>;
  maxRetries?: number;
}

export interface ProcessOcrQueueResult {
  processed: number;
  succeeded: number;
  failed: number;
  deferred: number;
}

let activeQueuePromise: Promise<ProcessOcrQueueResult> | null = null;

export async function processOcrQueueOnce(
  deps: ProcessOcrQueueDeps = {},
): Promise<ProcessOcrQueueResult> {
  if (activeQueuePromise) {
    return activeQueuePromise;
  }

  activeQueuePromise = (async (): Promise<ProcessOcrQueueResult> => {
    const repo = deps.repo ?? getOcrQueueRepository();
    const fileStore = deps.fileStore ?? getDocumentFileStore();
    const extractor = deps.extractor ?? extractDocumentWithOcr;
    const maxRetries = deps.maxRetries ?? 3;

    const queuedJobs = await repo.list({ statuses: ['QUEUED'] });
    if (queuedJobs.length === 0) {
      return { processed: 0, succeeded: 0, failed: 0, deferred: 0 };
    }

    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    let deferred = 0;
    let mutated = false;

    for (const job of queuedJobs) {
      const blob = await fileStore.load(job.filePath);
      if (!blob) {
        await repo.markRetryOrFail(job.id, {
          errorCode: 'FILE_MISSING',
          errorMessage: 'فایل تصویر اسکن‌شده در حافظه یافت نشد.',
          retryable: false,
          maxRetries,
        });
        processed += 1;
        failed += 1;
        mutated = true;
        continue;
      }

      await repo.markProcessing(job.id);
      mutated = true;

      try {
        const result = await extractor({
          docType: job.docType,
          image: blob,
          mode: 'auto',
        });
        await repo.markNeedsReview(job.id, result.validated);
        processed += 1;
        succeeded += 1;
      } catch (err) {
        const classified = classifyOcrHttpError(err);
        if (classified.code === 'NETWORK_OFFLINE') {
          await repo.markDeferredOffline(job.id, classified.code, classified.messageFa);
          deferred += 1;
          break;
        }

        const nextStatus = await repo.markRetryOrFail(job.id, {
          errorCode: classified.code,
          errorMessage: classified.messageFa,
          retryable: classified.retryable,
          maxRetries,
        });
        processed += 1;
        if (nextStatus === 'FAILED') {
          failed += 1;
        } else {
          deferred += 1;
        }
      }
    }

    if (mutated) {
      notifyOcrQueueChanged();
    }

    return { processed, succeeded, failed, deferred };
  })();

  try {
    return await activeQueuePromise;
  } finally {
    activeQueuePromise = null;
  }
}

export function startOcrQueueAutoSync(deps: ProcessOcrQueueDeps = {}): () => void {
  const repo = deps.repo ?? getOcrQueueRepository();

  const runRecoveryAndSync = async () => {
    try {
      const recovered = await repo.recoverStuckProcessingJobs();
      if (recovered > 0) {
        notifyOcrQueueChanged();
      }
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await processOcrQueueOnce(deps);
      }
    } catch {
      // Do not crash UI on startup queue recovery error
    }
  };

  void runRecoveryAndSync();

  const onOnline = () => {
    void processOcrQueueOnce(deps);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', onOnline);
    }
  };
}
