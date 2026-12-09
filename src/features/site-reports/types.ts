export interface DigitalSignatureRecord {
  signerName: string;
  dataUrl: string;
  signedAt: string;
  stageLabel?: string | null;
}

export interface MixDesignPaperSpec {
  code?: string | null;
  cementKgM3?: number | null;
  waterCementRatio?: string | null;
  sandKgM3?: number | null;
  gravelKgM3?: number | null;
  additiveName?: string | null;
  additiveDose?: string | null;
  paperNote?: string | null;
}

export interface PrePourChecklist {
  // آماده‌سازی پیش از حرکت در کارخانه (بند ۱)
  factoryPrepConfirmed?: boolean;
  preparedMoldCount?: number;
  plasticizerTypeAmount?: string;
  equipmentChecked?: Record<string, boolean>;
  plannedSampleGroups?: number;
  plannedMoldCount?: number;
  departedAt?: string | null;
  signature?: DigitalSignatureRecord | null;
  // شرایط پروژه و توافق با نماینده (بند ۲)
  sectionType?: string;
  pumpLineLengthMeters?: number;
  projectRepName?: string;
  requestedSlumpMm?: number;
  // چک‌لیست کارگاه و ابلاغ‌های شروع کار (بند ۴ و ۵)
  accessClear: boolean;
  vibratorReady: boolean;
  safetyConfirmed: boolean;
  foremanSigned: boolean;
  initialGroutDiscarded?: boolean;
  vibrationBriefed?: boolean;
  formsOiled?: boolean;
  slumpConeClean?: boolean;
}

export interface DispatchedTruckSummary {
  id: string;
  plateNumber: string;
  driverName?: string | null;
  partIndex?: number | null;
  totalPartsCount?: number | null;
  plannedVolumeM3?: number | null;
  status?: string | null;
  dispatchNumber?: string | null;
  ticketNumber?: string | null;
}

export interface SiteOrderSummary {
  id: string;
  orderNumber: string;
  title?: string | null;
  salesWorkflowStatus?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  contactName?: string | null;
  destinationTitle?: string | null;
  destinationAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  concreteGrade?: string | null;
  concreteType?: string | null;
  applicationType?: string | null;
  slumpMm?: number | null;
  volumeM3?: number | null;
  deliveredVolumeM3?: number | null;
  pumpType?: string | null;
  siteAccessNotes?: string | null;
  requestedDeliveryAt?: string | null;
  scheduledStartAt?: string | null;
  customerCoordinatedTimeSlot?: string | null;
  productionStartTime?: string | null;
  pourStartTime?: string | null;
  targetStrengthMpa?: number | null;
  maxAggregateSizeMm?: number | null;
  mixDesignCode?: string | null;
  mixDesignPaper?: MixDesignPaperSpec | null;
}

export interface SiteAssignment {
  id: string;
  orderId: string;
  orderScheduleId?: string | null;
  assignedUserId: string;
  assignedUserName?: string | null;
  assignedDate: string;
  scheduledTime?: string | null;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  checklistPrePour: PrePourChecklist;
  notes?: string | null;
  assignedByUserId?: string | null;
  createdAt: string;
  orderSummary?: SiteOrderSummary | null;
  dispatchedTrucks?: DispatchedTruckSummary[];
  stats?: {
    truckChecksCount: number;
    samplesCount: number;
    reportsCount: number;
  };
  order?: {
    id: string;
    orderNumber?: string;
    title?: string | null;
    destinationTitle?: string | null;
    destinationAddress?: string | null;
    deliveryAddress?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    concreteGrade?: string | null;
    slumpMm?: number | null;
    customer?: {
      id: string;
      name?: string;
      displayName?: string | null;
      title?: string | null;
      phone?: string;
      mobile?: string;
    } | null;
  };
  assignedUser?: {
    id: string;
    firstName?: string;
    lastName?: string;
    phone?: string | null;
  };
}

export interface SiteExpertPersonnel {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  todayAssignmentsCount: number;
  openAssignmentsCount: number;
}

export interface EligibleSiteOrder {
  id: string;
  orderNumber: string;
  title?: string | null;
  salesWorkflowStatus: string;
  customerName?: string | null;
  customerPhone?: string | null;
  destinationTitle?: string | null;
  destinationAddress?: string | null;
  concreteGrade?: string | null;
  concreteType?: string | null;
  slumpMm?: number | null;
  volumeM3?: number | null;
  deliveredVolumeM3?: number;
  pumpType?: string | null;
  requestedDeliveryAt?: string | null;
  scheduledStartAt?: string | null;
  deliveryDate?: string | null;
  suggestedDate: string;
  suggestedTime?: string | null;
  customerCoordinatedTimeSlot?: string | null;
  activeAssignment?: {
    id: string;
    assignedUserId: string;
    assignedUserName: string;
    assignedDate: string;
    scheduledTime?: string | null;
    status: string;
    notes?: string | null;
  } | null;
  assignmentsCount: number;
  truckChecksCount: number;
  samplesCount: number;
  reportsCount: number;
}

