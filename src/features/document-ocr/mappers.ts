import { getYear as getJalaliYear, newDate as newJalaliDate } from 'date-fns-jalali';
import type {
  DispatchedTruckSummary,
  PrePourChecklist,
  SampleBreakTest,
  SiteOrderSummary,
  SiteReport,
  SiteSample,
  TruckCheck,
} from '@/features/site-reports/types';
import {
  computeStrengthMpaFromLoad,
  DEFAULT_DISPATCH_TOOLS,
  parseTargetStrengthMpa,
} from '@/features/site-reports/utils/qcCalculations';
import type { CreateLocalOrderInput } from '@/shared/db/demoDb';
import { toEnglishNumber } from '@/lib/utils/persian-utils';
import type {
  BatchTicketTrucksExtraction,
  DispatchScheduleExtraction,
  FreshConcreteLogExtraction,
  LabBreakSheetExtraction,
  LabDailyBreakLogExtraction,
  OcrReviewSummary,
  OrderMixDesignExtraction,
  PrePourDispatchChecklistExtraction,
  ProjectBreakLedgerExtraction,
  SiteFinalReportExtraction,
  SiteSamplingLogExtraction,
  ValidatedOcrExtraction,
} from './types';
import { countPendingReviewIssues } from './validator';

export class OcrVerificationRequiredError extends Error {
  readonly issues: OcrReviewSummary;

  constructor(issues: OcrReviewSummary) {
    super(
      `پیش از ثبت نهایی باید موارد بررسی‌نشده تأیید شوند (خطا: ${issues.errorCount}، هشدار: ${issues.warningCount}، اطمینان پایین: ${issues.lowConfidenceCount}).`,
    );
    this.name = 'OcrVerificationRequiredError';
    this.issues = issues;
  }
}

function assertCanApply(validated: ValidatedOcrExtraction): void {
  const issues = countPendingReviewIssues(validated);
  if (!issues.canApply) {
    throw new OcrVerificationRequiredError(issues);
  }
}

export type OrderMixDesignDraft = Partial<SiteOrderSummary> & {
  projectName?: string | null;
  scheduledDateJalali?: string | null;
};

export function mapOrderMixDesignToOrderDraft(
  validated: OrderMixDesignExtraction,
): OrderMixDesignDraft {
  assertCanApply(validated);

  const wcNormalized =
    validated.waterCementRatio.numeric?.normalizedValue ??
    (validated.waterCementRatio.value !== null
      ? String(validated.waterCementRatio.value)
      : null);

  return {
    customerName: validated.customerName.value,
    destinationTitle: validated.projectName.value,
    projectName: validated.projectName.value,
    concreteGrade: validated.concreteGrade.value,
    targetStrengthMpa: validated.targetStrengthMpa.value,
    volumeM3: validated.requiredVolumeM3.value,
    slumpMm: validated.targetSlumpMm.value,
    maxAggregateSizeMm: validated.maxAggregateSizeMm.value,
    mixDesignCode: validated.mixCode.value,
    scheduledDateJalali: validated.scheduledDateJalali.value,
    mixDesignPaper: {
      code: validated.mixCode.value,
      cementKgM3: validated.cementContentKgM3.value,
      waterCementRatio: wcNormalized,
    },
  };
}

export type DispatchedTruckDraft = Omit<DispatchedTruckSummary, 'id'> & {
  concreteGrade?: string | null;
  departureTime?: string | null;
  batchPlantName?: string | null;
};

export function mapBatchTicketToDispatchedTrucks(
  validated: BatchTicketTrucksExtraction,
): DispatchedTruckDraft[] {
  assertCanApply(validated);

  const totalPartsCount = validated.rows.length;
  return validated.rows.map((row, idx) => ({
    plateNumber: row.plateNumber.value ?? '',
    driverName: row.driverName.value,
    plannedVolumeM3: row.deliveredVolumeM3.value,
    ticketNumber: row.ticketNumber.value,
    concreteGrade: row.concreteGrade.value,
    departureTime: row.departureTime.value,
    batchPlantName: row.batchPlantName.value,
    partIndex: idx + 1,
    totalPartsCount,
  }));
}

