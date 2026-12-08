import type { SiteAssignment, SiteSample, TruckCheck } from '../types';
import type { ProjectSpecificationSnapshot } from '../types/domain';
import type { ActorIdentity, QcRepository } from './qcRepository';

export interface LegacySourceSnapshot {
  assignments: SiteAssignment[];
  truckChecks: TruckCheck[];
  samples: SiteSample[];
}

export interface LegacyMigrationReport {
  migratedPourSessions: number;
  migratedTruckDeliveries: number;
  migratedSamplingEvents: number;
  skippedAlreadyMigrated: number;
  itemsNeedingManualVerification: number;
}

function buildLegacySpecSnapshot(assignment: SiteAssignment): ProjectSpecificationSnapshot {
  const targetSlump =
    assignment.orderSummary?.slumpMm ?? assignment.order?.slumpMm ?? null;
  return {
    specId: `legacy-spec-${assignment.orderId}`,
    specVersion: 1,
    applicableStandard: 'LEGACY_IMPORT',
    standardEdition: 'UNKNOWN',
    contractualSpecRef: assignment.orderSummary?.orderNumber ?? assignment.order?.orderNumber ?? null,
    targetSlumpMm: targetSlump !== null ? String(targetSlump) : null,
    minSlumpMm: null,
    maxSlumpMm: null,
    unitSystem: 'SI',
    effectiveDate: assignment.assignedDate,
    approvalSource: 'LEGACY_ASSIGNMENT_SNAPSHOT',
  };
}

function mapLegacyAssignmentStatus(
  status: SiteAssignment['status'],
): 'PLANNED' | 'PRE_POUR_READY' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' {
  switch (status) {
    case 'IN_PROGRESS':
      return 'IN_PROGRESS';
    case 'COMPLETED':
      return 'COMPLETED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'ASSIGNED':
    default:
      return 'PLANNED';
  }
}

/**
 * Non-destructive, idempotent migration from legacy SiteAssignment / TruckCheck / SiteSample
 * records into the Phase 1 QcRepository. Never deletes source IndexedDB or localStorage records.
 */
