import type { NumericInputValue } from '@/features/site-reports/types/domain';

export type OcrDocumentType =
  | 'ORDER_MIX_DESIGN'
  | 'BATCH_TICKET_TRUCKS'
  | 'FRESH_CONCRETE_LOG'
  | 'LAB_BREAK_SHEET'
  | 'PRE_POUR_DISPATCH_CHECKLIST'
  | 'SITE_SAMPLING_LOG'
  | 'LAB_DAILY_BREAK_LOG'
  | 'SITE_FINAL_REPORT'
  | 'DISPATCH_SCHEDULE'
  | 'PROJECT_BREAK_LEDGER';

export type OcrConfidence = 'high' | 'medium' | 'low';

export interface OcrFieldWarning {
  code: string;
  severity: 'warning' | 'error';
  messageFa: string;
}

export interface OcrExtractedField<T> {
  value: T | null;
  rawText: string | null;
  confidence: OcrConfidence;
  numeric?: NumericInputValue | null;
  warnings: OcrFieldWarning[];
  isVerified: boolean;
}

export interface RawOcrField<T = unknown> {
  value?: T | null;
  rawText?: string | null;
  confidence?: OcrConfidence | string | null;
}

// ---------------------------------------------------------------------------
// 1. ORDER_MIX_DESIGN
// ---------------------------------------------------------------------------

export interface RawOrderMixDesignPayload {
  customerName?: RawOcrField<string>;
  projectName?: RawOcrField<string>;
  concreteGrade?: RawOcrField<string>;
  targetStrengthMpa?: RawOcrField<number | string>;
  requiredVolumeM3?: RawOcrField<number | string>;
  targetSlumpMm?: RawOcrField<number | string>;
  maxAggregateSizeMm?: RawOcrField<number | string>;
  cementContentKgM3?: RawOcrField<number | string>;
  waterCementRatio?: RawOcrField<number | string>;
  mixCode?: RawOcrField<string>;
  scheduledDateJalali?: RawOcrField<string>;
}

export interface OrderMixDesignExtraction {
  docType: 'ORDER_MIX_DESIGN';
  customerName: OcrExtractedField<string>;
  projectName: OcrExtractedField<string>;
  concreteGrade: OcrExtractedField<string>;
  targetStrengthMpa: OcrExtractedField<number>;
  requiredVolumeM3: OcrExtractedField<number>;
  targetSlumpMm: OcrExtractedField<number>;
  maxAggregateSizeMm: OcrExtractedField<number>;
  cementContentKgM3: OcrExtractedField<number>;
  waterCementRatio: OcrExtractedField<number>;
  mixCode: OcrExtractedField<string>;
  scheduledDateJalali: OcrExtractedField<string>;
}

// ---------------------------------------------------------------------------
// 2. BATCH_TICKET_TRUCKS
// ---------------------------------------------------------------------------

export interface RawBatchTicketTruckRow {
  ticketNumber?: RawOcrField<string>;
  plateNumber?: RawOcrField<string>;
  driverName?: RawOcrField<string>;
  deliveredVolumeM3?: RawOcrField<number | string>;
  concreteGrade?: RawOcrField<string>;
  departureTime?: RawOcrField<string>;
  batchPlantName?: RawOcrField<string>;
}

export interface RawBatchTicketTrucksPayload {
  rows?: RawBatchTicketTruckRow[];
}

export interface BatchTicketTruckRow {
  ticketNumber: OcrExtractedField<string>;
  plateNumber: OcrExtractedField<string>;
  driverName: OcrExtractedField<string>;
  deliveredVolumeM3: OcrExtractedField<number>;
  concreteGrade: OcrExtractedField<string>;
  departureTime: OcrExtractedField<string>;
  batchPlantName: OcrExtractedField<string>;
}

export interface BatchTicketTrucksExtraction {
  docType: 'BATCH_TICKET_TRUCKS';
  rows: BatchTicketTruckRow[];
}

// ---------------------------------------------------------------------------
// 3. FRESH_CONCRETE_LOG
// ---------------------------------------------------------------------------