export function mapFreshConcreteToTruckChecks(
  validated: FreshConcreteLogExtraction,
  context: { orderId: string; siteAssignmentId?: string },
): Array<Omit<TruckCheck, 'id'>> {
  assertCanApply(validated);

  return validated.rows.map((row) => ({
    orderId: context.orderId,
    siteAssignmentId: context.siteAssignmentId ?? null,
    plateNumber: row.plateNumber.value ?? '',
    slumpMm: row.finalSlumpMm.value ?? row.initialSlumpMm.value ?? 0,
    temperatureC: row.concreteTempC.value ?? 0,
    ambientTempC: row.ambientTempC.value,
    waterAddedLiters: row.waterAddedLiters.value ?? 0,
    additiveCode: row.additiveCode.value,
    additiveAmountLiters: row.additiveAmountLiters.value,
    isRejected: Boolean(row.isRejected.value),
    rejectionReason: row.rejectionReason.value,
    photos: [],
    details: {
      initialSlumpMm: row.initialSlumpMm.value ?? undefined,
      finalSlumpMm: row.finalSlumpMm.value ?? undefined,
    },
  }));
}

export type LabBreakTestDraft = Omit<SampleBreakTest, 'id' | 'testedAt'> & {
  sampleCode: string | null;
  specimenShape: 'CUBE' | 'CYLINDER';
  testDateJalali: string | null;
};