export async function migrateLegacyRecordsNonDestructive(
  repo: QcRepository,
  source: LegacySourceSnapshot,
  actor: ActorIdentity = { userId: 'migration-runner', userName: 'مهاجرت داده‌های پیشین' },
): Promise<LegacyMigrationReport> {
  await repo.init();

  const report: LegacyMigrationReport = {
    migratedPourSessions: 0,
    migratedTruckDeliveries: 0,
    migratedSamplingEvents: 0,
    skippedAlreadyMigrated: 0,
    itemsNeedingManualVerification: 0,
  };

  const now = new Date().toISOString();
  const orderToPourId = new Map<string, string>();
  const assignmentToPourId = new Map<string, string>();
  const pourByLegacyAssignmentId = new Map<string, string>();
  const deliveryByLegacyCheckId = new Map<string, string>();
  const deliveryByIdempotencyKey = new Map<string, string>();
  const sampleByLegacySampleId = new Map<string, string>();
  const deliveriesByPourAndPlate = new Map<string, string[]>();

  // Seed maps from existing repository state so restarts and post-crash retries remain idempotent
  const existingPours = await repo.listPourSessions();
  for (const p of existingPours) {
    if (p.legacyAssignmentId) {
      assignmentToPourId.set(p.legacyAssignmentId, p.id);
      pourByLegacyAssignmentId.set(p.legacyAssignmentId, p.id);
    }
    if (p.orderId && !orderToPourId.has(p.orderId)) {
      orderToPourId.set(p.orderId, p.id);
    }

    const existingDeliveries = await repo.listTruckDeliveriesByPour(p.id);
    for (const d of existingDeliveries) {
      deliveryByIdempotencyKey.set(d.idempotencyKey, d.id);
      if (d.legacyTruckCheckId) {
        deliveryByLegacyCheckId.set(d.legacyTruckCheckId, d.id);
        const plateKey = `${p.id}|${d.plateNumber.trim()}`;
        const list = deliveriesByPourAndPlate.get(plateKey) ?? [];
        if (!list.includes(d.id)) {
          list.push(d.id);
          deliveriesByPourAndPlate.set(plateKey, list);
        }
      }
    }

    const existingSamples = await repo.listSamplingEventsByPour(p.id);
    for (const ev of existingSamples) {
      if (ev.legacySampleId) {
        sampleByLegacySampleId.set(ev.legacySampleId, ev.id);
      }
    }
  }

  // 1. Migrate SiteAssignment -> PourSession
  for (const as of source.assignments) {
    const sourceKey = `assignment:${as.id}`;
    const existing = await repo.getLegacyMigrationEntry(sourceKey);
    if (existing) {
      orderToPourId.set(as.orderId, existing.targetId);
      assignmentToPourId.set(as.id, existing.targetId);
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    // Recovery if interrupted after createPourSession but before recordLegacyMigrationEntry
    const recoveredPourId = pourByLegacyAssignmentId.get(as.id);
    if (recoveredPourId) {
      await repo.recordLegacyMigrationEntry({
        sourceKey,
        entityType: 'POUR_SESSION',
        targetId: recoveredPourId,
        needsManualVerification: false,
        note: 'تکمیل لاگ مهاجرت پس از توقف میانی',
        migratedAt: now,
      });
      orderToPourId.set(as.orderId, recoveredPourId);
      assignmentToPourId.set(as.id, recoveredPourId);
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    const address =
      as.orderSummary?.destinationAddress ||
      as.order?.destinationAddress ||
      as.order?.deliveryAddress ||
      'محل نامشخص (انتقال از نسخه قبلی)';

    const pour = await repo.createPourSession({
      idempotencyKey: `legacy-${sourceKey}`,
      projectId: `legacy-proj-${as.orderId}`,
      legacyAssignmentId: as.id,
      orderId: as.orderId,
      orderNumber: as.orderSummary?.orderNumber ?? as.order?.orderNumber ?? null,
      pourDate: as.assignedDate,
      scheduledTime: as.scheduledTime ?? null,
      placementLocation: address,
      structuralElement: 'OTHER',
      concreteGrade: as.orderSummary?.concreteGrade ?? as.order?.concreteGrade ?? 'UNKNOWN',
      concreteType: 'ORDINARY',
      targetSlumpMm:
        as.orderSummary?.slumpMm != null
          ? String(as.orderSummary.slumpMm)
          : as.order?.slumpMm != null
            ? String(as.order.slumpMm)
            : null,
      requiredVolumeM3:
        as.orderSummary?.volumeM3 != null ? String(as.orderSummary.volumeM3) : null,
      pumpType: (as.orderSummary?.pumpType as 'GROUND' | 'AERIAL' | 'OTHER') ?? 'GROUND',
      technicianUserId: as.assignedUserId || actor.userId,
      specSnapshot: buildLegacySpecSnapshot(as),
      workflowStatus: mapLegacyAssignmentStatus(as.status),
      checklistPrePour: ((as.checklistPrePour as unknown) || {}) as Record<
        string,
        boolean | number | string | undefined
      >,
      equipmentChecklist: [],
      notes: as.notes ?? null,
      actor,
      syncState: 'LOCAL_DRAFT',
    });

    await repo.recordLegacyMigrationEntry({
      sourceKey,
      entityType: 'POUR_SESSION',
      targetId: pour.id,
      needsManualVerification: false,
      migratedAt: now,
    });

    orderToPourId.set(as.orderId, pour.id);
    assignmentToPourId.set(as.id, pour.id);
    pourByLegacyAssignmentId.set(as.id, pour.id);
    report.migratedPourSessions += 1;
  }

  // 2. Migrate TruckCheck -> TruckDelivery (never fabricating missing ticket numbers)
  for (const tc of source.truckChecks) {
    const legacyId = tc.id || tc.clientId || `${tc.orderId}:${tc.plateNumber}:${tc.checkedAt || ''}`;
    const sourceKey = `truckCheck:${legacyId}`;
    const existing = await repo.getLegacyMigrationEntry(sourceKey);

    const pourSessionId =
      (tc.siteAssignmentId ? assignmentToPourId.get(tc.siteAssignmentId) : undefined) ||
      orderToPourId.get(tc.orderId);

    if (!pourSessionId) {
      continue;
    }

    const plateKey = `${pourSessionId}|${tc.plateNumber.trim()}`;
    const registerPlateCandidate = (deliveryId: string) => {
      const list = deliveriesByPourAndPlate.get(plateKey) ?? [];
      if (!list.includes(deliveryId)) {
        list.push(deliveryId);
        deliveriesByPourAndPlate.set(plateKey, list);
      }
    };

    if (existing) {
      registerPlateCandidate(existing.targetId);
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    const hasTicket = Boolean(tc.ticketId && tc.ticketId.trim());
    const recoveredDeliveryId = deliveryByLegacyCheckId.get(legacyId);
    if (recoveredDeliveryId) {
      await repo.recordLegacyMigrationEntry({
        sourceKey,
        entityType: 'TRUCK_DELIVERY',
        targetId: recoveredDeliveryId,
        needsManualVerification: !hasTicket,
        note: hasTicket ? 'تکمیل لاگ مهاجرت پس از توقف میانی' : 'سرویس تراک قدیمی فاقد شماره بارنامه است',
        migratedAt: now,
      });
      registerPlateCandidate(recoveredDeliveryId);
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    const delivery = await repo.createTruckDelivery({
      idempotencyKey: `legacy-${sourceKey}`,
      pourSessionId,
      orderId: tc.orderId,
      legacyTruckCheckId: legacyId,
      plateNumber: tc.plateNumber,
      ticketNumber: hasTicket ? tc.ticketId!.trim() : null,
      ticketMissingReason: hasTicket ? null : 'LEGACY_MIGRATION_NO_TICKET',
      siteArrivalAt: tc.checkedAt ?? null,
      complianceStatus: tc.isRejected ? 'REJECTED' : 'PENDING_INSPECTION',
      rejectionReason: tc.rejectionReason ?? null,
      notes: tc.notes ?? null,
      actor,
      syncState: tc.isOfflineUnsent ? 'PENDING_SYNC' : 'LOCAL_DRAFT',
    });

    await repo.recordLegacyMigrationEntry({
      sourceKey,
      entityType: 'TRUCK_DELIVERY',
      targetId: delivery.id,
      needsManualVerification: !hasTicket,
      note: hasTicket ? null : 'سرویس تراک قدیمی فاقد شماره بارنامه است',
      migratedAt: now,
    });

    if (!hasTicket) {
      report.itemsNeedingManualVerification += 1;
    }

    deliveryByLegacyCheckId.set(legacyId, delivery.id);
    registerPlateCandidate(delivery.id);
    report.migratedTruckDeliveries += 1;
  }

  // 3. Migrate SiteSample -> SamplingEvent (never guessing ambiguous matches)
  for (const s of source.samples) {
    const legacyId = s.id || s.clientId || `${s.orderId}:${s.sampleCode}`;
    const sourceKey = `sample:${legacyId}`;
    const existing = await repo.getLegacyMigrationEntry(sourceKey);
    if (existing) {
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    const recoveredSampleId = sampleByLegacySampleId.get(legacyId);
    if (recoveredSampleId) {
      const recovered = await repo.getSamplingEventById(recoveredSampleId);
      await repo.recordLegacyMigrationEntry({
        sourceKey,
        entityType: 'SAMPLING_EVENT',
        targetId: recoveredSampleId,
        needsManualVerification: recovered?.needsManualVerification ?? true,
        note: recovered?.verificationNote ?? 'تکمیل لاگ مهاجرت پس از توقف میانی',
        migratedAt: now,
      });
      report.skippedAlreadyMigrated += 1;
      continue;
    }

    const pourSessionId =
      (s.siteAssignmentId ? assignmentToPourId.get(s.siteAssignmentId) : undefined) ||
      orderToPourId.get(s.orderId);

    if (!pourSessionId) {
      continue;
    }

    const plateKey = `${pourSessionId}|${s.plateNumber.trim()}`;
    const candidates = deliveriesByPourAndPlate.get(plateKey) ?? [];

    let truckDeliveryId: string;
    let ticketNumberSnapshot: string | null | undefined;
    let needsManualVerification = false;
    let verificationNote: string | null = null;

    if (candidates.length === 1) {
      truckDeliveryId = candidates[0];
    } else {
      const isAmbiguousMultiMatch = candidates.length > 1;
      const placeholderKey = `legacy-placeholder:${sourceKey}`;
      const existingPlaceholderId = deliveryByIdempotencyKey.get(placeholderKey);

      if (existingPlaceholderId) {
        truckDeliveryId = existingPlaceholderId;
      } else {
        const placeholderDelivery = await repo.createTruckDelivery({
          idempotencyKey: placeholderKey,
          pourSessionId,
          orderId: s.orderId,
          legacyTruckCheckId: null,
          plateNumber: s.plateNumber,
          ticketNumber: null,
          ticketMissingReason: isAmbiguousMultiMatch
            ? 'LEGACY_MIGRATION_AMBIGUOUS_PLATE_MATCH'
            : 'LEGACY_MIGRATION_SAMPLE_WITHOUT_TRUCK_CHECK',
          complianceStatus: 'PENDING_INSPECTION',
          notes: isAmbiguousMultiMatch
            ? `سرویس نامشخص (چند تردد با پلاک ${s.plateNumber}: ${candidates.join(', ')})`
            : 'ایجادشده خودکار هنگام مهاجرت نمونه قدیمی فاقد رکورد کنترل تراک',
          actor,
          syncState: 'LOCAL_DRAFT',
        });
        truckDeliveryId = placeholderDelivery.id;
        deliveryByIdempotencyKey.set(placeholderKey, placeholderDelivery.id);
        report.migratedTruckDeliveries += 1;
      }

      ticketNumberSnapshot = null;
      needsManualVerification = true;
      verificationNote = isAmbiguousMultiMatch
        ? `چند سرویس با پلاک ${s.plateNumber} در این بتن‌ریزی ثبت شده (${candidates.length} تردد)؛ بدون حدس به سرویس نامشخص ارجاع شد و نیاز به تطبیق دستی دارد`
        : 'رکورد کنترل تراک قبلی برای این نمونه یافت نشد؛ نیاز به بازبینی';
    }

    const pour = await repo.getPourSessionById(pourSessionId);
    const samplingEvent = await repo.createSamplingEvent({
      idempotencyKey: `legacy-${sourceKey}`,
      projectId: pour?.projectId || `legacy-proj-${s.orderId}`,
      pourSessionId,
      truckDeliveryId,
      orderId: s.orderId,
      legacySampleId: legacyId,
      sampleGroupCode: s.sampleCode,
      ticketNumberSnapshot,
      sampledAt: s.sampledAt ?? now,
      samplingLocation: s.locationName ?? null,
      technicianUserId: s.sampledByUserId || actor.userId,
      weatherCondition: s.weatherCondition ?? null,
      ambientTempC: s.ambientTempC != null ? String(s.ambientTempC) : null,
      curingType: 'STANDARD',
      placedOnLevelSurface: s.details?.placedOnLevelSurface ?? true,
      protectedUnderNylon: s.details?.protectedUnderNylon ?? true,
      withSupervisionLab: s.details?.withSupervisionLab ?? true,
      isPreAdditionWitnessSample: s.details?.isPreAdditionWitnessSample ?? false,
      supervisionLabErrorObserved: s.details?.supervisionLabErrorObserved ?? false,
      supervisionLabErrorNotifiedRep: s.details?.supervisionLabErrorNotifiedRep ?? false,
      supervisionLabErrorNote: s.details?.supervisionLabErrorNote ?? null,
      needsManualVerification,
      verificationNote,
      notes: s.notes ?? null,
      actor,
      syncState: s.isOfflineUnsent ? 'PENDING_SYNC' : 'LOCAL_DRAFT',
    });

    await repo.recordLegacyMigrationEntry({
      sourceKey,
      entityType: 'SAMPLING_EVENT',
      targetId: samplingEvent.id,
      needsManualVerification,
      note: verificationNote,
      migratedAt: now,
    });

    sampleByLegacySampleId.set(legacyId, samplingEvent.id);
    if (needsManualVerification) {
      report.itemsNeedingManualVerification += 1;
    }
    report.migratedSamplingEvents += 1;
  }

  return report;
}