export interface RawFreshConcreteLogRow {
  plateNumber?: RawOcrField<string>;
  initialSlumpMm?: RawOcrField<number | string>;
  finalSlumpMm?: RawOcrField<number | string>;
  concreteTempC?: RawOcrField<number | string>;
  ambientTempC?: RawOcrField<number | string>;
  waterAddedLiters?: RawOcrField<number | string>;
  additiveCode?: RawOcrField<string>;
  additiveAmountLiters?: RawOcrField<number | string>;
  isRejected?: RawOcrField<boolean | string>;
  rejectionReason?: RawOcrField<string>;
}

export interface RawFreshConcreteLogPayload {
  rows?: RawFreshConcreteLogRow[];
}

export interface FreshConcreteLogRow {
  plateNumber: OcrExtractedField<string>;
  initialSlumpMm: OcrExtractedField<number>;
  finalSlumpMm: OcrExtractedField<number>;
  concreteTempC: OcrExtractedField<number>;
  ambientTempC: OcrExtractedField<number>;
  waterAddedLiters: OcrExtractedField<number>;
  additiveCode: OcrExtractedField<string>;
  additiveAmountLiters: OcrExtractedField<number>;
  isRejected: OcrExtractedField<boolean>;
  rejectionReason: OcrExtractedField<string>;
}

export interface FreshConcreteLogExtraction {
  docType: 'FRESH_CONCRETE_LOG';
  rows: FreshConcreteLogRow[];
}

// ---------------------------------------------------------------------------
// 4. LAB_BREAK_SHEET
// ---------------------------------------------------------------------------

export interface RawLabBreakSpecimenRow {
  index?: number | string;
  weightKg?: RawOcrField<number | string>;
  breakingLoadKn?: RawOcrField<number | string>;
  reportedStrengthMpa?: RawOcrField<number | string>;
}

export interface RawLabBreakSheetPayload {
  sampleCode?: RawOcrField<string>;
  specimenShape?: RawOcrField<'CUBE' | 'CYLINDER' | string>;
  ageDays?: RawOcrField<number | string>;
  testDateJalali?: RawOcrField<string>;
  machineCode?: RawOcrField<string>;
  operatorName?: RawOcrField<string>;
  specimens?: RawLabBreakSpecimenRow[];
}

export interface LabBreakSpecimenRow {
  index: number;
  weightKg: OcrExtractedField<number>;
  breakingLoadKn: OcrExtractedField<number>;
  reportedStrengthMpa: OcrExtractedField<number>;
}

export interface LabBreakSheetExtraction {
  docType: 'LAB_BREAK_SHEET';
  sampleCode: OcrExtractedField<string>;
  specimenShape: OcrExtractedField<'CUBE' | 'CYLINDER'>;
  ageDays: OcrExtractedField<number>;
  testDateJalali: OcrExtractedField<string>;
  machineCode: OcrExtractedField<string>;
  operatorName: OcrExtractedField<string>;
  specimens: LabBreakSpecimenRow[];
}

// ---------------------------------------------------------------------------
// 5. PRE_POUR_DISPATCH_CHECKLIST
// ---------------------------------------------------------------------------

export interface RawPrePourDispatchChecklistPayload {
  plannedMoldCount?: RawOcrField<number | string>;
  checkedToolLabels?: RawOcrField<string[] | string>;
  plasticizerTypeAmount?: RawOcrField<string>;
  sectionType?: RawOcrField<string>;
  pumpLineLengthMeters?: RawOcrField<number | string>;
  projectRepName?: RawOcrField<string>;
  requestedSlumpMm?: RawOcrField<number | string>;
  factoryPrepConfirmed?: RawOcrField<boolean | string>;
  accessClear?: RawOcrField<boolean | string>;
  vibratorReady?: RawOcrField<boolean | string>;
  safetyConfirmed?: RawOcrField<boolean | string>;
  initialGroutDiscarded?: RawOcrField<boolean | string>;
  vibrationBriefed?: RawOcrField<boolean | string>;
  foremanSigned?: RawOcrField<boolean | string>;
  notes?: RawOcrField<string>;
}

