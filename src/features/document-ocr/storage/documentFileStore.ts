import {
  BaseDirectory,
  exists,
  mkdir,
  readFile,
  remove,
  writeFile,
} from '@tauri-apps/plugin-fs';
import { isTauriRuntime } from '@/features/site-reports/repositories';

export interface DocumentFileStore {
  save(id: string, blob: Blob): Promise<{ filePath: string; sizeBytes: number }>;
  load(filePath: string): Promise<Blob | null>;
  remove(filePath: string): Promise<void>;
}

const OCR_SCANS_DIR = 'ocr_scans';

export class TauriFsDocumentFileStore implements DocumentFileStore {
  private async ensureDir(): Promise<void> {
    const dirExists = await exists(OCR_SCANS_DIR, { baseDir: BaseDirectory.AppData });
    if (!dirExists) {
      await mkdir(OCR_SCANS_DIR, {
        baseDir: BaseDirectory.AppData,
        recursive: true,
      });
    }
  }

  async save(id: string, blob: Blob): Promise<{ filePath: string; sizeBytes: number }> {
    await this.ensureDir();
    const filePath = `${OCR_SCANS_DIR}/${id}.jpg`;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await writeFile(filePath, bytes, { baseDir: BaseDirectory.AppData });
    return {
      filePath,
      sizeBytes: bytes.byteLength,
    };
  }

  async load(filePath: string): Promise<Blob | null> {
    const fileExists = await exists(filePath, { baseDir: BaseDirectory.AppData });
    if (!fileExists) {
      return null;
    }
    const bytes = await readFile(filePath, { baseDir: BaseDirectory.AppData });
    return new Blob([bytes], { type: 'image/jpeg' });
  }

  async remove(filePath: string): Promise<void> {
    const fileExists = await exists(filePath, { baseDir: BaseDirectory.AppData });
    if (fileExists) {
      await remove(filePath, { baseDir: BaseDirectory.AppData });
    }
  }
}

const IDB_FILES_DB_NAME = 'sangshecan_ocr_files_v1';
const IDB_FILES_DB_VERSION = 1;
const IDB_BLOBS_STORE = 'blobs';

interface StoredBlobRecord {
  filePath: string;
  blob: Blob;
  updatedAt: string;
}

export class IndexedDbDocumentFileStore implements DocumentFileStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly dbName: string = IDB_FILES_DB_NAME) {}

  private openDb(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB در این محیط در دسترس نیست.'));
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, IDB_FILES_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_BLOBS_STORE)) {
          db.createObjectStore(IDB_BLOBS_STORE, { keyPath: 'filePath' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('خطا در باز کردن حافظه فایل OCR'));
      };
    });

    return this.dbPromise;
  }

  async save(id: string, blob: Blob): Promise<{ filePath: string; sizeBytes: number }> {
    const db = await this.openDb();
    const filePath = `${OCR_SCANS_DIR}/${id}.jpg`;
    const record: StoredBlobRecord = {
      filePath,
      blob,
      updatedAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_BLOBS_STORE, 'readwrite');
      tx.objectStore(IDB_BLOBS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره فایل تصویر'));
    });
    return { filePath, sizeBytes: blob.size };
  }

  async load(filePath: string): Promise<Blob | null> {
    const db = await this.openDb();
    const record = await new Promise<StoredBlobRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_BLOBS_STORE, 'readonly');
      const req = tx.objectStore(IDB_BLOBS_STORE).get(filePath);
      req.onsuccess = () => resolve(req.result as StoredBlobRecord | undefined);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن فایل تصویر'));
    });
    return record?.blob ?? null;
  }

  async remove(filePath: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_BLOBS_STORE, 'readwrite');
      tx.objectStore(IDB_BLOBS_STORE).delete(filePath);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در حذف فایل تصویر'));
    });
  }
}

let sharedFileStore: DocumentFileStore | null = null;

export function getDocumentFileStore(): DocumentFileStore {
  if (!sharedFileStore) {
    sharedFileStore = isTauriRuntime()
      ? new TauriFsDocumentFileStore()
      : new IndexedDbDocumentFileStore();
  }
  return sharedFileStore;
}
