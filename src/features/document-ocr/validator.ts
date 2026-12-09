import { getYear } from 'date-fns-jalali';
import { computeStrengthMpaFromLoad } from '@/features/site-reports/utils/qcCalculations';
import { parseNumericInput } from '@/features/site-reports/validation/persianNumber';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import type {
  BatchTicketTruckRow,
  BatchTicketTrucksExtraction,
  DispatchScheduleExtraction,
  DispatchScheduleRow,
  FreshConcreteLogExtraction,
  FreshConcreteLogRow,
  LabBreakSheetExtraction,
  LabBreakSpecimenRow,
  LabDailyBreakLogExtraction,
  LabDailyBreakRow,
  OcrConfidence,
  OcrDocumentType,
  OcrExtractedField,
  OcrFieldWarning,
  OcrReviewSummary,
  OrderMixDesignExtraction,
  PrePourDispatchChecklistExtraction,
  ProjectBreakLedgerExtraction,
  ProjectBreakLedgerRow,
  RawBatchTicketTrucksPayload,
  RawDispatchSchedulePayload,
  RawFreshConcreteLogPayload,
  RawLabBreakSheetPayload,
  RawLabDailyBreakLogPayload,
  RawOcrField,
  RawOrderMixDesignPayload,
  RawPrePourDispatchChecklistPayload,
  RawProjectBreakLedgerPayload,
  RawSiteFinalReportPayload,
  RawSiteSamplingLogPayload,
  SiteFinalReportAdditiveRow,
  SiteFinalReportExtraction,
  SiteSamplingLogExtraction,
  SiteSamplingLogRow,
  ValidatedExtractionByType,
  ValidatedOcrExtraction,
} from './types';

function normalizeConfidence(raw?: string | null): OcrConfidence {
  if (raw === 'high' || raw === 'medium' || raw === 'low') {
    return raw;
  }
  return 'low';
}

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

function asRawField<T>(input: unknown): RawOcrField<T> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  return input as RawOcrField<T>;
}

const UNIT_TOKENS_REGEX =
  /(?:kg\/m3|kg\/m³|m3|m³|mpa|kn|mm|cm|liters?|litres?|°c|degc|celsius|w\/c|کیلوگرم\s*بر\s*متر\s*مکعب|متر\s*مکعب|مترمکعب|مگاپاسکال|کیلونیوتن|کیلوگرم|میلی‌?متر|سانتی‌?متر|درجه\s*سانتی‌?گراد|درجه|سانتی‌گراد|لیتر|روز)/gi;

function stripMessyUnits(raw: string): string {
  return raw
    .replace(UNIT_TOKENS_REGEX, ' ')
    .replace(/[~≈]/g, '')
    .trim();
}

function missingWarning(labelFa: string): OcrFieldWarning {
  return {
    code: 'MISSING_VALUE',
    severity: 'warning',
    messageFa: `مقدار «${labelFa}» استخراج نشد یا خالی است؛ لطفاً بررسی و تکمیل کنید.`,
  };
}

function makeStringField(
  rawInput: unknown,
  labelFa: string,
  options: { optional?: boolean } = {},
): OcrExtractedField<string> {
  const raw = asRawField<string>(rawInput);
  const rawText = raw.rawText != null ? String(raw.rawText).trim() || null : null;
  const candidate =
    raw.value !== undefined && raw.value !== null
      ? String(raw.value).trim()
      : rawText ?? '';
  const value = candidate.length > 0 ? candidate : null;
  const confidence =
    value === null
      ? options.optional
        ? raw.confidence != null
          ? normalizeConfidence(raw.confidence)
          : 'high'
        : 'low'
      : normalizeConfidence(raw.confidence);
  const warnings: OcrFieldWarning[] = [];

  if (value === null && !options.optional) {
    warnings.push(missingWarning(labelFa));
  }

  return {
    value,
    rawText: rawText ?? value,
    confidence,
    warnings,
    isVerified: false,
  };
}

function makeBooleanField(
  rawInput: unknown,
  defaultValue = false,
): OcrExtractedField<boolean> {
  const raw = asRawField<boolean | string>(rawInput);
  const rawText = raw.rawText != null ? String(raw.rawText).trim() || null : null;
  let value: boolean | null = null;

  if (typeof raw.value === 'boolean') {
    value = raw.value;
  } else if (typeof raw.value === 'string') {
    const lower = raw.value.trim().toLowerCase();
    if (['true', '1', 'yes', 'بله', 'رد', 'rejected'].includes(lower)) value = true;
    else if (['false', '0', 'no', 'خیر', 'تأیید', 'accepted'].includes(lower)) value = false;
  }

  if (value === null) {
    value = defaultValue;
  }

  return {
    value,
    rawText,
    confidence: normalizeConfidence(raw.confidence),
    warnings: [],
    isVerified: false,
  };
}

function makeNumericField(
  rawInput: unknown,
  labelFa: string,
  options: {
    unit: string;
    precision?: number;
    allowNegative?: boolean;
    optional?: boolean;
  },
): OcrExtractedField<number> {
  const raw = asRawField<number | string>(rawInput);
  const rawText =
    raw.rawText != null
      ? String(raw.rawText)
      : raw.value !== undefined && raw.value !== null
        ? String(raw.value)
        : null;

  const sourceCandidate =
    raw.value !== undefined && raw.value !== null && String(raw.value).trim() !== ''
      ? String(raw.value)
      : rawText ?? '';

  const cleaned = stripMessyUnits(sourceCandidate);
  const warnings: OcrFieldWarning[] = [];

  if (!cleaned) {
    if (!options.optional) {
      warnings.push(missingWarning(labelFa));
    }
    return {
      value: null,
      rawText,
      confidence: options.optional
        ? raw.confidence != null
          ? normalizeConfidence(raw.confidence)
          : 'high'
        : 'low',
      numeric: null,
      warnings,
      isVerified: false,
    };
  }

  try {
    const numeric = parseNumericInput(cleaned, {
      unit: options.unit,
      precision: options.precision,
      allowNegative: options.allowNegative ?? false,
      isVerified: false,
    });
    const parsedNum = Number(numeric.normalizedValue);
    if (!Number.isFinite(parsedNum)) {
      throw new Error('Non-finite numeric result');
    }

    return {
      value: parsedNum,
      rawText,
      confidence: normalizeConfidence(raw.confidence),
      numeric,
      warnings,
      isVerified: false,
    };
  } catch {
    warnings.push({
      code: 'INVALID_NUMERIC',
      severity: 'error',
      messageFa: `مقدار عددی «${labelFa}» نامعتبر است («${rawText ?? cleaned}»). لطفاً عدد صحیح یا اعشاری وارد کنید.`,
    });
    return {
      value: null,
      rawText,
      confidence: 'low',
      numeric: null,
      warnings,
      isVerified: false,
    };
  }
}

function checkSlumpRange(field: OcrExtractedField<number>, labelFa: string): void {
  if (field.value === null) return;
  if (field.value < 0 || field.value > 300) {
    field.warnings.push({
      code: 'SLUMP_OUT_OF_RANGE',
      severity: 'warning',
      messageFa: `مقدار ${labelFa} (${toPersianNumber(field.value)} mm) خارج از بازه منطقی ۰ تا ۳۰۰ میلی‌متر است.`,
    });
  }
}

