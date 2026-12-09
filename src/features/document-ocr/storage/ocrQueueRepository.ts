import Database from '@tauri-apps/plugin-sql';
import { isTauriRuntime, type SqlExecutor } from '@/features/site-reports/repositories';
import { generateUuid } from '@/features/site-reports/validation/persianNumber';
import type {
  OcrDocumentType,
  OcrScanJob,
  OcrScanJobStatus,
  ValidatedOcrExtraction,
} from '../types';

export interface EnqueueOcrJobInput {
  id?: string;
  docType: OcrDocumentType;
  filePath: string;
  fileSizeBytes: number;
  mimeType?: string;
  orderId?: string | null;
  siteAssignmentId?: string | null;
}

export interface OcrQueueFilter {
  statuses?: OcrScanJobStatus[];
  docTypes?: OcrDocumentType[];
  orderId?: string;
}

export interface MarkRetryOrFailParams {
  errorCode: string;
  errorMessage: string;
  retryable: boolean;
  maxRetries?: number;
}

export interface OcrQueueRepository {
  enqueue(input: EnqueueOcrJobInput): Promise<OcrScanJob>;
  getById(id: string): Promise<OcrScanJob | null>;
  list(filter?: OcrQueueFilter): Promise<OcrScanJob[]>;
  markProcessing(id: string): Promise<void>;
  markNeedsReview(id: string, validated: ValidatedOcrExtraction): Promise<void>;
  markDeferredOffline(id: string, errorCode: string, errorMessage: string): Promise<void>;
  markRetryOrFail(id: string, params: MarkRetryOrFailParams): Promise<OcrScanJobStatus>;
  markApplied(id: string): Promise<void>;
  resetForManualRetry(id: string): Promise<void>;
  recoverStuckProcessingJobs(): Promise<number>;
  deleteJob(id: string): Promise<void>;
}

const DEFAULT_DB_PATH = 'sqlite:sangshecan_qc.db';

interface ScannedDocumentRow {
  id: string;
  doc_type: OcrDocumentType;
  order_id: string | null;
  site_assignment_id: string | null;
  file_path: string;
  mime_type: string;
  file_size_bytes: number;
  status: OcrScanJobStatus;
  retry_count: number;
  last_error_code: string | null;
  last_error_message: string | null;
  extracted_json: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
}