export interface PrePourDispatchChecklistExtraction {
  docType: 'PRE_POUR_DISPATCH_CHECKLIST';
  plannedMoldCount: OcrExtractedField<number>;
  checkedToolLabels: OcrExtractedField<string[]>;
  plasticizerTypeAmount: OcrExtractedField<string>;
  sectionType: OcrExtractedField<string>;
  pumpLineLengthMeters: OcrExtractedField<number>;
  projectRepName: OcrExtractedField<string>;
  requestedSlumpMm: OcrExtractedField<number>;
  factoryPrepConfirmed: OcrExtractedField<boolean>;
  accessClear: OcrExtractedField<boolean>;
  vibratorReady: OcrExtractedField<boolean>;
  safetyConfirmed: OcrExtractedField<boolean>;
  initialGroutDiscarded: OcrExtractedField<boolean>;
  vibrationBriefed: OcrExtractedField<boolean>;
  foremanSigned: OcrExtractedField<boolean>;
  notes: OcrExtractedField<string>;
}

// ---------------------------------------------------------------------------
// 6. SITE_SAMPLING_LOG
// ---------------------------------------------------------------------------

export interface RawSiteSamplingLogRow {
  sampleCode?: RawOcrField<string>;
  plateNumber?: RawOcrField<string>;
  specimenShape?: RawOcrField<'CUBE' | 'CYLINDER' | string>;
  cubeCount?: RawOcrField<number | string>;
  locationName?: RawOcrField<string>;
  ambientTempC?: RawOcrField<number | string>;
  weatherCondition?: RawOcrField<string>;
  collectedAtTime?: RawOcrField<string>;
  placedOnLevelSurface?: RawOcrField<boolean | string>;
  protectedUnderNylon?: RawOcrField<boolean | string>;
  withSupervisionLab?: RawOcrField<boolean | string>;
  isPreAdditionWitnessSample?: RawOcrField<boolean | string>;
  supervisionLabErrorObserved?: RawOcrField<boolean | string>;
  supervisionLabErrorNote?: RawOcrField<string>;
  notes?: RawOcrField<string>;
}

export interface RawSiteSamplingLogPayload {
  rows?: RawSiteSamplingLogRow[];
}

export interface SiteSamplingLogRow {
  sampleCode: OcrExtractedField<string>;
  plateNumber: OcrExtractedField<string>;
  specimenShape: OcrExtractedField<'CUBE' | 'CYLINDER'>;
  cubeCount: OcrExtractedField<number>;
  locationName: OcrExtractedField<string>;
  ambientTempC: OcrExtractedField<number>;
  weatherCondition: OcrExtractedField<string>;
  collectedAtTime: OcrExtractedField<string>;
  placedOnLevelSurface: OcrExtractedField<boolean>;
  protectedUnderNylon: OcrExtractedField<boolean>;
  withSupervisionLab: OcrExtractedField<boolean>;
  isPreAdditionWitnessSample: OcrExtractedField<boolean>;
  supervisionLabErrorObserved: OcrExtractedField<boolean>;
  supervisionLabErrorNote: OcrExtractedField<string>;
  notes: OcrExtractedField<string>;
}

export interface SiteSamplingLogExtraction {
  docType: 'SITE_SAMPLING_LOG';
  rows: SiteSamplingLogRow[];
}

// ---------------------------------------------------------------------------
// 7. LAB_DAILY_BREAK_LOG
// ---------------------------------------------------------------------------

export interface RawLabDailyBreakRow {
  sampleCode?: RawOcrField<string>;
  specimenShape?: RawOcrField<'CUBE' | 'CYLINDER' | string>;
  ageDays?: RawOcrField<number | string>;
  specimenIndex?: RawOcrField<number | string>;
  weightKg?: RawOcrField<number | string>;
  breakingLoadKn?: RawOcrField<number | string>;
  reportedStrengthMpa?: RawOcrField<number | string>;
  notes?: RawOcrField<string>;
}

export interface RawLabDailyBreakLogPayload {
  testDateJalali?: RawOcrField<string>;
  operatorName?: RawOcrField<string>;
  machineCode?: RawOcrField<string>;
  rows?: RawLabDailyBreakRow[];
}

