import type { OcrDocumentType } from './types';

function fieldSchema(
  valueSchema: Record<string, unknown>,
  description: string,
): Record<string, unknown> {
  return {
    type: 'object',
    description,
    additionalProperties: false,
    required: ['value', 'rawText', 'confidence'],
    properties: {
      value: valueSchema,
      rawText: {
        type: ['string', 'null'],
        description: 'Exact raw text/digits read from the cell before normalization, or null if blank/unreadable.',
      },
      confidence: {
        type: 'string',
        enum: ['high', 'medium', 'low'],
        description: 'high = clear printed/handwritten; medium = partially unclear; low = smudged/ambiguous/unreadable.',
      },
    },
  };
}

const nullableStringValue: Record<string, unknown> = { type: ['string', 'null'] };
const nullableNumberValue: Record<string, unknown> = { type: ['number', 'string', 'null'] };
const nullableBooleanValue: Record<string, unknown> = { type: ['boolean', 'null'] };

const orderMixDesignSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'OrderMixDesignExtraction',
  type: 'object',
  additionalProperties: false,
  required: [
    'customerName',
    'projectName',
    'concreteGrade',
    'targetStrengthMpa',
    'requiredVolumeM3',
    'targetSlumpMm',
    'maxAggregateSizeMm',
    'cementContentKgM3',
    'waterCementRatio',
    'mixCode',
    'scheduledDateJalali',
  ],
  properties: {
    customerName: fieldSchema(nullableStringValue, 'Customer or client name (نام کارفرما / خریدار).'),
    projectName: fieldSchema(nullableStringValue, 'Project or site name (نام پروژه / محل مصرف).'),
    concreteGrade: fieldSchema(nullableStringValue, 'Concrete grade such as C25, C30, C35 (رده مقاومتی بتن).'),
    targetStrengthMpa: fieldSchema(nullableNumberValue, 'Target 28-day compressive strength in MPa (مقاومت هدف).'),
    requiredVolumeM3: fieldSchema(nullableNumberValue, 'Total ordered concrete volume in m³ (حجم کل سفارش).'),
    targetSlumpMm: fieldSchema(nullableNumberValue, 'Target slump in mm (اسلامپ درخواستی).'),
    maxAggregateSizeMm: fieldSchema(nullableNumberValue, 'Maximum aggregate size Dmax in mm (حداکثر اندازه سنگدانه).'),
    cementContentKgM3: fieldSchema(nullableNumberValue, 'Cement content in kg/m³ (عیار سیمان).'),
    waterCementRatio: fieldSchema(nullableNumberValue, 'Water-to-cement ratio w/c (نسبت آب به سیمان).'),
    mixCode: fieldSchema(nullableStringValue, 'Mix design code (کد طرح اختلاط).'),
    scheduledDateJalali: fieldSchema(nullableStringValue, 'Jalali scheduled pour date YYYY/MM/DD (تاریخ شمسی).'),
  },
};

const batchTicketTrucksSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'BatchTicketTrucksExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['rows'],
  properties: {
    rows: {
      type: 'array',
      description: 'Extracted concrete batch ticket / truck dispatch rows.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'ticketNumber',
          'plateNumber',
          'driverName',
          'deliveredVolumeM3',
          'concreteGrade',
          'departureTime',
          'batchPlantName',
        ],
        properties: {
          ticketNumber: fieldSchema(nullableStringValue, 'Delivery ticket / bill of lading number (شماره بارنامه/قبض).'),
          plateNumber: fieldSchema(nullableStringValue, 'Iranian mixer truck license plate (پلاک تراک‌میکسر).'),
          driverName: fieldSchema(nullableStringValue, 'Truck driver name (نام راننده).'),
          deliveredVolumeM3: fieldSchema(nullableNumberValue, 'Delivered concrete volume in m³ (حجم بار).'),
          concreteGrade: fieldSchema(nullableStringValue, 'Concrete grade on ticket (رده بتن).'),
          departureTime: fieldSchema(nullableStringValue, 'Departure or loading time HH:MM (ساعت خروج/بارگیری).'),
          batchPlantName: fieldSchema(nullableStringValue, 'Batching plant name or number (نام/شماره بچینگ).'),
        },
      },
    },
  },
};

const freshConcreteLogSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'FreshConcreteLogExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['rows'],
  properties: {
    rows: {
      type: 'array',
      description: 'Extracted field fresh concrete QC log rows per truck mixer.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'plateNumber',
          'initialSlumpMm',
          'finalSlumpMm',
          'concreteTempC',
          'ambientTempC',
          'waterAddedLiters',
          'additiveCode',
          'additiveAmountLiters',
          'isRejected',
          'rejectionReason',
        ],
        properties: {
          plateNumber: fieldSchema(nullableStringValue, 'Iranian mixer truck license plate (پلاک تراک).'),
          initialSlumpMm: fieldSchema(nullableNumberValue, 'Initial measured slump in mm (اسلامپ اولیه).'),
          finalSlumpMm: fieldSchema(nullableNumberValue, 'Final measured slump in mm after adjustment (اسلامپ نهایی).'),
          concreteTempC: fieldSchema(nullableNumberValue, 'Fresh concrete temperature in °C (دمای بتن).'),
          ambientTempC: fieldSchema(nullableNumberValue, 'Ambient air temperature in °C (دمای محیط/هوا).'),
          waterAddedLiters: fieldSchema(nullableNumberValue, 'Water added at site in liters (آب اضافه‌شده).'),
          additiveCode: fieldSchema(nullableStringValue, 'Admixture code or name (کد/نام افزودنی).'),
          additiveAmountLiters: fieldSchema(nullableNumberValue, 'Admixture quantity in liters (مقدار افزودنی).'),
          isRejected: fieldSchema(nullableBooleanValue, 'Whether truck load was rejected (رد شده).'),
          rejectionReason: fieldSchema(nullableStringValue, 'Reason for rejection if rejected (علت رد).'),
        },
      },
    },
  },
};

const labBreakSheetSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'LabBreakSheetExtraction',
  type: 'object',
  additionalProperties: false,
  required: [
    'sampleCode',
    'specimenShape',
    'ageDays',
    'testDateJalali',
    'machineCode',
    'operatorName',
    'specimens',
  ],
  properties: {
    sampleCode: fieldSchema(nullableStringValue, 'Sample group code such as SMP-1001 (کد نمونه).'),
    specimenShape: fieldSchema(
      { type: ['string', 'null'], enum: ['CUBE', 'CYLINDER', null] },
      'Specimen mold shape: CUBE (مکعبی 15x15) or CYLINDER (استوانه‌ای 15x30).',
    ),
    ageDays: fieldSchema(nullableNumberValue, 'Specimen age at break in days, e.g. 3, 7, 28 (سن شکست).'),
    testDateJalali: fieldSchema(nullableStringValue, 'Jalali test date YYYY/MM/DD (تاریخ آزمایش).'),
    machineCode: fieldSchema(nullableStringValue, 'Compression testing machine/jack ID (کد دستگاه جک).'),
    operatorName: fieldSchema(nullableStringValue, 'Lab technician/operator name (نام اپراتور آزمایشگاه).'),
    specimens: {
      type: 'array',
      description: 'Individual broken specimen measurements.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'weightKg', 'breakingLoadKn', 'reportedStrengthMpa'],
        properties: {
          index: { type: 'integer', minimum: 1, description: '1-based specimen index in the break session.' },
          weightKg: fieldSchema(nullableNumberValue, 'Specimen mass in kg (وزن نمونه).'),
          breakingLoadKn: fieldSchema(nullableNumberValue, 'Maximum breaking load in kN (نیروی شکست).'),
          reportedStrengthMpa: fieldSchema(
            nullableNumberValue,
            'Handwritten/printed compressive strength in MPa (مقاومت فشاری).',
          ),
        },
      },
    },
  },
};

const prePourDispatchChecklistSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'PrePourDispatchChecklistExtraction',
  type: 'object',
  additionalProperties: false,
  required: [
    'plannedMoldCount',
    'checkedToolLabels',
    'plasticizerTypeAmount',
    'sectionType',
    'pumpLineLengthMeters',
    'projectRepName',
    'requestedSlumpMm',
    'factoryPrepConfirmed',
    'accessClear',
    'vibratorReady',
    'safetyConfirmed',
    'initialGroutDiscarded',
    'vibrationBriefed',
    'foremanSigned',
    'notes',
  ],
  properties: {
    plannedMoldCount: fieldSchema(nullableNumberValue, 'Planned number of sample molds (تعداد قالب اعزامی).'),
    checkedToolLabels: fieldSchema(
      { type: ['array', 'null'], items: { type: 'string' } },
      'List of checked dispatch tool names or keys (لیست ابزارهای تیک‌خورده).',
    ),
    plasticizerTypeAmount: fieldSchema(nullableStringValue, 'Plasticizer type and dosage (نوع و مقدار روان‌کننده).'),
    sectionType: fieldSchema(nullableStringValue, 'Structural section type e.g. ستون / سقف / فونداسیون.'),
    pumpLineLengthMeters: fieldSchema(nullableNumberValue, 'Pump line length in meters (طول خط لوله پمپ).'),
    projectRepName: fieldSchema(nullableStringValue, 'Site representative or foreman name (نام نماینده پروژه).'),
    requestedSlumpMm: fieldSchema(nullableNumberValue, 'Requested slump at site in mm (اسلامپ درخواستی کارگاه).'),
    factoryPrepConfirmed: fieldSchema(nullableBooleanValue, 'Factory prep confirmed checkbox (آماده‌سازی کارخانه).'),
    accessClear: fieldSchema(nullableBooleanValue, 'Site truck access clear checkbox (مسیر تردد باز).'),
    vibratorReady: fieldSchema(nullableBooleanValue, 'Vibrators ready checkbox (آماده‌بودن ویبراتور).'),
    safetyConfirmed: fieldSchema(nullableBooleanValue, 'Safety/PPE confirmed checkbox (ایمنی کارگاه).'),
    initialGroutDiscarded: fieldSchema(nullableBooleanValue, 'Initial pump priming grout discarded checkbox (دورریزی شیره اولیه).'),
    vibrationBriefed: fieldSchema(nullableBooleanValue, 'Concrete vibration briefed checkbox (تذکر ویبراسیون).'),
    foremanSigned: fieldSchema(nullableBooleanValue, 'Foreman signed checkbox (امضای سرپرست کارگاه).'),
    notes: fieldSchema(nullableStringValue, 'Additional pre-pour notes (توضیحات).'),
  },
};

const siteSamplingLogSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'SiteSamplingLogExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['rows'],
  properties: {
    rows: {
      type: 'array',
      description: 'Extracted concrete sampling log rows.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sampleCode',
          'plateNumber',
          'specimenShape',
          'cubeCount',
          'locationName',
          'ambientTempC',
          'weatherCondition',
          'collectedAtTime',
          'placedOnLevelSurface',
          'protectedUnderNylon',
          'withSupervisionLab',
          'isPreAdditionWitnessSample',
          'supervisionLabErrorObserved',
          'supervisionLabErrorNote',
          'notes',
        ],
        properties: {
          sampleCode: fieldSchema(nullableStringValue, 'Sample group code e.g. SMP-1042 (کد نمونه).'),
          plateNumber: fieldSchema(nullableStringValue, 'Mixer truck plate number (پلاک تراک).'),
          specimenShape: fieldSchema(
            { type: ['string', 'null'], enum: ['CUBE', 'CYLINDER', null] },
            'Specimen mold shape: CUBE or CYLINDER.',
          ),
          cubeCount: fieldSchema(nullableNumberValue, 'Number of molded specimens (تعداد قالب).'),
          locationName: fieldSchema(nullableStringValue, 'Structural element or zone (محل/عضو سازه‌ای).'),
          ambientTempC: fieldSchema(nullableNumberValue, 'Ambient temperature in °C (دمای هوا).'),
          weatherCondition: fieldSchema(nullableStringValue, 'Weather condition (شرایط جوی).'),
          collectedAtTime: fieldSchema(nullableStringValue, 'Sampling time HH:MM (ساعت نمونه‌گیری).'),
          placedOnLevelSurface: fieldSchema(nullableBooleanValue, 'Placed on level surface checkbox (سطح تراز).'),
          protectedUnderNylon: fieldSchema(nullableBooleanValue, 'Protected under nylon cover checkbox (پوشش نایلون).'),
          withSupervisionLab: fieldSchema(nullableBooleanValue, 'Joint sampling with supervision lab checkbox (با آزمایشگاه نظارت).'),
          isPreAdditionWitnessSample: fieldSchema(nullableBooleanValue, 'ISIRI 6044 pre-addition witness sample checkbox (نمونه شاهد ۶۰۴۴).'),
          supervisionLabErrorObserved: fieldSchema(nullableBooleanValue, 'Supervision lab error observed checkbox (مشاهده خطای نظارت).'),
          supervisionLabErrorNote: fieldSchema(nullableStringValue, 'Description of supervision lab error (شرح خطای نظارت).'),
          notes: fieldSchema(nullableStringValue, 'Sampling notes (توضیحات).'),
        },
      },
    },
  },
};

const labDailyBreakLogSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'LabDailyBreakLogExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['testDateJalali', 'operatorName', 'machineCode', 'rows'],
  properties: {
    testDateJalali: fieldSchema(nullableStringValue, 'Jalali test date YYYY/MM/DD (تاریخ آزمایش).'),
    operatorName: fieldSchema(nullableStringValue, 'Lab technician/operator name (اپراتور آزمایشگاه).'),
    machineCode: fieldSchema(nullableStringValue, 'Hydraulic jack machine code (کد دستگاه جک).'),
    rows: {
      type: 'array',
      description: 'Multi-sample specimen rows from daily hydraulic jack register.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sampleCode',
          'specimenShape',
          'ageDays',
          'specimenIndex',
          'weightKg',
          'breakingLoadKn',
          'reportedStrengthMpa',
          'notes',
        ],
        properties: {
          sampleCode: fieldSchema(nullableStringValue, 'Sample group code e.g. SMP-1042 (کد نمونه).'),
          specimenShape: fieldSchema(
            { type: ['string', 'null'], enum: ['CUBE', 'CYLINDER', null] },
            'Specimen shape: CUBE or CYLINDER.',
          ),
          ageDays: fieldSchema(nullableNumberValue, 'Specimen age in days e.g. 3, 7, 28 (سن شکست).'),
          specimenIndex: fieldSchema(nullableNumberValue, 'Specimen sequence number in group (شماره آزمونه).'),
          weightKg: fieldSchema(nullableNumberValue, 'Specimen mass in kg (وزن نمونه).'),
          breakingLoadKn: fieldSchema(nullableNumberValue, 'Breaking load in kN (نیروی شکست).'),
          reportedStrengthMpa: fieldSchema(nullableNumberValue, 'Reported compressive strength in MPa (مقاومت فشاری).'),
          notes: fieldSchema(nullableStringValue, 'Row notes (توضیحات).'),
        },
      },
    },
  },
};

const siteFinalReportSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'SiteFinalReportExtraction',
  type: 'object',
  additionalProperties: false,
  required: [
    'deliveredVolumeM3',
    'emptyCylindersCount',
    'curingExplained',
    'supervisionErrorsSummary',
    'personnelFaultsSummary',
    'reportText',
    'additivesUsed',
  ],
  properties: {
    deliveredVolumeM3: fieldSchema(nullableNumberValue, 'Total delivered concrete volume in m³ (حجم کل تحویل‌شده).'),
    emptyCylindersCount: fieldSchema(nullableNumberValue, 'Returned empty molds count (تعداد قالب خالی عودت‌شده).'),
    curingExplained: fieldSchema(nullableBooleanValue, 'Curing instructions briefed checkbox (توضیح عمل‌آوری/کیورینگ).'),
    supervisionErrorsSummary: fieldSchema(nullableStringValue, 'Supervision lab errors summary (خلاصه خطاهای نظارت).'),
    personnelFaultsSummary: fieldSchema(nullableStringValue, 'Personnel/driver faults summary (خلاصه قصور پرسنل).'),
    reportText: fieldSchema(nullableStringValue, 'Final site report narrative text (متن گزارش نهایی).'),
    additivesUsed: {
      type: 'array',
      description: 'Admixtures used at site.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'name', 'amount', 'unit'],
        properties: {
          code: fieldSchema(nullableStringValue, 'Additive code (کد افزودنی).'),
          name: fieldSchema(nullableStringValue, 'Additive name (نام افزودنی).'),
          amount: fieldSchema(nullableNumberValue, 'Additive quantity (مقدار).'),
          unit: fieldSchema(nullableStringValue, 'Unit e.g. liter (واحد).'),
        },
      },
    },
  },
};

const dispatchScheduleSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'DispatchScheduleExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['scheduleDateJalali', 'shiftLabel', 'totalVolumeM3', 'rows'],
  properties: {
    scheduleDateJalali: fieldSchema(
      nullableStringValue,
      'Header Jalali date e.g. ۱۹ مرداد ماه ۱۴۰۵ or 1405/05/19 (تاریخ برنامه).',
    ),
    shiftLabel: fieldSchema(
      nullableStringValue,
      'Batch/shift label e.g. دوشنبه شب (بار / شیفت).',
    ),
    totalVolumeM3: fieldSchema(
      nullableNumberValue,
      'Footer total ordered concrete volume in m³ (متراژ کل).',
    ),
    rows: {
      type: 'array',
      description: 'Ordered concrete pour rows from top to bottom (ردیف‌های برنامه ارسال).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'rowNumber',
          'customerNameAndCode',
          'address',
          'salesperson',
          'volumeM3',
          'cementContentKgM3',
          'concreteGrade',
          'dischargeMethod',
          'pourStage',
          'scheduledTime',
          'notes',
        ],
        properties: {
          rowNumber: { type: 'integer', description: 'Row number (ردیف).' },
          customerNameAndCode: fieldSchema(
            nullableStringValue,
            'Customer name and code e.g. کاشانی ۶۹۵۶ (مشتری).',
          ),
          address: fieldSchema(nullableStringValue, 'Project delivery address (آدرس).'),
          salesperson: fieldSchema(nullableStringValue, 'Salesperson name (بازاریاب).'),
          volumeM3: fieldSchema(nullableNumberValue, 'Concrete volume in m³ (متراژ).'),
          cementContentKgM3: fieldSchema(nullableNumberValue, 'Cement content in kg/m³ (عیار بتن).'),
          concreteGrade: fieldSchema(nullableStringValue, 'Concrete strength grade e.g. C35 (رده مقاومتی).'),
          dischargeMethod: fieldSchema(nullableStringValue, 'Discharge/pump code e.g. P4, P5 (نحوه تخلیه).'),
          pourStage: fieldSchema(nullableStringValue, 'Structural pour stage e.g. فنداسیون, سقف ۱۳ (مرحله).'),
          scheduledTime: fieldSchema(nullableStringValue, 'Scheduled hour e.g. 11, 7, 08:00 (ساعت).'),
          notes: fieldSchema(nullableStringValue, 'Row notes/remarks (توضیحات).'),
        },
      },
    },
  },
};