export function mapLabBreakSheetToBreakTestDraft(
  validated: LabBreakSheetExtraction,
): LabBreakTestDraft {
  assertCanApply(validated);

  const specimens = validated.specimens.map((sp) => ({
    index: sp.index,
    weightKg: sp.weightKg.value,
    loadKn: sp.breakingLoadKn.value,
    strengthMpa: sp.reportedStrengthMpa.value ?? 0,
  }));

  const validStrengths = validated.specimens
    .map((sp) => sp.reportedStrengthMpa.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const validLoads = validated.specimens
    .map((sp) => sp.breakingLoadKn.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const validWeights = validated.specimens
    .map((sp) => sp.weightKg.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const mean = (vals: number[]): number | null =>
    vals.length > 0
      ? Number((vals.reduce((sum, v) => sum + v, 0) / vals.length).toFixed(2))
      : null;

  return {
    sampleCode: validated.sampleCode.value,
    specimenShape: validated.specimenShape.value ?? 'CUBE',
    ageDays: validated.ageDays.value ?? 28,
    testDateJalali: validated.testDateJalali.value,
    machineCode: validated.machineCode.value,
    operatorName: validated.operatorName.value,
    compressiveStrengthMpa: mean(validStrengths) ?? 0,
    breakingLoadKn: mean(validLoads),
    specimenWeightKg: mean(validWeights),
    specimens,
  };
}

export function mapPrePourDispatchChecklistToDraft(
  validated: PrePourDispatchChecklistExtraction,
): Partial<PrePourChecklist> {
  assertCanApply(validated);

  const labels = validated.checkedToolLabels.value ?? [];
  const equipmentChecked: Record<string, boolean> = {};
  if (labels.length > 0) {
    DEFAULT_DISPATCH_TOOLS.forEach((tool) => {
      const matched = labels.some((lbl) => {
        const clean = lbl.trim();
        return clean === tool.key || tool.label.includes(clean) || clean.includes(tool.label.split(' ')[0]);
      });
      if (matched) {
        equipmentChecked[tool.key] = true;
      }
    });
  }

  return {
    plannedMoldCount: validated.plannedMoldCount.value ?? undefined,
    preparedMoldCount: validated.plannedMoldCount.value ?? undefined,
    equipmentChecked: Object.keys(equipmentChecked).length > 0 ? equipmentChecked : undefined,
    plasticizerTypeAmount: validated.plasticizerTypeAmount.value ?? undefined,
    sectionType: validated.sectionType.value ?? undefined,
    pumpLineLengthMeters: validated.pumpLineLengthMeters.value ?? undefined,
    projectRepName: validated.projectRepName.value ?? undefined,
    requestedSlumpMm: validated.requestedSlumpMm.value ?? undefined,
    factoryPrepConfirmed: validated.factoryPrepConfirmed.value ?? undefined,
    accessClear: validated.accessClear.value ?? false,
    vibratorReady: validated.vibratorReady.value ?? false,
    safetyConfirmed: validated.safetyConfirmed.value ?? false,
    initialGroutDiscarded: validated.initialGroutDiscarded.value ?? undefined,
    vibrationBriefed: validated.vibrationBriefed.value ?? undefined,
    foremanSigned: validated.foremanSigned.value ?? false,
  };
}

export function mapSiteSamplingLogToSampleDrafts(
  validated: SiteSamplingLogExtraction,
  context: { orderId: string; siteAssignmentId?: string },
): Array<Omit<SiteSample, 'id'>> {
  assertCanApply(validated);

  return validated.rows.map((row) => {
    const shape: 'CUBE' | 'CYLINDER' = row.specimenShape.value ?? 'CUBE';
    return {
      orderId: context.orderId,
      siteAssignmentId: context.siteAssignmentId ?? null,
      sampleCode: row.sampleCode.value ?? '',
      plateNumber: row.plateNumber.value ?? '',
      specimenShape: shape,
      dimensionsMm: shape === 'CYLINDER' ? '150x300' : '150x150x150',
      cubeCount: row.cubeCount.value ?? 9,
      plannedAgeDays: [3, 7, 28],
      custodyStatus: 'AT_SITE',
      locationName: row.locationName.value,
      ambientTempC: row.ambientTempC.value,
      weatherCondition: row.weatherCondition.value,
      photos: [],
      notes: row.notes.value,
      details: {
        placedOnLevelSurface: row.placedOnLevelSurface.value ?? true,
        protectedUnderNylon: row.protectedUnderNylon.value ?? true,
        withSupervisionLab: row.withSupervisionLab.value ?? true,
        isPreAdditionWitnessSample: row.isPreAdditionWitnessSample.value ?? false,
        supervisionLabErrorObserved: row.supervisionLabErrorObserved.value ?? false,
        supervisionLabErrorNote: row.supervisionLabErrorNote.value,
      },
    };
  });
}

export interface LabDailyBreakGroupDraft {
  sampleCode: string;
  ageDays: number;
  specimenShape: 'CUBE' | 'CYLINDER';
  operatorName: string | null;
  machineCode: string | null;
  testDateJalali: string | null;
  specimens: Array<{
    index: number;
    weightKg?: number | null;
    loadKn?: number | null;
    strengthMpa: number;
  }>;
  meanStrengthMpa: number;
  meanLoadKn: number | null;
  meanWeightKg: number | null;
}

export function mapLabDailyBreakLogToGroupedDrafts(
  validated: LabDailyBreakLogExtraction,
): LabDailyBreakGroupDraft[] {
  assertCanApply(validated);

  const groups = new Map<
    string,
    {
      sampleCode: string;
      ageDays: number;
      specimenShape: 'CUBE' | 'CYLINDER';
      rows: typeof validated.rows;
    }
  >();

  for (const row of validated.rows) {
    const rawCode = (row.sampleCode.value ?? '').trim();
    const normCode = toEnglishNumber(rawCode).toUpperCase();
    const ageDays = row.ageDays.value ?? 28;
    const key = `${normCode}::${ageDays}`;
    const existing = groups.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      groups.set(key, {
        sampleCode: rawCode,
        ageDays,
        specimenShape: row.specimenShape.value ?? 'CUBE',
        rows: [row],
      });
    }
  }

  const mean = (vals: number[]): number | null =>
    vals.length > 0
      ? Number((vals.reduce((sum, v) => sum + v, 0) / vals.length).toFixed(2))
      : null;

  return Array.from(groups.values()).map((grp) => {
    const specimens = grp.rows.map((r, idx) => ({
      index: r.specimenIndex.value ?? idx + 1,
      weightKg: r.weightKg.value,
      loadKn: r.breakingLoadKn.value,
      strengthMpa: r.reportedStrengthMpa.value ?? 0,
    }));

    const strengths = grp.rows
      .map((r) => r.reportedStrengthMpa.value)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const loads = grp.rows
      .map((r) => r.breakingLoadKn.value)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const weights = grp.rows
      .map((r) => r.weightKg.value)
      .filter((v): v is number => v !== null && Number.isFinite(v));

    return {
      sampleCode: grp.sampleCode,
      ageDays: grp.ageDays,
      specimenShape: grp.specimenShape,
      operatorName: validated.operatorName.value,
      machineCode: validated.machineCode.value,
      testDateJalali: validated.testDateJalali.value,
      specimens,
      meanStrengthMpa: mean(strengths) ?? 0,
      meanLoadKn: mean(loads),
      meanWeightKg: mean(weights),
    };
  });
}

export function mapSiteFinalReportToDraft(
  validated: SiteFinalReportExtraction,
  context: { orderId: string; siteAssignmentId?: string },
): Omit<SiteReport, 'id'> {
  assertCanApply(validated);

  return {
    orderId: context.orderId,
    siteAssignmentId: context.siteAssignmentId ?? null,
    deliveredVolumeM3: validated.deliveredVolumeM3.value ?? 0,
    emptyCylindersCount: validated.emptyCylindersCount.value ?? 0,
    additivesUsed: validated.additivesUsed
      .filter((a) => Boolean(a.code.value || a.name.value))
      .map((a) => ({
        code: a.code.value ?? a.name.value ?? '',
        name: a.name.value ?? undefined,
        amount: a.amount.value ?? 0,
        unit: a.unit.value ?? 'liter',
      })),
    reportText: validated.reportText.value ?? '',
    mediaUrls: [],
    details: {
      curingExplained: validated.curingExplained.value ?? false,
      supervisionErrorsSummary: validated.supervisionErrorsSummary.value,
      personnelFaultsSummary: validated.personnelFaultsSummary.value,
    },
  };
}

const PERSIAN_MONTH_MAP: Record<string, number> = {
  فروردین: 1,
  اردیبهشت: 2,
  خرداد: 3,
  تیر: 4,
  مرداد: 5,
  امرداد: 5,
  شهریور: 6,
  مهر: 7,
  آبان: 8,
  آذر: 9,
  دی: 10,
  بهمن: 11,
  اسفند: 12,
};

export function parseJalaliDateToIsoDate(
  rawJalali?: string | null,
  fallbackYear?: number | null,
): string | null {
  if (!rawJalali) return null;
  const normalized = toEnglishNumber(rawJalali).trim();
  if (!normalized) return null;

  let jy: number | null = null;
  let jm: number | null = null;
  let jd: number | null = null;

  const fullNumeric = normalized.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (fullNumeric) {
    jy = Number(fullNumeric[1]);
    jm = Number(fullNumeric[2]);
    jd = Number(fullNumeric[3]);
  } else {
    const shortNumeric = normalized.match(/^(\d{1,2})[/\-.](\d{1,2})$/);
    if (shortNumeric) {
      jy =
        typeof fallbackYear === 'number' && Number.isFinite(fallbackYear) && fallbackYear > 1300
          ? Math.trunc(fallbackYear)
          : getJalaliYear(new Date());
      jm = Number(shortNumeric[1]);
      jd = Number(shortNumeric[2]);
    } else {
      const cleanedWords = normalized.replace(/ماه/g, ' ').replace(/\s+/g, ' ').trim();
      const monthEntry = Object.entries(PERSIAN_MONTH_MAP).find(([name]) =>
        cleanedWords.includes(name),
      );
      if (monthEntry) {
        const nums = cleanedWords.match(/\d+/g);
        if (nums && nums.length >= 2) {
          const first = Number(nums[0]);
          const last = Number(nums[nums.length - 1]);
          if (first <= 31 && last >= 1300) {
            jd = first;
            jm = monthEntry[1];
            jy = last;
          } else if (first >= 1300 && last <= 31) {
            jy = first;
            jm = monthEntry[1];
            jd = last;
          }
        } else if (nums && nums.length === 1) {
          jd = Number(nums[0]);
          jm = monthEntry[1];
          jy =
            typeof fallbackYear === 'number' && Number.isFinite(fallbackYear) && fallbackYear > 1300
              ? Math.trunc(fallbackYear)
              : getJalaliYear(new Date());
        }
      }
    }
  }

  if (
    jy === null ||
    jm === null ||
    jd === null ||
    jm < 1 ||
    jm > 12 ||
    jd < 1 ||
    jd > 31
  ) {
    return null;
  }

  const d = newJalaliDate(jy, jm - 1, jd, 12, 0, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeScheduleTime(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const clean = toEnglishNumber(raw).trim();
  if (!clean) return undefined;
  if (/^\d{1,2}$/.test(clean)) {
    const h = Number(clean);
    if (h >= 0 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }
  if (/^\d{1,2}:\d{2}$/.test(clean)) {
    const [h, m] = clean.split(':');
    return `${h.padStart(2, '0')}:${m}`;
  }
  return clean;
}

export function mapDispatchScheduleToOrderInputs(
  validated: DispatchScheduleExtraction,
): CreateLocalOrderInput[] {
  assertCanApply(validated);

  const assignedDate = parseJalaliDateToIsoDate(validated.scheduleDateJalali.value) ?? undefined;
  const shiftNote = validated.shiftLabel.value ? `بار: ${validated.shiftLabel.value}` : null;

  return validated.rows.map((row) => {
    const customerFull = (row.customerNameAndCode.value ?? '').trim();
    const trailingCodeMatch = toEnglishNumber(customerFull).match(/(\d{3,6})\s*$/);
    const orderNumber = trailingCodeMatch ? `ORD-${trailingCodeMatch[1]}` : undefined;
    const concreteGrade = row.concreteGrade.value?.trim().toUpperCase() || undefined;
    const targetStrengthMpa = parseTargetStrengthMpa(concreteGrade) ?? undefined;
    const discharge = row.dischargeMethod.value?.trim() || null;
    const pumpType =
      discharge && (discharge.includes('زمینی') || discharge.toUpperCase().includes('GROUND'))
        ? 'GROUND'
        : discharge && /^P\d+/i.test(discharge)
          ? 'AERIAL'
          : 'GROUND';

    const noteParts = [
      shiftNote,
      discharge ? `نحوه تخلیه: ${discharge}` : null,
      row.salesperson.value ? `بازاریاب: ${row.salesperson.value}` : null,
      row.notes.value ? row.notes.value : null,
    ].filter((part): part is string => Boolean(part && part.trim()));

    return {
      orderNumber,
      customerName: customerFull || 'مشتری نامشخص',
      destinationTitle: row.pourStage.value?.trim() || undefined,
      destinationAddress: row.address.value?.trim() || undefined,
      concreteGrade,
      concreteType: 'ORDINARY',
      targetStrengthMpa,
      volumeM3: row.volumeM3.value ?? undefined,
      pumpType,
      assignedDate,
      scheduledTime: normalizeScheduleTime(row.scheduledTime.value),
      mixDesignPaper:
        row.cementContentKgM3.value != null
          ? { cementKgM3: row.cementContentKgM3.value }
          : null,
      notes: noteParts.length > 0 ? noteParts.join(' | ') : undefined,
    };
  });
}

export interface ProjectBreakLedgerImportItem {
  sampleNumber: string;
  orderInput: CreateLocalOrderInput;
  sampleDraft: Omit<SiteSample, 'id' | 'orderId' | 'siteAssignmentId'>;
  breakTests: Array<Omit<SampleBreakTest, 'id'>>;
}

function evaluateAgePass(
  strengthMpa: number,
  ageDays: number,
  targetMpa: number | null,
): boolean {
  if (targetMpa == null) return true;
  if (ageDays >= 28) return strengthMpa >= targetMpa;
  return strengthMpa >= targetMpa * (ageDays === 3 ? 0.4 : 0.65);
}

export function mapProjectBreakLedgerToImportPlan(
  validated: ProjectBreakLedgerExtraction,
): ProjectBreakLedgerImportItem[] {
  assertCanApply(validated);

  const defaultYear = validated.defaultYearJalali.value;
  const shape: 'CUBE' | 'CYLINDER' = validated.specimenShape.value ?? 'CUBE';
  const dimensionsMm = shape === 'CYLINDER' ? '150x300' : '150x150x150';

  const mean = (vals: number[]): number | null =>
    vals.length > 0
      ? Number((vals.reduce((sum, v) => sum + v, 0) / vals.length).toFixed(2))
      : null;

  return validated.rows
    .filter((row) => row.isCancelledRow.value !== true)
    .map((row) => {
      const sampleNumber = toEnglishNumber((row.sampleNumber.value ?? '').trim());
      const assignedDate = parseJalaliDateToIsoDate(row.samplingDateJalali.value, defaultYear);
      const sampledAt = assignedDate
        ? `${assignedDate}T08:00:00.000Z`
        : new Date().toISOString();
      const concreteGrade = row.concreteGrade.value?.trim().toUpperCase() || undefined;
      const targetMpa = parseTargetStrengthMpa(concreteGrade);

      const breakTests: Array<Omit<SampleBreakTest, 'id'>> = [];

      if (row.day7LoadKn.value !== null && row.day7LoadKn.value > 0) {
        const loadKn = row.day7LoadKn.value;
        const strengthMpa = computeStrengthMpaFromLoad(loadKn, shape);
        const day7Iso = parseJalaliDateToIsoDate(row.day7DateJalali.value, defaultYear);
        breakTests.push({
          ageDays: 7,
          breakingLoadKn: loadKn,
          compressiveStrengthMpa: strengthMpa,
          specimenWeightKg: row.day7WeightKg.value,
          passed: evaluateAgePass(strengthMpa, 7, targetMpa),
          testedAt: day7Iso ? `${day7Iso}T10:00:00.000Z` : new Date().toISOString(),
          specimens: [
            {
              index: 1,
              weightKg: row.day7WeightKg.value,
              loadKn,
              strengthMpa,
            },
          ],
        });
      }

      const day28Specimens: Array<{
        index: number;
        weightKg?: number | null;
        loadKn?: number | null;
        strengthMpa: number;
      }> = [];
      if (row.day28Load1Kn.value !== null && row.day28Load1Kn.value > 0) {
        day28Specimens.push({
          index: 1,
          weightKg: row.day28Weight1Kg.value,
          loadKn: row.day28Load1Kn.value,
          strengthMpa: computeStrengthMpaFromLoad(row.day28Load1Kn.value, shape),
        });
      }
      if (row.day28Load2Kn.value !== null && row.day28Load2Kn.value > 0) {
        day28Specimens.push({
          index: 2,
          weightKg: row.day28Weight2Kg.value,
          loadKn: row.day28Load2Kn.value,
          strengthMpa: computeStrengthMpaFromLoad(row.day28Load2Kn.value, shape),
        });
      }

      if (day28Specimens.length > 0) {
        const meanStrengthMpa = mean(day28Specimens.map((s) => s.strengthMpa)) ?? 0;
        const meanLoadKn = mean(
          day28Specimens
            .map((s) => s.loadKn)
            .filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
        );
        const meanWeightKg = mean(
          day28Specimens
            .map((s) => s.weightKg)
            .filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
        );
        const day28Iso = parseJalaliDateToIsoDate(row.day28DateJalali.value, defaultYear);
        breakTests.push({
          ageDays: 28,
          breakingLoadKn: meanLoadKn,
          compressiveStrengthMpa: meanStrengthMpa,
          specimenWeightKg: meanWeightKg,
          passed: evaluateAgePass(meanStrengthMpa, 28, targetMpa),
          testedAt: day28Iso ? `${day28Iso}T10:00:00.000Z` : new Date().toISOString(),
          specimens: day28Specimens,
        });
      }

      const has28 = breakTests.some((bt) => bt.ageDays === 28);
      const hasAnyBreak = breakTests.length > 0;

      return {
        sampleNumber,
        orderInput: {
          customerName: row.customerNameOrCode.value?.trim() || `نمونه ${sampleNumber}`,
          destinationTitle: row.pourSection.value?.trim() || undefined,
          destinationAddress: row.projectAddress.value?.trim() || undefined,
          concreteGrade,
          concreteType: 'ORDINARY',
          targetStrengthMpa: targetMpa ?? undefined,
          assignedDate: assignedDate ?? undefined,
          mixDesignPaper:
            row.cementContentKgM3.value != null
              ? { cementKgM3: row.cementContentKgM3.value }
              : null,
        },
        sampleDraft: {
          sampleCode: sampleNumber,
          plateNumber: 'ثبت دفتری',
          specimenShape: shape,
          dimensionsMm,
          cubeCount: 3,
          plannedAgeDays: [7, 28],
          custodyStatus: has28 ? 'TESTED' : hasAnyBreak ? 'RECEIVED_AT_LAB' : 'AT_SITE',
          locationName: row.pourSection.value?.trim() || null,
          sampledByName: row.technicianName.value?.trim() || null,
          sampledAt,
          photos: [],
        },
        breakTests,
      };
    });
}
