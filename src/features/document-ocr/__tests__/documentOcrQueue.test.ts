import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { SqlExecutor } from '@/features/site-reports/repositories';
import { ApiError } from '@/shared/api/types';
import {
  getMockOcrPayload,
  OcrClientError,
  processOcrQueueOnce,
  SqliteOcrQueueRepository,
  validateOcrExtraction,
  type DocumentFileStore,
  type ExtractDocumentParams,
  type OcrDocumentType,
  type OcrExtractionResult,
} from '../index';

function extractMigrationsFromRust(): { v1Sql: string; v2Sql: string } {
  const rustLibPath = path.resolve(process.cwd(), 'src-tauri/src/lib.rs');
  const content = fs.readFileSync(rustLibPath, 'utf8');
  const matches = [...content.matchAll(/sql:\s*r#"([\s\S]*?)"#,/g)];
  if (matches.length < 2) {
    throw new Error(`Expected 2 SQL migrations in src-tauri/src/lib.rs, found ${matches.length}`);
  }
  return {
    v1Sql: matches[0][1],
    v2Sql: matches[1][1],
  };
}

class RealNodeSqliteExecutor implements SqlExecutor {
  readonly db: DatabaseSync;

  constructor(readonly dbFilePath: string) {
    this.db = new DatabaseSync(dbFilePath);
  }

  private rewritePlaceholders(query: string): string {
    return query.replace(/\$(\d+)/g, '?$1');
  }

  private normalizeBind(values: unknown[]): SQLInputValue[] {
    return values.map((v) => {
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
      if (v instanceof Uint8Array) return v;
      return String(v);
    });
  }

  execRaw(sql: string): void {
    this.db.exec(sql);
  }

  async execute(query: string, bindValues: unknown[] = []) {
    const stmt = this.db.prepare(this.rewritePlaceholders(query));
    const res = stmt.run(...this.normalizeBind(bindValues));
    return {
      rowsAffected: Number(res.changes ?? 0),
      lastInsertId:
        typeof res.lastInsertRowid === 'number'
          ? res.lastInsertRowid
          : Number(res.lastInsertRowid ?? 0),
    };
  }

  async select<T>(query: string, bindValues: unknown[] = []): Promise<T> {
    const stmt = this.db.prepare(this.rewritePlaceholders(query));
    const rows = stmt.all(...this.normalizeBind(bindValues));
    return rows as unknown as T;
  }

  async close(): Promise<boolean> {
    if (this.db.isOpen) {
      this.db.close();
    }
    return true;
  }
}

class InMemoryFileStore implements DocumentFileStore {
  private readonly files = new Map<string, Blob>();

  async save(id: string, blob: Blob): Promise<{ filePath: string; sizeBytes: number }> {
    const filePath = `ocr_scans/${id}.jpg`;
    this.files.set(filePath, blob);
    return { filePath, sizeBytes: blob.size };
  }

  async load(filePath: string): Promise<Blob | null> {
    return this.files.get(filePath) ?? null;
  }

  async remove(filePath: string): Promise<void> {
    this.files.delete(filePath);
  }
}

const tempFiles: string[] = [];

afterEach(() => {
  while (tempFiles.length > 0) {
    const file = tempFiles.pop()!;
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch {
      // ignore cleanup error
    }
  }
});

describe('Document OCR Persistent SQLite Queue & Worker (Migration v1 + v2)', () => {
  it('executes exact Rust Migration v1 + v2 and persists full OcrScanJob lifecycle across restart', async () => {
    const dbFile = path.join(os.tmpdir(), `orbit-ocr-v2-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
    tempFiles.push(dbFile);

    const { v1Sql, v2Sql } = extractMigrationsFromRust();
    const exec1 = new RealNodeSqliteExecutor(dbFile);
    exec1.execRaw(v1Sql);
    exec1.execRaw(v2Sql);

    const repo1 = new SqliteOcrQueueRepository(async () => exec1);
    const job = await repo1.enqueue({
      id: 'job-lifecycle-1',
      docType: 'FRESH_CONCRETE_LOG',
      filePath: 'ocr_scans/job-lifecycle-1.jpg',
      fileSizeBytes: 120_400,
      orderId: 'ord-100',
      siteAssignmentId: 'as-100',
    });
    expect(job.status).toBe('QUEUED');
    expect(job.retryCount).toBe(0);

    await repo1.markProcessing(job.id);
    // Simulate crash recovery
    const recovered = await repo1.recoverStuckProcessingJobs();
    expect(recovered).toBe(1);
    expect((await repo1.getById(job.id))?.status).toBe('QUEUED');

    const validated = validateOcrExtraction('FRESH_CONCRETE_LOG', getMockOcrPayload('FRESH_CONCRETE_LOG'));
    await repo1.markNeedsReview(job.id, validated);
    await exec1.close();

    // Reopen fresh SQLite connection
    const exec2 = new RealNodeSqliteExecutor(dbFile);
    const repo2 = new SqliteOcrQueueRepository(async () => exec2);
    const filtered = await repo2.list({
      statuses: ['NEEDS_REVIEW'],
      docTypes: ['FRESH_CONCRETE_LOG'],
      orderId: 'ord-100',
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].validatedExtraction?.docType).toBe('FRESH_CONCRETE_LOG');

    await repo2.markApplied(job.id);
    const finalJob = await repo2.getById(job.id);
    expect(finalJob?.status).toBe('APPLIED');
    expect(finalJob?.appliedAt).toBeTruthy();
    await exec2.close();
  });

  it('defers on NETWORK_OFFLINE without burning retryCount and stops queue early', async () => {
    const dbFile = path.join(os.tmpdir(), `orbit-ocr-offline-${Date.now()}.db`);
    tempFiles.push(dbFile);

    const { v1Sql, v2Sql } = extractMigrationsFromRust();
    const exec = new RealNodeSqliteExecutor(dbFile);
    exec.execRaw(v1Sql);
    exec.execRaw(v2Sql);

    const repo = new SqliteOcrQueueRepository(async () => exec);
    const fileStore = new InMemoryFileStore();
    const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
    const f1 = await fileStore.save('j1', blob);
    const f2 = await fileStore.save('j2', blob);

    await repo.enqueue({ id: 'j1', docType: 'ORDER_MIX_DESIGN', filePath: f1.filePath, fileSizeBytes: f1.sizeBytes });
    await repo.enqueue({ id: 'j2', docType: 'BATCH_TICKET_TRUCKS', filePath: f2.filePath, fileSizeBytes: f2.sizeBytes });

    let calls = 0;
    const res = await processOcrQueueOnce({
      repo,
      fileStore,
      extractor: async () => {
        calls += 1;
        throw new OcrClientError({
          code: 'NETWORK_OFFLINE',
          retryable: true,
          messageFa: 'آفلاین',
        });
      },
    });

    // Stopped after 1st offline error without hitting j2
    expect(calls).toBe(1);
    expect(res).toEqual({ processed: 0, succeeded: 0, failed: 0, deferred: 1 });
    const j1 = await repo.getById('j1');
    const j2 = await repo.getById('j2');
    expect(j1?.status).toBe('QUEUED');
    expect(j1?.retryCount).toBe(0);
    expect(j2?.status).toBe('QUEUED');
    await exec.close();
  });

  it('marks 401/422 FAILED immediately, retries 503 up to maxRetries, and persists NEEDS_REVIEW on success', async () => {
    const dbFile = path.join(os.tmpdir(), `orbit-ocr-retry-${Date.now()}.db`);
    tempFiles.push(dbFile);

    const { v1Sql, v2Sql } = extractMigrationsFromRust();
    const exec = new RealNodeSqliteExecutor(dbFile);
    exec.execRaw(v1Sql);
    exec.execRaw(v2Sql);

    const repo = new SqliteOcrQueueRepository(async () => exec);
    const fileStore = new InMemoryFileStore();
    const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });

    const fUnauth = await fileStore.save('j-unauth', blob);
    const f503 = await fileStore.save('j-503', blob);
    const fOk = await fileStore.save('j-ok', blob);

    await repo.enqueue({ id: 'j-unauth', docType: 'ORDER_MIX_DESIGN', filePath: fUnauth.filePath, fileSizeBytes: fUnauth.sizeBytes });
    await repo.enqueue({ id: 'j-503', docType: 'LAB_BREAK_SHEET', filePath: f503.filePath, fileSizeBytes: f503.sizeBytes });
    await repo.enqueue({ id: 'j-ok', docType: 'BATCH_TICKET_TRUCKS', filePath: fOk.filePath, fileSizeBytes: fOk.sizeBytes });

    const mockExtractor = async <T extends OcrDocumentType>(
      params: ExtractDocumentParams<T>,
    ): Promise<OcrExtractionResult<T>> => {
      if (params.docType === 'ORDER_MIX_DESIGN') {
        throw new ApiError('Unauthorized', 401);
      }
      if (params.docType === 'LAB_BREAK_SHEET') {
        throw new ApiError('Service Unavailable', 503);
      }
      const validated = validateOcrExtraction(params.docType, getMockOcrPayload(params.docType));
      return {
        docType: params.docType,
        validated,
        reviewSummary: { errorCount: 0, warningCount: 0, lowConfidenceCount: 0, canApply: true },
        meta: { source: 'mock', latencyMs: 10 },
      };
    };

    // Pass 1: j-unauth -> FAILED immediately; j-503 -> retry 1 (QUEUED); j-ok -> NEEDS_REVIEW
    const pass1 = await processOcrQueueOnce({ repo, fileStore, extractor: mockExtractor, maxRetries: 3 });
    expect(pass1).toEqual({ processed: 3, succeeded: 1, failed: 1, deferred: 1 });
    expect((await repo.getById('j-unauth'))?.status).toBe('FAILED');
    expect((await repo.getById('j-unauth'))?.retryCount).toBe(1);
    expect((await repo.getById('j-503'))?.status).toBe('QUEUED');
    expect((await repo.getById('j-503'))?.retryCount).toBe(1);
    expect((await repo.getById('j-ok'))?.status).toBe('NEEDS_REVIEW');

    // Pass 2: j-503 -> retry 2 (QUEUED)
    const pass2 = await processOcrQueueOnce({ repo, fileStore, extractor: mockExtractor, maxRetries: 3 });
    expect(pass2).toEqual({ processed: 1, succeeded: 0, failed: 0, deferred: 1 });
    expect((await repo.getById('j-503'))?.retryCount).toBe(2);

    // Pass 3: j-503 -> retry 3 -> FAILED
    const pass3 = await processOcrQueueOnce({ repo, fileStore, extractor: mockExtractor, maxRetries: 3 });
    expect(pass3).toEqual({ processed: 1, succeeded: 0, failed: 1, deferred: 0 });
    expect((await repo.getById('j-503'))?.status).toBe('FAILED');
    expect((await repo.getById('j-503'))?.retryCount).toBe(3);
    await exec.close();
  });
});
