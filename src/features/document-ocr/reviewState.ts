import type {
  BatchTicketTruckRow,
  DispatchScheduleRow,
  FreshConcreteLogRow,
  LabBreakSpecimenRow,
  OcrExtractedField,
  OcrFieldWarning,
  ProjectBreakLedgerRow,
  RawOcrField,
  ValidatedOcrExtraction,
} from './types';
import { validateOcrExtraction } from './validator';

export type OcrFieldPath = string | { rowIndex: number; field: string };

function hasErrorWarning(field: OcrExtractedField<unknown>): boolean {
  return field.warnings.some((w) => w.severity === 'error');
}

function addWarningIfMissing(
  warnings: OcrFieldWarning[],
  warning: OcrFieldWarning,
): OcrFieldWarning[] {
  if (warnings.some((w) => w.code === warning.code)) {
    return warnings;
  }
  return [...warnings, warning];
}

export function applyReviewGuards<T extends ValidatedOcrExtraction>(extraction: T): T {
  if (extraction.docType !== 'FRESH_CONCRETE_LOG') {
    return extraction;
  }

  const guardedRows: FreshConcreteLogRow[] = extraction.rows.map((row) => {
    let finalSlumpMm = row.finalSlumpMm;
    let concreteTempC = row.concreteTempC;

    if (finalSlumpMm.value === null && row.initialSlumpMm.value === null) {
      finalSlumpMm = {
        ...finalSlumpMm,
        isVerified: false,
        warnings: addWarningIfMissing(finalSlumpMm.warnings, {
          code: 'CRITICAL_SLUMP_MISSING',
          severity: 'error',
          messageFa: 'اسلامپ نهایی یا اولیه الزامی است و نباید بدون بررسی صفر ثبت شود.',
        }),
      };
    }

    if (concreteTempC.value === null) {
      concreteTempC = {
        ...concreteTempC,
        isVerified: false,
        warnings: addWarningIfMissing(concreteTempC.warnings, {
          code: 'CRITICAL_TEMP_MISSING',
          severity: 'error',
          messageFa: 'دمای بتن الزامی است و نباید بدون بررسی صفر ثبت شود.',
        }),
      };
    }

    return {
      ...row,
      finalSlumpMm,
      concreteTempC,
    };
  });

  return {
    ...extraction,
    rows: guardedRows,
  } as T;
}

function fieldToRaw<T>(field: OcrExtractedField<T>): RawOcrField<T> {
  return {
    value: field.value,
    rawText: field.rawText,
    confidence: field.confidence,
  };
}

function pathKey(path: OcrFieldPath): string {
  return typeof path === 'string' ? path : `${path.rowIndex}.${path.field}`;
}

