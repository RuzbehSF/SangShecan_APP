import type {
  OcrDocumentType,
  RawBatchTicketTrucksPayload,
  RawDispatchSchedulePayload,
  RawFreshConcreteLogPayload,
  RawLabBreakSheetPayload,
  RawLabDailyBreakLogPayload,
  RawOrderMixDesignPayload,
  RawPrePourDispatchChecklistPayload,
  RawProjectBreakLedgerPayload,
  RawSiteFinalReportPayload,
  RawSiteSamplingLogPayload,
} from './types';

const MOCK_ORDER_MIX_DESIGN: RawOrderMixDesignPayload = {
  customerName: {
    value: 'شرکت ساختمانی آفتاب شرق',
    rawText: 'شرکت ساختمانی آفتاب شرق',
    confidence: 'high',
  },
  projectName: {
    value: 'مجتمع مسکونی آفتاب — فاز ۲',
    rawText: 'مجتمع مسکونی آفتاب — فاز ۲',
    confidence: 'high',
  },
  concreteGrade: {
    value: 'C30',
    rawText: 'C30',
    confidence: 'high',
  },
  targetStrengthMpa: {
    value: '۳۰٫۵',
    rawText: '۳۰٫۵ MPa',
    confidence: 'high',
  },
  requiredVolumeM3: {
    value: '۱۲۰',
    rawText: '۱۲۰ مترمکعب',
    confidence: 'high',
  },
  targetSlumpMm: {
    value: '۱۲۰',
    rawText: '۱۲۰ mm',
    confidence: 'medium',
  },
  maxAggregateSizeMm: {
    value: '۱۹',
    rawText: '۱۹ میلیمتر',
    confidence: 'high',
  },
  cementContentKgM3: {
    value: '۳۸۵',
    rawText: '۳۸۵ kg/m³',
    confidence: 'high',
  },
  waterCementRatio: {
    value: '0.45',
    rawText: '۰٫۴۵',
    confidence: 'medium',
  },
  mixCode: {
    value: 'MIX-C30-19-A',
    rawText: 'MIX-C30-19-A',
    confidence: 'high',
  },
  scheduledDateJalali: {
    value: '1405/09/18',
    rawText: '۱۴۰۵/۰۹/۱۸',
    confidence: 'high',
  },
};