function rowToJob(row: ScannedDocumentRow): OcrScanJob {
  let validatedExtraction: ValidatedOcrExtraction | null = null;
  if (row.extracted_json) {
    try {
      validatedExtraction = JSON.parse(row.extracted_json) as ValidatedOcrExtraction;
    } catch {
      validatedExtraction = null;
    }
  }

  return {
    id: row.id,
    docType: row.doc_type,
    status: row.status,
    filePath: row.file_path,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    retryCount: row.retry_count,
    lastErrorCode: row.last_error_code,
    errorMessage: row.last_error_message,
    orderId: row.order_id,
    siteAssignmentId: row.site_assignment_id,
    validatedExtraction,
    appliedAt: row.applied_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteOcrQueueRepository implements OcrQueueRepository {
  private dbPromise: Promise<SqlExecutor> | null = null;
  private readonly dbLoader: () => Promise<SqlExecutor>;

  constructor(dbLoader?: () => Promise<SqlExecutor>) {
    this.dbLoader = dbLoader ?? (() => Database.load(DEFAULT_DB_PATH));
  }

  private async getDb(): Promise<SqlExecutor> {
    if (!this.dbPromise) {
      this.dbPromise = this.dbLoader().catch((err) => {
        this.dbPromise = null;
        throw err;
      });
    }
    return this.dbPromise;
  }

  async enqueue(input: EnqueueOcrJobInput): Promise<OcrScanJob> {
    const db = await this.getDb();
    const id = input.id ?? generateUuid();
    const now = new Date().toISOString();
    const mimeType = input.mimeType ?? 'image/jpeg';

    await db.execute(
      `INSERT INTO scanned_documents (
        id, doc_type, order_id, site_assignment_id, file_path, mime_type,
        file_size_bytes, status, retry_count, last_error_code, last_error_message,
        extracted_json, applied_at, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'QUEUED', 0, NULL, NULL, NULL, NULL, $8, $9)`,
      [
        id,
        input.docType,
        input.orderId ?? null,
        input.siteAssignmentId ?? null,
        input.filePath,
        mimeType,
        input.fileSizeBytes,
        now,
        now,
      ],
    );

    const created = await this.getById(id);
    if (!created) {
      throw new Error('ذخیره اسکن در صف SQLite با خطا مواجه شد.');
    }
    return created;
  }

  async getById(id: string): Promise<OcrScanJob | null> {
    const db = await this.getDb();
    const rows = await db.select<ScannedDocumentRow[]>(
      `SELECT * FROM scanned_documents WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows.length > 0 ? rowToJob(rows[0]) : null;
  }

  async list(filter?: OcrQueueFilter): Promise<OcrScanJob[]> {
    const db = await this.getDb();
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIdx = 1;

    if (filter?.statuses && filter.statuses.length > 0) {
      const placeholders = filter.statuses.map(() => `$${paramIdx++}`).join(', ');
      conditions.push(`status IN (${placeholders})`);
      params.push(...filter.statuses);
    }

    if (filter?.docTypes && filter.docTypes.length > 0) {
      const placeholders = filter.docTypes.map(() => `$${paramIdx++}`).join(', ');
      conditions.push(`doc_type IN (${placeholders})`);
      params.push(...filter.docTypes);
    }

    if (filter?.orderId !== undefined) {
      conditions.push(`order_id = $${paramIdx++}`);
      params.push(filter.orderId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.select<ScannedDocumentRow[]>(
      `SELECT * FROM scanned_documents ${whereClause} ORDER BY created_at ASC`,
      params,
    );
    return rows.map(rowToJob);
  }

  async markProcessing(id: string): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.execute(
      `UPDATE scanned_documents
       SET status = 'PROCESSING', updated_at = $1
       WHERE id = $2`,
      [now, id],
    );
  }

  async markNeedsReview(id: string, validated: ValidatedOcrExtraction): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.execute(
      `UPDATE scanned_documents
       SET status = 'NEEDS_REVIEW',
           extracted_json = $1,
           last_error_code = NULL,
           last_error_message = NULL,
           updated_at = $2
       WHERE id = $3`,
      [JSON.stringify(validated), now, id],
    );
  }

  async markDeferredOffline(
    id: string,
    errorCode: string,
    errorMessage: string,
  ): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.execute(
      `UPDATE scanned_documents
       SET status = 'QUEUED',
           last_error_code = $1,
           last_error_message = $2,
           updated_at = $3
       WHERE id = $4`,
      [errorCode, errorMessage, now, id],
    );
  }

  async markRetryOrFail(id: string, params: MarkRetryOrFailParams): Promise<OcrScanJobStatus> {
    const db = await this.getDb();
    const existing = await this.getById(id);
    const currentRetries = existing?.retryCount ?? 0;
    const maxRetries = params.maxRetries ?? 3;
    const nextRetries = currentRetries + 1;
    const nextStatus: OcrScanJobStatus =
      !params.retryable || nextRetries >= maxRetries ? 'FAILED' : 'QUEUED';
    const now = new Date().toISOString();

    await db.execute(
      `UPDATE scanned_documents
       SET status = $1,
           retry_count = $2,
           last_error_code = $3,
           last_error_message = $4,
           updated_at = $5
       WHERE id = $6`,
      [nextStatus, nextRetries, params.errorCode, params.errorMessage, now, id],
    );

    return nextStatus;
  }

  async markApplied(id: string): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.execute(
      `UPDATE scanned_documents
       SET status = 'APPLIED',
           applied_at = $1,
           updated_at = $2
       WHERE id = $3`,
      [now, now, id],
    );
  }

  async resetForManualRetry(id: string): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    await db.execute(
      `UPDATE scanned_documents
       SET status = 'QUEUED',
           retry_count = 0,
           last_error_code = NULL,
           last_error_message = NULL,
           updated_at = $1
       WHERE id = $2`,
      [now, id],
    );
  }

  async recoverStuckProcessingJobs(): Promise<number> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const res = await db.execute(
      `UPDATE scanned_documents
       SET status = 'QUEUED', updated_at = $1
       WHERE status = 'PROCESSING'`,
      [now],
    );
    return res.rowsAffected;
  }

  async deleteJob(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute(`DELETE FROM scanned_documents WHERE id = $1`, [id]);
  }
}

const IDB_QUEUE_DB_NAME = 'sangshecan_ocr_queue_v1';
const IDB_QUEUE_DB_VERSION = 1;
const IDB_QUEUE_STORE = 'scanned_documents';

export class IndexedDbOcrQueueRepository implements OcrQueueRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly dbName: string = IDB_QUEUE_DB_NAME) {}

  private openDb(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB در این محیط در دسترس نیست.'));
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, IDB_QUEUE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_QUEUE_STORE)) {
          db.createObjectStore(IDB_QUEUE_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('خطا در باز کردن پایگاه صف OCR'));
      };
    });

    return this.dbPromise;
  }

  private async putJob(job: OcrScanJob): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_QUEUE_STORE, 'readwrite');
      tx.objectStore(IDB_QUEUE_STORE).put(job);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره صف OCR'));
    });
  }

  async enqueue(input: EnqueueOcrJobInput): Promise<OcrScanJob> {
    const now = new Date().toISOString();
    const job: OcrScanJob = {
      id: input.id ?? generateUuid(),
      docType: input.docType,
      status: 'QUEUED',
      filePath: input.filePath,
      mimeType: input.mimeType ?? 'image/jpeg',
      fileSizeBytes: input.fileSizeBytes,
      retryCount: 0,
      lastErrorCode: null,
      errorMessage: null,
      orderId: input.orderId ?? null,
      siteAssignmentId: input.siteAssignmentId ?? null,
      validatedExtraction: null,
      appliedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.putJob(job);
    return job;
  }

  async getById(id: string): Promise<OcrScanJob | null> {
    const db = await this.openDb();
    const record = await new Promise<OcrScanJob | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_QUEUE_STORE, 'readonly');
      const req = tx.objectStore(IDB_QUEUE_STORE).get(id);
      req.onsuccess = () => resolve(req.result as OcrScanJob | undefined);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن صف OCR'));
    });
    return record ?? null;
  }

  async list(filter?: OcrQueueFilter): Promise<OcrScanJob[]> {
    const db = await this.openDb();
    const all = await new Promise<OcrScanJob[]>((resolve, reject) => {
      const tx = db.transaction(IDB_QUEUE_STORE, 'readonly');
      const req = tx.objectStore(IDB_QUEUE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OcrScanJob[]) || []);
      req.onerror = () => reject(req.error ?? new Error('خطا در فهرست صف OCR'));
    });

    return all
      .filter((job) => {
        if (filter?.statuses && filter.statuses.length > 0 && !filter.statuses.includes(job.status)) {
          return false;
        }
        if (filter?.docTypes && filter.docTypes.length > 0 && !filter.docTypes.includes(job.docType)) {
          return false;
        }
        if (filter?.orderId !== undefined && job.orderId !== filter.orderId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async markProcessing(id: string): Promise<void> {
    const job = await this.getById(id);
    if (!job) return;
    await this.putJob({ ...job, status: 'PROCESSING', updatedAt: new Date().toISOString() });
  }

  async markNeedsReview(id: string, validated: ValidatedOcrExtraction): Promise<void> {
    const job = await this.getById(id);
    if (!job) return;
    await this.putJob({
      ...job,
      status: 'NEEDS_REVIEW',
      validatedExtraction: validated,
      lastErrorCode: null,
      errorMessage: null,
      updatedAt: new Date().toISOString(),
    });
  }

  async markDeferredOffline(
    id: string,
    errorCode: string,
    errorMessage: string,
  ): Promise<void> {
    const job = await this.getById(id);
    if (!job) return;
    await this.putJob({
      ...job,
      status: 'QUEUED',
      lastErrorCode: errorCode,
      errorMessage,
      updatedAt: new Date().toISOString(),
    });
  }

  async markRetryOrFail(id: string, params: MarkRetryOrFailParams): Promise<OcrScanJobStatus> {
    const job = await this.getById(id);
    if (!job) return 'FAILED';
    const nextRetries = job.retryCount + 1;
    const maxRetries = params.maxRetries ?? 3;
    const nextStatus: OcrScanJobStatus =
      !params.retryable || nextRetries >= maxRetries ? 'FAILED' : 'QUEUED';
    await this.putJob({
      ...job,
      status: nextStatus,
      retryCount: nextRetries,
      lastErrorCode: params.errorCode,
      errorMessage: params.errorMessage,
      updatedAt: new Date().toISOString(),
    });
    return nextStatus;
  }

  async markApplied(id: string): Promise<void> {
    const job = await this.getById(id);
    if (!job) return;
    const now = new Date().toISOString();
    await this.putJob({
      ...job,
      status: 'APPLIED',
      appliedAt: now,
      updatedAt: now,
    });
  }

  async resetForManualRetry(id: string): Promise<void> {
    const job = await this.getById(id);
    if (!job) return;
    await this.putJob({
      ...job,
      status: 'QUEUED',
      retryCount: 0,
      lastErrorCode: null,
      errorMessage: null,
      updatedAt: new Date().toISOString(),
    });
  }

  async recoverStuckProcessingJobs(): Promise<number> {
    const stuck = await this.list({ statuses: ['PROCESSING'] });
    const now = new Date().toISOString();
    for (const job of stuck) {
      await this.putJob({ ...job, status: 'QUEUED', updatedAt: now });
    }
    return stuck.length;
  }

  async deleteJob(id: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_QUEUE_STORE, 'readwrite');
      tx.objectStore(IDB_QUEUE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در حذف رکورد صف OCR'));
    });
  }
}

let sharedQueueRepository: OcrQueueRepository | null = null;

export function getOcrQueueRepository(): OcrQueueRepository {
  if (!sharedQueueRepository) {
    sharedQueueRepository = isTauriRuntime()
      ? new SqliteOcrQueueRepository()
      : new IndexedDbOcrQueueRepository();
  }
  return sharedQueueRepository;
}