const projectBreakLedgerSchema: Record<string, unknown> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'ProjectBreakLedgerExtraction',
  type: 'object',
  additionalProperties: false,
  required: ['pageNumber', 'defaultYearJalali', 'specimenShape', 'rows'],
  properties: {
    pageNumber: fieldSchema(nullableStringValue, 'Ledger page number at bottom (شماره صفحه).'),
    defaultYearJalali: fieldSchema(
      nullableNumberValue,
      '4-digit Jalali year if visible or inferred from context e.g. 1405 (سال شمسی پیش‌فرض).',
    ),
    specimenShape: fieldSchema(
      { type: ['string', 'null'], enum: ['CUBE', 'CYLINDER', null] },
      'Specimen shape: CUBE (standard Iranian 150mm cube) or CYLINDER.',
    ),
    rows: {
      type: 'array',
      description: 'Handwritten spiral ledger rows from top to bottom (ردیف‌های دفتر شکست).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sampleNumber',
          'isCancelledRow',
          'samplingDateJalali',
          'technicianName',
          'customerNameOrCode',
          'projectAddress',
          'concreteGrade',
          'cementContentKgM3',
          'pourSection',
          'day7DateJalali',
          'day7WeightKg',
          'day7LoadKn',
          'day28DateJalali',
          'day28Weight1Kg',
          'day28Weight2Kg',
          'day28Load1Kn',
          'day28Load2Kn',
        ],
        properties: {
          sampleNumber: fieldSchema(nullableStringValue, 'Sample serial number e.g. 829 (شماره نمونه).'),
          isCancelledRow: fieldSchema(
            nullableBooleanValue,
            'True if row is crossed/dashed out with "-" across columns (ردیف خط‌خورده/خالی).',
          ),
          samplingDateJalali: fieldSchema(
            nullableStringValue,
            'Sampling date e.g. 5/14 or 05/16 or ditto mark (تاریخ نمونه‌گیری).',
          ),
          technicianName: fieldSchema(
            nullableStringValue,
            'Sampling technician name or ditto mark (کارشناس نمونه‌گیری).',
          ),
          customerNameOrCode: fieldSchema(
            nullableStringValue,
            'Customer name or project code or ditto mark (نام مشتری / کد پروژه).',
          ),
          projectAddress: fieldSchema(
            nullableStringValue,
            'Project address or ditto mark (آدرس پروژه).',
          ),
          concreteGrade: fieldSchema(
            nullableStringValue,
            'Strength grade e.g. C30, C25; if crossed out read final rewritten value (رده مقاومتی).',
          ),
          cementContentKgM3: fieldSchema(
            nullableNumberValue,
            'Cement content in kg/m³ e.g. 425; if crossed out read final rewritten value (عیار سیمان).',
          ),
          pourSection: fieldSchema(
            nullableStringValue,
            'Pour structural section e.g. ستون, دیوار, سقف, فونداسیون (مقطع بتن‌ریزی).',
          ),
          day7DateJalali: fieldSchema(nullableStringValue, '7-day test date (تاریخ ۷ روزه).'),
          day7WeightKg: fieldSchema(nullableNumberValue, '7-day specimen weight in kg (وزن ۷ روزه).'),
          day7LoadKn: fieldSchema(nullableNumberValue, '7-day breaking load in kN (نیروی فشاری ۷ روزه).'),
          day28DateJalali: fieldSchema(nullableStringValue, '28-day test date (تاریخ ۲۸ روزه).'),
          day28Weight1Kg: fieldSchema(nullableNumberValue, '28-day specimen 1 weight in kg (وزن ۲۸ روزه آزمونه ۱).'),
          day28Weight2Kg: fieldSchema(nullableNumberValue, '28-day specimen 2 weight in kg (وزن ۲۸ روزه آزمونه ۲).'),
          day28Load1Kn: fieldSchema(nullableNumberValue, '28-day specimen 1 load in kN (نیروی فشاری ۲۸ روزه آزمونه ۱).'),
          day28Load2Kn: fieldSchema(nullableNumberValue, '28-day specimen 2 load in kN (نیروی فشاری ۲۸ روزه آزمونه ۲).'),
        },
      },
    },
  },
};

