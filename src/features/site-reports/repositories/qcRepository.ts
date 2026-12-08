import type {
  EquipmentChecklistItem,
  PourSession,
  ProjectSpecificationSnapshot,
  SamplingEvent,
  SamplingTraceabilityChain,
  StructuralElementType,
  SyncState,
  TruckDelivery,
  DeliveryDiscrepancy,
} from '../types/domain';
import { generateUuid } from '../validation/persianNumber';

export interface ActorIdentity {
  userId: string;
  userName: string;
}

export interface CreatePourSessionInput {
  id?: string;
  idempotencyKey?: string;
  projectId: string;
  legacyAssignmentId?: string | null;
  orderId?: string | null;
  orderNumber?: string | null;
  pourDate: string;
  pourDateJalali?: string | null;
  scheduledTime?: string | null;
  technicianArrivalAt?: string | null;
  pouringStartAt?: string | null;
  pouringEndAt?: string | null;
  placementLocation: string;
  structuralElement: StructuralElementType;
  floorOrLevel?: string | null;
  concreteGrade: string;
  concreteType?: PourSession['concreteType'];
  mixDesignId?: string | null;
  targetSlumpMm?: string | null;
  slumpMinMm?: string | null;
  slumpMaxMm?: string | null;
  maxAggregateSizeMm?: string | null;
  requiredVolumeM3?: string | null;
  pumpType?: PourSession['pumpType'];
  pumpLineLengthMeters?: string | null;
  deliveryMethod?: PourSession['deliveryMethod'];
  technicianUserId: string;
  specProfileId?: string | null;
  specSnapshot: ProjectSpecificationSnapshot;
  workflowStatus?: PourSession['workflowStatus'];
  checklistPrePour?: Record<string, boolean | number | string | undefined>;
  equipmentChecklist?: EquipmentChecklistItem[];
  notes?: string | null;
  actor: ActorIdentity;
  syncState?: SyncState;
}

export interface CreateTruckDeliveryInput {
  id?: string;
  idempotencyKey?: string;
  pourSessionId: string;
  orderId?: string | null;
  legacyTruckCheckId?: string | null;
  sequenceInPour?: number;
  plateNumber: string;
  truckNumber?: string | null;
  mixerIdentifier?: string | null;
  driverName?: string | null;
  ticketNumber?: string | null;
  ticketMissingReason?: string | null;
  batchPlantId?: string | null;
  productionBatchId?: string | null;
  mixDesignId?: string | null;
  concreteGrade?: string | null;
  concreteType?: string | null;
  cementType?: string | null;
  productionDate?: string | null;
  deliveredVolumeM3?: string | null;
  targetSlumpMm?: string | null;
  plantLoadingAt?: string | null;
  plantDepartureAt?: string | null;
  siteArrivalAt?: string | null;
  dischargeStartAt?: string | null;
  dischargeEndAt?: string | null;
  discrepancies?: DeliveryDiscrepancy[];
  complianceStatus?: TruckDelivery['complianceStatus'];
  rejectionReason?: string | null;
  notes?: string | null;
  actor: ActorIdentity;
  syncState?: SyncState;
}

export interface CreateSamplingEventInput {
  id?: string;
  idempotencyKey?: string;
  projectId: string;
  pourSessionId: string;
  truckDeliveryId: string;
  orderId?: string | null;
  legacySampleId?: string | null;
  sampleGroupCode: string;
  ticketNumberSnapshot?: string | null;
  batchPlantId?: string | null;
  mixDesignId?: string | null;
  concreteGradeSnapshot?: string | null;
  sampledAt?: string;
  samplingLocation?: string | null;
  structuralElement?: StructuralElementType | null;
  samplingMethod?: SamplingEvent['samplingMethod'];
  technicianUserId: string;
  weatherCondition?: string | null;
  ambientTempC?: string | null;
  curingType?: 'STANDARD' | 'FIELD';
  initialCuringLocation?: string | null;
  placedOnLevelSurface?: boolean;
  protectedUnderNylon?: boolean;
  withSupervisionLab?: boolean;
  isPreAdditionWitnessSample?: boolean;
  supervisionLabErrorObserved?: boolean;
  supervisionLabErrorNotifiedRep?: boolean;
  supervisionLabErrorNote?: string | null;
  needsManualVerification?: boolean;
  verificationNote?: string | null;
  attachmentIds?: string[];
  notes?: string | null;
  actor: ActorIdentity;
  syncState?: SyncState;
}

export interface LegacyMigrationLogEntry {
  sourceKey: string;
  entityType: 'POUR_SESSION' | 'TRUCK_DELIVERY' | 'SAMPLING_EVENT';
  targetId: string;
  needsManualVerification: boolean;
  note?: string | null;
  migratedAt: string;
}

export interface QcRepository {
  readonly backendKind: 'sqlite' | 'indexeddb';
  init(): Promise<void>;
  close?(): Promise<void>;

  createPourSession(input: CreatePourSessionInput): Promise<PourSession>;
  getPourSessionById(id: string): Promise<PourSession | null>;
  listPourSessions(): Promise<PourSession[]>;

  createTruckDelivery(input: CreateTruckDeliveryInput): Promise<TruckDelivery>;
  getTruckDeliveryById(id: string): Promise<TruckDelivery | null>;
  listTruckDeliveriesByPour(pourSessionId: string): Promise<TruckDelivery[]>;

  createSamplingEvent(input: CreateSamplingEventInput): Promise<SamplingEvent>;
  getSamplingEventById(id: string): Promise<SamplingEvent | null>;
  listSamplingEventsByPour(pourSessionId: string): Promise<SamplingEvent[]>;
  listSamplingEventsByDelivery(truckDeliveryId: string): Promise<SamplingEvent[]>;
  getSamplingTraceability(samplingEventId: string): Promise<SamplingTraceabilityChain | null>;

  getLegacyMigrationEntry(sourceKey: string): Promise<LegacyMigrationLogEntry | null>;
  recordLegacyMigrationEntry(entry: LegacyMigrationLogEntry): Promise<void>;
}

export function buildAuditAndSyncDefaults(
  actor: ActorIdentity,
  idempotencyKey?: string,
  syncState: SyncState = 'LOCAL_DRAFT',
) {
  const now = new Date().toISOString();
  return {
    createdByUserId: actor.userId,
    createdByName: actor.userName,
    createdAt: now,
    updatedByUserId: actor.userId,
    updatedByName: actor.userName,
    updatedAt: now,
    syncState,
    localVersion: 1,
    serverVersion: null,
    idempotencyKey: idempotencyKey || generateUuid(),
    lastSyncAttemptAt: null,
    syncedAt: null,
    lastError: null,
    conflictPayloadJson: null,
  };
}
