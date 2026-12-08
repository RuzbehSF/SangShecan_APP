import type {
  PourSession,
  SamplingEvent,
  SamplingTraceabilityChain,
  TruckDelivery,
} from '../types/domain';
import { generateUuid } from '../validation/persianNumber';
import {
  buildAuditAndSyncDefaults,
  type CreatePourSessionInput,
  type CreateSamplingEventInput,
  type CreateTruckDeliveryInput,
  type LegacyMigrationLogEntry,
  type QcRepository,
} from './qcRepository';

const DEFAULT_IDB_NAME = 'sangshecan_qc_v2';
const IDB_VERSION = 1;

const STORES = {
  POUR_SESSIONS: 'pour_sessions',
  TRUCK_DELIVERIES: 'truck_deliveries',
  SAMPLING_EVENTS: 'sampling_events',
  MIGRATION_LOG: 'legacy_migration_log',
} as const;

export class IndexedDbQcRepository implements QcRepository {
  readonly backendKind = 'indexeddb' as const;
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(private readonly dbName: string = DEFAULT_IDB_NAME) {}

  async init(): Promise<void> {
    if (this.db) return;
    if (!this.initPromise) {
      this.initPromise = new Promise<void>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB در این محیط در دسترس نیست'));
          return;
        }
        const req = indexedDB.open(this.dbName, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORES.POUR_SESSIONS)) {
            db.createObjectStore(STORES.POUR_SESSIONS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.TRUCK_DELIVERIES)) {
            db.createObjectStore(STORES.TRUCK_DELIVERIES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.SAMPLING_EVENTS)) {
            db.createObjectStore(STORES.SAMPLING_EVENTS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORES.MIGRATION_LOG)) {
            db.createObjectStore(STORES.MIGRATION_LOG, { keyPath: 'sourceKey' });
          }
        };
        req.onsuccess = () => {
          this.db = req.result;
          resolve();
        };
        req.onerror = () => reject(req.error || new Error('خطا در باز کردن پایگاه‌داده IndexedDB'));
        req.onblocked = () =>
          reject(new Error('دسترسی به IndexedDB به دلیل باز بودن اتصال دیگر مسدود شده است'));
      }).catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = null;
    this.initPromise = null;
  }

  private async getDb(): Promise<IDBDatabase> {
    await this.init();
    if (!this.db) throw new Error('IndexedDB repository is not initialized');
    return this.db;
  }

  private async getByKey<T>(storeName: string, key: string): Promise<T | null> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error || new Error(`خطا در خواندن ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`تراکنش خواندن ${storeName} لغو شد`));
    });
  }

  private async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error || new Error(`خطا در خواندن فهرست ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`تراکنش فهرست ${storeName} لغو شد`));
    });
  }

  private async put<T>(storeName: string, value: T): Promise<void> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(`خطا در ذخیره ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`تراکنش ذخیره ${storeName} لغو شد`));
    });
  }

  async createPourSession(input: CreatePourSessionInput): Promise<PourSession> {
    const id = input.id || generateUuid();
    const meta = buildAuditAndSyncDefaults(input.actor, input.idempotencyKey, input.syncState);
    const record: PourSession = {
      id,
      projectId: input.projectId,
      legacyAssignmentId: input.legacyAssignmentId ?? null,
      orderId: input.orderId ?? null,
      orderNumber: input.orderNumber ?? null,
      pourDate: input.pourDate,
      pourDateJalali: input.pourDateJalali ?? null,
      scheduledTime: input.scheduledTime ?? null,
      technicianArrivalAt: input.technicianArrivalAt ?? null,
      pouringStartAt: input.pouringStartAt ?? null,
      pouringEndAt: input.pouringEndAt ?? null,
      placementLocation: input.placementLocation,
      structuralElement: input.structuralElement,
      floorOrLevel: input.floorOrLevel ?? null,
      concreteGrade: input.concreteGrade,
      concreteType: input.concreteType ?? 'ORDINARY',
      mixDesignId: input.mixDesignId ?? null,
      targetSlumpMm: input.targetSlumpMm ?? null,
      slumpMinMm: input.slumpMinMm ?? null,
      slumpMaxMm: input.slumpMaxMm ?? null,
      maxAggregateSizeMm: input.maxAggregateSizeMm ?? null,
      requiredVolumeM3: input.requiredVolumeM3 ?? null,
      pumpType: input.pumpType ?? 'GROUND',
      pumpLineLengthMeters: input.pumpLineLengthMeters ?? null,
      deliveryMethod: input.deliveryMethod ?? 'PUMP',
      technicianUserId: input.technicianUserId,
      specProfileId: input.specProfileId ?? input.specSnapshot.specId,
      specSnapshot: input.specSnapshot,
      workflowStatus: input.workflowStatus ?? 'PLANNED',
      checklistPrePour: input.checklistPrePour ?? {},
      equipmentChecklist: input.equipmentChecklist ?? [],
      notes: input.notes ?? null,
      ...meta,
    };
    await this.put(STORES.POUR_SESSIONS, record);
    return record;
  }

  async getPourSessionById(id: string): Promise<PourSession | null> {
    return this.getByKey<PourSession>(STORES.POUR_SESSIONS, id);
  }

  async listPourSessions(): Promise<PourSession[]> {
    const all = await this.getAll<PourSession>(STORES.POUR_SESSIONS);
    return all.sort((a, b) =>
      `${b.pourDate}|${b.createdAt}`.localeCompare(`${a.pourDate}|${a.createdAt}`),
    );
  }

  async createTruckDelivery(input: CreateTruckDeliveryInput): Promise<TruckDelivery> {
    const parentPour = await this.getPourSessionById(input.pourSessionId);
    if (!parentPour) {
      throw new Error(`PourSession "${input.pourSessionId}" یافت نشد`);
    }
    if (!input.plateNumber.trim()) {
      throw new Error('شماره پلاک تراک‌میکسر الزامی است');
    }
    const existing = await this.listTruckDeliveriesByPour(input.pourSessionId);
    const seq = input.sequenceInPour ?? existing.length + 1;

    const id = input.id || generateUuid();
    const meta = buildAuditAndSyncDefaults(input.actor, input.idempotencyKey, input.syncState);

    const record: TruckDelivery = {
      id,
      pourSessionId: input.pourSessionId,
      orderId: input.orderId ?? parentPour.orderId ?? null,
      legacyTruckCheckId: input.legacyTruckCheckId ?? null,
      sequenceInPour: seq,
      plateNumber: input.plateNumber.trim(),
      truckNumber: input.truckNumber ?? null,
      mixerIdentifier: input.mixerIdentifier ?? null,
      driverName: input.driverName ?? null,
      ticketNumber: input.ticketNumber ?? null,
      ticketMissingReason: input.ticketMissingReason ?? null,
      batchPlantId: input.batchPlantId ?? null,
      productionBatchId: input.productionBatchId ?? null,
      mixDesignId: input.mixDesignId ?? parentPour.mixDesignId ?? null,
      concreteGrade: input.concreteGrade ?? parentPour.concreteGrade,
      concreteType: input.concreteType ?? parentPour.concreteType,
      cementType: input.cementType ?? null,
      productionDate: input.productionDate ?? null,
      deliveredVolumeM3: input.deliveredVolumeM3 ?? null,
      targetSlumpMm: input.targetSlumpMm ?? parentPour.targetSlumpMm ?? null,
      plantLoadingAt: input.plantLoadingAt ?? null,
      plantDepartureAt: input.plantDepartureAt ?? null,
      siteArrivalAt: input.siteArrivalAt ?? null,
      dischargeStartAt: input.dischargeStartAt ?? null,
      dischargeEndAt: input.dischargeEndAt ?? null,
      discrepancies: input.discrepancies ?? [],
      complianceStatus: input.complianceStatus ?? 'PENDING_INSPECTION',
      rejectionReason: input.rejectionReason ?? null,
      notes: input.notes ?? null,
      ...meta,
    };

    await this.put(STORES.TRUCK_DELIVERIES, record);
    return record;
  }

  async getTruckDeliveryById(id: string): Promise<TruckDelivery | null> {
    return this.getByKey<TruckDelivery>(STORES.TRUCK_DELIVERIES, id);
  }

  async listTruckDeliveriesByPour(pourSessionId: string): Promise<TruckDelivery[]> {
    const all = await this.getAll<TruckDelivery>(STORES.TRUCK_DELIVERIES);
    return all
      .filter((d) => d.pourSessionId === pourSessionId)
      .sort((a, b) => a.sequenceInPour - b.sequenceInPour || a.createdAt.localeCompare(b.createdAt));
  }

  async createSamplingEvent(input: CreateSamplingEventInput): Promise<SamplingEvent> {
    const delivery = await this.getTruckDeliveryById(input.truckDeliveryId);
    if (!delivery) {
      throw new Error(`TruckDelivery "${input.truckDeliveryId}" یافت نشد`);
    }
    if (delivery.pourSessionId !== input.pourSessionId) {
      throw new Error('عدم تطابق بین شناسه عملیات بتن‌ریزی و سرویس تراک انتخاب‌شده');
    }

    const id = input.id || generateUuid();
    const meta = buildAuditAndSyncDefaults(input.actor, input.idempotencyKey, input.syncState);

    const record: SamplingEvent = {
      id,
      projectId: input.projectId,
      pourSessionId: input.pourSessionId,
      truckDeliveryId: input.truckDeliveryId,
      orderId: input.orderId ?? delivery.orderId ?? null,
      legacySampleId: input.legacySampleId ?? null,
      sampleGroupCode: input.sampleGroupCode.trim(),
      ticketNumberSnapshot: input.ticketNumberSnapshot ?? delivery.ticketNumber ?? null,
      batchPlantId: input.batchPlantId ?? delivery.batchPlantId ?? null,
      mixDesignId: input.mixDesignId ?? delivery.mixDesignId ?? null,
      concreteGradeSnapshot: input.concreteGradeSnapshot ?? delivery.concreteGrade ?? null,
      sampledAt: input.sampledAt ?? new Date().toISOString(),
      samplingLocation: input.samplingLocation ?? null,
      structuralElement: input.structuralElement ?? null,
      samplingMethod: input.samplingMethod ?? 'COMPOSITE_3201_1',
      technicianUserId: input.technicianUserId,
      weatherCondition: input.weatherCondition ?? null,
      ambientTempC: input.ambientTempC ?? null,
      curingType: input.curingType ?? 'STANDARD',
      initialCuringLocation: input.initialCuringLocation ?? null,
      placedOnLevelSurface: input.placedOnLevelSurface ?? true,
      protectedUnderNylon: input.protectedUnderNylon ?? true,
      withSupervisionLab: input.withSupervisionLab ?? true,
      isPreAdditionWitnessSample: input.isPreAdditionWitnessSample ?? false,
      supervisionLabErrorObserved: input.supervisionLabErrorObserved ?? false,
      supervisionLabErrorNotifiedRep: input.supervisionLabErrorNotifiedRep ?? false,
      supervisionLabErrorNote: input.supervisionLabErrorNote ?? null,
      needsManualVerification: input.needsManualVerification ?? false,
      verificationNote: input.verificationNote ?? null,
      attachmentIds: input.attachmentIds ?? [],
      notes: input.notes ?? null,
      ...meta,
    };

    await this.put(STORES.SAMPLING_EVENTS, record);
    return record;
  }

  async getSamplingEventById(id: string): Promise<SamplingEvent | null> {
    return this.getByKey<SamplingEvent>(STORES.SAMPLING_EVENTS, id);
  }

  async listSamplingEventsByPour(pourSessionId: string): Promise<SamplingEvent[]> {
    const all = await this.getAll<SamplingEvent>(STORES.SAMPLING_EVENTS);
    return all
      .filter((s) => s.pourSessionId === pourSessionId)
      .sort((a, b) => b.sampledAt.localeCompare(a.sampledAt));
  }

  async listSamplingEventsByDelivery(truckDeliveryId: string): Promise<SamplingEvent[]> {
    const all = await this.getAll<SamplingEvent>(STORES.SAMPLING_EVENTS);
    return all
      .filter((s) => s.truckDeliveryId === truckDeliveryId)
      .sort((a, b) => b.sampledAt.localeCompare(a.sampledAt));
  }

  async getSamplingTraceability(samplingEventId: string): Promise<SamplingTraceabilityChain | null> {
    const samplingEvent = await this.getSamplingEventById(samplingEventId);
    if (!samplingEvent) return null;

    const truckDelivery = await this.getTruckDeliveryById(samplingEvent.truckDeliveryId);
    if (!truckDelivery) return null;

    const pourSession = await this.getPourSessionById(truckDelivery.pourSessionId);
    if (!pourSession) return null;

    return { samplingEvent, truckDelivery, pourSession };
  }

  async getLegacyMigrationEntry(sourceKey: string): Promise<LegacyMigrationLogEntry | null> {
    return this.getByKey<LegacyMigrationLogEntry>(STORES.MIGRATION_LOG, sourceKey);
  }

  async recordLegacyMigrationEntry(entry: LegacyMigrationLogEntry): Promise<void> {
    const existing = await this.getLegacyMigrationEntry(entry.sourceKey);
    if (!existing) {
      await this.put(STORES.MIGRATION_LOG, entry);
    }
  }
}
