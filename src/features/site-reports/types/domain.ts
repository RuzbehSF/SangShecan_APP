export type SyncState =
  | 'LOCAL_DRAFT'
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'SYNC_FAILED'
  | 'CONFLICT';

export interface SyncMetadata {
  syncState: SyncState;
  localVersion: number;
  serverVersion: number | null;
  idempotencyKey: string;
  lastSyncAttemptAt: string | null;
  syncedAt: string | null;
  lastError: string | null;
  conflictPayloadJson?: string | null;
}

export interface AuditFields {
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedByUserId: string;
  updatedByName: string;
  updatedAt: string;
}

/**
 * Exact decimal representation for QC measurements.
 * Stores canonical decimal string (e.g., "35.6") rather than IEEE-754 float.
 */
export interface NumericInputValue {
  rawValue: string;
  normalizedValue: string;
  unit: string;
  precision?: number;
  isVerified: boolean;
}

export interface ProjectSpecificationSnapshot {
  specId: string;
  specVersion: number;
  applicableStandard: string;
  standardEdition: string;
  contractualSpecRef?: string | null;
  targetSlumpMm?: string | null;
  minSlumpMm?: string | null;
  maxSlumpMm?: string | null;
  minTempC?: string | null;
  maxTempC?: string | null;
  targetStrength28dMpa?: string | null;
  unitSystem: 'SI';
  effectiveDate: string;
  approvalSource: string;
}

export type StructuralElementType =
  | 'FOUNDATION'
  | 'COLUMN'
  | 'BEAM'
  | 'SLAB'
  | 'SHEAR_WALL'
  | 'OTHER';

export interface EquipmentChecklistItem {
  key: string;
  label: string;
  required: boolean;
  checked: boolean;
  notes?: string | null;
}

export interface PourSession extends AuditFields, SyncMetadata {
  id: string;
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
  concreteType: 'ORDINARY' | 'SCC' | 'HIGH_STRENGTH' | 'OTHER';
  mixDesignId?: string | null;
  targetSlumpMm?: string | null;
  slumpMinMm?: string | null;
  slumpMaxMm?: string | null;
  maxAggregateSizeMm?: string | null;
  requiredVolumeM3?: string | null;
  pumpType?: 'GROUND' | 'AERIAL' | 'NONE' | 'OTHER' | null;
  pumpLineLengthMeters?: string | null;
  deliveryMethod?: 'PUMP' | 'CHUTE' | 'CRANE_BUCKET' | 'OTHER' | null;
  technicianUserId: string;
  specProfileId?: string | null;
  specSnapshot: ProjectSpecificationSnapshot;
  workflowStatus: 'PLANNED' | 'PRE_POUR_READY' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  checklistPrePour: Record<string, boolean | number | string | undefined>;
  equipmentChecklist: EquipmentChecklistItem[];
  notes?: string | null;
}

export interface DeliveryDiscrepancy {
  field: string;
  expectedValue: string;
  actualTicketValue: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  acknowledged: boolean;
}

export interface TruckDelivery extends AuditFields, SyncMetadata {
  id: string;
  pourSessionId: string;
  orderId?: string | null;
  legacyTruckCheckId?: string | null;
  sequenceInPour: number;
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
  discrepancies: DeliveryDiscrepancy[];
  complianceStatus:
    | 'PENDING_INSPECTION'
    | 'COMPLIANT'
    | 'NON_CONFORMING'
    | 'CONDITIONAL_CONCESSION'
    | 'REJECTED';
  rejectionReason?: string | null;
  notes?: string | null;
}

export interface SamplingEvent extends AuditFields, SyncMetadata {
  id: string;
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
  sampledAt: string;
  samplingLocation?: string | null;
  structuralElement?: StructuralElementType | null;
  samplingMethod?: 'COMPOSITE_3201_1' | 'GRAB' | 'OTHER' | null;
  technicianUserId: string;
  weatherCondition?: string | null;
  ambientTempC?: string | null;
  curingType: 'STANDARD' | 'FIELD';
  initialCuringLocation?: string | null;
  placedOnLevelSurface: boolean;
  protectedUnderNylon: boolean;
  withSupervisionLab: boolean;
  isPreAdditionWitnessSample: boolean;
  supervisionLabErrorObserved: boolean;
  supervisionLabErrorNotifiedRep: boolean;
  supervisionLabErrorNote?: string | null;
  needsManualVerification?: boolean;
  verificationNote?: string | null;
  attachmentIds: string[];
  notes?: string | null;
}

export interface Specimen extends AuditFields, SyncMetadata {
  id: string;
  samplingEventId: string;
  pourSessionId: string;
  truckDeliveryId: string;
  sequenceNumber: number;
  specimenCode: string;
  shape: 'CUBE' | 'CYLINDER' | 'OTHER';
  dimensionsMm: string;
  plannedAgeDays: number;
  curingType: 'STANDARD' | 'FIELD';
  initialCuringConditions?: string | null;
  custodyStatus:
    | 'AT_SITE'
    | 'IN_TRANSIT'
    | 'RECEIVED_AT_LAB'
    | 'TESTING_IN_PROGRESS'
    | 'TESTED'
    | 'DAMAGED'
    | 'LOST';
  notes?: string | null;
}

export interface StrengthTestSession extends AuditFields, SyncMetadata {
  id: string;
  samplingEventId: string;
  pourSessionId: string;
  ageDays: number;
  testedAt: string;
  operatorUserId: string;
  operatorName: string;
  testingMachineId?: string | null;
  notes?: string | null;
}

export interface StrengthTestResult extends AuditFields, SyncMetadata {
  id: string;
  testSessionId: string;
  specimenId: string;
  samplingEventId: string;
  pourSessionId: string;
  ageDays: number;
  testedAt: string;
  specimenWeightKg?: NumericInputValue | null;
  breakingLoadKn?: NumericInputValue | null;
  compressiveStrengthMpa: NumericInputValue;
  failureMode?: string | null;
  isLegacyGroupResult?: boolean;
  notes?: string | null;
}

export interface StrengthTestSummary {
  id: string;
  testSessionId: string;
  samplingEventId: string;
  ageDays: number;
  specimenCount: number;
  meanStrengthMpa: NumericInputValue;
  minStrengthMpa: NumericInputValue;
  maxStrengthMpa: NumericInputValue;
  targetStrengthMpa?: string | null;
  evaluationStatus: 'PASS' | 'FAIL' | 'INCOMPLETE' | 'RECORDED_NO_LIMIT';
  computedAt: string;
}

export interface SamplingTraceabilityChain {
  samplingEvent: SamplingEvent;
  truckDelivery: TruckDelivery;
  pourSession: PourSession;
}