export interface LabDailyBreakRow {
  sampleCode: OcrExtractedField<string>;
  specimenShape: OcrExtractedField<'CUBE' | 'CYLINDER'>;
  ageDays: OcrExtractedField<number>;
  specimenIndex: OcrExtractedField<number>;
  weightKg: OcrExtractedField<number>;
  breakingLoadKn: OcrExtractedField<number>;
  reportedStrengthMpa: OcrExtractedField<number>;
  notes: OcrExtractedField<string>;
}

export interface LabDailyBreakLogExtraction {
  docType: 'LAB_DAILY_BREAK_LOG';
  testDateJalali: OcrExtractedField<string>;
  operatorName: OcrExtractedField<string>;
  machineCode: OcrExtractedField<string>;
  rows: LabDailyBreakRow[];
}

// ---------------------------------------------------------------------------
// 8. SITE_FINAL_REPORT
// ---------------------------------------------------------------------------

export interface RawSiteFinalReportAdditiveRow {
  code?: RawOcrField<string>;
  name?: RawOcrField<string>;
  amount?: RawOcrField<number | string>;
  unit?: RawOcrField<string>;
}

export interface RawSiteFinalReportPayload {
  deliveredVolumeM3?: RawOcrField<number | string>;
  emptyCylindersCount?: RawOcrField<number | string>;
  curingExplained?: RawOcrField<boolean | string>;
  supervisionErrorsSummary?: RawOcrField<string>;
  personnelFaultsSummary?: RawOcrField<string>;
  reportText?: RawOcrField<string>;
  additivesUsed?: RawSiteFinalReportAdditiveRow[];
}

export interface SiteFinalReportAdditiveRow {
  code: OcrExtractedField<string>;
  name: OcrExtractedField<string>;
  amount: OcrExtractedField<number>;
  unit: OcrExtractedField<string>;
}

export interface SiteFinalReportExtraction {
  docType: 'SITE_FINAL_REPORT';
  deliveredVolumeM3: OcrExtractedField<number>;
  emptyCylindersCount: OcrExtractedField<number>;
  curingExplained: OcrExtractedField<boolean>;
  supervisionErrorsSummary: OcrExtractedField<string>;
  personnelFaultsSummary: OcrExtractedField<string>;
  reportText: OcrExtractedField<string>;
  additivesUsed: SiteFinalReportAdditiveRow[];
}

// ---------------------------------------------------------------------------
// 9. DISPATCH_SCHEDULE (برنامه زمان‌بندی ارسال بتن)
// ---------------------------------------------------------------------------

export interface RawDispatchScheduleRow {
  rowNumber?: number | string;
  customerNameAndCode?: RawOcrField<string>;
  address?: RawOcrField<string>;
  salesperson?: RawOcrField<string>;
  volumeM3?: RawOcrField<number | string>;
  cementContentKgM3?: RawOcrField<number | string>;
  concreteGrade?: RawOcrField<string>;
  dischargeMethod?: RawOcrField<string>;
  pourStage?: RawOcrField<string>;
  scheduledTime?: RawOcrField<string>;
  notes?: RawOcrField<string>;
}

export interface RawDispatchSchedulePayload {
  scheduleDateJalali?: RawOcrField<string>;
  shiftLabel?: RawOcrField<string>;
  totalVolumeM3?: RawOcrField<number | string>;
  rows?: RawDispatchScheduleRow[];
}

export interface DispatchScheduleRow {
  rowNumber: number;
  customerNameAndCode: OcrExtractedField<string>;
  address: OcrExtractedField<string>;
  salesperson: OcrExtractedField<string>;
  volumeM3: OcrExtractedField<number>;
  cementContentKgM3: OcrExtractedField<number>;
  concreteGrade: OcrExtractedField<string>;
  dischargeMethod: OcrExtractedField<string>;
  pourStage: OcrExtractedField<string>;
  scheduledTime: OcrExtractedField<string>;
  notes: OcrExtractedField<string>;
}

export interface DispatchScheduleExtraction {
  docType: 'DISPATCH_SCHEDULE';
  scheduleDateJalali: OcrExtractedField<string>;
  shiftLabel: OcrExtractedField<string>;
  totalVolumeM3: OcrExtractedField<number>;
  rows: DispatchScheduleRow[];
}