function checkConcreteTemp(field: OcrExtractedField<number>): void {
  if (field.value === null) return;
  if (field.value < 5 || field.value > 45) {
    field.warnings.push({
      code: 'CONCRETE_TEMP_OUT_OF_RANGE',
      severity: 'warning',
      messageFa: `دمای بتن (${toPersianNumber(field.value)} °C) خارج از بازه ایمن ۵ تا ۴۵ درجه است (محدوده استاندارد: ۱۰ تا ۳۲ درجه سانتی‌گراد).`,
    });
  }
}

function checkAmbientTemp(field: OcrExtractedField<number>): void {
  if (field.value === null) return;
  if (field.value < -15 || field.value > 55) {
    field.warnings.push({
      code: 'AMBIENT_TEMP_OUT_OF_RANGE',
      severity: 'warning',
      messageFa: `دمای محیط (${toPersianNumber(field.value)} °C) خارج از بازه متعارف ۱۵- تا ۵۵ درجه سانتی‌گراد است.`,
    });
  }
}

function checkWaterAdded(field: OcrExtractedField<number>): void {
  if (field.value === null) return;
  if (field.value < 0) {
    field.warnings.push({
      code: 'WATER_ADDED_NEGATIVE',
      severity: 'error',
      messageFa: 'مقدار آب اضافه‌شده نمی‌تواند منفی باشد.',
    });
  } else if (field.value > 0) {
    field.warnings.push({
      code: 'ISIRI_6044_WATER_ADDED',
      severity: 'warning',
      messageFa: `افزودن ${toPersianNumber(field.value)} لیتر آب در محل پروژه ثبت شده است (هشدار استاندارد ملی ۶۰۴۴: نیازمند بررسی و ثبت مجوز/نمونه شاهد).`,
    });
  }
}

function checkWaterCementRatio(field: OcrExtractedField<number>): void {
  if (field.value === null) return;
  if (field.value < 0.25 || field.value > 0.8) {
    field.warnings.push({
      code: 'WC_RATIO_OUT_OF_RANGE',
      severity: 'warning',
      messageFa: `نسبت آب به سیمان (${toPersianNumber(field.value)}) خارج از بازه معمول ۰٫۲۵ تا ۰٫۸۰ است.`,
    });
  }
}

function normalizeSpecimenShape(rawInput: unknown): OcrExtractedField<'CUBE' | 'CYLINDER'> {
  const raw = asRawField<string>(rawInput);
  const rawText = raw.rawText != null ? String(raw.rawText).trim() || null : null;
  const candidate = (raw.value ?? rawText ?? '').toString().trim().toUpperCase();

  let value: 'CUBE' | 'CYLINDER' | null = null;
  if (candidate === 'CUBE' || candidate.includes('مکعب')) {
    value = 'CUBE';
  } else if (candidate === 'CYLINDER' || candidate.includes('استوان')) {
    value = 'CYLINDER';
  }

  const warnings: OcrFieldWarning[] = [];
  if (value === null) {
    warnings.push(missingWarning('شکل قالب نمونه'));
  }

  return {
    value,
    rawText: rawText ?? (raw.value != null ? String(raw.value) : null),
    confidence: value === null ? 'low' : normalizeConfidence(raw.confidence),
    warnings,
    isVerified: false,
  };
}

function validateOrderMixDesign(rawPayload: unknown): OrderMixDesignExtraction {
  const payload = asRecord(rawPayload) as RawOrderMixDesignPayload;

  const targetStrengthMpa = makeNumericField(payload.targetStrengthMpa, 'مقاومت هدف', {
    unit: 'MPa',
  });
  const requiredVolumeM3 = makeNumericField(payload.requiredVolumeM3, 'حجم سفارش', {
    unit: 'm³',
  });
  const targetSlumpMm = makeNumericField(payload.targetSlumpMm, 'اسلامپ هدف', {
    unit: 'mm',
    allowNegative: true,
  });
  const maxAggregateSizeMm = makeNumericField(payload.maxAggregateSizeMm, 'حداکثر اندازه سنگدانه', {
    unit: 'mm',
  });
  const cementContentKgM3 = makeNumericField(payload.cementContentKgM3, 'عیار سیمان', {
    unit: 'kg/m³',
  });
  const waterCementRatio = makeNumericField(payload.waterCementRatio, 'نسبت آب به سیمان', {
    unit: 'ratio',
  });

  checkSlumpRange(targetSlumpMm, 'اسلامپ هدف');
  checkWaterCementRatio(waterCementRatio);

  return {
    docType: 'ORDER_MIX_DESIGN',
    customerName: makeStringField(payload.customerName, 'نام کارفرما'),
    projectName: makeStringField(payload.projectName, 'نام پروژه'),
    concreteGrade: makeStringField(payload.concreteGrade, 'رده بتن'),
    targetStrengthMpa,
    requiredVolumeM3,
    targetSlumpMm,
    maxAggregateSizeMm,
    cementContentKgM3,
    waterCementRatio,
    mixCode: makeStringField(payload.mixCode, 'کد طرح اختلاط'),
    scheduledDateJalali: makeStringField(payload.scheduledDateJalali, 'تاریخ شمسی بتن‌ریزی'),
  };
}

function validateBatchTicketTrucks(rawPayload: unknown): BatchTicketTrucksExtraction {
  const payload = asRecord(rawPayload) as RawBatchTicketTrucksPayload;
  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];

  const rows: BatchTicketTruckRow[] = rawRows.map((row) => ({
    ticketNumber: makeStringField(row.ticketNumber, 'شماره بارنامه'),
    plateNumber: makeStringField(row.plateNumber, 'پلاک تراک'),
    driverName: makeStringField(row.driverName, 'نام راننده', { optional: true }),
    deliveredVolumeM3: makeNumericField(row.deliveredVolumeM3, 'حجم بار', { unit: 'm³' }),
    concreteGrade: makeStringField(row.concreteGrade, 'رده بتن'),
    departureTime: makeStringField(row.departureTime, 'ساعت خروج', { optional: true }),
    batchPlantName: makeStringField(row.batchPlantName, 'نام بچینگ', { optional: true }),
  }));

  return {
    docType: 'BATCH_TICKET_TRUCKS',
    rows,
  };
}

function validateFreshConcreteLog(rawPayload: unknown): FreshConcreteLogExtraction {
  const payload = asRecord(rawPayload) as RawFreshConcreteLogPayload;
  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];

  const rows: FreshConcreteLogRow[] = rawRows.map((row) => {
    const initialSlumpMm = makeNumericField(row.initialSlumpMm, 'اسلامپ اولیه', {
      unit: 'mm',
      allowNegative: true,
      optional: true,
    });
    const finalSlumpMm = makeNumericField(row.finalSlumpMm, 'اسلامپ نهایی', {
      unit: 'mm',
      allowNegative: true,
    });
    const concreteTempC = makeNumericField(row.concreteTempC, 'دمای بتن', {
      unit: '°C',
      allowNegative: true,
    });
    const ambientTempC = makeNumericField(row.ambientTempC, 'دمای محیط', {
      unit: '°C',
      allowNegative: true,
      optional: true,
    });
    const waterAddedLiters = makeNumericField(row.waterAddedLiters, 'آب اضافه‌شده', {
      unit: 'liter',
      allowNegative: true,
      optional: true,
    });
    const additiveAmountLiters = makeNumericField(row.additiveAmountLiters, 'مقدار افزودنی', {
      unit: 'liter',
      optional: true,
    });
    const isRejected = makeBooleanField(row.isRejected, false);
    const rejectionReason = makeStringField(row.rejectionReason, 'علت رد', {
      optional: isRejected.value !== true,
    });

    checkSlumpRange(initialSlumpMm, 'اسلامپ اولیه');
    checkSlumpRange(finalSlumpMm, 'اسلامپ نهایی');
    checkConcreteTemp(concreteTempC);
    checkAmbientTemp(ambientTempC);
    checkWaterAdded(waterAddedLiters);

    return {
      plateNumber: makeStringField(row.plateNumber, 'پلاک تراک'),
      initialSlumpMm,
      finalSlumpMm,
      concreteTempC,
      ambientTempC,
      waterAddedLiters,
      additiveCode: makeStringField(row.additiveCode, 'کد افزودنی', { optional: true }),
      additiveAmountLiters,
      isRejected,
      rejectionReason,
    };
  });

  return {
    docType: 'FRESH_CONCRETE_LOG',
    rows,
  };
}