export interface TruckCheck {
  id?: string;
  clientId?: string | null;
  siteAssignmentId?: string | null;
  orderId: string;
  ticketId?: string | null;
  plateNumber: string;
  slumpMm: number;
  temperatureC: number;
  additiveCode?: string | null;
  additiveAmountLiters?: number | null;
  waterAddedLiters: number;
  isRejected: boolean;
  rejectionReason?: string | null;
  photos: string[];
  notes?: string | null;
  checkedByUserId?: string;
  checkedByName?: string | null;
  checkedAt?: string;
  isOfflineUnsent?: boolean;
  ambientTempC?: number | null;
  concreteType?: string | null;
  confirmedSampleGroups?: number | null;
  confirmedMoldCount?: number | null;
  signature?: DigitalSignatureRecord | null;
  orderSummary?: {
    id: string;
    orderNumber?: string;
    title?: string | null;
    customerName?: string | null;
    destinationAddress?: string | null;
  };
  details?: {
    initialSlumpMm?: number;
    finalSlumpMm?: number;
    additiveLocation?: 'TRUCK_DRUM' | 'PUMP_HOPPER';
    waterLocation?: 'TRUCK_DRUM' | 'PUMP_HOPPER';
    waterAddedBy?: 'TRUCK_DRIVER' | 'PUMP_OPERATOR' | 'CLIENT_ORDER';
    clientSuppliedAdditive?: boolean;
    witnessSampleTakenBeforeAddition?: boolean;
    operatorFaultNote?: string | null;
  };
}

export interface SampleBreakTest {
  id: string;
  ageDays: number;
  breakingLoadKn?: number | null;
  compressiveStrengthMpa: number;
  specimenWeightKg?: number | null;
  passed?: boolean;
  testedAt: string;
  notes?: string | null;
  operatorName?: string | null;
  machineCode?: string | null;
  specimens?: Array<{
    index: number;
    weightKg?: number | null;
    loadKn?: number | null;
    strengthMpa: number;
  }>;
  signature?: DigitalSignatureRecord | null;
}

export interface SiteSample {
  id?: string;
  clientId?: string | null;
  siteAssignmentId?: string | null;
  orderId: string;
  plateNumber: string;
  sampleCode: string;
  locationName?: string | null;
  weatherCondition?: string | null;
  ambientTempC?: number | null;
  cubeCount: number;
  specimenShape?: 'CUBE' | 'CYLINDER';
  dimensionsMm?: string;
  plannedAgeDays?: number[];
  custodyStatus?: 'AT_SITE' | 'RECEIVED_AT_LAB' | 'TESTED';
  collectedAt?: string | null;
  photos: string[];
  notes?: string | null;
  signature?: DigitalSignatureRecord | null;
  sampledByUserId?: string;
  sampledByName?: string | null;
  sampledAt?: string;
  isOfflineUnsent?: boolean;
  breakTests?: SampleBreakTest[];
  orderSummary?: {
    id: string;
    orderNumber?: string;
    title?: string | null;
    customerName?: string | null;
    destinationAddress?: string | null;
  };
  details?: {
    placedOnLevelSurface?: boolean;
    protectedUnderNylon?: boolean;
    withSupervisionLab?: boolean;
    isPreAdditionWitnessSample?: boolean;
    supervisionLabErrorObserved?: boolean;
    supervisionLabErrorNotifiedRep?: boolean;
    supervisionLabErrorNote?: string | null;
    samplingEventId?: string;
    labSampleCode?: string;
  };
}

export interface SiteReport {
  id?: string;
  clientId?: string | null;
  siteAssignmentId?: string | null;
  orderId: string;
  deliveredVolumeM3: number;
  additivesUsed: Array<{ code: string; name?: string; amount: number; unit: string }>;
  emptyCylindersCount: number;
  reportText: string;
  mediaUrls: Array<{ url: string; type: 'photo' | 'video'; timestamp: string }>;
  reportedByUserId?: string;
  reportedByName?: string | null;
  reportedAt?: string;
  isOfflineUnsent?: boolean;
  signature?: DigitalSignatureRecord | null;
  order?: {
    id: string;
    orderNumber?: string;
    title?: string | null;
    customer?: { name?: string; displayName?: string | null; title?: string | null };
  };
  orderSummary?: {
    id: string;
    orderNumber?: string;
    title?: string | null;
    customerName?: string | null;
    destinationAddress?: string | null;
  };
  details?: {
    curingExplained?: boolean;
    supervisionErrorsSummary?: string | null;
    personnelFaultsSummary?: string | null;
    supervisionLabErrorSummary?: string | null;
    operatorFaultSummary?: string | null;
  };
}

export interface SiteOrderQcSummary {
  orderId: string;
  orderNumber: string;
  customerName?: string | null;
  destinationAddress?: string | null;
  assignments: SiteAssignment[];
  truckChecks: TruckCheck[];
  samples: SiteSample[];
  reports: SiteReport[];
  dispatchedTrucks: DispatchedTruckSummary[];
}

export interface OfflineOutboxItem {
  id: string;
  clientId: string;
  type: 'truck-check' | 'sample' | 'report' | 'checklist';
  endpoint: string;
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
}
