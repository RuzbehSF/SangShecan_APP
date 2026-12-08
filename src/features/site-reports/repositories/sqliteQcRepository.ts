import Database from '@tauri-apps/plugin-sql';
import type {
  DeliveryDiscrepancy,
  EquipmentChecklistItem,
  PourSession,
  ProjectSpecificationSnapshot,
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

export interface SqlExecutor {
  execute(query: string, bindValues?: unknown[]): Promise<{ rowsAffected: number; lastInsertId?: number }>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  close?(db?: string): Promise<boolean>;
}

const DEFAULT_DB_PATH = 'sqlite:sangshecan_qc.db';

function parseJsonStrict<T>(raw: string | null | undefined, fieldName: string, emptyFallback?: T): T {
  if (raw === null || raw === undefined || raw === '') {
    if (emptyFallback !== undefined) {
      return emptyFallback;
    }
    throw new Error(`ستون اجباری "${fieldName}" خالی است`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new Error(
      `داده JSON نامعتبر در ستون "${fieldName}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

type PourSessionRow = {
  id: string;
  project_id: string;
  legacy_assignment_id: string | null;
  order_id: string | null;
  order_number: string | null;
  pour_date: string;
  pour_date_jalali: string | null;
  scheduled_time: string | null;
  technician_arrival_at: string | null;
  pouring_start_at: string | null;
  pouring_end_at: string | null;
  placement_location: string;
  structural_element: PourSession['structuralElement'];
  floor_or_level: string | null;
  concrete_grade: string;
  concrete_type: PourSession['concreteType'];
  mix_design_id: string | null;
  target_slump_mm: string | null;
  slump_min_mm: string | null;
  slump_max_mm: string | null;
  max_aggregate_size_mm: string | null;
  required_volume_m3: string | null;
  pump_type: PourSession['pumpType'];
  pump_line_length_meters: string | null;
  delivery_method: PourSession['deliveryMethod'];
  technician_user_id: string;
  spec_profile_id: string | null;
  spec_snapshot_json: string;
  workflow_status: PourSession['workflowStatus'];
  checklist_pre_pour_json: string;
  equipment_checklist_json: string;
  notes: string | null;
  created_by_user_id: string;
  created_by_name: string;
  created_at: string;
  updated_by_user_id: string;
  updated_by_name: string;
  updated_at: string;
  sync_state: PourSession['syncState'];
  local_version: number;
  server_version: number | null;
  idempotency_key: string;
  last_sync_attempt_at: string | null;
  synced_at: string | null;
  last_error: string | null;
};

type TruckDeliveryRow = {
  id: string;
  pour_session_id: string;
  order_id: string | null;
  legacy_truck_check_id: string | null;
  sequence_in_pour: number;
  plate_number: string;
  truck_number: string | null;
  mixer_identifier: string | null;
  driver_name: string | null;
  ticket_number: string | null;
  ticket_missing_reason: string | null;
  batch_plant_id: string | null;
  production_batch_id: string | null;
  mix_design_id: string | null;
  concrete_grade: string | null;
  concrete_type: string | null;
  cement_type: string | null;
  production_date: string | null;
  delivered_volume_m3: string | null;
  target_slump_mm: string | null;
  plant_loading_at: string | null;
  plant_departure_at: string | null;
  site_arrival_at: string | null;
  discharge_start_at: string | null;
  discharge_end_at: string | null;
  discrepancies_json: string;
  compliance_status: TruckDelivery['complianceStatus'];
  rejection_reason: string | null;
  notes: string | null;
  created_by_user_id: string;
  created_by_name: string;
  created_at: string;
  updated_by_user_id: string;
  updated_by_name: string;
  updated_at: string;
  sync_state: TruckDelivery['syncState'];
  local_version: number;
  server_version: number | null;
  idempotency_key: string;
  last_sync_attempt_at: string | null;
  synced_at: string | null;
  last_error: string | null;
};

type SamplingEventRow = {
  id: string;
  project_id: string;
  pour_session_id: string;
  truck_delivery_id: string;
  order_id: string | null;
  legacy_sample_id: string | null;
  sample_group_code: string;
  ticket_number_snapshot: string | null;
  batch_plant_id: string | null;
  mix_design_id: string | null;
  concrete_grade_snapshot: string | null;
  sampled_at: string;
  sampling_location: string | null;
  structural_element: SamplingEvent['structuralElement'];
  sampling_method: SamplingEvent['samplingMethod'];
  technician_user_id: string;
  weather_condition: string | null;
  ambient_temp_c: string | null;
  curing_type: 'STANDARD' | 'FIELD';
  initial_curing_location: string | null;
  placed_on_level_surface: number;
  protected_under_nylon: number;
  with_supervision_lab: number;
  is_pre_addition_witness_sample: number;
  supervision_lab_error_observed: number;
  supervision_lab_error_notified_rep: number;
  supervision_lab_error_note: string | null;
  needs_manual_verification: number;
  verification_note: string | null;
  attachment_ids_json: string;
  notes: string | null;
  created_by_user_id: string;
  created_by_name: string;
  created_at: string;
  updated_by_user_id: string;
  updated_by_name: string;
  updated_at: string;
  sync_state: SamplingEvent['syncState'];
  local_version: number;
  server_version: number | null;
  idempotency_key: string;
  last_sync_attempt_at: string | null;
  synced_at: string | null;
  last_error: string | null;
};

function mapPourSession(row: PourSessionRow): PourSession {
  return {
    id: row.id,
    projectId: row.project_id,
    legacyAssignmentId: row.legacy_assignment_id,
    orderId: row.order_id,
    orderNumber: row.order_number,
    pourDate: row.pour_date,
    pourDateJalali: row.pour_date_jalali,
    scheduledTime: row.scheduled_time,
    technicianArrivalAt: row.technician_arrival_at,
    pouringStartAt: row.pouring_start_at,
    pouringEndAt: row.pouring_end_at,
    placementLocation: row.placement_location,
    structuralElement: row.structural_element,
    floorOrLevel: row.floor_or_level,
    concreteGrade: row.concrete_grade,
    concreteType: row.concrete_type,
    mixDesignId: row.mix_design_id,
    targetSlumpMm: row.target_slump_mm,
    slumpMinMm: row.slump_min_mm,
    slumpMaxMm: row.slump_max_mm,
    maxAggregateSizeMm: row.max_aggregate_size_mm,
    requiredVolumeM3: row.required_volume_m3,
    pumpType: row.pump_type,
    pumpLineLengthMeters: row.pump_line_length_meters,
    deliveryMethod: row.delivery_method,
    technicianUserId: row.technician_user_id,
    specProfileId: row.spec_profile_id,
    specSnapshot: parseJsonStrict<ProjectSpecificationSnapshot>(
      row.spec_snapshot_json,
      'pour_sessions.spec_snapshot_json',
    ),
    workflowStatus: row.workflow_status,
    checklistPrePour: parseJsonStrict<Record<string, boolean | number | string | undefined>>(
      row.checklist_pre_pour_json,
      'pour_sessions.checklist_pre_pour_json',
      {},
    ),
    equipmentChecklist: parseJsonStrict<EquipmentChecklistItem[]>(
      row.equipment_checklist_json,
      'pour_sessions.equipment_checklist_json',
      [],
    ),
    notes: row.notes,
    createdByUserId: row.created_by_user_id,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedByUserId: row.updated_by_user_id,
    updatedByName: row.updated_by_name,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
    localVersion: row.local_version,
    serverVersion: row.server_version,
    idempotencyKey: row.idempotency_key,
    lastSyncAttemptAt: row.last_sync_attempt_at,
    syncedAt: row.synced_at,
    lastError: row.last_error,
  };
}

function mapTruckDelivery(row: TruckDeliveryRow): TruckDelivery {
  return {
    id: row.id,
    pourSessionId: row.pour_session_id,
    orderId: row.order_id,
    legacyTruckCheckId: row.legacy_truck_check_id,
    sequenceInPour: row.sequence_in_pour,
    plateNumber: row.plate_number,
    truckNumber: row.truck_number,
    mixerIdentifier: row.mixer_identifier,
    driverName: row.driver_name,
    ticketNumber: row.ticket_number,
    ticketMissingReason: row.ticket_missing_reason,
    batchPlantId: row.batch_plant_id,
    productionBatchId: row.production_batch_id,
    mixDesignId: row.mix_design_id,
    concreteGrade: row.concrete_grade,
    concreteType: row.concrete_type,
    cementType: row.cement_type,
    productionDate: row.production_date,
    deliveredVolumeM3: row.delivered_volume_m3,
    targetSlumpMm: row.target_slump_mm,
    plantLoadingAt: row.plant_loading_at,
    plantDepartureAt: row.plant_departure_at,
    siteArrivalAt: row.site_arrival_at,
    dischargeStartAt: row.discharge_start_at,
    dischargeEndAt: row.discharge_end_at,
    discrepancies: parseJsonStrict<DeliveryDiscrepancy[]>(
      row.discrepancies_json,
      'truck_deliveries.discrepancies_json',
      [],
    ),
    complianceStatus: row.compliance_status,
    rejectionReason: row.rejection_reason,
    notes: row.notes,
    createdByUserId: row.created_by_user_id,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedByUserId: row.updated_by_user_id,
    updatedByName: row.updated_by_name,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
    localVersion: row.local_version,
    serverVersion: row.server_version,
    idempotencyKey: row.idempotency_key,
    lastSyncAttemptAt: row.last_sync_attempt_at,
    syncedAt: row.synced_at,
    lastError: row.last_error,
  };
}

function mapSamplingEvent(row: SamplingEventRow): SamplingEvent {
  return {
    id: row.id,
    projectId: row.project_id,
    pourSessionId: row.pour_session_id,
    truckDeliveryId: row.truck_delivery_id,
    orderId: row.order_id,
    legacySampleId: row.legacy_sample_id,
    sampleGroupCode: row.sample_group_code,
    ticketNumberSnapshot: row.ticket_number_snapshot,
    batchPlantId: row.batch_plant_id,
    mixDesignId: row.mix_design_id,
    concreteGradeSnapshot: row.concrete_grade_snapshot,
    sampledAt: row.sampled_at,
    samplingLocation: row.sampling_location,
    structuralElement: row.structural_element,
    samplingMethod: row.sampling_method,
    technicianUserId: row.technician_user_id,
    weatherCondition: row.weather_condition,
    ambientTempC: row.ambient_temp_c,
    curingType: row.curing_type,
    initialCuringLocation: row.initial_curing_location,
    placedOnLevelSurface: Boolean(row.placed_on_level_surface),
    protectedUnderNylon: Boolean(row.protected_under_nylon),
    withSupervisionLab: Boolean(row.with_supervision_lab),
    isPreAdditionWitnessSample: Boolean(row.is_pre_addition_witness_sample),
    supervisionLabErrorObserved: Boolean(row.supervision_lab_error_observed),
    supervisionLabErrorNotifiedRep: Boolean(row.supervision_lab_error_notified_rep),
    supervisionLabErrorNote: row.supervision_lab_error_note,
    needsManualVerification: Boolean(row.needs_manual_verification),
    verificationNote: row.verification_note,
    attachmentIds: parseJsonStrict<string[]>(
      row.attachment_ids_json,
      'sampling_events.attachment_ids_json',
      [],
    ),
    notes: row.notes,
    createdByUserId: row.created_by_user_id,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedByUserId: row.updated_by_user_id,
    updatedByName: row.updated_by_name,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
    localVersion: row.local_version,
    serverVersion: row.server_version,
    idempotencyKey: row.idempotency_key,
    lastSyncAttemptAt: row.last_sync_attempt_at,
    syncedAt: row.synced_at,
    lastError: row.last_error,
  };
}

export class SqliteQcRepository implements QcRepository {
  readonly backendKind = 'sqlite' as const;
  private db: SqlExecutor | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(
    private readonly dbLoader: () => Promise<SqlExecutor> = () => Database.load(DEFAULT_DB_PATH),
  ) {}

  async init(): Promise<void> {
    if (this.db) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const instance = await this.dbLoader();
          await instance.execute('PRAGMA foreign_keys = ON;');
          this.db = instance;
        } catch (err) {
          this.initPromise = null;
          throw err;
        }
      })();
    }
    await this.initPromise;
  }

  async isForeignKeysEnabled(): Promise<boolean> {
    const db = await this.getDb();
    const rows = await db.select<Array<{ foreign_keys: number }>>('PRAGMA foreign_keys;');
    return rows.length > 0 && Number(rows[0].foreign_keys) === 1;
  }

  async close(): Promise<void> {
    if (this.db?.close) {
      await this.db.close();
    }
    this.db = null;
    this.initPromise = null;
  }

  private async getDb(): Promise<SqlExecutor> {
    await this.init();
    if (!this.db) {
      throw new Error('SQLite repository is not initialized');
    }
    return this.db;
  }

  async createPourSession(input: CreatePourSessionInput): Promise<PourSession> {
    const db = await this.getDb();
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

    await db.execute(
      `INSERT INTO pour_sessions (
        id, project_id, legacy_assignment_id, order_id, order_number,
        pour_date, pour_date_jalali, scheduled_time, technician_arrival_at,
        pouring_start_at, pouring_end_at, placement_location, structural_element,
        floor_or_level, concrete_grade, concrete_type, mix_design_id,
        target_slump_mm, slump_min_mm, slump_max_mm, max_aggregate_size_mm,
        required_volume_m3, pump_type, pump_line_length_meters, delivery_method,
        technician_user_id, spec_profile_id, spec_snapshot_json, workflow_status,
        checklist_pre_pour_json, equipment_checklist_json, notes,
        created_by_user_id, created_by_name, created_at,
        updated_by_user_id, updated_by_name, updated_at,
        sync_state, local_version, server_version, idempotency_key,
        last_sync_attempt_at, synced_at, last_error
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15, $16, $17,
        $18, $19, $20, $21,
        $22, $23, $24, $25,
        $26, $27, $28, $29,
        $30, $31, $32,
        $33, $34, $35,
        $36, $37, $38,
        $39, $40, $41, $42,
        $43, $44, $45
      )`,
      [
        record.id,
        record.projectId,
        record.legacyAssignmentId,
        record.orderId,
        record.orderNumber,
        record.pourDate,
        record.pourDateJalali,
        record.scheduledTime,
        record.technicianArrivalAt,
        record.pouringStartAt,
        record.pouringEndAt,
        record.placementLocation,
        record.structuralElement,
        record.floorOrLevel,
        record.concreteGrade,
        record.concreteType,
        record.mixDesignId,
        record.targetSlumpMm,
        record.slumpMinMm,
        record.slumpMaxMm,
        record.maxAggregateSizeMm,
        record.requiredVolumeM3,
        record.pumpType,
        record.pumpLineLengthMeters,
        record.deliveryMethod,
        record.technicianUserId,
        record.specProfileId,
        JSON.stringify(record.specSnapshot),
        record.workflowStatus,
        JSON.stringify(record.checklistPrePour),
        JSON.stringify(record.equipmentChecklist),
        record.notes,
        record.createdByUserId,
        record.createdByName,
        record.createdAt,
        record.updatedByUserId,
        record.updatedByName,
        record.updatedAt,
        record.syncState,
        record.localVersion,
        record.serverVersion,
        record.idempotencyKey,
        record.lastSyncAttemptAt,
        record.syncedAt,
        record.lastError,
      ],
    );

    return record;
  }

  async getPourSessionById(id: string): Promise<PourSession | null> {
    const db = await this.getDb();
    const rows = await db.select<PourSessionRow[]>(
      'SELECT * FROM pour_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    return rows.length > 0 ? mapPourSession(rows[0]) : null;
  }

  async listPourSessions(): Promise<PourSession[]> {
    const db = await this.getDb();
    const rows = await db.select<PourSessionRow[]>(
      'SELECT * FROM pour_sessions ORDER BY pour_date DESC, created_at DESC',
    );
    return rows.map(mapPourSession);
  }

  async createTruckDelivery(input: CreateTruckDeliveryInput): Promise<TruckDelivery> {
    const db = await this.getDb();
    const parentPour = await this.getPourSessionById(input.pourSessionId);
    if (!parentPour) {
      throw new Error(`PourSession "${input.pourSessionId}" یافت نشد`);
    }
    if (!input.plateNumber.trim()) {
      throw new Error('شماره پلاک تراک‌میکسر الزامی است');
    }

    let seq = input.sequenceInPour;
    if (seq === undefined) {
      const existing = await this.listTruckDeliveriesByPour(input.pourSessionId);
      seq = existing.length + 1;
    }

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

    await db.execute(
      `INSERT INTO truck_deliveries (
        id, pour_session_id, order_id, legacy_truck_check_id, sequence_in_pour,
        plate_number, truck_number, mixer_identifier, driver_name,
        ticket_number, ticket_missing_reason, batch_plant_id, production_batch_id,
        mix_design_id, concrete_grade, concrete_type, cement_type, production_date,
        delivered_volume_m3, target_slump_mm,
        plant_loading_at, plant_departure_at, site_arrival_at, discharge_start_at, discharge_end_at,
        discrepancies_json, compliance_status, rejection_reason, notes,
        created_by_user_id, created_by_name, created_at,
        updated_by_user_id, updated_by_name, updated_at,
        sync_state, local_version, server_version, idempotency_key,
        last_sync_attempt_at, synced_at, last_error
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20,
        $21, $22, $23, $24, $25,
        $26, $27, $28, $29,
        $30, $31, $32,
        $33, $34, $35,
        $36, $37, $38, $39,
        $40, $41, $42
      )`,
      [
        record.id,
        record.pourSessionId,
        record.orderId,
        record.legacyTruckCheckId,
        record.sequenceInPour,
        record.plateNumber,
        record.truckNumber,
        record.mixerIdentifier,
        record.driverName,
        record.ticketNumber,
        record.ticketMissingReason,
        record.batchPlantId,
        record.productionBatchId,
        record.mixDesignId,
        record.concreteGrade,
        record.concreteType,
        record.cementType,
        record.productionDate,
        record.deliveredVolumeM3,
        record.targetSlumpMm,
        record.plantLoadingAt,
        record.plantDepartureAt,
        record.siteArrivalAt,
        record.dischargeStartAt,
        record.dischargeEndAt,
        JSON.stringify(record.discrepancies),
        record.complianceStatus,
        record.rejectionReason,
        record.notes,
        record.createdByUserId,
        record.createdByName,
        record.createdAt,
        record.updatedByUserId,
        record.updatedByName,
        record.updatedAt,
        record.syncState,
        record.localVersion,
        record.serverVersion,
        record.idempotencyKey,
        record.lastSyncAttemptAt,
        record.syncedAt,
        record.lastError,
      ],
    );

    return record;
  }

  async getTruckDeliveryById(id: string): Promise<TruckDelivery | null> {
    const db = await this.getDb();
    const rows = await db.select<TruckDeliveryRow[]>(
      'SELECT * FROM truck_deliveries WHERE id = $1 LIMIT 1',
      [id],
    );
    return rows.length > 0 ? mapTruckDelivery(rows[0]) : null;
  }

  async listTruckDeliveriesByPour(pourSessionId: string): Promise<TruckDelivery[]> {
    const db = await this.getDb();
    const rows = await db.select<TruckDeliveryRow[]>(
      'SELECT * FROM truck_deliveries WHERE pour_session_id = $1 ORDER BY sequence_in_pour ASC, created_at ASC',
      [pourSessionId],
    );
    return rows.map(mapTruckDelivery);
  }

  async createSamplingEvent(input: CreateSamplingEventInput): Promise<SamplingEvent> {
    const db = await this.getDb();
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

    await db.execute(
      `INSERT INTO sampling_events (
        id, project_id, pour_session_id, truck_delivery_id, order_id, legacy_sample_id,
        sample_group_code, ticket_number_snapshot, batch_plant_id, mix_design_id,
        concrete_grade_snapshot, sampled_at, sampling_location, structural_element,
        sampling_method, technician_user_id, weather_condition, ambient_temp_c,
        curing_type, initial_curing_location, placed_on_level_surface,
        protected_under_nylon, with_supervision_lab, is_pre_addition_witness_sample,
        supervision_lab_error_observed, supervision_lab_error_notified_rep,
        supervision_lab_error_note, needs_manual_verification, verification_note,
        attachment_ids_json, notes,
        created_by_user_id, created_by_name, created_at,
        updated_by_user_id, updated_by_name, updated_at,
        sync_state, local_version, server_version, idempotency_key,
        last_sync_attempt_at, synced_at, last_error
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10,
        $11, $12, $13, $14,
        $15, $16, $17, $18,
        $19, $20, $21,
        $22, $23, $24,
        $25, $26,
        $27, $28, $29,
        $30, $31,
        $32, $33, $34,
        $35, $36, $37,
        $38, $39, $40, $41,
        $42, $43, $44
      )`,
      [
        record.id,
        record.projectId,
        record.pourSessionId,
        record.truckDeliveryId,
        record.orderId,
        record.legacySampleId,
        record.sampleGroupCode,
        record.ticketNumberSnapshot,
        record.batchPlantId,
        record.mixDesignId,
        record.concreteGradeSnapshot,
        record.sampledAt,
        record.samplingLocation,
        record.structuralElement,
        record.samplingMethod,
        record.technicianUserId,
        record.weatherCondition,
        record.ambientTempC,
        record.curingType,
        record.initialCuringLocation,
        record.placedOnLevelSurface ? 1 : 0,
        record.protectedUnderNylon ? 1 : 0,
        record.withSupervisionLab ? 1 : 0,
        record.isPreAdditionWitnessSample ? 1 : 0,
        record.supervisionLabErrorObserved ? 1 : 0,
        record.supervisionLabErrorNotifiedRep ? 1 : 0,
        record.supervisionLabErrorNote,
        record.needsManualVerification ? 1 : 0,
        record.verificationNote,
        JSON.stringify(record.attachmentIds),
        record.notes,
        record.createdByUserId,
        record.createdByName,
        record.createdAt,
        record.updatedByUserId,
        record.updatedByName,
        record.updatedAt,
        record.syncState,
        record.localVersion,
        record.serverVersion,
        record.idempotencyKey,
        record.lastSyncAttemptAt,
        record.syncedAt,
        record.lastError,
      ],
    );

    return record;
  }

  async getSamplingEventById(id: string): Promise<SamplingEvent | null> {
    const db = await this.getDb();
    const rows = await db.select<SamplingEventRow[]>(
      'SELECT * FROM sampling_events WHERE id = $1 LIMIT 1',
      [id],
    );
    return rows.length > 0 ? mapSamplingEvent(rows[0]) : null;
  }

  async listSamplingEventsByPour(pourSessionId: string): Promise<SamplingEvent[]> {
    const db = await this.getDb();
    const rows = await db.select<SamplingEventRow[]>(
      'SELECT * FROM sampling_events WHERE pour_session_id = $1 ORDER BY sampled_at DESC',
      [pourSessionId],
    );
    return rows.map(mapSamplingEvent);
  }

  async listSamplingEventsByDelivery(truckDeliveryId: string): Promise<SamplingEvent[]> {
    const db = await this.getDb();
    const rows = await db.select<SamplingEventRow[]>(
      'SELECT * FROM sampling_events WHERE truck_delivery_id = $1 ORDER BY sampled_at DESC',
      [truckDeliveryId],
    );
    return rows.map(mapSamplingEvent);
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
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        source_key: string;
        entity_type: LegacyMigrationLogEntry['entityType'];
        target_id: string;
        needs_manual_verification: number;
        note: string | null;
        migrated_at: string;
      }>
    >('SELECT * FROM legacy_migration_log WHERE source_key = $1 LIMIT 1', [sourceKey]);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      sourceKey: r.source_key,
      entityType: r.entity_type,
      targetId: r.target_id,
      needsManualVerification: Boolean(r.needs_manual_verification),
      note: r.note,
      migratedAt: r.migrated_at,
    };
  }

  async recordLegacyMigrationEntry(entry: LegacyMigrationLogEntry): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT OR IGNORE INTO legacy_migration_log (
        source_key, entity_type, target_id, needs_manual_verification, note, migrated_at
      ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entry.sourceKey,
        entry.entityType,
        entry.targetId,
        entry.needsManualVerification ? 1 : 0,
        entry.note ?? null,
        entry.migratedAt,
      ],
    );
  }
}