export const OCR_RESPONSE_SCHEMAS: Record<OcrDocumentType, Record<string, unknown>> = {
  ORDER_MIX_DESIGN: orderMixDesignSchema,
  BATCH_TICKET_TRUCKS: batchTicketTrucksSchema,
  FRESH_CONCRETE_LOG: freshConcreteLogSchema,
  LAB_BREAK_SHEET: labBreakSheetSchema,
  PRE_POUR_DISPATCH_CHECKLIST: prePourDispatchChecklistSchema,
  SITE_SAMPLING_LOG: siteSamplingLogSchema,
  LAB_DAILY_BREAK_LOG: labDailyBreakLogSchema,
  SITE_FINAL_REPORT: siteFinalReportSchema,
  DISPATCH_SCHEDULE: dispatchScheduleSchema,
  PROJECT_BREAK_LEDGER: projectBreakLedgerSchema,
};

const DOC_TYPE_INSTRUCTIONS: Record<OcrDocumentType, string> = {
  ORDER_MIX_DESIGN:
    'استخراج برگه سفارش بتن آماده و طرح اختلاط: نام کارفرما، نام پروژه، رده بتن (مثل C30)، مقاومت هدف (MPa)، حجم سفارش (m³)، اسلامپ هدف (mm)، حداکثر اندازه سنگدانه (mm)، عیار سیمان (kg/m³)، نسبت آب به سیمان (W/C)، کد طرح اختلاط و تاریخ شمسی.',
  BATCH_TICKET_TRUCKS:
    'استخراج قبوض باسکول/بارنامه‌های تراک‌میکسر: به ازای هر ردیف یا قبض، شماره بارنامه، پلاک کامل خودروی ایرانی، نام راننده، حجم حمل‌شده (m³)، رده بتن، ساعت خروج و نام/شماره بچینگ را استخراج کن.',
  FRESH_CONCRETE_LOG:
    'استخراج فرم کنترل کیفیت بتن تازه در کارگاه: به ازای هر تراک، پلاک، اسلامپ اولیه و نهایی (mm)، دمای بتن و محیط (°C)، میزان آب اضافه‌شده (لیتر)، کد و مقدار افزودنی (لیتر)، وضعیت رد شدن و علت رد را استخراج کن.',
  LAB_BREAK_SHEET:
    'استخراج برگه آزمایش مقاومت فشاری بتن در آزمایشگاه: کد نمونه، شکل قالب (مکعبی CUBE یا استوانه‌ای CYLINDER)، سن آزمایش (روز)، تاریخ شمسی آزمایش، کد دستگاه جک، نام اپراتور و جدول آزمونه‌ها (وزن به kg، نیروی شکست به kN و مقاومت گزارش‌شده به MPa).',
  PRE_POUR_DISPATCH_CHECKLIST:
    'استخراج برگه چک‌لیست ابزار اعزام و آماده‌سازی پیش از بتن‌ریزی: تعداد قالب اعزامی، لیست وسایل تیک‌خورده، نوع روان‌کننده، نوع مقطع سازه، طول خط پمپ (متر)، نام نماینده پروژه، اسلامپ درخواستی و وضعیت تیک‌های ۷گانه (✓/✔ = true، × = false، نامشخص/مبهم = null و confidence: "low").',
  SITE_SAMPLING_LOG:
    'استخراج برگه نمونه‌گیری بتن در محل پروژه: به ازای هر سری نمونه، کد نمونه (مثل SMP-1042)، پلاک تراک، شکل قالب (CUBE/CYLINDER)، تعداد قالب، عضو سازه‌ای/محل، دمای هوا (°C)، شرایط جوی، ساعت، تیک‌های نگهداری (سطح تراز، نایلون، همراهی آزمایشگاه نظارت) و موارد استاندارد ۶۰۴۴.',
  LAB_DAILY_BREAK_LOG:
    'استخراج دفتر روزانه شکست جک هیدرولیک آزمایشگاه: تاریخ شمسی آزمایش، نام اپراتور، کد دستگاه جک و ردیف‌های متعدد آزمونه‌ها شامل کد نمونه، شکل قالب، سن شکست (روز)، شماره آزمونه، وزن (kg)، نیروی شکست (kN) و مقاومت فشاری (MPa).',
  SITE_FINAL_REPORT:
    'استخراج برگه گزارش نهایی پایان بتن‌ریزی کارگاه: حجم کل بتن تحویل‌شده (m³)، تعداد قالب خالی عودت‌داده‌شده، تیک توضیح عمل‌آوری (کیورینگ)، افزودنی‌های مصرفی (کد، نام، مقدار، واحد)، خلاصه خطاهای نظارت/پرسنل و متن کامل گزارش نهایی.',
  DISPATCH_SCHEDULE:
    'استخراج برگه چاپی «برنامه زمان‌بندی ارسال بتن»: در هدر، تاریخ برنامه (مثلاً ۱۹ مرداد ماه ۱۴۰۵)، برچسب شیفت/بار (مثلاً دوشنبه شب) و در پاورقی متراژ کل (m³) را بخوان. در جدول راست‌به‌چپ به ازای هر ردیف: شماره ردیف، نام و کد مشتری، آدرس، بازاریاب، متراژ (m³)، عیار بتن (kg/m³)، رده مقاومتی (مثل C35)، نحوه تخلیه (مثل P4/P5)، مرحله (مثل فنداسیون/سقف)، ساعت و توضیحات را دقیق استخراج کن.',
  PROJECT_BREAK_LEDGER:
    'استخراج دفتر دست‌نویس «گزارش شکست نمونه‌های مقاومت فشاری پروژه‌ها»: شماره صفحه و شکل قالب (معمولاً CUBE). برای هر ردیف، اگر ستون‌ها با خط تیره «-» خط خورده‌اند فقط sampleNumber و isCancelledRow=true برگردان. اگر علامت تکرار («"»، «〃»، «~») در تاریخ/کارشناس/مشتری/آدرس دیدی، همان مقدار خام یا متن تکرار را در rawText بگذار تا سیستم از ردیف قبلی تکمیل کند. در صورت خط‌خوردگی و بازنویسی عدد در رده مقاومتی یا عیار، عدد نهایی بازنویسی‌شده را با confidence="medium" یا "low" ثبت کن. ستون‌های ۷ روزه (تک‌نمونه) و ۲۸ روزه (آزمونه ۱ و آزمونه ۲: وزن kg و نیروی فشاری kN) را در صورت پر بودن بخوان و اگر خالی‌اند value: null برگردان.',
};