// ---------------------------------------------------------------------------
// 10. PROJECT_BREAK_LEDGER (گزارش شکست نمونه‌های مقاومت فشاری پروژه‌ها)
// ---------------------------------------------------------------------------

export interface RawProjectBreakLedgerRow {
  sampleNumber?: RawOcrField<string>;
  isCancelledRow?: RawOcrField<boolean | string>;
  samplingDateJalali?: RawOcrField<string>;
  technicianName?: RawOcrField<string>;
  customerNameOrCode?: RawOcrField<string>;
  projectAddress?: RawOcrField<string>;
  concreteGrade?: RawOcrField<string>;
  cementContentKgM3?: RawOcrField<number | string>;
  pourSection?: RawOcrField<string>;
  day7DateJalali?: RawOcrField<string>;
  day7WeightKg?: RawOcrField<number | string>;
  day7LoadKn?: RawOcrField<number | string>;
  day28DateJalali?: RawOcrField<string>;
  day28Weight1Kg?: RawOcrField<number | string>;
  day28Weight2Kg?: RawOcrField<number | string>;
  day28Load1Kn?: RawOcrField<number | string>;
  day28Load2Kn?: RawOcrField<number | string>;
}

export interface RawProjectBreakLedgerPayload {
  pageNumber?: RawOcrField<string>;
  defaultYearJalali?: RawOcrField<number | string>;
  specimenShape?: RawOcrField<'CUBE' | 'CYLINDER' | string>;
  rows?: RawProjectBreakLedgerRow[];
}

export interface ProjectBreakLedgerRow {
  sampleNumber: OcrExtractedField<string>;
  isCancelledRow: OcrExtractedField<boolean>;
  samplingDateJalali: OcrExtractedField<string>;
  technicianName: OcrExtractedField<string>;
  customerNameOrCode: OcrExtractedField<string>;
  projectAddress: OcrExtractedField<string>;
  concreteGrade: OcrExtractedField<string>;
  cementContentKgM3: OcrExtractedField<number>;
  pourSection: OcrExtractedField<string>;
  day7DateJalali: OcrExtractedField<string>;
  day7WeightKg: OcrExtractedField<number>;
  day7LoadKn: OcrExtractedField<number>;
  day28DateJalali: OcrExtractedField<string>;
  day28Weight1Kg: OcrExtractedField<number>;
  day28Weight2Kg: OcrExtractedField<number>;
  day28Load1Kn: OcrExtractedField<number>;
  day28Load2Kn: OcrExtractedField<number>;
}

export interface ProjectBreakLedgerExtraction {
  docType: 'PROJECT_BREAK_LEDGER';
  pageNumber: OcrExtractedField<string>;
  defaultYearJalali: OcrExtractedField<number>;
  specimenShape: OcrExtractedField<'CUBE' | 'CYLINDER'>;
  rows: ProjectBreakLedgerRow[];
}

// ---------------------------------------------------------------------------
// Union, Review Summary & Scan Job (Phase 4 forward compatibility)
// ---------------------------------------------------------------------------

export type ValidatedOcrExtraction =
  | OrderMixDesignExtraction
  | BatchTicketTrucksExtraction
  | FreshConcreteLogExtraction
  | LabBreakSheetExtraction
  | PrePourDispatchChecklistExtraction
  | SiteSamplingLogExtraction
  | LabDailyBreakLogExtraction
  | SiteFinalReportExtraction
  | DispatchScheduleExtraction
  | ProjectBreakLedgerExtraction;

export type ValidatedExtractionByType<T extends OcrDocumentType> = Extract<
  ValidatedOcrExtraction,
  { docType: T }
>;

export interface OcrReviewSummary {
  errorCount: number;
  warningCount: number;
  lowConfidenceCount: number;
  canApply: boolean;
}

export type OcrScanJobStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'NEEDS_REVIEW'
  | 'APPLIED'
  | 'FAILED';

export interface OcrScanJob {
  id: string;
  docType: OcrDocumentType;
  status: OcrScanJobStatus;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  retryCount: number;
  lastErrorCode?: string | null;
  errorMessage?: string | null;
  orderId?: string | null;
  siteAssignmentId?: string | null;
  validatedExtraction?: ValidatedOcrExtraction | null;
  appliedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