function validateLabBreakSheet(rawPayload: unknown): LabBreakSheetExtraction {
  const payload = asRecord(rawPayload) as RawLabBreakSheetPayload;
  const specimenShape = normalizeSpecimenShape(payload.specimenShape);
  const shapeForCalc: 'CUBE' | 'CYLINDER' = specimenShape.value ?? 'CUBE';

  const rawSpecimens = Array.isArray(payload.specimens) ? payload.specimens : [];
  const specimens: LabBreakSpecimenRow[] = rawSpecimens.map((sp, i) => {
    const idxNum = typeof sp.index === 'number' && Number.isFinite(sp.index) ? sp.index : i + 1;
    const weightKg = makeNumericField(sp.weightKg, `وزن آزمونه #${toPersianNumber(idxNum)}`, {
      unit: 'kg',
      optional: true,
    });
    const breakingLoadKn = makeNumericField(
      sp.breakingLoadKn,
      `نیروی شکست آزمونه #${toPersianNumber(idxNum)}`,
      { unit: 'kN' },
    );
    const reportedStrengthMpa = makeNumericField(
      sp.reportedStrengthMpa,
      `مقاومت فشاری آزمونه #${toPersianNumber(idxNum)}`,
      { unit: 'MPa' },
    );

    if (breakingLoadKn.value !== null && breakingLoadKn.value > 0) {
      const computedMpa = computeStrengthMpaFromLoad(breakingLoadKn.value, shapeForCalc);
      if (reportedStrengthMpa.value !== null) {
        const diff = Math.abs(computedMpa - reportedStrengthMpa.value);
        if (diff > 1.5) {
          reportedStrengthMpa.warnings.push({
            code: 'STRENGTH_LOAD_MISMATCH',
            severity: 'error',
            messageFa: `مغایرت مقاومت ثبت‌شده (${toPersianNumber(reportedStrengthMpa.value)} MPa) با مقدار محاسبه‌شده از نیروی ${toPersianNumber(breakingLoadKn.value)} kN (${toPersianNumber(computedMpa)} MPa) بیش از ۱٫۵ MPa است.`,
          });
        }
      } else {
        const hasInvalidRawError = reportedStrengthMpa.warnings.some((w) => w.code === 'INVALID_NUMERIC');
        if (!hasInvalidRawError) {
          const computedNumeric = parseNumericInput(String(computedMpa), {
            unit: 'MPa',
            precision: 2,
            isVerified: false,
          });
          reportedStrengthMpa.value = computedMpa;
          reportedStrengthMpa.numeric = computedNumeric;
          reportedStrengthMpa.confidence =
            breakingLoadKn.confidence === 'high' ? 'medium' : breakingLoadKn.confidence;
          reportedStrengthMpa.warnings = [
            {
              code: 'STRENGTH_AUTO_COMPUTED_FROM_LOAD',
              severity: 'warning',
              messageFa: `مقاومت فشاری (${toPersianNumber(computedMpa)} MPa) به‌صورت خودکار از نیروی شکست ${toPersianNumber(breakingLoadKn.value)} kN محاسبه شد؛ لطفاً تأیید کنید.`,
            },
          ];
        }
      }
    }

    return {
      index: idxNum,
      weightKg,
      breakingLoadKn,
      reportedStrengthMpa,
    };
  });

  return {
    docType: 'LAB_BREAK_SHEET',
    sampleCode: makeStringField(payload.sampleCode, 'کد نمونه'),
    specimenShape,
    ageDays: makeNumericField(payload.ageDays, 'سن شکست', { unit: 'days', precision: 0 }),
    testDateJalali: makeStringField(payload.testDateJalali, 'تاریخ شمسی آزمایش', { optional: true }),
    machineCode: makeStringField(payload.machineCode, 'کد دستگاه جک', { optional: true }),
    operatorName: makeStringField(payload.operatorName, 'نام اپراتور', { optional: true }),
    specimens,
  };
}

function makeNullableBooleanField(
  rawInput: unknown,
  labelFa: string,
  options: { optional?: boolean } = {},
): OcrExtractedField<boolean> {
  const raw = asRawField<boolean | string>(rawInput);
  const rawText = raw.rawText != null ? String(raw.rawText).trim() || null : null;
  let value: boolean | null = null;

  if (typeof raw.value === 'boolean') {
    value = raw.value;
  } else if (typeof raw.value === 'string') {
    const lower = raw.value.trim().toLowerCase();
    if (['true', '1', 'yes', 'بله', '✓', '✔', 'دارد', 'تأیید'].includes(lower)) {
      value = true;
    } else if (['false', '0', 'no', 'خیر', '×', '✗', 'ندارد'].includes(lower)) {
      value = false;
    }
  }

  const warnings: OcrFieldWarning[] = [];
  if (value === null && !options.optional) {
    warnings.push({
      code: 'AMBIGUOUS_CHECKBOX',
      severity: 'warning',
      messageFa: `وضعیت تیک «${labelFa}» نامشخص است؛ لطفاً به‌صورت دستی بررسی کنید.`,
    });
  }

  return {
    value,
    rawText,
    confidence: value === null && !options.optional ? 'low' : normalizeConfidence(raw.confidence),
    warnings,
    isVerified: false,
  };
}