export function buildVlmExtractionPrompt(docType: OcrDocumentType): {
  systemPrompt: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
} {
  const systemPrompt = [
    'You are a specialized concrete quality-control OCR & structured extraction engine for Iranian ready-mix concrete plants (ORBIT LAB).',
    'Documents contain Persian printed tables, messy Persian/Arabic handwriting (digits ۰-۹ / ٠-٩, decimal marks ٫ / ،), Jalali dates (YYYY/MM/DD), Iranian truck license plates, and SI concrete engineering units (kN, MPa, mm, m³, kg/m³, kg, °C, liter).',
    'STRICT RULES:',
    '1. NEVER hallucinate, guess, or invent missing or illegible values. If a cell is blank, smudged, crossed-out, or unreadable, return { "value": null, "rawText": null, "confidence": "low" } (or keep rawText if partially legible with confidence: "low").',
    '2. Preserve exact rawText as seen in the image (including Persian digits or written unit text) alongside the normalized value.',
    '3. For numeric fields, convert Persian/Arabic digits to standard numbers when clearly legible; if ambiguous, return null and confidence: "low".',
    '4. For Iranian license plates, preserve the full plate sequence in Persian/standard characters (e.g., "۲۱ ع ۴۵۶-۷۷").',
    '5. Output ONLY valid JSON strictly matching the provided JSON Schema.',
  ].join('\n');

  const userPrompt = [
    `Document Type: ${docType}`,
    `Task (Persian Context): ${DOC_TYPE_INSTRUCTIONS[docType]}`,
    'Extract every field accurately according to the responseSchema. Mark any uncertain or handwritten-smudged value as confidence: "low".',
  ].join('\n\n');

  return {
    systemPrompt,
    userPrompt,
    responseSchema: OCR_RESPONSE_SCHEMAS[docType],
  };
}