function collectVerifiedMap(extraction: ValidatedOcrExtraction): Map<string, boolean> {
  const map = new Map<string, boolean>();
  switch (extraction.docType) {
    case 'ORDER_MIX_DESIGN': {
      const entries: Array<[string, OcrExtractedField<unknown>]> = [
        ['customerName', extraction.customerName],
        ['projectName', extraction.projectName],
        ['concreteGrade', extraction.concreteGrade],
        ['targetStrengthMpa', extraction.targetStrengthMpa],
        ['requiredVolumeM3', extraction.requiredVolumeM3],
        ['targetSlumpMm', extraction.targetSlumpMm],
        ['maxAggregateSizeMm', extraction.maxAggregateSizeMm],
        ['cementContentKgM3', extraction.cementContentKgM3],
        ['waterCementRatio', extraction.waterCementRatio],
        ['mixCode', extraction.mixCode],
        ['scheduledDateJalali', extraction.scheduledDateJalali],
      ];
      entries.forEach(([k, f]) => map.set(k, f.isVerified));
      break;
    }
    case 'BATCH_TICKET_TRUCKS': {
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['ticketNumber', row.ticketNumber],
          ['plateNumber', row.plateNumber],
          ['driverName', row.driverName],
          ['deliveredVolumeM3', row.deliveredVolumeM3],
          ['concreteGrade', row.concreteGrade],
          ['departureTime', row.departureTime],
          ['batchPlantName', row.batchPlantName],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
    case 'FRESH_CONCRETE_LOG': {
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['plateNumber', row.plateNumber],
          ['initialSlumpMm', row.initialSlumpMm],
          ['finalSlumpMm', row.finalSlumpMm],
          ['concreteTempC', row.concreteTempC],
          ['ambientTempC', row.ambientTempC],
          ['waterAddedLiters', row.waterAddedLiters],
          ['additiveCode', row.additiveCode],
          ['additiveAmountLiters', row.additiveAmountLiters],
          ['isRejected', row.isRejected],
          ['rejectionReason', row.rejectionReason],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
    case 'LAB_BREAK_SHEET': {
      const topEntries: Array<[string, OcrExtractedField<unknown>]> = [
        ['sampleCode', extraction.sampleCode],
        ['specimenShape', extraction.specimenShape],
        ['ageDays', extraction.ageDays],
        ['testDateJalali', extraction.testDateJalali],
        ['machineCode', extraction.machineCode],
        ['operatorName', extraction.operatorName],
      ];
      topEntries.forEach(([k, f]) => map.set(k, f.isVerified));
      extraction.specimens.forEach((sp, idx) => {
        map.set(`${idx}.weightKg`, sp.weightKg.isVerified);
        map.set(`${idx}.breakingLoadKn`, sp.breakingLoadKn.isVerified);
        map.set(`${idx}.reportedStrengthMpa`, sp.reportedStrengthMpa.isVerified);
      });
      break;
    }
    case 'PRE_POUR_DISPATCH_CHECKLIST': {
      const entries: Array<[string, OcrExtractedField<unknown>]> = [
        ['plannedMoldCount', extraction.plannedMoldCount],
        ['checkedToolLabels', extraction.checkedToolLabels],
        ['plasticizerTypeAmount', extraction.plasticizerTypeAmount],
        ['sectionType', extraction.sectionType],
        ['pumpLineLengthMeters', extraction.pumpLineLengthMeters],
        ['projectRepName', extraction.projectRepName],
        ['requestedSlumpMm', extraction.requestedSlumpMm],
        ['factoryPrepConfirmed', extraction.factoryPrepConfirmed],
        ['accessClear', extraction.accessClear],
        ['vibratorReady', extraction.vibratorReady],
        ['safetyConfirmed', extraction.safetyConfirmed],
        ['initialGroutDiscarded', extraction.initialGroutDiscarded],
        ['vibrationBriefed', extraction.vibrationBriefed],
        ['foremanSigned', extraction.foremanSigned],
        ['notes', extraction.notes],
      ];
      entries.forEach(([k, f]) => map.set(k, f.isVerified));
      break;
    }
    case 'SITE_SAMPLING_LOG': {
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['sampleCode', row.sampleCode],
          ['plateNumber', row.plateNumber],
          ['specimenShape', row.specimenShape],
          ['cubeCount', row.cubeCount],
          ['locationName', row.locationName],
          ['ambientTempC', row.ambientTempC],
          ['weatherCondition', row.weatherCondition],
          ['collectedAtTime', row.collectedAtTime],
          ['placedOnLevelSurface', row.placedOnLevelSurface],
          ['protectedUnderNylon', row.protectedUnderNylon],
          ['withSupervisionLab', row.withSupervisionLab],
          ['isPreAdditionWitnessSample', row.isPreAdditionWitnessSample],
          ['supervisionLabErrorObserved', row.supervisionLabErrorObserved],
          ['supervisionLabErrorNote', row.supervisionLabErrorNote],
          ['notes', row.notes],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
    case 'LAB_DAILY_BREAK_LOG': {
      map.set('testDateJalali', extraction.testDateJalali.isVerified);
      map.set('operatorName', extraction.operatorName.isVerified);
      map.set('machineCode', extraction.machineCode.isVerified);
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['sampleCode', row.sampleCode],
          ['specimenShape', row.specimenShape],
          ['ageDays', row.ageDays],
          ['specimenIndex', row.specimenIndex],
          ['weightKg', row.weightKg],
          ['breakingLoadKn', row.breakingLoadKn],
          ['reportedStrengthMpa', row.reportedStrengthMpa],
          ['notes', row.notes],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
    case 'SITE_FINAL_REPORT': {
      const entries: Array<[string, OcrExtractedField<unknown>]> = [
        ['deliveredVolumeM3', extraction.deliveredVolumeM3],
        ['emptyCylindersCount', extraction.emptyCylindersCount],
        ['curingExplained', extraction.curingExplained],
        ['supervisionErrorsSummary', extraction.supervisionErrorsSummary],
        ['personnelFaultsSummary', extraction.personnelFaultsSummary],
        ['reportText', extraction.reportText],
      ];
      entries.forEach(([k, f]) => map.set(k, f.isVerified));
      extraction.additivesUsed.forEach((add, idx) => {
        map.set(`${idx}.code`, add.code.isVerified);
        map.set(`${idx}.name`, add.name.isVerified);
        map.set(`${idx}.amount`, add.amount.isVerified);
        map.set(`${idx}.unit`, add.unit.isVerified);
      });
      break;
    }
    case 'DISPATCH_SCHEDULE': {
      map.set('scheduleDateJalali', extraction.scheduleDateJalali.isVerified);
      map.set('shiftLabel', extraction.shiftLabel.isVerified);
      map.set('totalVolumeM3', extraction.totalVolumeM3.isVerified);
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['customerNameAndCode', row.customerNameAndCode],
          ['address', row.address],
          ['salesperson', row.salesperson],
          ['volumeM3', row.volumeM3],
          ['cementContentKgM3', row.cementContentKgM3],
          ['concreteGrade', row.concreteGrade],
          ['dischargeMethod', row.dischargeMethod],
          ['pourStage', row.pourStage],
          ['scheduledTime', row.scheduledTime],
          ['notes', row.notes],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
    case 'PROJECT_BREAK_LEDGER': {
      map.set('pageNumber', extraction.pageNumber.isVerified);
      map.set('defaultYearJalali', extraction.defaultYearJalali.isVerified);
      map.set('specimenShape', extraction.specimenShape.isVerified);
      extraction.rows.forEach((row, idx) => {
        const entries: Array<[string, OcrExtractedField<unknown>]> = [
          ['sampleNumber', row.sampleNumber],
          ['isCancelledRow', row.isCancelledRow],
          ['samplingDateJalali', row.samplingDateJalali],
          ['technicianName', row.technicianName],
          ['customerNameOrCode', row.customerNameOrCode],
          ['projectAddress', row.projectAddress],
          ['concreteGrade', row.concreteGrade],
          ['cementContentKgM3', row.cementContentKgM3],
          ['pourSection', row.pourSection],
          ['day7DateJalali', row.day7DateJalali],
          ['day7WeightKg', row.day7WeightKg],
          ['day7LoadKn', row.day7LoadKn],
          ['day28DateJalali', row.day28DateJalali],
          ['day28Weight1Kg', row.day28Weight1Kg],
          ['day28Weight2Kg', row.day28Weight2Kg],
          ['day28Load1Kn', row.day28Load1Kn],
          ['day28Load2Kn', row.day28Load2Kn],
        ];
        entries.forEach(([k, f]) => map.set(`${idx}.${k}`, f.isVerified));
      });
      break;
    }
  }
  return map;
}

function mapFields(
  extraction: ValidatedOcrExtraction,
  transform: (field: OcrExtractedField<unknown>, key: string) => OcrExtractedField<unknown>,
): ValidatedOcrExtraction {
  const apply = <T>(field: OcrExtractedField<T>, key: string): OcrExtractedField<T> =>
    transform(field as OcrExtractedField<unknown>, key) as OcrExtractedField<T>;

  switch (extraction.docType) {
    case 'ORDER_MIX_DESIGN':
      return {
        ...extraction,
        customerName: apply(extraction.customerName, 'customerName'),
        projectName: apply(extraction.projectName, 'projectName'),
        concreteGrade: apply(extraction.concreteGrade, 'concreteGrade'),
        targetStrengthMpa: apply(extraction.targetStrengthMpa, 'targetStrengthMpa'),
        requiredVolumeM3: apply(extraction.requiredVolumeM3, 'requiredVolumeM3'),
        targetSlumpMm: apply(extraction.targetSlumpMm, 'targetSlumpMm'),
        maxAggregateSizeMm: apply(extraction.maxAggregateSizeMm, 'maxAggregateSizeMm'),
        cementContentKgM3: apply(extraction.cementContentKgM3, 'cementContentKgM3'),
        waterCementRatio: apply(extraction.waterCementRatio, 'waterCementRatio'),
        mixCode: apply(extraction.mixCode, 'mixCode'),
        scheduledDateJalali: apply(extraction.scheduledDateJalali, 'scheduledDateJalali'),
      };
    case 'BATCH_TICKET_TRUCKS':
      return {
        ...extraction,
        rows: extraction.rows.map((row, idx) => ({
          ticketNumber: apply(row.ticketNumber, `${idx}.ticketNumber`),
          plateNumber: apply(row.plateNumber, `${idx}.plateNumber`),
          driverName: apply(row.driverName, `${idx}.driverName`),
          deliveredVolumeM3: apply(row.deliveredVolumeM3, `${idx}.deliveredVolumeM3`),
          concreteGrade: apply(row.concreteGrade, `${idx}.concreteGrade`),
          departureTime: apply(row.departureTime, `${idx}.departureTime`),
          batchPlantName: apply(row.batchPlantName, `${idx}.batchPlantName`),
        })),
      };
    case 'FRESH_CONCRETE_LOG':
      return {
        ...extraction,
        rows: extraction.rows.map((row, idx) => ({
          plateNumber: apply(row.plateNumber, `${idx}.plateNumber`),
          initialSlumpMm: apply(row.initialSlumpMm, `${idx}.initialSlumpMm`),
          finalSlumpMm: apply(row.finalSlumpMm, `${idx}.finalSlumpMm`),
          concreteTempC: apply(row.concreteTempC, `${idx}.concreteTempC`),
          ambientTempC: apply(row.ambientTempC, `${idx}.ambientTempC`),
          waterAddedLiters: apply(row.waterAddedLiters, `${idx}.waterAddedLiters`),
          additiveCode: apply(row.additiveCode, `${idx}.additiveCode`),
          additiveAmountLiters: apply(row.additiveAmountLiters, `${idx}.additiveAmountLiters`),
          isRejected: apply(row.isRejected, `${idx}.isRejected`),
          rejectionReason: apply(row.rejectionReason, `${idx}.rejectionReason`),
        })),
      };
    case 'LAB_BREAK_SHEET':
      return {
        ...extraction,
        sampleCode: apply(extraction.sampleCode, 'sampleCode'),
        specimenShape: apply(extraction.specimenShape, 'specimenShape'),
        ageDays: apply(extraction.ageDays, 'ageDays'),
        testDateJalali: apply(extraction.testDateJalali, 'testDateJalali'),
        machineCode: apply(extraction.machineCode, 'machineCode'),
        operatorName: apply(extraction.operatorName, 'operatorName'),
        specimens: extraction.specimens.map((sp, idx) => ({
          index: sp.index,
          weightKg: apply(sp.weightKg, `${idx}.weightKg`),
          breakingLoadKn: apply(sp.breakingLoadKn, `${idx}.breakingLoadKn`),
          reportedStrengthMpa: apply(sp.reportedStrengthMpa, `${idx}.reportedStrengthMpa`),
        })),
      };
    case 'PRE_POUR_DISPATCH_CHECKLIST':
      return {
        ...extraction,
        plannedMoldCount: apply(extraction.plannedMoldCount, 'plannedMoldCount'),
        checkedToolLabels: apply(extraction.checkedToolLabels, 'checkedToolLabels'),
        plasticizerTypeAmount: apply(extraction.plasticizerTypeAmount, 'plasticizerTypeAmount'),
        sectionType: apply(extraction.sectionType, 'sectionType'),
        pumpLineLengthMeters: apply(extraction.pumpLineLengthMeters, 'pumpLineLengthMeters'),
        projectRepName: apply(extraction.projectRepName, 'projectRepName'),
        requestedSlumpMm: apply(extraction.requestedSlumpMm, 'requestedSlumpMm'),
        factoryPrepConfirmed: apply(extraction.factoryPrepConfirmed, 'factoryPrepConfirmed'),
        accessClear: apply(extraction.accessClear, 'accessClear'),
        vibratorReady: apply(extraction.vibratorReady, 'vibratorReady'),
        safetyConfirmed: apply(extraction.safetyConfirmed, 'safetyConfirmed'),
        initialGroutDiscarded: apply(extraction.initialGroutDiscarded, 'initialGroutDiscarded'),
        vibrationBriefed: apply(extraction.vibrationBriefed, 'vibrationBriefed'),
        foremanSigned: apply(extraction.foremanSigned, 'foremanSigned'),
        notes: apply(extraction.notes, 'notes'),
      };
    case 'SITE_SAMPLING_LOG':
      return {
        ...extraction,
        rows: extraction.rows.map((row, idx) => ({
          sampleCode: apply(row.sampleCode, `${idx}.sampleCode`),
          plateNumber: apply(row.plateNumber, `${idx}.plateNumber`),
          specimenShape: apply(row.specimenShape, `${idx}.specimenShape`),
          cubeCount: apply(row.cubeCount, `${idx}.cubeCount`),
          locationName: apply(row.locationName, `${idx}.locationName`),
          ambientTempC: apply(row.ambientTempC, `${idx}.ambientTempC`),
          weatherCondition: apply(row.weatherCondition, `${idx}.weatherCondition`),
          collectedAtTime: apply(row.collectedAtTime, `${idx}.collectedAtTime`),
          placedOnLevelSurface: apply(row.placedOnLevelSurface, `${idx}.placedOnLevelSurface`),
          protectedUnderNylon: apply(row.protectedUnderNylon, `${idx}.protectedUnderNylon`),
          withSupervisionLab: apply(row.withSupervisionLab, `${idx}.withSupervisionLab`),
          isPreAdditionWitnessSample: apply(row.isPreAdditionWitnessSample, `${idx}.isPreAdditionWitnessSample`),
          supervisionLabErrorObserved: apply(row.supervisionLabErrorObserved, `${idx}.supervisionLabErrorObserved`),
          supervisionLabErrorNote: apply(row.supervisionLabErrorNote, `${idx}.supervisionLabErrorNote`),
          notes: apply(row.notes, `${idx}.notes`),
        })),
      };
    case 'LAB_DAILY_BREAK_LOG':
      return {
        ...extraction,
        testDateJalali: apply(extraction.testDateJalali, 'testDateJalali'),
        operatorName: apply(extraction.operatorName, 'operatorName'),
        machineCode: apply(extraction.machineCode, 'machineCode'),
        rows: extraction.rows.map((row, idx) => ({
          sampleCode: apply(row.sampleCode, `${idx}.sampleCode`),
          specimenShape: apply(row.specimenShape, `${idx}.specimenShape`),
          ageDays: apply(row.ageDays, `${idx}.ageDays`),
          specimenIndex: apply(row.specimenIndex, `${idx}.specimenIndex`),
          weightKg: apply(row.weightKg, `${idx}.weightKg`),
          breakingLoadKn: apply(row.breakingLoadKn, `${idx}.breakingLoadKn`),
          reportedStrengthMpa: apply(row.reportedStrengthMpa, `${idx}.reportedStrengthMpa`),
          notes: apply(row.notes, `${idx}.notes`),
        })),
      };
    case 'SITE_FINAL_REPORT':
      return {
        ...extraction,
        deliveredVolumeM3: apply(extraction.deliveredVolumeM3, 'deliveredVolumeM3'),
        emptyCylindersCount: apply(extraction.emptyCylindersCount, 'emptyCylindersCount'),
        curingExplained: apply(extraction.curingExplained, 'curingExplained'),
        supervisionErrorsSummary: apply(extraction.supervisionErrorsSummary, 'supervisionErrorsSummary'),
        personnelFaultsSummary: apply(extraction.personnelFaultsSummary, 'personnelFaultsSummary'),
        reportText: apply(extraction.reportText, 'reportText'),
        additivesUsed: extraction.additivesUsed.map((add, idx) => ({
          code: apply(add.code, `${idx}.code`),
          name: apply(add.name, `${idx}.name`),
          amount: apply(add.amount, `${idx}.amount`),
          unit: apply(add.unit, `${idx}.unit`),
        })),
      };
    case 'DISPATCH_SCHEDULE':
      return {
        ...extraction,
        scheduleDateJalali: apply(extraction.scheduleDateJalali, 'scheduleDateJalali'),
        shiftLabel: apply(extraction.shiftLabel, 'shiftLabel'),
        totalVolumeM3: apply(extraction.totalVolumeM3, 'totalVolumeM3'),
        rows: extraction.rows.map((row, idx) => ({
          rowNumber: row.rowNumber,
          customerNameAndCode: apply(row.customerNameAndCode, `${idx}.customerNameAndCode`),
          address: apply(row.address, `${idx}.address`),
          salesperson: apply(row.salesperson, `${idx}.salesperson`),
          volumeM3: apply(row.volumeM3, `${idx}.volumeM3`),
          cementContentKgM3: apply(row.cementContentKgM3, `${idx}.cementContentKgM3`),
          concreteGrade: apply(row.concreteGrade, `${idx}.concreteGrade`),
          dischargeMethod: apply(row.dischargeMethod, `${idx}.dischargeMethod`),
          pourStage: apply(row.pourStage, `${idx}.pourStage`),
          scheduledTime: apply(row.scheduledTime, `${idx}.scheduledTime`),
          notes: apply(row.notes, `${idx}.notes`),
        })),
      };
    case 'PROJECT_BREAK_LEDGER':
      return {
        ...extraction,
        pageNumber: apply(extraction.pageNumber, 'pageNumber'),
        defaultYearJalali: apply(extraction.defaultYearJalali, 'defaultYearJalali'),
        specimenShape: apply(extraction.specimenShape, 'specimenShape'),
        rows: extraction.rows.map((row, idx) => ({
          sampleNumber: apply(row.sampleNumber, `${idx}.sampleNumber`),
          isCancelledRow: apply(row.isCancelledRow, `${idx}.isCancelledRow`),
          samplingDateJalali: apply(row.samplingDateJalali, `${idx}.samplingDateJalali`),
          technicianName: apply(row.technicianName, `${idx}.technicianName`),
          customerNameOrCode: apply(row.customerNameOrCode, `${idx}.customerNameOrCode`),
          projectAddress: apply(row.projectAddress, `${idx}.projectAddress`),
          concreteGrade: apply(row.concreteGrade, `${idx}.concreteGrade`),
          cementContentKgM3: apply(row.cementContentKgM3, `${idx}.cementContentKgM3`),
          pourSection: apply(row.pourSection, `${idx}.pourSection`),
          day7DateJalali: apply(row.day7DateJalali, `${idx}.day7DateJalali`),
          day7WeightKg: apply(row.day7WeightKg, `${idx}.day7WeightKg`),
          day7LoadKn: apply(row.day7LoadKn, `${idx}.day7LoadKn`),
          day28DateJalali: apply(row.day28DateJalali, `${idx}.day28DateJalali`),
          day28Weight1Kg: apply(row.day28Weight1Kg, `${idx}.day28Weight1Kg`),
          day28Weight2Kg: apply(row.day28Weight2Kg, `${idx}.day28Weight2Kg`),
          day28Load1Kn: apply(row.day28Load1Kn, `${idx}.day28Load1Kn`),
          day28Load2Kn: apply(row.day28Load2Kn, `${idx}.day28Load2Kn`),
        })),
      };
  }
}

function buildRawPayload(
  extraction: ValidatedOcrExtraction,
  editedKey?: string,
  nextValue?: string | boolean,
): Record<string, unknown> {
  const resolveRaw = <T>(
    field: OcrExtractedField<T>,
    key: string,
  ): RawOcrField<unknown> => {
    if (editedKey === key) {
      return {
        value: nextValue === '' ? null : nextValue,
        rawText: nextValue === '' ? null : String(nextValue),
        confidence: 'high',
      };
    }
    return fieldToRaw(field);
  };

  switch (extraction.docType) {
    case 'ORDER_MIX_DESIGN':
      return {
        customerName: resolveRaw(extraction.customerName, 'customerName'),
        projectName: resolveRaw(extraction.projectName, 'projectName'),
        concreteGrade: resolveRaw(extraction.concreteGrade, 'concreteGrade'),
        targetStrengthMpa: resolveRaw(extraction.targetStrengthMpa, 'targetStrengthMpa'),
        requiredVolumeM3: resolveRaw(extraction.requiredVolumeM3, 'requiredVolumeM3'),
        targetSlumpMm: resolveRaw(extraction.targetSlumpMm, 'targetSlumpMm'),
        maxAggregateSizeMm: resolveRaw(extraction.maxAggregateSizeMm, 'maxAggregateSizeMm'),
        cementContentKgM3: resolveRaw(extraction.cementContentKgM3, 'cementContentKgM3'),
        waterCementRatio: resolveRaw(extraction.waterCementRatio, 'waterCementRatio'),
        mixCode: resolveRaw(extraction.mixCode, 'mixCode'),
        scheduledDateJalali: resolveRaw(extraction.scheduledDateJalali, 'scheduledDateJalali'),
      };
    case 'BATCH_TICKET_TRUCKS':
      return {
        rows: extraction.rows.map((row, idx) => ({
          ticketNumber: resolveRaw(row.ticketNumber, `${idx}.ticketNumber`),
          plateNumber: resolveRaw(row.plateNumber, `${idx}.plateNumber`),
          driverName: resolveRaw(row.driverName, `${idx}.driverName`),
          deliveredVolumeM3: resolveRaw(row.deliveredVolumeM3, `${idx}.deliveredVolumeM3`),
          concreteGrade: resolveRaw(row.concreteGrade, `${idx}.concreteGrade`),
          departureTime: resolveRaw(row.departureTime, `${idx}.departureTime`),
          batchPlantName: resolveRaw(row.batchPlantName, `${idx}.batchPlantName`),
        })),
      };
    case 'FRESH_CONCRETE_LOG':
      return {
        rows: extraction.rows.map((row, idx) => ({
          plateNumber: resolveRaw(row.plateNumber, `${idx}.plateNumber`),
          initialSlumpMm: resolveRaw(row.initialSlumpMm, `${idx}.initialSlumpMm`),
          finalSlumpMm: resolveRaw(row.finalSlumpMm, `${idx}.finalSlumpMm`),
          concreteTempC: resolveRaw(row.concreteTempC, `${idx}.concreteTempC`),
          ambientTempC: resolveRaw(row.ambientTempC, `${idx}.ambientTempC`),
          waterAddedLiters: resolveRaw(row.waterAddedLiters, `${idx}.waterAddedLiters`),
          additiveCode: resolveRaw(row.additiveCode, `${idx}.additiveCode`),
          additiveAmountLiters: resolveRaw(row.additiveAmountLiters, `${idx}.additiveAmountLiters`),
          isRejected: resolveRaw(row.isRejected, `${idx}.isRejected`),
          rejectionReason: resolveRaw(row.rejectionReason, `${idx}.rejectionReason`),
        })),
      };
    case 'LAB_BREAK_SHEET':
      return {
        sampleCode: resolveRaw(extraction.sampleCode, 'sampleCode'),
        specimenShape: resolveRaw(extraction.specimenShape, 'specimenShape'),
        ageDays: resolveRaw(extraction.ageDays, 'ageDays'),
        testDateJalali: resolveRaw(extraction.testDateJalali, 'testDateJalali'),
        machineCode: resolveRaw(extraction.machineCode, 'machineCode'),
        operatorName: resolveRaw(extraction.operatorName, 'operatorName'),
        specimens: extraction.specimens.map((sp, idx) => ({
          index: sp.index,
          weightKg: resolveRaw(sp.weightKg, `${idx}.weightKg`),
          breakingLoadKn: resolveRaw(sp.breakingLoadKn, `${idx}.breakingLoadKn`),
          reportedStrengthMpa: resolveRaw(sp.reportedStrengthMpa, `${idx}.reportedStrengthMpa`),
        })),
      };
    case 'PRE_POUR_DISPATCH_CHECKLIST':
      return {
        plannedMoldCount: resolveRaw(extraction.plannedMoldCount, 'plannedMoldCount'),
        checkedToolLabels: resolveRaw(extraction.checkedToolLabels, 'checkedToolLabels'),
        plasticizerTypeAmount: resolveRaw(extraction.plasticizerTypeAmount, 'plasticizerTypeAmount'),
        sectionType: resolveRaw(extraction.sectionType, 'sectionType'),
        pumpLineLengthMeters: resolveRaw(extraction.pumpLineLengthMeters, 'pumpLineLengthMeters'),
        projectRepName: resolveRaw(extraction.projectRepName, 'projectRepName'),
        requestedSlumpMm: resolveRaw(extraction.requestedSlumpMm, 'requestedSlumpMm'),
        factoryPrepConfirmed: resolveRaw(extraction.factoryPrepConfirmed, 'factoryPrepConfirmed'),
        accessClear: resolveRaw(extraction.accessClear, 'accessClear'),
        vibratorReady: resolveRaw(extraction.vibratorReady, 'vibratorReady'),
        safetyConfirmed: resolveRaw(extraction.safetyConfirmed, 'safetyConfirmed'),
        initialGroutDiscarded: resolveRaw(extraction.initialGroutDiscarded, 'initialGroutDiscarded'),
        vibrationBriefed: resolveRaw(extraction.vibrationBriefed, 'vibrationBriefed'),
        foremanSigned: resolveRaw(extraction.foremanSigned, 'foremanSigned'),
        notes: resolveRaw(extraction.notes, 'notes'),
      };
    case 'SITE_SAMPLING_LOG':
      return {
        rows: extraction.rows.map((row, idx) => ({
          sampleCode: resolveRaw(row.sampleCode, `${idx}.sampleCode`),
          plateNumber: resolveRaw(row.plateNumber, `${idx}.plateNumber`),
          specimenShape: resolveRaw(row.specimenShape, `${idx}.specimenShape`),
          cubeCount: resolveRaw(row.cubeCount, `${idx}.cubeCount`),
          locationName: resolveRaw(row.locationName, `${idx}.locationName`),
          ambientTempC: resolveRaw(row.ambientTempC, `${idx}.ambientTempC`),
          weatherCondition: resolveRaw(row.weatherCondition, `${idx}.weatherCondition`),
          collectedAtTime: resolveRaw(row.collectedAtTime, `${idx}.collectedAtTime`),
          placedOnLevelSurface: resolveRaw(row.placedOnLevelSurface, `${idx}.placedOnLevelSurface`),
          protectedUnderNylon: resolveRaw(row.protectedUnderNylon, `${idx}.protectedUnderNylon`),
          withSupervisionLab: resolveRaw(row.withSupervisionLab, `${idx}.withSupervisionLab`),
          isPreAdditionWitnessSample: resolveRaw(
            row.isPreAdditionWitnessSample,
            `${idx}.isPreAdditionWitnessSample`,
          ),
          supervisionLabErrorObserved: resolveRaw(
            row.supervisionLabErrorObserved,
            `${idx}.supervisionLabErrorObserved`,
          ),
          supervisionLabErrorNote: resolveRaw(
            row.supervisionLabErrorNote,
            `${idx}.supervisionLabErrorNote`,
          ),
          notes: resolveRaw(row.notes, `${idx}.notes`),
        })),
      };
    case 'LAB_DAILY_BREAK_LOG':
      return {
        testDateJalali: resolveRaw(extraction.testDateJalali, 'testDateJalali'),
        operatorName: resolveRaw(extraction.operatorName, 'operatorName'),
        machineCode: resolveRaw(extraction.machineCode, 'machineCode'),
        rows: extraction.rows.map((row, idx) => ({
          sampleCode: resolveRaw(row.sampleCode, `${idx}.sampleCode`),
          specimenShape: resolveRaw(row.specimenShape, `${idx}.specimenShape`),
          ageDays: resolveRaw(row.ageDays, `${idx}.ageDays`),
          specimenIndex: resolveRaw(row.specimenIndex, `${idx}.specimenIndex`),
          weightKg: resolveRaw(row.weightKg, `${idx}.weightKg`),
          breakingLoadKn: resolveRaw(row.breakingLoadKn, `${idx}.breakingLoadKn`),
          reportedStrengthMpa: resolveRaw(row.reportedStrengthMpa, `${idx}.reportedStrengthMpa`),
          notes: resolveRaw(row.notes, `${idx}.notes`),
        })),
      };
    case 'SITE_FINAL_REPORT':
      return {
        deliveredVolumeM3: resolveRaw(extraction.deliveredVolumeM3, 'deliveredVolumeM3'),
        emptyCylindersCount: resolveRaw(extraction.emptyCylindersCount, 'emptyCylindersCount'),
        curingExplained: resolveRaw(extraction.curingExplained, 'curingExplained'),
        supervisionErrorsSummary: resolveRaw(
          extraction.supervisionErrorsSummary,
          'supervisionErrorsSummary',
        ),
        personnelFaultsSummary: resolveRaw(
          extraction.personnelFaultsSummary,
          'personnelFaultsSummary',
        ),
        reportText: resolveRaw(extraction.reportText, 'reportText'),
        additivesUsed: extraction.additivesUsed.map((add, idx) => ({
          code: resolveRaw(add.code, `${idx}.code`),
          name: resolveRaw(add.name, `${idx}.name`),
          amount: resolveRaw(add.amount, `${idx}.amount`),
          unit: resolveRaw(add.unit, `${idx}.unit`),
        })),
      };
    case 'DISPATCH_SCHEDULE':
      return {
        scheduleDateJalali: resolveRaw(extraction.scheduleDateJalali, 'scheduleDateJalali'),
        shiftLabel: resolveRaw(extraction.shiftLabel, 'shiftLabel'),
        totalVolumeM3: resolveRaw(extraction.totalVolumeM3, 'totalVolumeM3'),
        rows: extraction.rows.map((row, idx) => ({
          rowNumber: row.rowNumber,
          customerNameAndCode: resolveRaw(row.customerNameAndCode, `${idx}.customerNameAndCode`),
          address: resolveRaw(row.address, `${idx}.address`),
          salesperson: resolveRaw(row.salesperson, `${idx}.salesperson`),
          volumeM3: resolveRaw(row.volumeM3, `${idx}.volumeM3`),
          cementContentKgM3: resolveRaw(row.cementContentKgM3, `${idx}.cementContentKgM3`),
          concreteGrade: resolveRaw(row.concreteGrade, `${idx}.concreteGrade`),
          dischargeMethod: resolveRaw(row.dischargeMethod, `${idx}.dischargeMethod`),
          pourStage: resolveRaw(row.pourStage, `${idx}.pourStage`),
          scheduledTime: resolveRaw(row.scheduledTime, `${idx}.scheduledTime`),
          notes: resolveRaw(row.notes, `${idx}.notes`),
        })),
      };
    case 'PROJECT_BREAK_LEDGER':
      return {
        pageNumber: resolveRaw(extraction.pageNumber, 'pageNumber'),
        defaultYearJalali: resolveRaw(extraction.defaultYearJalali, 'defaultYearJalali'),
        specimenShape: resolveRaw(extraction.specimenShape, 'specimenShape'),
        rows: extraction.rows.map((row, idx) => ({
          sampleNumber: resolveRaw(row.sampleNumber, `${idx}.sampleNumber`),
          isCancelledRow: resolveRaw(row.isCancelledRow, `${idx}.isCancelledRow`),
          samplingDateJalali: resolveRaw(row.samplingDateJalali, `${idx}.samplingDateJalali`),
          technicianName: resolveRaw(row.technicianName, `${idx}.technicianName`),
          customerNameOrCode: resolveRaw(row.customerNameOrCode, `${idx}.customerNameOrCode`),
          projectAddress: resolveRaw(row.projectAddress, `${idx}.projectAddress`),
          concreteGrade: resolveRaw(row.concreteGrade, `${idx}.concreteGrade`),
          cementContentKgM3: resolveRaw(row.cementContentKgM3, `${idx}.cementContentKgM3`),
          pourSection: resolveRaw(row.pourSection, `${idx}.pourSection`),
          day7DateJalali: resolveRaw(row.day7DateJalali, `${idx}.day7DateJalali`),
          day7WeightKg: resolveRaw(row.day7WeightKg, `${idx}.day7WeightKg`),
          day7LoadKn: resolveRaw(row.day7LoadKn, `${idx}.day7LoadKn`),
          day28DateJalali: resolveRaw(row.day28DateJalali, `${idx}.day28DateJalali`),
          day28Weight1Kg: resolveRaw(row.day28Weight1Kg, `${idx}.day28Weight1Kg`),
          day28Weight2Kg: resolveRaw(row.day28Weight2Kg, `${idx}.day28Weight2Kg`),
          day28Load1Kn: resolveRaw(row.day28Load1Kn, `${idx}.day28Load1Kn`),
          day28Load2Kn: resolveRaw(row.day28Load2Kn, `${idx}.day28Load2Kn`),
        })),
      };
  }
}

export function updateOcrFieldValue<T extends ValidatedOcrExtraction>(
  extraction: T,
  path: OcrFieldPath,
  nextValue: string | boolean,
): T {
  const targetKey = pathKey(path);
  const prevVerified = collectVerifiedMap(extraction);
  const rawPayload = buildRawPayload(extraction, targetKey, nextValue);
  const revalidated = applyReviewGuards(validateOcrExtraction(extraction.docType, rawPayload));

  const updated = mapFields(revalidated, (field, key) => {
    if (key === targetKey) {
      return {
        ...field,
        isVerified: !hasErrorWarning(field),
      };
    }
    const wasVerified = prevVerified.get(key) ?? false;
    return {
      ...field,
      isVerified: wasVerified && !hasErrorWarning(field),
    };
  });

  return updated as T;
}

export function toggleFieldVerified<T extends ValidatedOcrExtraction>(
  extraction: T,
  path: OcrFieldPath,
  verified: boolean,
): T {
  const targetKey = pathKey(path);
  return mapFields(extraction, (field, key) =>
    key === targetKey ? { ...field, isVerified: verified } : field,
  ) as T;
}

export function verifyAllWarnings<T extends ValidatedOcrExtraction>(extraction: T): T {
  return mapFields(extraction, (field) => {
    if (hasErrorWarning(field)) {
      return field;
    }
    const hasMissingWarning = field.warnings.some((w) => w.code === 'MISSING_VALUE');
    if (hasMissingWarning && field.value === null) {
      return field;
    }
    if (field.warnings.length > 0 || field.confidence === 'low') {
      return { ...field, isVerified: true };
    }
    return field;
  }) as T;
}

function emptyField<T>(value: T | null = null): RawOcrField<T> {
  return { value, rawText: null, confidence: 'high' };
}

export function addExtractionRow<T extends ValidatedOcrExtraction>(extraction: T): T {
  if (
    extraction.docType === 'ORDER_MIX_DESIGN' ||
    extraction.docType === 'PRE_POUR_DISPATCH_CHECKLIST'
  ) {
    return extraction;
  }

  const prevVerified = collectVerifiedMap(extraction);
  const raw = buildRawPayload(extraction);

  if (extraction.docType === 'BATCH_TICKET_TRUCKS') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      ticketNumber: emptyField(),
      plateNumber: emptyField(),
      driverName: emptyField(),
      deliveredVolumeM3: emptyField(),
      concreteGrade: emptyField(),
      departureTime: emptyField(),
      batchPlantName: emptyField(),
    });
    raw.rows = rows;
  } else if (extraction.docType === 'FRESH_CONCRETE_LOG') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      plateNumber: emptyField(),
      initialSlumpMm: emptyField(),
      finalSlumpMm: emptyField(),
      concreteTempC: emptyField(),
      ambientTempC: emptyField(),
      waterAddedLiters: emptyField('0'),
      additiveCode: emptyField(),
      additiveAmountLiters: emptyField(),
      isRejected: emptyField(false),
      rejectionReason: emptyField(),
    });
    raw.rows = rows;
  } else if (extraction.docType === 'LAB_BREAK_SHEET') {
    const specimens = Array.isArray(raw.specimens) ? (raw.specimens as unknown[]) : [];
    specimens.push({
      index: specimens.length + 1,
      weightKg: emptyField(),
      breakingLoadKn: emptyField(),
      reportedStrengthMpa: emptyField(),
    });
    raw.specimens = specimens;
  } else if (extraction.docType === 'SITE_SAMPLING_LOG') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      sampleCode: emptyField(),
      plateNumber: emptyField(),
      specimenShape: emptyField('CUBE'),
      cubeCount: emptyField('9'),
      locationName: emptyField(),
      ambientTempC: emptyField(),
      weatherCondition: emptyField(),
      collectedAtTime: emptyField(),
      placedOnLevelSurface: emptyField(true),
      protectedUnderNylon: emptyField(true),
      withSupervisionLab: emptyField(true),
      isPreAdditionWitnessSample: emptyField(false),
      supervisionLabErrorObserved: emptyField(false),
      supervisionLabErrorNote: emptyField(),
      notes: emptyField(),
    });
    raw.rows = rows;
  } else if (extraction.docType === 'LAB_DAILY_BREAK_LOG') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      sampleCode: emptyField(),
      specimenShape: emptyField('CUBE'),
      ageDays: emptyField('28'),
      specimenIndex: emptyField(rows.length + 1),
      weightKg: emptyField(),
      breakingLoadKn: emptyField(),
      reportedStrengthMpa: emptyField(),
      notes: emptyField(),
    });
    raw.rows = rows;
  } else if (extraction.docType === 'SITE_FINAL_REPORT') {
    const additives = Array.isArray(raw.additivesUsed) ? (raw.additivesUsed as unknown[]) : [];
    additives.push({
      code: emptyField(),
      name: emptyField(),
      amount: emptyField('0'),
      unit: emptyField('liter'),
    });
    raw.additivesUsed = additives;
  } else if (extraction.docType === 'DISPATCH_SCHEDULE') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      rowNumber: rows.length + 1,
      customerNameAndCode: emptyField(),
      address: emptyField(),
      salesperson: emptyField(),
      volumeM3: emptyField(),
      cementContentKgM3: emptyField(),
      concreteGrade: emptyField('C30'),
      dischargeMethod: emptyField('P4'),
      pourStage: emptyField(),
      scheduledTime: emptyField(),
      notes: emptyField(),
    });
    raw.rows = rows;
  } else if (extraction.docType === 'PROJECT_BREAK_LEDGER') {
    const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]) : [];
    rows.push({
      sampleNumber: emptyField(),
      isCancelledRow: emptyField(false),
      samplingDateJalali: emptyField(),
      technicianName: emptyField(),
      customerNameOrCode: emptyField(),
      projectAddress: emptyField(),
      concreteGrade: emptyField('C30'),
      cementContentKgM3: emptyField(),
      pourSection: emptyField(),
      day7DateJalali: emptyField(),
      day7WeightKg: emptyField(),
      day7LoadKn: emptyField(),
      day28DateJalali: emptyField(),
      day28Weight1Kg: emptyField(),
      day28Weight2Kg: emptyField(),
      day28Load1Kn: emptyField(),
      day28Load2Kn: emptyField(),
    });
    raw.rows = rows;
  }

  const revalidated = applyReviewGuards(validateOcrExtraction(extraction.docType, raw));
  return mapFields(revalidated, (field, key) => ({
    ...field,
    isVerified: (prevVerified.get(key) ?? false) && !hasErrorWarning(field),
  })) as T;
}