function makeStringArrayField(rawInput: unknown): OcrExtractedField<string[]> {
  const raw = asRawField<string[] | string>(rawInput);
  const rawText =
    raw.rawText != null
      ? String(raw.rawText).trim() || null
      : Array.isArray(raw.value)
        ? raw.value.join('، ')
        : typeof raw.value === 'string'
          ? raw.value
          : null;

  let value: string[] | null = null;
  if (Array.isArray(raw.value)) {
    value = raw.value.map((s) => String(s).trim()).filter(Boolean);
  } else if (typeof raw.value === 'string' && raw.value.trim()) {
    value = raw.value
      .split(/[،,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return {
    value,
    rawText,
    confidence: raw.confidence != null ? normalizeConfidence(raw.confidence) : 'high',
    warnings: [],
    isVerified: false,
  };
}

function applyLoadStrengthCrossCheck(
  breakingLoadKn: OcrExtractedField<number>,
  reportedStrengthMpa: OcrExtractedField<number>,
  shape: 'CUBE' | 'CYLINDER',
): void {
  if (breakingLoadKn.value === null || breakingLoadKn.value <= 0) return;

  const computedMpa = computeStrengthMpaFromLoad(breakingLoadKn.value, shape);
  if (reportedStrengthMpa.value !== null) {
    const diff = Math.abs(computedMpa - reportedStrengthMpa.value);
    if (diff > 1.5) {
      reportedStrengthMpa.warnings.push({
        code: 'STRENGTH_LOAD_MISMATCH',
        severity: 'error',
        messageFa: `مغایرت مقاومت ثبت‌شده (${toPersianNumber(reportedStrengthMpa.value)} MPa) با مقدار محاسبه‌شده از نیروی ${toPersianNumber(breakingLoadKn.value)} kN (${toPersianNumber(computedMpa)} MPa) بیش از ۱٫۵ MPa است.`,
      });
    }
  } else {
    const hasInvalidRawError = reportedStrengthMpa.warnings.some((w) => w.code === 'INVALID_NUMERIC');
    if (!hasInvalidRawError) {
      const computedNumeric = parseNumericInput(String(computedMpa), {
        unit: 'MPa',
        precision: 2,
        isVerified: false,
      });
      reportedStrengthMpa.value = computedMpa;
      reportedStrengthMpa.numeric = computedNumeric;
      reportedStrengthMpa.confidence =
        breakingLoadKn.confidence === 'high' ? 'medium' : breakingLoadKn.confidence;
      reportedStrengthMpa.warnings = [
        {
          code: 'STRENGTH_AUTO_COMPUTED_FROM_LOAD',
          severity: 'warning',
          messageFa: `مقاومت فشاری (${toPersianNumber(computedMpa)} MPa) به‌صورت خودکار از نیروی شکست ${toPersianNumber(breakingLoadKn.value)} kN محاسبه شد؛ لطفاً تأیید کنید.`,
        },
      ];
    }
  }
}

function validatePrePourDispatchChecklist(
  rawPayload: unknown,
): PrePourDispatchChecklistExtraction {
  const payload = asRecord(rawPayload) as RawPrePourDispatchChecklistPayload;
  const plannedMoldCount = makeNumericField(payload.plannedMoldCount, 'تعداد قالب اعزامی', {
    unit: 'count',
    precision: 0,
    allowNegative: true,
    optional: true,
  });

  if (plannedMoldCount.value !== null) {
    if (plannedMoldCount.value < 0) {
      plannedMoldCount.warnings.push({
        code: 'MOLD_COUNT_NEGATIVE',
        severity: 'error',
        messageFa: 'تعداد قالب اعزامی نمی‌تواند منفی باشد.',
      });
    } else if (plannedMoldCount.value === 0 || plannedMoldCount.value > 60) {
      plannedMoldCount.warnings.push({
        code: 'MOLD_COUNT_OUT_OF_RANGE',
        severity: 'warning',
        messageFa: `تعداد قالب اعزامی (${toPersianNumber(plannedMoldCount.value)}) خارج از بازه متعارف ۱ تا ۶۰ قالب است.`,
      });
    }
  }

  return {
    docType: 'PRE_POUR_DISPATCH_CHECKLIST',
    plannedMoldCount,
    checkedToolLabels: makeStringArrayField(payload.checkedToolLabels),
    plasticizerTypeAmount: makeStringField(payload.plasticizerTypeAmount, 'نوع و مقدار روان‌کننده', {
      optional: true,
    }),
    sectionType: makeStringField(payload.sectionType, 'مقطع سازه', { optional: true }),
    pumpLineLengthMeters: makeNumericField(payload.pumpLineLengthMeters, 'طول خط پمپ', {
      unit: 'm',
      optional: true,
    }),
    projectRepName: makeStringField(payload.projectRepName, 'نام نماینده پروژه', { optional: true }),
    requestedSlumpMm: makeNumericField(payload.requestedSlumpMm, 'اسلامپ درخواستی', {
      unit: 'mm',
      allowNegative: true,
      optional: true,
    }),
    factoryPrepConfirmed: makeNullableBooleanField(payload.factoryPrepConfirmed, 'آماده‌سازی کارخانه'),
    accessClear: makeNullableBooleanField(payload.accessClear, 'مسیر تردد باز'),
    vibratorReady: makeNullableBooleanField(payload.vibratorReady, 'آماده‌بودن ویبراتور'),
    safetyConfirmed: makeNullableBooleanField(payload.safetyConfirmed, 'ایمنی کارگاه'),
    initialGroutDiscarded: makeNullableBooleanField(payload.initialGroutDiscarded, 'دورریزی شیره اولیه'),
    vibrationBriefed: makeNullableBooleanField(payload.vibrationBriefed, 'تذکر ویبراسیون'),
    foremanSigned: makeNullableBooleanField(payload.foremanSigned, 'امضای سرپرست کارگاه'),
    notes: makeStringField(payload.notes, 'توضیحات', { optional: true }),
  };
}

function validateSiteSamplingLog(rawPayload: unknown): SiteSamplingLogExtraction {
  const payload = asRecord(rawPayload) as RawSiteSamplingLogPayload;
  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];

  const rows: SiteSamplingLogRow[] = rawRows.map((row) => {
    const sampleCode = makeStringField(row.sampleCode, 'کد نمونه');
    const cubeCount = makeNumericField(row.cubeCount, 'تعداد قالب', {
      unit: 'count',
      allowNegative: true,
    });
    if (cubeCount.value !== null) {
      if (cubeCount.value <= 0 || !Number.isInteger(cubeCount.value)) {
        cubeCount.warnings.push({
          code: 'CUBE_COUNT_INVALID',
          severity: 'error',
          messageFa: 'تعداد قالب باید عدد صحیح بزرگ‌تر از صفر باشد.',
        });
      } else if (cubeCount.value < 3 || cubeCount.value > 30 || cubeCount.value % 3 !== 0) {
        cubeCount.warnings.push({
          code: 'CUBE_COUNT_NON_STANDARD',
          severity: 'warning',
          messageFa: `تعداد قالب (${toPersianNumber(cubeCount.value)}) خارج از رویه استاندارد مضرب ۳ (۳ تا ۳۰ قالب) است.`,
        });
      }
    }

    const ambientTempC = makeNumericField(row.ambientTempC, 'دمای محیط', {
      unit: '°C',
      allowNegative: true,
      optional: true,
    });
    checkAmbientTemp(ambientTempC);

    const supervisionLabErrorObserved = makeBooleanField(row.supervisionLabErrorObserved, false);
    const supervisionLabErrorNote = makeStringField(row.supervisionLabErrorNote, 'شرح خطای نظارت', {
      optional: true,
    });
    if (supervisionLabErrorObserved.value === true && !supervisionLabErrorNote.value) {
      supervisionLabErrorNote.warnings.push({
        code: 'ISIRI_6044_ERROR_NOTE_REQUIRED',
        severity: 'warning',
        messageFa: 'خطای آزمایشگاه نظارت علامت خورده است؛ لطفاً شرح خطا را ثبت کنید.',
      });
    }

    return {
      sampleCode,
      plateNumber: makeStringField(row.plateNumber, 'پلاک تراک'),
      specimenShape: normalizeSpecimenShape(row.specimenShape),
      cubeCount,
      locationName: makeStringField(row.locationName, 'محل / عضو سازه‌ای', { optional: true }),
      ambientTempC,
      weatherCondition: makeStringField(row.weatherCondition, 'شرایط جوی', { optional: true }),
      collectedAtTime: makeStringField(row.collectedAtTime, 'ساعت نمونه‌گیری', { optional: true }),
      placedOnLevelSurface: makeBooleanField(row.placedOnLevelSurface, true),
      protectedUnderNylon: makeBooleanField(row.protectedUnderNylon, true),
      withSupervisionLab: makeBooleanField(row.withSupervisionLab, true),
      isPreAdditionWitnessSample: makeBooleanField(row.isPreAdditionWitnessSample, false),
      supervisionLabErrorObserved,
      supervisionLabErrorNote,
      notes: makeStringField(row.notes, 'توضیحات', { optional: true }),
    };
  });

  return {
    docType: 'SITE_SAMPLING_LOG',
    rows,
  };
}

const STANDARD_BREAK_AGES = new Set([3, 7, 14, 28, 56, 90]);

function validateLabDailyBreakLog(rawPayload: unknown): LabDailyBreakLogExtraction {
  const payload = asRecord(rawPayload) as RawLabDailyBreakLogPayload;
  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];

  const rows: LabDailyBreakRow[] = rawRows.map((row, idx) => {
    const specimenShape = normalizeSpecimenShape(row.specimenShape);
    const shapeForCalc: 'CUBE' | 'CYLINDER' = specimenShape.value ?? 'CUBE';

    const ageDays = makeNumericField(row.ageDays, 'سن شکست', {
      unit: 'days',
      precision: 0,
      allowNegative: true,
    });
    if (ageDays.value !== null) {
      if (ageDays.value <= 0 || ageDays.value > 365) {
        ageDays.warnings.push({
          code: 'AGE_DAYS_INVALID',
          severity: 'error',
          messageFa: `سن شکست (${toPersianNumber(ageDays.value)} روز) باید بین ۱ تا ۳۶۵ روز باشد.`,
        });
      } else if (!STANDARD_BREAK_AGES.has(ageDays.value)) {
        ageDays.warnings.push({
          code: 'AGE_DAYS_NON_STANDARD',
          severity: 'warning',
          messageFa: `سن شکست ${toPersianNumber(ageDays.value)} روز جزو سنین استاندارد (۳، ۷، ۱۴، ۲۸، ۵۶، ۹۰) نیست.`,
        });
      }
    }

    const weightKg = makeNumericField(row.weightKg, 'وزن نمونه', {
      unit: 'kg',
      allowNegative: true,
      optional: true,
    });
    if (weightKg.value !== null) {
      if (weightKg.value <= 0) {
        weightKg.warnings.push({
          code: 'WEIGHT_INVALID',
          severity: 'error',
          messageFa: 'وزن نمونه باید مثبت باشد.',
        });
      } else if (weightKg.value < 4 || weightKg.value > 16) {
        weightKg.warnings.push({
          code: 'WEIGHT_OUT_OF_RANGE',
          severity: 'warning',
          messageFa: `وزن نمونه (${toPersianNumber(weightKg.value)} kg) خارج از بازه متعارف ۴ تا ۱۶ کیلوگرم است.`,
        });
      }
    }

    const breakingLoadKn = makeNumericField(row.breakingLoadKn, 'نیروی شکست', { unit: 'kN' });
    const reportedStrengthMpa = makeNumericField(row.reportedStrengthMpa, 'مقاومت فشاری', {
      unit: 'MPa',
    });
    applyLoadStrengthCrossCheck(breakingLoadKn, reportedStrengthMpa, shapeForCalc);

    const specimenIndex = makeNumericField(
      row.specimenIndex ?? { value: idx + 1, confidence: 'high' },
      'شماره آزمونه',
      { unit: 'index', precision: 0, optional: true },
    );

    return {
      sampleCode: makeStringField(row.sampleCode, 'کد نمونه'),
      specimenShape,
      ageDays,
      specimenIndex,
      weightKg,
      breakingLoadKn,
      reportedStrengthMpa,
      notes: makeStringField(row.notes, 'توضیحات', { optional: true }),
    };
  });

  return {
    docType: 'LAB_DAILY_BREAK_LOG',
    testDateJalali: makeStringField(payload.testDateJalali, 'تاریخ شمسی آزمایش', { optional: true }),
    operatorName: makeStringField(payload.operatorName, 'نام اپراتور', { optional: true }),
    machineCode: makeStringField(payload.machineCode, 'کد دستگاه جک', { optional: true }),
    rows,
  };
}

function validateSiteFinalReport(rawPayload: unknown): SiteFinalReportExtraction {
  const payload = asRecord(rawPayload) as RawSiteFinalReportPayload;

  const deliveredVolumeM3 = makeNumericField(payload.deliveredVolumeM3, 'حجم کل تحویل‌شده', {
    unit: 'm³',
    allowNegative: true,
  });
  if (deliveredVolumeM3.value !== null) {
    if (deliveredVolumeM3.value < 0) {
      deliveredVolumeM3.warnings.push({
        code: 'DELIVERED_VOLUME_NEGATIVE',
        severity: 'error',
        messageFa: 'حجم بتن تحویل‌شده نمی‌تواند منفی باشد.',
      });
    } else if (deliveredVolumeM3.value === 0 || deliveredVolumeM3.value > 2000) {
      deliveredVolumeM3.warnings.push({
        code: 'DELIVERED_VOLUME_OUT_OF_RANGE',
        severity: 'warning',
        messageFa: `حجم کل تحویل‌شده (${toPersianNumber(deliveredVolumeM3.value)} m³) نیازمند بررسی مجدد است.`,
      });
    }
  }

  const emptyCylindersCount = makeNumericField(
    payload.emptyCylindersCount,
    'تعداد قالب خالی عودت‌شده',
    { unit: 'count', precision: 0, allowNegative: true, optional: true },
  );
  if (emptyCylindersCount.value !== null) {
    if (emptyCylindersCount.value < 0 || !Number.isInteger(emptyCylindersCount.value)) {
      emptyCylindersCount.warnings.push({
        code: 'EMPTY_CYLINDERS_INVALID',
        severity: 'error',
        messageFa: 'تعداد قالب خالی عودت‌شده باید عدد صحیح نامنفی باشد.',
      });
    }
  }

  const rawAdditives = Array.isArray(payload.additivesUsed) ? payload.additivesUsed : [];
  const additivesUsed: SiteFinalReportAdditiveRow[] = rawAdditives.map((add) => {
    const amount = makeNumericField(add.amount, 'مقدار افزودنی', {
      unit: 'liter',
      allowNegative: true,
    });
    if (amount.value !== null && amount.value < 0) {
      amount.warnings.push({
        code: 'ADDITIVE_AMOUNT_NEGATIVE',
        severity: 'error',
        messageFa: 'مقدار افزودنی نمی‌تواند منفی باشد.',
      });
    }
    return {
      code: makeStringField(add.code, 'کد افزودنی'),
      name: makeStringField(add.name, 'نام افزودنی', { optional: true }),
      amount,
      unit: makeStringField(add.unit, 'واحد', { optional: true }),
    };
  });

  return {
    docType: 'SITE_FINAL_REPORT',
    deliveredVolumeM3,
    emptyCylindersCount,
    curingExplained: makeBooleanField(payload.curingExplained, false),
    supervisionErrorsSummary: makeStringField(
      payload.supervisionErrorsSummary,
      'خلاصه خطاهای نظارت',
      { optional: true },
    ),
    personnelFaultsSummary: makeStringField(
      payload.personnelFaultsSummary,
      'خلاصه قصور پرسنل',
      { optional: true },
    ),
    reportText: makeStringField(payload.reportText, 'متن گزارش نهایی'),
    additivesUsed,
  };
}

function validateDispatchSchedule(rawPayload: unknown): DispatchScheduleExtraction {
  const payload = asRecord(rawPayload) as RawDispatchSchedulePayload;
  const scheduleDateJalali = makeStringField(payload.scheduleDateJalali, 'تاریخ برنامه');
  const shiftLabel = makeStringField(payload.shiftLabel, 'شیفت / بار', { optional: true });
  const totalVolumeM3 = makeNumericField(payload.totalVolumeM3, 'متراژ کل', {
    unit: 'm³',
    precision: 2,
    optional: true,
  });

  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];
  const rows: DispatchScheduleRow[] = rawRows.map((rawRow, idx) => {
    const r = asRecord(rawRow);
    const rowNumberRaw = Number(r.rowNumber);
    const rowNumber = Number.isFinite(rowNumberRaw) && rowNumberRaw > 0 ? Math.trunc(rowNumberRaw) : idx + 1;

    const volumeM3 = makeNumericField(r.volumeM3, 'متراژ', { unit: 'm³', precision: 2 });
    if (volumeM3.value !== null && volumeM3.value <= 0) {
      volumeM3.warnings.push({
        code: 'VOLUME_NON_POSITIVE',
        severity: 'error',
        messageFa: 'متراژ سفارش باید بیشتر از صفر باشد.',
      });
    } else if (volumeM3.value !== null && volumeM3.value > 1000) {
      volumeM3.warnings.push({
        code: 'VOLUME_HIGH',
        severity: 'warning',
        messageFa: `متراژ ${toPersianNumber(volumeM3.value)} مترمکعب غیرمعمول است؛ لطفاً بررسی کنید.`,
      });
    }

    const cementContentKgM3 = makeNumericField(r.cementContentKgM3, 'عیار بتن', {
      unit: 'kg/m³',
      precision: 0,
    });
    if (cementContentKgM3.value !== null && (cementContentKgM3.value < 200 || cementContentKgM3.value > 600)) {
      cementContentKgM3.warnings.push({
        code: 'CEMENT_OUT_OF_RANGE',
        severity: 'warning',
        messageFa: `عیار سیمان ${toPersianNumber(cementContentKgM3.value)} خارج از بازه متداول ۲۰۰ تا ۶۰۰ است.`,
      });
    }

    const concreteGrade = makeStringField(r.concreteGrade, 'رده مقاومتی');
    if (concreteGrade.value) {
      concreteGrade.value = concreteGrade.value.toUpperCase().replace(/\s+/g, '');
    }

    return {
      rowNumber,
      customerNameAndCode: makeStringField(r.customerNameAndCode, 'مشتری'),
      address: makeStringField(r.address, 'آدرس'),
      salesperson: makeStringField(r.salesperson, 'بازاریاب', { optional: true }),
      volumeM3,
      cementContentKgM3,
      concreteGrade,
      dischargeMethod: makeStringField(r.dischargeMethod, 'نحوه تخلیه'),
      pourStage: makeStringField(r.pourStage, 'مرحله بتن‌ریزی'),
      scheduledTime: makeStringField(r.scheduledTime, 'ساعت'),
      notes: makeStringField(r.notes, 'توضیحات', { optional: true }),
    };
  });

  if (totalVolumeM3.value !== null && rows.length > 0) {
    const sum = rows.reduce((acc, row) => acc + (row.volumeM3.value ?? 0), 0);
    if (Math.abs(sum - totalVolumeM3.value) > 0.5) {
      totalVolumeM3.warnings.push({
        code: 'TOTAL_VOLUME_MISMATCH',
        severity: 'warning',
        messageFa: `جمع متراژ ردیف‌ها (${toPersianNumber(Number(sum.toFixed(2)))}) با متراژ کل درج‌شده (${toPersianNumber(totalVolumeM3.value)}) اختلاف دارد.`,
      });
    }
  }

  return {
    docType: 'DISPATCH_SCHEDULE',
    scheduleDateJalali,
    shiftLabel,
    totalVolumeM3,
    rows,
  };
}

