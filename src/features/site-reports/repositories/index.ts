import type { QcRepository } from './qcRepository';
import { IndexedDbQcRepository } from './indexedDbQcRepository';
import { SqliteQcRepository } from './sqliteQcRepository';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

let sharedRepository: QcRepository | null = null;

/**
 * Single entry point for Phase 1+ data persistence:
 * - Tauri Android / Desktop -> SQLite (`@tauri-apps/plugin-sql`)
 * - Web / Vite Dev -> IndexedDB (`sangshecan_qc_v2`)
 */
export function getQcRepository(): QcRepository {
  if (!sharedRepository) {
    sharedRepository = isTauriRuntime()
      ? new SqliteQcRepository()
      : new IndexedDbQcRepository();
  }
  return sharedRepository;
}

export { IndexedDbQcRepository } from './indexedDbQcRepository';
export { SqliteQcRepository, type SqlExecutor } from './sqliteQcRepository';
export type {
  ActorIdentity,
  CreatePourSessionInput,
  CreateSamplingEventInput,
  CreateTruckDeliveryInput,
  LegacyMigrationLogEntry,
  QcRepository,
} from './qcRepository';