export function removeExtractionRow<T extends ValidatedOcrExtraction>(
  extraction: T,
  rowIndex: number,
): T {
  if (
    extraction.docType === 'ORDER_MIX_DESIGN' ||
    extraction.docType === 'PRE_POUR_DISPATCH_CHECKLIST'
  ) {
    return extraction;
  }

  if (extraction.docType === 'BATCH_TICKET_TRUCKS') {
    const nextRows: BatchTicketTruckRow[] = extraction.rows.filter((_, idx) => idx !== rowIndex);
    return { ...extraction, rows: nextRows } as T;
  }

  if (extraction.docType === 'FRESH_CONCRETE_LOG') {
    const nextRows: FreshConcreteLogRow[] = extraction.rows.filter((_, idx) => idx !== rowIndex);
    return applyReviewGuards({ ...extraction, rows: nextRows }) as T;
  }

  if (extraction.docType === 'SITE_SAMPLING_LOG') {
    return {
      ...extraction,
      rows: extraction.rows.filter((_, idx) => idx !== rowIndex),
    } as T;
  }

  if (extraction.docType === 'LAB_DAILY_BREAK_LOG') {
    return {
      ...extraction,
      rows: extraction.rows.filter((_, idx) => idx !== rowIndex),
    } as T;
  }

  if (extraction.docType === 'SITE_FINAL_REPORT') {
    return {
      ...extraction,
      additivesUsed: extraction.additivesUsed.filter((_, idx) => idx !== rowIndex),
    } as T;
  }

  if (extraction.docType === 'DISPATCH_SCHEDULE') {
    const nextRows: DispatchScheduleRow[] = extraction.rows
      .filter((_, idx) => idx !== rowIndex)
      .map((row, idx) => ({ ...row, rowNumber: idx + 1 }));
    return { ...extraction, rows: nextRows } as T;
  }

  if (extraction.docType === 'PROJECT_BREAK_LEDGER') {
    const nextRows: ProjectBreakLedgerRow[] = extraction.rows.filter((_, idx) => idx !== rowIndex);
    return { ...extraction, rows: nextRows } as T;
  }

  const nextSpecimens: LabBreakSpecimenRow[] = extraction.specimens
    .filter((_, idx) => idx !== rowIndex)
    .map((sp, idx) => ({ ...sp, index: idx + 1 }));
  return { ...extraction, specimens: nextSpecimens } as T;
}
