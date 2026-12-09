import { describe, expect, it } from 'vitest';
import {
  buildVlmExtractionPrompt,
  countPendingReviewIssues,
  mapBatchTicketToDispatchedTrucks,
  mapFreshConcreteToTruckChecks,
  mapLabBreakSheetToBreakTestDraft,
  mapOrderMixDesignToOrderDraft,
  OCR_RESPONSE_SCHEMAS,
  OcrVerificationRequiredError,
  validateOcrExtraction,
  type OcrDocumentType,
} from '../index';

describe('Document OCR Domain — Schemas, Validation & Mappers', () => {
  it('validates strict JSON Schemas and Persian prompts for all 4 document types', () => {
    const docTypes: OcrDocumentType[] = [
      'ORDER_MIX_DESIGN',
      'BATCH_TICKET_TRUCKS',
      'FRESH_CONCRETE_LOG',
      'LAB_BREAK_SHEET',
    ];

    for (const docType of docTypes) {
      const schema = OCR_RESPONSE_SCHEMAS[docType];
      expect(schema.additionalProperties).toBe(false);
      expect(Array.isArray(schema.required)).toBe(true);

      const prompt = buildVlmExtractionPrompt(docType);
      expect(prompt.systemPrompt).toContain('NEVER hallucinate');
      expect(prompt.userPrompt).toContain(docType);
      expect(prompt.responseSchema).toBe(schema);
    }
  });

  it('parses Persian/Arabic handwritten digits, decimal separators, and messy units via parseNumericInput', () => {
    const validated = validateOcrExtraction('ORDER_MIX_DESIGN', {
      customerName: { value: 'شرکت ساختمانی آفتاب', rawText: 'شرکت ساختمانی آفتاب', confidence: 'high' },
      projectName: { value: 'برج آفتاب', rawText: 'برج آفتاب', confidence: 'high' },
      concreteGrade: { value: 'C30', rawText: 'C30', confidence: 'high' },
      targetStrengthMpa: { value: '۳۰٫۵', rawText: '۳۰٫۵ MPa', confidence: 'high' },
      requiredVolumeM3: { value: '۱۵۰ مترمکعب', rawText: '۱۵۰ مترمکعب', confidence: 'high' },
      targetSlumpMm: { value: '۱۲۵ mm', rawText: '۱۲۵ mm', confidence: 'high' },
      maxAggregateSizeMm: { value: '۱۹ میلیمتر', rawText: '۱۹ میلیمتر', confidence: 'high' },
      cementContentKgM3: { value: '۳۸۰', rawText: '۳۸۰ kg/m3', confidence: 'high' },
      waterCementRatio: { value: '٠٫٤٥', rawText: '٠٫٤٥', confidence: 'high' },
      mixCode: { value: 'MIX-C30-19', rawText: 'MIX-C30-19', confidence: 'high' },
      scheduledDateJalali: { value: '۱۴۰۵/۰۹/۱۷', rawText: '۱۴۰۵/۰۹/۱۷', confidence: 'high' },
    });

    expect(validated.targetStrengthMpa.value).toBe(30.5);
    expect(validated.targetStrengthMpa.numeric?.normalizedValue).toBe('30.5');
    expect(validated.requiredVolumeM3.value).toBe(150);
    expect(validated.targetSlumpMm.value).toBe(125);
    expect(validated.waterCementRatio.value).toBe(0.45);
    expect(validated.waterCementRatio.numeric?.normalizedValue).toBe('0.45');
    expect(validated.targetStrengthMpa.isVerified).toBe(false);

    const summary = countPendingReviewIssues(validated);
    expect(summary).toEqual({
      errorCount: 0,
      warningCount: 0,
      lowConfidenceCount: 0,
      canApply: true,
    });

    const draft = mapOrderMixDesignToOrderDraft(validated);
    expect(draft.concreteGrade).toBe('C30');
    expect(draft.slumpMm).toBe(125);
    expect(draft.volumeM3).toBe(150);
    expect(draft.mixDesignPaper?.cementKgM3).toBe(380);
    expect(draft.mixDesignPaper?.waterCementRatio).toBe('0.45');
  });

  it('flags out-of-range slump, temperature, w/c ratio, negative water, and ISIRI 6044 water addition', () => {
    const orderValidated = validateOcrExtraction('ORDER_MIX_DESIGN', {
      customerName: { value: 'مشتری', confidence: 'high' },
      projectName: { value: 'پروژه', confidence: 'high' },
      concreteGrade: { value: 'C25', confidence: 'high' },
      targetStrengthMpa: { value: 25, confidence: 'high' },
      requiredVolumeM3: { value: 20, confidence: 'high' },
      targetSlumpMm: { value: 340, confidence: 'high' },
      maxAggregateSizeMm: { value: 19, confidence: 'high' },
      cementContentKgM3: { value: 350, confidence: 'high' },
      waterCementRatio: { value: 0.88, confidence: 'high' },
      mixCode: { value: 'M1', confidence: 'high' },
      scheduledDateJalali: { value: '1405/09/17', confidence: 'high' },
    });

    expect(orderValidated.targetSlumpMm.warnings.map((w) => w.code)).toContain('SLUMP_OUT_OF_RANGE');
    expect(orderValidated.waterCementRatio.warnings.map((w) => w.code)).toContain('WC_RATIO_OUT_OF_RANGE');

    const freshValidated = validateOcrExtraction('FRESH_CONCRETE_LOG', {
      rows: [
        {
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
          initialSlumpMm: { value: '۱۰۰', confidence: 'high' },
          finalSlumpMm: { value: '۳۲۰', confidence: 'high' },
          concreteTempC: { value: '۴۸ درجه', confidence: 'high' },
          ambientTempC: { value: '-۲۰', confidence: 'high' },
          waterAddedLiters: { value: '۱۲ لیتر', confidence: 'high' },
          additiveCode: { value: null, confidence: 'high' },
          additiveAmountLiters: { value: null, confidence: 'high' },
          isRejected: { value: false, confidence: 'high' },
          rejectionReason: { value: null, confidence: 'high' },
        },
        {
          plateNumber: { value: '۴۴ ب ۷۸۲-۱۱', confidence: 'high' },
          initialSlumpMm: { value: null, confidence: 'high' },
          finalSlumpMm: { value: 110, confidence: 'high' },
          concreteTempC: { value: 22, confidence: 'high' },
          ambientTempC: { value: 18, confidence: 'high' },
          waterAddedLiters: { value: -5, confidence: 'high' },
          additiveCode: { value: 'SP-400', confidence: 'high' },
          additiveAmountLiters: { value: 2.5, confidence: 'high' },
          isRejected: { value: false, confidence: 'high' },
          rejectionReason: { value: null, confidence: 'high' },
        },
      ],
    });

    expect(freshValidated.rows[0].finalSlumpMm.warnings[0]?.code).toBe('SLUMP_OUT_OF_RANGE');
    expect(freshValidated.rows[0].concreteTempC.warnings[0]?.code).toBe('CONCRETE_TEMP_OUT_OF_RANGE');
    expect(freshValidated.rows[0].ambientTempC.value).toBe(-20);
    expect(freshValidated.rows[0].ambientTempC.warnings[0]?.code).toBe('AMBIENT_TEMP_OUT_OF_RANGE');
    expect(freshValidated.rows[0].waterAddedLiters.warnings[0]?.code).toBe('ISIRI_6044_WATER_ADDED');
    expect(freshValidated.rows[1].waterAddedLiters.warnings[0]?.code).toBe('WATER_ADDED_NEGATIVE');
    expect(freshValidated.rows[1].waterAddedLiters.warnings[0]?.severity).toBe('error');
  });

  it('cross-checks kN to MPa on lab break sheets and auto-computes missing MPa', () => {
    // CUBE: 675 kN / 22,500 mm² = 30.00 MPa; handwritten 35.0 MPa -> diff 5.0 > 1.5 -> error
    const cubeSheet = validateOcrExtraction('LAB_BREAK_SHEET', {
      sampleCode: { value: 'SMP-1001', confidence: 'high' },
      specimenShape: { value: 'CUBE', confidence: 'high' },
      ageDays: { value: '۲۸', confidence: 'high' },
      testDateJalali: { value: '1405/10/15', confidence: 'high' },
      machineCode: { value: 'JACK-01', confidence: 'high' },
      operatorName: { value: 'رضایی', confidence: 'high' },
      specimens: [
        {
          index: 1,
          weightKg: { value: '۸٫۱', confidence: 'high' },
          breakingLoadKn: { value: '۶۷۵ kN', confidence: 'high' },
          reportedStrengthMpa: { value: '۳۵', confidence: 'high' },
        },
      ],
    });

    expect(cubeSheet.specimens[0].reportedStrengthMpa.warnings).toHaveLength(1);
    expect(cubeSheet.specimens[0].reportedStrengthMpa.warnings[0].code).toBe('STRENGTH_LOAD_MISMATCH');
    expect(cubeSheet.specimens[0].reportedStrengthMpa.warnings[0].severity).toBe('error');

    // CYLINDER: 530.14 kN / (π * 75²) ≈ 30.00 MPa; missing reportedStrengthMpa -> auto-computed warning
    const cylinderSheet = validateOcrExtraction('LAB_BREAK_SHEET', {
      sampleCode: { value: 'SMP-2002', confidence: 'high' },
      specimenShape: { value: 'استوانه‌ای', confidence: 'high' },
      ageDays: { value: 7, confidence: 'high' },
      specimens: [
        {
          index: 1,
          weightKg: { value: 12.6, confidence: 'high' },
          breakingLoadKn: { value: 530.14, confidence: 'high' },
          reportedStrengthMpa: { value: null, confidence: 'low' },
        },
      ],
    });

    expect(cylinderSheet.specimenShape.value).toBe('CYLINDER');
    expect(cylinderSheet.specimens[0].reportedStrengthMpa.value).toBeCloseTo(30, 1);
    expect(cylinderSheet.specimens[0].reportedStrengthMpa.warnings[0]?.code).toBe(
      'STRENGTH_AUTO_COMPUTED_FROM_LOAD',
    );
    expect(cylinderSheet.specimens[0].reportedStrengthMpa.warnings[0]?.severity).toBe('warning');
  });

  it('blocks mapping until flagged/low-confidence fields are verified, then maps all 4 types cleanly', () => {
    const batchValidated = validateOcrExtraction('BATCH_TICKET_TRUCKS', {
      rows: [
        {
          ticketNumber: { value: '5214', confidence: 'high' },
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'low' },
          driverName: { value: 'حسین کریمی', confidence: 'high' },
          deliveredVolumeM3: { value: '۸', confidence: 'high' },
          concreteGrade: { value: 'C30', confidence: 'high' },
          departureTime: { value: '08:15', confidence: 'high' },
          batchPlantName: { value: 'بچینگ ۱', confidence: 'high' },
        },
      ],
    });

    expect(countPendingReviewIssues(batchValidated)).toEqual({
      errorCount: 0,
      warningCount: 0,
      lowConfidenceCount: 1,
      canApply: false,
    });
    expect(() => mapBatchTicketToDispatchedTrucks(batchValidated)).toThrow(OcrVerificationRequiredError);

    // Human verifies low-confidence plate
    batchValidated.rows[0].plateNumber.isVerified = true;
    expect(countPendingReviewIssues(batchValidated).canApply).toBe(true);

    const trucks = mapBatchTicketToDispatchedTrucks(batchValidated);
    expect(trucks).toHaveLength(1);
    expect(trucks[0]).toMatchObject({
      plateNumber: '۲۱ ع ۴۵۶-۷۷',
      ticketNumber: '5214',
      plannedVolumeM3: 8,
      partIndex: 1,
      totalPartsCount: 1,
    });

    // Fresh concrete mapping after verification
    const freshValidated = validateOcrExtraction('FRESH_CONCRETE_LOG', {
      rows: [
        {
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
          initialSlumpMm: { value: 95, confidence: 'high' },
          finalSlumpMm: { value: 110, confidence: 'high' },
          concreteTempC: { value: 24, confidence: 'high' },
          ambientTempC: { value: 28, confidence: 'high' },
          waterAddedLiters: { value: 5, confidence: 'high' },
          additiveCode: { value: 'PCE-10', confidence: 'high' },
          additiveAmountLiters: { value: 3, confidence: 'high' },
          isRejected: { value: false, confidence: 'high' },
          rejectionReason: { value: null, confidence: 'high' },
        },
      ],
    });
    expect(() =>
      mapFreshConcreteToTruckChecks(freshValidated, { orderId: 'ord-1', siteAssignmentId: 'as-1' }),
    ).toThrow(OcrVerificationRequiredError);

    freshValidated.rows[0].waterAddedLiters.isVerified = true;
    const checks = mapFreshConcreteToTruckChecks(freshValidated, {
      orderId: 'ord-1',
      siteAssignmentId: 'as-1',
    });
    expect(checks[0]).toMatchObject({
      orderId: 'ord-1',
      siteAssignmentId: 'as-1',
      plateNumber: '۲۱ ع ۴۵۶-۷۷',
      slumpMm: 110,
      temperatureC: 24,
      ambientTempC: 28,
      waterAddedLiters: 5,
      isRejected: false,
      details: { initialSlumpMm: 95, finalSlumpMm: 110 },
    });

    // Lab break mapping
    const labValidated = validateOcrExtraction('LAB_BREAK_SHEET', {
      sampleCode: { value: 'SMP-3003', confidence: 'high' },
      specimenShape: { value: 'CUBE', confidence: 'high' },
      ageDays: { value: 28, confidence: 'high' },
      testDateJalali: { value: '1405/10/20', confidence: 'high' },
      machineCode: { value: 'JACK-02', confidence: 'high' },
      operatorName: { value: 'احمدی', confidence: 'high' },
      specimens: [
        {
          index: 1,
          weightKg: { value: 8.2, confidence: 'high' },
          breakingLoadKn: { value: 675, confidence: 'high' },
          reportedStrengthMpa: { value: 30, confidence: 'high' },
        },
        {
          index: 2,
          weightKg: { value: 8.4, confidence: 'high' },
          breakingLoadKn: { value: 720, confidence: 'high' },
          reportedStrengthMpa: { value: 32, confidence: 'high' },
        },
      ],
    });
    const breakDraft = mapLabBreakSheetToBreakTestDraft(labValidated);
    expect(breakDraft).toMatchObject({
      sampleCode: 'SMP-3003',
      specimenShape: 'CUBE',
      ageDays: 28,
      compressiveStrengthMpa: 31,
      breakingLoadKn: 697.5,
      specimenWeightKg: 8.3,
    });
    expect(breakDraft.specimens).toHaveLength(2);
  });
});