const MOCK_BATCH_TICKET_TRUCKS: RawBatchTicketTrucksPayload = {
  rows: [
    {
      ticketNumber: { value: '5214', rawText: '۵۲۱۴', confidence: 'high' },
      plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', rawText: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
      driverName: { value: 'حسین کریمی', rawText: 'حسین کریمی', confidence: 'high' },
      deliveredVolumeM3: { value: '۸', rawText: '۸ م.م', confidence: 'high' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      departureTime: { value: '08:15', rawText: '۰۸:۱۵', confidence: 'high' },
      batchPlantName: { value: 'بچینگ شماره ۱', rawText: 'بچینگ ۱', confidence: 'high' },
    },
    {
      ticketNumber: { value: '5215', rawText: '۵۲۱۵', confidence: 'high' },
      plateNumber: { value: '۴۴ ب ۷۸۲-۱۱', rawText: '۴۴ ب ۷۸۲-۱۱', confidence: 'medium' },
      driverName: { value: 'رضا محمدی', rawText: 'رضا محمدی', confidence: 'high' },
      deliveredVolumeM3: { value: '۷٫۵', rawText: '۷٫۵ m³', confidence: 'high' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      departureTime: { value: '08:40', rawText: '۰۸:۴۰', confidence: 'medium' },
      batchPlantName: { value: 'بچینگ شماره ۱', rawText: 'بچینگ ۱', confidence: 'high' },
    },
  ],
};

const MOCK_FRESH_CONCRETE_LOG: RawFreshConcreteLogPayload = {
  rows: [
    {
      plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', rawText: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
      initialSlumpMm: { value: '۹۵', rawText: '۹۵ mm', confidence: 'high' },
      finalSlumpMm: { value: '۱۲۰', rawText: '۱۲۰ mm', confidence: 'high' },
      concreteTempC: { value: '۲۴٫۵', rawText: '۲۴٫۵ درجه', confidence: 'high' },
      ambientTempC: { value: '۲۹', rawText: '۲۹ °C', confidence: 'high' },
      waterAddedLiters: { value: '۰', rawText: '۰', confidence: 'high' },
      additiveCode: { value: 'PCE-300', rawText: 'PCE-300', confidence: 'high' },
      additiveAmountLiters: { value: '2.4', rawText: '۲٫۴ لیتر', confidence: 'medium' },
      isRejected: { value: false, rawText: 'تأیید', confidence: 'high' },
      rejectionReason: { value: null, rawText: null, confidence: 'high' },
    },
    {
      plateNumber: { value: '۴۴ ب ۷۸۲-۱۱', rawText: '۴۴ ب ۷۸۲-۱۱', confidence: 'low' },
      initialSlumpMm: { value: '۷۵', rawText: '۷۵', confidence: 'medium' },
      finalSlumpMm: { value: '۱۱۵', rawText: '۱۱۵', confidence: 'medium' },
      concreteTempC: { value: '۲۶', rawText: '۲۶ درجه', confidence: 'high' },
      ambientTempC: { value: '۳۱', rawText: '۳۱', confidence: 'high' },
      waterAddedLiters: { value: '۱۰', rawText: '۱۰ لیتر', confidence: 'high' },
      additiveCode: { value: null, rawText: null, confidence: 'high' },
      additiveAmountLiters: { value: null, rawText: null, confidence: 'high' },
      isRejected: { value: false, rawText: 'تأیید مشروط', confidence: 'medium' },
      rejectionReason: { value: null, rawText: null, confidence: 'high' },
    },
  ],
};

const MOCK_LAB_BREAK_SHEET: RawLabBreakSheetPayload = {
  sampleCode: { value: 'SMP-1405-09', rawText: 'SMP-1405-09', confidence: 'high' },
  specimenShape: { value: 'CUBE', rawText: 'مکعبی ۱۵×۱۵', confidence: 'high' },
  ageDays: { value: '۲۸', rawText: '۲۸ روزه', confidence: 'high' },
  testDateJalali: { value: '1405/09/18', rawText: '۱۴۰۵/۰۹/۱۸', confidence: 'high' },
  machineCode: { value: 'JACK-01', rawText: 'JACK-01', confidence: 'high' },
  operatorName: { value: 'مهندس رضایی', rawText: 'مهندس رضایی', confidence: 'medium' },
  specimens: [
    {
      index: 1,
      weightKg: { value: '۸٫۱۵', rawText: '۸٫۱۵ kg', confidence: 'high' },
      breakingLoadKn: { value: '۶۷۵', rawText: '۶۷۵ kN', confidence: 'high' },
      reportedStrengthMpa: { value: '۳۰٫۰', rawText: '۳۰٫۰ MPa', confidence: 'high' },
    },
    {
      index: 2,
      weightKg: { value: '۸٫۲۲', rawText: '۸٫۲۲ kg', confidence: 'high' },
      breakingLoadKn: { value: '۷۲۰', rawText: '۷۲۰ kN', confidence: 'high' },
      // Handwritten discrepancy: 720 kN / 22500 mm² = 32.0 MPa, written as 35.5 MPa (> 1.5 MPa diff)
      reportedStrengthMpa: { value: '۳۵٫۵', rawText: '۳۵٫۵ MPa', confidence: 'medium' },
    },
    {
      index: 3,
      weightKg: { value: '۸٫۱۰', rawText: '۸٫۱۰ kg', confidence: 'high' },
      breakingLoadKn: { value: '۶۹۷٫۵', rawText: '۶۹۷٫۵ kN', confidence: 'high' },
      // Missing MPa -> validator auto-computes 31.00 MPa from load
      reportedStrengthMpa: { value: null, rawText: null, confidence: 'low' },
    },
  ],
};

const MOCK_PRE_POUR_DISPATCH_CHECKLIST: RawPrePourDispatchChecklistPayload = {
  plannedMoldCount: { value: '۹', rawText: '۹ قالب', confidence: 'high' },
  checkedToolLabels: {
    value: ['قالب‌های تمیز', 'ماژیک ضدآب', 'خط‌کش', 'دماسنج دیجیتال', 'ست کامل آزمایش اسلامپ'],
    rawText: 'قالب، ماژیک، خط‌کش، دماسنج، مخروط اسلامپ',
    confidence: 'high',
  },
  plasticizerTypeAmount: { value: 'فوق‌روان‌کننده SP4 — ۳ لیتر', rawText: 'SP4 - 3L', confidence: 'medium' },
  sectionType: { value: 'سقف طبقه سوم', rawText: 'سقف طبقه ۳', confidence: 'high' },
  pumpLineLengthMeters: { value: '۳۶', rawText: '۳۶ متر', confidence: 'high' },
  projectRepName: { value: 'مهندس رضایی', rawText: 'مهندس رضایی', confidence: 'high' },
  requestedSlumpMm: { value: '۱۲۰', rawText: '۱۲۰ mm', confidence: 'high' },
  factoryPrepConfirmed: { value: true, rawText: '✓', confidence: 'high' },
  accessClear: { value: true, rawText: '✓', confidence: 'high' },
  vibratorReady: { value: true, rawText: '✓', confidence: 'high' },
  safetyConfirmed: { value: true, rawText: '✓', confidence: 'high' },
  initialGroutDiscarded: { value: null, rawText: 'مبهم', confidence: 'low' },
  vibrationBriefed: { value: true, rawText: '✓', confidence: 'high' },
  foremanSigned: { value: true, rawText: '✓', confidence: 'high' },
  notes: { value: 'پمپ زمینی مستقر و آماده تخلیه', rawText: 'پمپ زمینی مستقر', confidence: 'high' },
};

const MOCK_SITE_SAMPLING_LOG: RawSiteSamplingLogPayload = {
  rows: [
    {
      sampleCode: { value: 'SMP-1042', rawText: 'SMP-1042', confidence: 'high' },
      plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', rawText: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
      specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
      cubeCount: { value: '۹', rawText: '۹ قالب', confidence: 'high' },
      locationName: { value: 'ستون محور B4', rawText: 'ستون B4', confidence: 'high' },
      ambientTempC: { value: '۲۶', rawText: '۲۶ °C', confidence: 'high' },
      weatherCondition: { value: 'آفتابی و معتدل', rawText: 'آفتابی', confidence: 'high' },
      collectedAtTime: { value: '09:15', rawText: '۰۹:۱۵', confidence: 'high' },
      placedOnLevelSurface: { value: true, rawText: '✓', confidence: 'high' },
      protectedUnderNylon: { value: true, rawText: '✓', confidence: 'high' },
      withSupervisionLab: { value: true, rawText: '✓', confidence: 'high' },
      isPreAdditionWitnessSample: { value: false, rawText: '×', confidence: 'high' },
      supervisionLabErrorObserved: { value: false, rawText: '×', confidence: 'high' },
      supervisionLabErrorNote: { value: null, rawText: null, confidence: 'high' },
      notes: { value: null, rawText: null, confidence: 'high' },
    },
    {
      sampleCode: { value: 'SMP-1043', rawText: 'SMP-۱۰۴۳', confidence: 'medium' },
      plateNumber: { value: '۴۴ ب ۷۸۲-۱۱', rawText: '۴۴ ب ۷۸۲-۱۱', confidence: 'high' },
      specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
      cubeCount: { value: '۶', rawText: '۶ قالب', confidence: 'medium' },
      locationName: { value: 'سقف طبقه سوم', rawText: 'سقف ۳', confidence: 'high' },
      ambientTempC: { value: '۲۸', rawText: '۲۸ °C', confidence: 'high' },
      weatherCondition: { value: 'نیمه‌ابری', rawText: 'نیمه‌ابری', confidence: 'high' },
      collectedAtTime: { value: '10:30', rawText: '۱۰:۳۰', confidence: 'high' },
      placedOnLevelSurface: { value: true, rawText: '✓', confidence: 'high' },
      protectedUnderNylon: { value: true, rawText: '✓', confidence: 'high' },
      withSupervisionLab: { value: true, rawText: '✓', confidence: 'high' },
      isPreAdditionWitnessSample: { value: true, rawText: '✓', confidence: 'high' },
      supervisionLabErrorObserved: { value: true, rawText: '✓', confidence: 'high' },
      // Missing error note triggers ISIRI_6044_ERROR_NOTE_REQUIRED warning
      supervisionLabErrorNote: { value: null, rawText: null, confidence: 'low' },
      notes: { value: 'نمونه‌برداری هم‌زمان با نماینده کارفرما', rawText: null, confidence: 'high' },
    },
  ],
};

const MOCK_LAB_DAILY_BREAK_LOG: RawLabDailyBreakLogPayload = {
  testDateJalali: { value: '1405/09/18', rawText: '۱۴۰۵/۰۹/۱۸', confidence: 'high' },
  operatorName: { value: 'مهندس رضایی', rawText: 'مهندس رضایی', confidence: 'high' },
  machineCode: { value: 'JACK-01', rawText: 'JACK-01', confidence: 'high' },
  rows: [
    {
      sampleCode: { value: 'SMP-1042', rawText: 'SMP-1042', confidence: 'high' },
      specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
      ageDays: { value: '۲۸', rawText: '۲۸', confidence: 'high' },
      specimenIndex: { value: 1, rawText: '۱', confidence: 'high' },
      weightKg: { value: '۸٫۱۵', rawText: '۸٫۱۵ kg', confidence: 'high' },
      breakingLoadKn: { value: '۶۷۵', rawText: '۶۷۵ kN', confidence: 'high' },
      reportedStrengthMpa: { value: '۳۰٫۰', rawText: '۳۰٫۰', confidence: 'high' },
      notes: { value: null, rawText: null, confidence: 'high' },
    },
    {
      sampleCode: { value: 'SMP-1042', rawText: 'SMP-1042', confidence: 'high' },
      specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
      ageDays: { value: '۲۸', rawText: '۲۸', confidence: 'high' },
      specimenIndex: { value: 2, rawText: '۲', confidence: 'high' },
      weightKg: { value: '۸٫۲۵', rawText: '۸٫۲۵ kg', confidence: 'high' },
      breakingLoadKn: { value: '۷۲۰', rawText: '۷۲۰ kN', confidence: 'high' },
      // Discrepancy: 720 kN -> 32.0 MPa, handwritten 36.0 MPa (> 1.5 diff)
      reportedStrengthMpa: { value: '۳۶٫۰', rawText: '۳۶٫۰', confidence: 'medium' },
      notes: { value: null, rawText: null, confidence: 'high' },
    },
    {
      sampleCode: { value: 'SMP-2010', rawText: 'SMP-2010', confidence: 'high' },
      specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
      ageDays: { value: '۷', rawText: '۷', confidence: 'high' },
      specimenIndex: { value: 1, rawText: '۱', confidence: 'high' },
      weightKg: { value: '۸٫۰۵', rawText: '۸٫۰۵ kg', confidence: 'high' },
      breakingLoadKn: { value: '۴۵۰', rawText: '۴۵۰ kN', confidence: 'high' },
      reportedStrengthMpa: { value: '۲۰٫۰', rawText: '۲۰٫۰', confidence: 'high' },
      notes: { value: null, rawText: null, confidence: 'high' },
    },
  ],
};

const MOCK_SITE_FINAL_REPORT: RawSiteFinalReportPayload = {
  deliveredVolumeM3: { value: '۳۲٫۵', rawText: '۳۲٫۵ مترمکعب', confidence: 'high' },
  emptyCylindersCount: { value: '۶', rawText: '۶ عدد', confidence: 'high' },
  curingExplained: { value: true, rawText: '✓', confidence: 'high' },
  supervisionErrorsSummary: { value: 'مورد خاصی مشاهده نشد', rawText: 'نداشت', confidence: 'high' },
  personnelFaultsSummary: { value: null, rawText: null, confidence: 'high' },
  reportText: {
    value: 'عملیات بتن‌ریزی سقف طبقه سوم بدون وقفه و مطابق اسلامپ درخواستی انجام شد.',
    rawText: 'عملیات بتن‌ریزی سقف طبقه سوم بدون وقفه انجام شد.',
    confidence: 'medium',
  },
  additivesUsed: [
    {
      code: { value: 'SP-400', rawText: 'SP-400', confidence: 'high' },
      name: { value: 'فوق‌روان‌کننده پلی‌کربوکسیلات', rawText: 'فوق‌روان‌کننده', confidence: 'high' },
      amount: { value: '۴٫۵', rawText: '۴٫۵ لیتر', confidence: 'high' },
      unit: { value: 'liter', rawText: 'لیتر', confidence: 'high' },
    },
  ],
};

const MOCK_DISPATCH_SCHEDULE: RawDispatchSchedulePayload = {
  scheduleDateJalali: { value: '۱۹ مرداد ماه ۱۴۰۵', rawText: '۱۹ مرداد ماه ۱۴۰۵', confidence: 'high' },
  shiftLabel: { value: 'دوشنبه شب', rawText: 'بار: دوشنبه شب', confidence: 'high' },
  totalVolumeM3: { value: '۵۰۰', rawText: 'متراژ کل: ۵۰۰', confidence: 'high' },
  rows: [
    {
      rowNumber: 1,
      customerNameAndCode: { value: 'کاشانی ۶۹۵۶', rawText: 'کاشانی ۶۹۵۶', confidence: 'high' },
      address: { value: 'جردن تور', rawText: 'جردن تور', confidence: 'high' },
      salesperson: { value: 'فتاحی', rawText: 'فتاحی', confidence: 'high' },
      volumeM3: { value: '۵۰', rawText: '۵۰', confidence: 'high' },
      cementContentKgM3: { value: '۴۵۰', rawText: '۴۵۰', confidence: 'high' },
      concreteGrade: { value: 'C35', rawText: 'C35', confidence: 'high' },
      dischargeMethod: { value: 'P4', rawText: 'P4', confidence: 'high' },
      pourStage: { value: 'دیوار ستون لابی', rawText: 'دیوار ستون لابی', confidence: 'high' },
      scheduledTime: { value: '11', rawText: '۱۱', confidence: 'high' },
      notes: { value: 'ماشین ۱ اول ۸ متری شن ۶-۱۲', rawText: 'ماشین ۱ اول ۸ متری شن ۶-۱۲', confidence: 'medium' },
    },
    {
      rowNumber: 2,
      customerNameAndCode: { value: 'رصاف ۶۱۳۲', rawText: 'رصاف ۶۱۳۲', confidence: 'high' },
      address: { value: 'پاسداران نبش بهارستان ششم', rawText: 'پاسداران نبش بهارستان ششم', confidence: 'high' },
      salesperson: { value: 'شیخعلی', rawText: 'شیخعلی', confidence: 'high' },
      volumeM3: { value: '۱۸۰', rawText: '۱۸۰', confidence: 'high' },
      cementContentKgM3: { value: '۴۷۵', rawText: '۴۷۵', confidence: 'high' },
      concreteGrade: { value: 'C40', rawText: 'C40', confidence: 'high' },
      dischargeMethod: { value: 'P5', rawText: 'P5', confidence: 'high' },
      pourStage: { value: 'فنداسیون', rawText: 'فنداسیون', confidence: 'high' },
      scheduledTime: { value: '7', rawText: '۷', confidence: 'high' },
      notes: { value: 'تکنولوژی بتن خاص', rawText: 'تکنولوژی بتن خاص', confidence: 'high' },
    },
    {
      rowNumber: 3,
      customerNameAndCode: { value: 'حنیفی ۶۱۴۰', rawText: 'حنیفی ۶۱۴۰', confidence: 'high' },
      address: { value: 'خیام بالاتر از میدان اعدام', rawText: 'خیام بالاتر از میدان اعدام', confidence: 'high' },
      salesperson: { value: 'ابادی', rawText: 'ابادی', confidence: 'high' },
      volumeM3: { value: '۵۰', rawText: '۵۰', confidence: 'high' },
      cementContentKgM3: { value: '۴۲۵', rawText: '۴۲۵', confidence: 'high' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      dischargeMethod: { value: 'P7', rawText: 'P7', confidence: 'high' },
      pourStage: { value: 'سقف -۲', rawText: 'سقف -۲', confidence: 'high' },
      scheduledTime: { value: '8', rawText: '۸', confidence: 'high' },
      notes: { value: 'تکنولوژی بتن خاص', rawText: 'تکنولوژی بتن خاص', confidence: 'high' },
    },
    {
      rowNumber: 4,
      customerNameAndCode: { value: 'روحی ۷۱۰۷', rawText: 'روحی ۷۱۰۷', confidence: 'high' },
      address: { value: 'بازار تهران حمام چال کوچه ماه رویان', rawText: 'بازار تهران حمام چال کوچه ماه رویان', confidence: 'high' },
      salesperson: { value: 'ابادی', rawText: 'ابادی', confidence: 'high' },
      volumeM3: { value: '۷۰', rawText: '۷۰', confidence: 'high' },
      cementContentKgM3: { value: '۳۷۵', rawText: '۳۷۵', confidence: 'high' },
      concreteGrade: { value: 'C25', rawText: 'C25', confidence: 'high' },
      dischargeMethod: { value: 'P3', rawText: 'P3', confidence: 'high' },
      pourStage: { value: 'چاه', rawText: 'چاه', confidence: 'high' },
      scheduledTime: { value: '11', rawText: '۱۱', confidence: 'high' },
      notes: { value: 'تکنولوژی بتن خاص', rawText: 'تکنولوژی بتن خاص', confidence: 'high' },
    },
    {
      rowNumber: 5,
      customerNameAndCode: { value: 'چشم پزشکی ۶۵۲۸', rawText: 'چشم پزشکی ۶۵۲۸', confidence: 'high' },
      address: { value: 'ولیعصر کوچه اسفندیار نبش چشم پزشکی نور', rawText: 'ولیعصر کوچه اسفندیار نبش چشم پزشکی نور', confidence: 'high' },
      salesperson: { value: 'فتاحی', rawText: 'فتاحی', confidence: 'high' },
      volumeM3: { value: '۱۳۰', rawText: '۱۳۰', confidence: 'high' },
      cementContentKgM3: { value: '۴۲۵', rawText: '۴۲۵', confidence: 'high' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      dischargeMethod: { value: 'P6', rawText: 'P6', confidence: 'high' },
      pourStage: { value: 'سقف ۱۳', rawText: 'سقف ۱۳', confidence: 'high' },
      scheduledTime: { value: '9', rawText: '۹', confidence: 'high' },
      notes: { value: 'تکنولوژی بتن خاص', rawText: 'تکنولوژی بتن خاص', confidence: 'high' },
    },
  ],
};

const MOCK_PROJECT_BREAK_LEDGER: RawProjectBreakLedgerPayload = {
  pageNumber: { value: '۱۲', rawText: '۱۲', confidence: 'high' },
  defaultYearJalali: { value: '1405', rawText: '۱۴۰۵', confidence: 'high' },
  specimenShape: { value: 'CUBE', rawText: 'مکعبی', confidence: 'high' },
  rows: [
    {
      sampleNumber: { value: '۸۲۹', rawText: '۸۲۹', confidence: 'high' },
      isCancelledRow: { value: false, rawText: null, confidence: 'high' },
      samplingDateJalali: { value: '05/14', rawText: '۵/۱۴', confidence: 'high' },
      technicianName: { value: 'مرادی', rawText: 'مرادی', confidence: 'high' },
      customerNameOrCode: { value: 'حسنی', rawText: 'حسنی', confidence: 'medium' },
      projectAddress: { value: 'ضلع پاک ارمنستان', rawText: 'ضلع پاک ارمنستان', confidence: 'medium' },
      concreteGrade: { value: 'C30', rawText: 'C30 (اصلاح‌شده)', confidence: 'medium' },
      cementContentKgM3: { value: '425', rawText: '۴۲۵', confidence: 'high' },
      pourSection: { value: 'ستون', rawText: 'ستون', confidence: 'high' },
      day7DateJalali: { value: '05/21', rawText: '۵/۲۱', confidence: 'high' },
      day7WeightKg: { value: '8.15', rawText: '۸٫۱۵', confidence: 'high' },
      day7LoadKn: { value: '562.5', rawText: '۵۶۲٫۵', confidence: 'high' },
      day28DateJalali: { value: '06/11', rawText: '۶/۱۱', confidence: 'high' },
      day28Weight1Kg: { value: '8.20', rawText: '۸٫۲', confidence: 'high' },
      day28Weight2Kg: { value: '8.18', rawText: '۸٫۱۸', confidence: 'high' },
      day28Load1Kn: { value: '742.5', rawText: '۷۴۲٫۵', confidence: 'high' },
      day28Load2Kn: { value: '765.0', rawText: '۷۶۵', confidence: 'high' },
    },
    {
      sampleNumber: { value: '۸۳۰', rawText: '۸۳۰', confidence: 'high' },
      isCancelledRow: { value: false, rawText: null, confidence: 'high' },
      samplingDateJalali: { value: '"', rawText: '"', confidence: 'medium' },
      technicianName: { value: '"', rawText: '"', confidence: 'medium' },
      customerNameOrCode: { value: '"', rawText: '"', confidence: 'medium' },
      projectAddress: { value: '"', rawText: '"', confidence: 'medium' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      cementContentKgM3: { value: '425', rawText: '۴۲۵', confidence: 'medium' },
      pourSection: { value: 'دیوار', rawText: 'دیوار', confidence: 'high' },
      day7DateJalali: { value: null, rawText: null, confidence: 'high' },
      day7WeightKg: { value: null, rawText: null, confidence: 'high' },
      day7LoadKn: { value: null, rawText: null, confidence: 'high' },
      day28DateJalali: { value: null, rawText: null, confidence: 'high' },
      day28Weight1Kg: { value: null, rawText: null, confidence: 'high' },
      day28Weight2Kg: { value: null, rawText: null, confidence: 'high' },
      day28Load1Kn: { value: null, rawText: null, confidence: 'high' },
      day28Load2Kn: { value: null, rawText: null, confidence: 'high' },
    },
    {
      sampleNumber: { value: '۸۳۵', rawText: '۸۳۵', confidence: 'high' },
      isCancelledRow: { value: true, rawText: '-', confidence: 'high' },
      samplingDateJalali: { value: '-', rawText: '-', confidence: 'high' },
      technicianName: { value: '-', rawText: '-', confidence: 'high' },
      customerNameOrCode: { value: '-', rawText: '-', confidence: 'high' },
      projectAddress: { value: '-', rawText: '-', confidence: 'high' },
      concreteGrade: { value: '-', rawText: '-', confidence: 'high' },
      cementContentKgM3: { value: null, rawText: '-', confidence: 'high' },
      pourSection: { value: '-', rawText: '-', confidence: 'high' },
    },
    {
      sampleNumber: { value: '۸۴۱', rawText: '۸۴۱', confidence: 'high' },
      isCancelledRow: { value: false, rawText: null, confidence: 'high' },
      samplingDateJalali: { value: '05/16', rawText: '۵/۱۶', confidence: 'high' },
      technicianName: { value: 'برکت', rawText: 'برکت', confidence: 'high' },
      customerNameOrCode: { value: 'فرهادی', rawText: 'فرهادی', confidence: 'high' },
      projectAddress: { value: 'حسینیه نگارستان هشتم', rawText: 'حسینیه نگارستان هشتم', confidence: 'medium' },
      concreteGrade: { value: 'C40', rawText: 'C40', confidence: 'high' },
      cementContentKgM3: { value: '475', rawText: '۴۷۵', confidence: 'high' },
      pourSection: { value: 'ستون', rawText: 'ستون', confidence: 'high' },
    },
  ],
};

const MOCK_FIXTURES: Record<OcrDocumentType, unknown> = {
  ORDER_MIX_DESIGN: MOCK_ORDER_MIX_DESIGN,
  BATCH_TICKET_TRUCKS: MOCK_BATCH_TICKET_TRUCKS,
  FRESH_CONCRETE_LOG: MOCK_FRESH_CONCRETE_LOG,
  LAB_BREAK_SHEET: MOCK_LAB_BREAK_SHEET,
  PRE_POUR_DISPATCH_CHECKLIST: MOCK_PRE_POUR_DISPATCH_CHECKLIST,
  SITE_SAMPLING_LOG: MOCK_SITE_SAMPLING_LOG,
  LAB_DAILY_BREAK_LOG: MOCK_LAB_DAILY_BREAK_LOG,
  SITE_FINAL_REPORT: MOCK_SITE_FINAL_REPORT,
  DISPATCH_SCHEDULE: MOCK_DISPATCH_SCHEDULE,
  PROJECT_BREAK_LEDGER: MOCK_PROJECT_BREAK_LEDGER,
};

export function getMockOcrPayload(docType: OcrDocumentType): unknown {
  return JSON.parse(JSON.stringify(MOCK_FIXTURES[docType])) as unknown;
}