const DITTO_REGEX = /^(?:["'«»〃~،,]{1,2}|همان)$/;
const DASH_ONLY_REGEX = /^[\s\-—–_]+$/;

function isDittoToken(value?: string | null): boolean {
  if (!value) return false;
  return DITTO_REGEX.test(value.trim());
}

function isDashOnly(value?: string | null): boolean {
  if (!value) return false;
  return DASH_ONLY_REGEX.test(value.trim());
}

function rawFieldText(rawInput: unknown): string | null {
  const raw = asRawField<unknown>(rawInput);
  if (raw.value !== undefined && raw.value !== null && String(raw.value).trim() !== '') {
    return String(raw.value).trim();
  }
  if (raw.rawText !== undefined && raw.rawText !== null && String(raw.rawText).trim() !== '') {
    return String(raw.rawText).trim();
  }
  return null;
}

function emptyOptionalString(): OcrExtractedField<string> {
  return { value: null, rawText: null, confidence: 'high', warnings: [], isVerified: false };
}

function emptyOptionalNumber(unit: string): OcrExtractedField<number> {
  return {
    value: null,
    rawText: null,
    confidence: 'high',
    numeric: null,
    warnings: [],
    isVerified: false,
  };
}

function validateBreakLoadField(
  rawInput: unknown,
  labelFa: string,
): OcrExtractedField<number> {
  const field = makeNumericField(rawInput, labelFa, {
    unit: 'kN',
    precision: 1,
    optional: true,
  });
  if (field.value !== null) {
    if (field.value <= 0) {
      field.warnings.push({
        code: 'LOAD_NON_POSITIVE',
        severity: 'error',
        messageFa: `مقدار ${labelFa} باید بیشتر از صفر باشد.`,
      });
    } else if (field.value < 100 || field.value > 3000) {
      field.warnings.push({
        code: 'LOAD_OUT_OF_RANGE',
        severity: 'warning',
        messageFa: `${labelFa} (${toPersianNumber(field.value)} kN) خارج از بازه متداول ۱۰۰ تا ۳۰۰۰ کیلونیوتن است.`,
      });
    }
  }
  return field;
}

function validateSpecimenWeightField(
  rawInput: unknown,
  labelFa: string,
): OcrExtractedField<number> {
  const field = makeNumericField(rawInput, labelFa, {
    unit: 'kg',
    precision: 2,
    optional: true,
  });
  if (field.value !== null && (field.value < 4 || field.value > 15)) {
    field.warnings.push({
      code: 'WEIGHT_OUT_OF_RANGE',
      severity: 'warning',
      messageFa: `${labelFa} (${toPersianNumber(field.value)} kg) خارج از بازه متداول ۴ تا ۱۵ کیلوگرم است.`,
    });
  }
  return field;
}

function validateProjectBreakLedger(rawPayload: unknown): ProjectBreakLedgerExtraction {
  const payload = asRecord(rawPayload) as RawProjectBreakLedgerPayload;
  const pageNumber = makeStringField(payload.pageNumber, 'شماره صفحه', { optional: true });
  const currentJalaliYear = getYear(new Date());
  const defaultYearJalali = makeNumericField(payload.defaultYearJalali, 'سال شمسی پیش‌فرض', {
    unit: 'year',
    precision: 0,
    optional: true,
  });
  if (defaultYearJalali.value === null && defaultYearJalali.warnings.length === 0) {
    defaultYearJalali.value = currentJalaliYear;
  }

  const rawShape = asRawField<string>(payload.specimenShape);
  const shapeVal = String(rawShape.value ?? rawShape.rawText ?? 'CUBE').trim().toUpperCase();
  const normalizedShape: 'CUBE' | 'CYLINDER' =
    shapeVal.includes('CYL') || shapeVal.includes('استوانه') ? 'CYLINDER' : 'CUBE';
  const specimenShape: OcrExtractedField<'CUBE' | 'CYLINDER'> = {
    value: normalizedShape,
    rawText: rawShape.rawText != null ? String(rawShape.rawText) : normalizedShape,
    confidence: rawShape.confidence ? normalizeConfidence(rawShape.confidence) : 'high',
    warnings: [],
    isVerified: false,
  };

  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];
  let prevActiveRow: ProjectBreakLedgerRow | null = null;

  const rows: ProjectBreakLedgerRow[] = rawRows.map((rawRow) => {
    const r = asRecord(rawRow);
    const sampleNumber = makeStringField(r.sampleNumber, 'شماره نمونه');
    const explicitCancelled = makeBooleanField(r.isCancelledRow, false);

    const custText = rawFieldText(r.customerNameOrCode);
    const addrText = rawFieldText(r.projectAddress);
    const gradeText = rawFieldText(r.concreteGrade);
    const cementText = rawFieldText(r.cementContentKgM3);
    const sectionText = rawFieldText(r.pourSection);

    const allDataDashOrEmpty =
      (!custText || isDashOnly(custText)) &&
      (!addrText || isDashOnly(addrText)) &&
      (!gradeText || isDashOnly(gradeText)) &&
      (!cementText || isDashOnly(cementText)) &&
      (!sectionText || isDashOnly(sectionText));

    const cancelled = explicitCancelled.value === true || allDataDashOrEmpty;
    if (cancelled) {
      return {
        sampleNumber,
        isCancelledRow: {
          value: true,
          rawText: explicitCancelled.rawText ?? '-',
          confidence: 'high',
          warnings: [],
          isVerified: false,
        },
        samplingDateJalali: emptyOptionalString(),
        technicianName: emptyOptionalString(),
        customerNameOrCode: emptyOptionalString(),
        projectAddress: emptyOptionalString(),
        concreteGrade: emptyOptionalString(),
        cementContentKgM3: emptyOptionalNumber('kg/m³'),
        pourSection: emptyOptionalString(),
        day7DateJalali: emptyOptionalString(),
        day7WeightKg: emptyOptionalNumber('kg'),
        day7LoadKn: emptyOptionalNumber('kN'),
        day28DateJalali: emptyOptionalString(),
        day28Weight1Kg: emptyOptionalNumber('kg'),
        day28Weight2Kg: emptyOptionalNumber('kg'),
        day28Load1Kn: emptyOptionalNumber('kN'),
        day28Load2Kn: emptyOptionalNumber('kN'),
      };
    }

    const resolveDittoString = (
      rawInput: unknown,
      labelFa: string,
      prevField: OcrExtractedField<string> | null,
      optional = false,
    ): OcrExtractedField<string> => {
      const rawObj = asRawField<string>(rawInput);
      const valText = rawObj.value != null ? String(rawObj.value).trim() : '';
      const rawTxt = rawObj.rawText != null ? String(rawObj.rawText).trim() : '';
      if ((isDittoToken(valText) || (!valText && isDittoToken(rawTxt))) && prevField?.value) {
        return {
          value: prevField.value,
          rawText: rawTxt || valText || '"',
          confidence: 'medium',
          warnings: [
            {
              code: 'DITTO_INHERITED',
              severity: 'warning',
              messageFa: `مقدار «${labelFa}» از ردیف قبلی (علامت تکرار) تکمیل شد؛ لطفاً بررسی کنید.`,
            },
          ],
          isVerified: false,
        };
      }
      return makeStringField(rawInput, labelFa, { optional });
    };

    const samplingDateJalali = resolveDittoString(
      r.samplingDateJalali,
      'تاریخ نمونه‌گیری',
      prevActiveRow?.samplingDateJalali ?? null,
    );
    const technicianName = resolveDittoString(
      r.technicianName,
      'کارشناس نمونه‌گیری',
      prevActiveRow?.technicianName ?? null,
    );
    const customerNameOrCode = resolveDittoString(
      r.customerNameOrCode,
      'نام مشتری / کد پروژه',
      prevActiveRow?.customerNameOrCode ?? null,
    );
    const projectAddress = resolveDittoString(
      r.projectAddress,
      'آدرس پروژه',
      prevActiveRow?.projectAddress ?? null,
    );

    const concreteGrade = makeStringField(r.concreteGrade, 'رده مقاومتی');
    if (concreteGrade.value) {
      concreteGrade.value = concreteGrade.value.toUpperCase().replace(/\s+/g, '');
    }

    const cementContentKgM3 = makeNumericField(r.cementContentKgM3, 'عیار سیمان', {
      unit: 'kg/m³',
      precision: 0,
      optional: true,
    });
    if (cementContentKgM3.value !== null && (cementContentKgM3.value < 200 || cementContentKgM3.value > 600)) {
      cementContentKgM3.warnings.push({
        code: 'CEMENT_OUT_OF_RANGE',
        severity: 'warning',
        messageFa: `عیار سیمان ${toPersianNumber(cementContentKgM3.value)} خارج از بازه متداول ۲۰۰ تا ۶۰۰ است.`,
      });
    }

    const activeRow: ProjectBreakLedgerRow = {
      sampleNumber,
      isCancelledRow: {
        value: false,
        rawText: explicitCancelled.rawText,
        confidence: 'high',
        warnings: [],
        isVerified: false,
      },
      samplingDateJalali,
      technicianName,
      customerNameOrCode,
      projectAddress,
      concreteGrade,
      cementContentKgM3,
      pourSection: makeStringField(r.pourSection, 'مقطع بتن‌ریزی'),
      day7DateJalali: makeStringField(r.day7DateJalali, 'تاریخ ۷ روزه', { optional: true }),
      day7WeightKg: validateSpecimenWeightField(r.day7WeightKg, 'وزن ۷ روزه'),
      day7LoadKn: validateBreakLoadField(r.day7LoadKn, 'نیروی فشاری ۷ روزه'),
      day28DateJalali: makeStringField(r.day28DateJalali, 'تاریخ ۲۸ روزه', { optional: true }),
      day28Weight1Kg: validateSpecimenWeightField(r.day28Weight1Kg, 'وزن ۲۸ روزه آزمونه ۱'),
      day28Weight2Kg: validateSpecimenWeightField(r.day28Weight2Kg, 'وزن ۲۸ روزه آزمونه ۲'),
      day28Load1Kn: validateBreakLoadField(r.day28Load1Kn, 'نیروی فشاری ۲۸ روزه آزمونه ۱'),
      day28Load2Kn: validateBreakLoadField(r.day28Load2Kn, 'نیروی فشاری ۲۸ روزه آزمونه ۲'),
    };

    prevActiveRow = activeRow;
    return activeRow;
  });

  return {
    docType: 'PROJECT_BREAK_LEDGER',
    pageNumber,
    defaultYearJalali,
    specimenShape,
    rows,
  };
}

export function validateOcrExtraction<T extends OcrDocumentType>(
  docType: T,
  rawPayload: unknown,
): ValidatedExtractionByType<T> {
  switch (docType) {
    case 'ORDER_MIX_DESIGN':
      return validateOrderMixDesign(rawPayload) as ValidatedExtractionByType<T>;
    case 'BATCH_TICKET_TRUCKS':
      return validateBatchTicketTrucks(rawPayload) as ValidatedExtractionByType<T>;
    case 'FRESH_CONCRETE_LOG':
      return validateFreshConcreteLog(rawPayload) as ValidatedExtractionByType<T>;
    case 'LAB_BREAK_SHEET':
      return validateLabBreakSheet(rawPayload) as ValidatedExtractionByType<T>;
    case 'PRE_POUR_DISPATCH_CHECKLIST':
      return validatePrePourDispatchChecklist(rawPayload) as ValidatedExtractionByType<T>;
    case 'SITE_SAMPLING_LOG':
      return validateSiteSamplingLog(rawPayload) as ValidatedExtractionByType<T>;
    case 'LAB_DAILY_BREAK_LOG':
      return validateLabDailyBreakLog(rawPayload) as ValidatedExtractionByType<T>;
    case 'SITE_FINAL_REPORT':
      return validateSiteFinalReport(rawPayload) as ValidatedExtractionByType<T>;
    case 'DISPATCH_SCHEDULE':
      return validateDispatchSchedule(rawPayload) as ValidatedExtractionByType<T>;
    case 'PROJECT_BREAK_LEDGER':
      return validateProjectBreakLedger(rawPayload) as ValidatedExtractionByType<T>;
    default:
      throw new Error(`Unsupported OCR document type: ${String(docType)}`);
  }
}

function collectFields(validated: ValidatedOcrExtraction): Array<OcrExtractedField<unknown>> {
  switch (validated.docType) {
    case 'ORDER_MIX_DESIGN':
      return [
        validated.customerName,
        validated.projectName,
        validated.concreteGrade,
        validated.targetStrengthMpa,
        validated.requiredVolumeM3,
        validated.targetSlumpMm,
        validated.maxAggregateSizeMm,
        validated.cementContentKgM3,
        validated.waterCementRatio,
        validated.mixCode,
        validated.scheduledDateJalali,
      ];
    case 'BATCH_TICKET_TRUCKS':
      return validated.rows.flatMap((row) => [
        row.ticketNumber,
        row.plateNumber,
        row.driverName,
        row.deliveredVolumeM3,
        row.concreteGrade,
        row.departureTime,
        row.batchPlantName,
      ]);
    case 'FRESH_CONCRETE_LOG':
      return validated.rows.flatMap((row) => [
        row.plateNumber,
        row.initialSlumpMm,
        row.finalSlumpMm,
        row.concreteTempC,
        row.ambientTempC,
        row.waterAddedLiters,
        row.additiveCode,
        row.additiveAmountLiters,
        row.isRejected,
        row.rejectionReason,
      ]);
    case 'LAB_BREAK_SHEET':
      return [
        validated.sampleCode,
        validated.specimenShape,
        validated.ageDays,
        validated.testDateJalali,
        validated.machineCode,
        validated.operatorName,
        ...validated.specimens.flatMap((sp) => [
          sp.weightKg,
          sp.breakingLoadKn,
          sp.reportedStrengthMpa,
        ]),
      ];
    case 'PRE_POUR_DISPATCH_CHECKLIST':
      return [
        validated.plannedMoldCount,
        validated.checkedToolLabels,
        validated.plasticizerTypeAmount,
        validated.sectionType,
        validated.pumpLineLengthMeters,
        validated.projectRepName,
        validated.requestedSlumpMm,
        validated.factoryPrepConfirmed,
        validated.accessClear,
        validated.vibratorReady,
        validated.safetyConfirmed,
        validated.initialGroutDiscarded,
        validated.vibrationBriefed,
        validated.foremanSigned,
        validated.notes,
      ];
    case 'SITE_SAMPLING_LOG':
      return validated.rows.flatMap((row) => [
        row.sampleCode,
        row.plateNumber,
        row.specimenShape,
        row.cubeCount,
        row.locationName,
        row.ambientTempC,
        row.weatherCondition,
        row.collectedAtTime,
        row.placedOnLevelSurface,
        row.protectedUnderNylon,
        row.withSupervisionLab,
        row.isPreAdditionWitnessSample,
        row.supervisionLabErrorObserved,
        row.supervisionLabErrorNote,
        row.notes,
      ]);
    case 'LAB_DAILY_BREAK_LOG':
      return [
        validated.testDateJalali,
        validated.operatorName,
        validated.machineCode,
        ...validated.rows.flatMap((row) => [
          row.sampleCode,
          row.specimenShape,
          row.ageDays,
          row.specimenIndex,
          row.weightKg,
          row.breakingLoadKn,
          row.reportedStrengthMpa,
          row.notes,
        ]),
      ];
    case 'SITE_FINAL_REPORT':
      return [
        validated.deliveredVolumeM3,
        validated.emptyCylindersCount,
        validated.curingExplained,
        validated.supervisionErrorsSummary,
        validated.personnelFaultsSummary,
        validated.reportText,
        ...validated.additivesUsed.flatMap((add) => [
          add.code,
          add.name,
          add.amount,
          add.unit,
        ]),
      ];
    case 'DISPATCH_SCHEDULE':
      return [
        validated.scheduleDateJalali,
        validated.shiftLabel,
        validated.totalVolumeM3,
        ...validated.rows.flatMap((row) => [
          row.customerNameAndCode,
          row.address,
          row.salesperson,
          row.volumeM3,
          row.cementContentKgM3,
          row.concreteGrade,
          row.dischargeMethod,
          row.pourStage,
          row.scheduledTime,
          row.notes,
        ]),
      ];
    case 'PROJECT_BREAK_LEDGER':
      return [
        validated.pageNumber,
        validated.defaultYearJalali,
        validated.specimenShape,
        ...validated.rows.flatMap((row) =>
          row.isCancelledRow.value
            ? [row.sampleNumber, row.isCancelledRow]
            : [
                row.sampleNumber,
                row.isCancelledRow,
                row.samplingDateJalali,
                row.technicianName,
                row.customerNameOrCode,
                row.projectAddress,
                row.concreteGrade,
                row.cementContentKgM3,
                row.pourSection,
                row.day7DateJalali,
                row.day7WeightKg,
                row.day7LoadKn,
                row.day28DateJalali,
                row.day28Weight1Kg,
                row.day28Weight2Kg,
                row.day28Load1Kn,
                row.day28Load2Kn,
              ],
        ),
      ];
    default: {
      const _exhaustive: never = validated;
      return _exhaustive;
    }
  }
}

export function countPendingReviewIssues(validated: ValidatedOcrExtraction): OcrReviewSummary {
  const fields = collectFields(validated);
  let errorCount = 0;
  let warningCount = 0;
  let lowConfidenceCount = 0;
  let hasPending = false;

  for (const field of fields) {
    const fieldErrors = field.warnings.filter((w) => w.severity === 'error').length;
    const fieldWarnings = field.warnings.filter((w) => w.severity === 'warning').length;
    const isLowConfidence = field.confidence === 'low';

    if (!field.isVerified) {
      errorCount += fieldErrors;
      warningCount += fieldWarnings;
      if (isLowConfidence) {
        lowConfidenceCount += 1;
      }
      if (fieldErrors > 0 || fieldWarnings > 0 || isLowConfidence) {
        hasPending = true;
      }
    }
  }

  return {
    errorCount,
    warningCount,
    lowConfidenceCount,
    canApply: !hasPending,
  };
}
