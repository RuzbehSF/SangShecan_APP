import { describe, expect, it } from 'vitest';
import {
  addExtractionRow,
  buildVlmExtractionPrompt,
  countPendingReviewIssues,
  extractDocumentWithOcr,
  getMockOcrPayload,
  mapLabDailyBreakLogToGroupedDrafts,
  mapPrePourDispatchChecklistToDraft,
  mapSiteFinalReportToDraft,
  mapSiteSamplingLogToSampleDrafts,
  OCR_RESPONSE_SCHEMAS,
  OcrVerificationRequiredError,
  removeExtractionRow,
  toggleFieldVerified,
  updateOcrFieldValue,
  validateOcrExtraction,
  verifyAllWarnings,
  type OcrDocumentType,
} from '../index';

const ALL_8_DOC_TYPES: OcrDocumentType[] = [
  'ORDER_MIX_DESIGN',
  'BATCH_TICKET_TRUCKS',
  'FRESH_CONCRETE_LOG',
  'LAB_BREAK_SHEET',
  'PRE_POUR_DISPATCH_CHECKLIST',
  'SITE_SAMPLING_LOG',
  'LAB_DAILY_BREAK_LOG',
  'SITE_FINAL_REPORT',
];

const NEW_4_DOC_TYPES: OcrDocumentType[] = [
  'PRE_POUR_DISPATCH_CHECKLIST',
  'SITE_SAMPLING_LOG',
  'LAB_DAILY_BREAK_LOG',
  'SITE_FINAL_REPORT',
];

describe('Phase 6 — Full 8-Document OCR Coverage', () => {
  it('defines strict Draft-07 JSON Schemas, VLM prompts, and mock payloads for all 8 document types', () => {
    for (const docType of ALL_8_DOC_TYPES) {
      const schema = OCR_RESPONSE_SCHEMAS[docType];
      expect(schema).toBeDefined();
      expect(schema.additionalProperties).toBe(false);
      expect(Array.isArray(schema.required)).toBe(true);

      const prompt = buildVlmExtractionPrompt(docType);
      expect(prompt.systemPrompt).toContain('NEVER hallucinate');
      expect(prompt.userPrompt).toContain(docType);
      expect(prompt.responseSchema).toBe(schema);

      const mockPayload = getMockOcrPayload(docType);
      expect(mockPayload).toBeTruthy();
    }
  });

  it('validates engineering rules across all 4 new document types', () => {
    // 1. PRE_POUR_DISPATCH_CHECKLIST: mold count & ambiguous checkbox
    const prePour = validateOcrExtraction('PRE_POUR_DISPATCH_CHECKLIST', {
      plannedMoldCount: { value: -3, confidence: 'high' },
      factoryPrepConfirmed: { value: true, confidence: 'high' },
      accessClear: { value: true, confidence: 'high' },
      vibratorReady: { value: true, confidence: 'high' },
      safetyConfirmed: { value: true, confidence: 'high' },
      initialGroutDiscarded: { value: null, confidence: 'low' },
      vibrationBriefed: { value: true, confidence: 'high' },
      foremanSigned: { value: true, confidence: 'high' },
    });
    expect(prePour.plannedMoldCount.warnings[0]?.code).toBe('MOLD_COUNT_NEGATIVE');
    expect(prePour.plannedMoldCount.warnings[0]?.severity).toBe('error');
    expect(prePour.initialGroutDiscarded.warnings[0]?.code).toBe('AMBIGUOUS_CHECKBOX');

    // 2. SITE_SAMPLING_LOG: cubeCount, ambientTempC, ISIRI 6044 error note
    const sampling = validateOcrExtraction('SITE_SAMPLING_LOG', {
      rows: [
        {
          sampleCode: { value: 'SMP-1', confidence: 'high' },
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
          specimenShape: { value: 'CUBE', confidence: 'high' },
          cubeCount: { value: 5, confidence: 'high' }, // non-multiple of 3 warning
          ambientTempC: { value: 60, confidence: 'high' }, // out of range warning
          supervisionLabErrorObserved: { value: true, confidence: 'high' },
          supervisionLabErrorNote: { value: null, confidence: 'high' }, // warning
        },
        {
          sampleCode: { value: 'SMP-2', confidence: 'high' },
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
          specimenShape: { value: 'CUBE', confidence: 'high' },
          cubeCount: { value: 0, confidence: 'high' }, // error
        },
      ],
    });
    expect(sampling.rows[0].cubeCount.warnings[0]?.code).toBe('CUBE_COUNT_NON_STANDARD');
    expect(sampling.rows[0].ambientTempC.warnings[0]?.code).toBe('AMBIENT_TEMP_OUT_OF_RANGE');
    expect(sampling.rows[0].supervisionLabErrorNote.warnings[0]?.code).toBe('ISIRI_6044_ERROR_NOTE_REQUIRED');
    expect(sampling.rows[1].cubeCount.warnings[0]?.code).toBe('CUBE_COUNT_INVALID');
    expect(sampling.rows[1].cubeCount.warnings[0]?.severity).toBe('error');

    // 3. LAB_DAILY_BREAK_LOG: ageDays, weightKg, and per-row kN -> MPa mismatch
    const dailyBreak = validateOcrExtraction('LAB_DAILY_BREAK_LOG', {
      rows: [
        {
          sampleCode: { value: 'SMP-1', confidence: 'high' },
          specimenShape: { value: 'CUBE', confidence: 'high' },
          ageDays: { value: 10, confidence: 'high' },
          weightKg: { value: 2.5, confidence: 'high' },
          breakingLoadKn: { value: 675, confidence: 'high' },
          reportedStrengthMpa: { value: 36, confidence: 'high' },
        },
      ],
    });
    expect(dailyBreak.rows[0].ageDays.warnings[0]?.code).toBe('AGE_DAYS_NON_STANDARD');
    expect(dailyBreak.rows[0].weightKg.warnings[0]?.code).toBe('WEIGHT_OUT_OF_RANGE');
    expect(dailyBreak.rows[0].reportedStrengthMpa.warnings[0]?.code).toBe('STRENGTH_LOAD_MISMATCH');
    expect(dailyBreak.rows[0].reportedStrengthMpa.warnings[0]?.severity).toBe('error');

    // 4. SITE_FINAL_REPORT: negative volume, empty cylinders & additive amount
    const finalRep = validateOcrExtraction('SITE_FINAL_REPORT', {
      deliveredVolumeM3: { value: -10, confidence: 'high' },
      emptyCylindersCount: { value: -1, confidence: 'high' },
      reportText: { value: 'گزارش', confidence: 'high' },
      additivesUsed: [
        {
          code: { value: 'SP', confidence: 'high' },
          amount: { value: -2, confidence: 'high' },
        },
      ],
    });
    expect(finalRep.deliveredVolumeM3.warnings[0]?.code).toBe('DELIVERED_VOLUME_NEGATIVE');
    expect(finalRep.emptyCylindersCount.warnings[0]?.code).toBe('EMPTY_CYLINDERS_INVALID');
    expect(finalRep.additivesUsed[0].amount.warnings[0]?.code).toBe('ADDITIVE_AMOUNT_NEGATIVE');
  });

  it('supports reviewState edits, row add/remove, and unlocks canApply after fixing errors', () => {
    const prePour = validateOcrExtraction('PRE_POUR_DISPATCH_CHECKLIST', getMockOcrPayload('PRE_POUR_DISPATCH_CHECKLIST'));
    expect(countPendingReviewIssues(prePour).canApply).toBe(false);

    const fixedPrePour = updateOcrFieldValue(prePour, 'initialGroutDiscarded', true);
    expect(countPendingReviewIssues(fixedPrePour).canApply).toBe(true);

    // LAB_DAILY_BREAK_LOG row edit + add/remove
    const daily = validateOcrExtraction('LAB_DAILY_BREAK_LOG', getMockOcrPayload('LAB_DAILY_BREAK_LOG'));
    expect(countPendingReviewIssues(daily).errorCount).toBe(1);

    // Fixing mismatched MPa on row 1 unlocks canApply
    const fixedDaily = updateOcrFieldValue(daily, { rowIndex: 1, field: 'reportedStrengthMpa' }, '32.0');
    expect(countPendingReviewIssues(fixedDaily).canApply).toBe(true);

    const withAdded = addExtractionRow(fixedDaily);
    expect(withAdded.rows).toHaveLength(4);
    const afterRemove = removeExtractionRow(withAdded, 3);
    expect(afterRemove.rows).toHaveLength(3);
  });

  it('enforces OcrVerificationRequiredError and maps all 4 new document types including grouped daily break logs', () => {
    // 1. PRE_POUR_DISPATCH_CHECKLIST mapper
    const prePour = validateOcrExtraction('PRE_POUR_DISPATCH_CHECKLIST', getMockOcrPayload('PRE_POUR_DISPATCH_CHECKLIST'));
    expect(() => mapPrePourDispatchChecklistToDraft(prePour)).toThrow(OcrVerificationRequiredError);
    const verifiedPrePour = toggleFieldVerified(prePour, 'initialGroutDiscarded', true);
    const prePourDraft = mapPrePourDispatchChecklistToDraft(verifiedPrePour);
    expect(prePourDraft.plannedMoldCount).toBe(9);
    expect(prePourDraft.projectRepName).toBe('مهندس رضایی');
    expect(prePourDraft.equipmentChecked?.molds).toBe(true);

    // 2. SITE_SAMPLING_LOG mapper
    const sampling = verifyAllWarnings(
      validateOcrExtraction('SITE_SAMPLING_LOG', getMockOcrPayload('SITE_SAMPLING_LOG')),
    );
    const sampleDrafts = mapSiteSamplingLogToSampleDrafts(sampling, {
      orderId: 'ord-6',
      siteAssignmentId: 'as-6',
    });
    expect(sampleDrafts).toHaveLength(2);
    expect(sampleDrafts[0]).toMatchObject({
      orderId: 'ord-6',
      sampleCode: 'SMP-1042',
      cubeCount: 9,
      specimenShape: 'CUBE',
    });

    // 3. LAB_DAILY_BREAK_LOG grouped mapper (2 distinct sampleCode groups: SMP-1042 & SMP-2010)
    const dailyRaw = validateOcrExtraction('LAB_DAILY_BREAK_LOG', getMockOcrPayload('LAB_DAILY_BREAK_LOG'));
    expect(() => mapLabDailyBreakLogToGroupedDrafts(dailyRaw)).toThrow(OcrVerificationRequiredError);
    const dailyVerified = updateOcrFieldValue(dailyRaw, { rowIndex: 1, field: 'reportedStrengthMpa' }, '32.0');
    const grouped = mapLabDailyBreakLogToGroupedDrafts(dailyVerified);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({
      sampleCode: 'SMP-1042',
      ageDays: 28,
      meanStrengthMpa: 31, // (30.0 + 32.0) / 2
      meanLoadKn: 697.5, // (675 + 720) / 2
    });
    expect(grouped[0].specimens).toHaveLength(2);
    expect(grouped[1]).toMatchObject({
      sampleCode: 'SMP-2010',
      ageDays: 7,
      meanStrengthMpa: 20,
    });

    // 4. SITE_FINAL_REPORT mapper
    const finalReport = validateOcrExtraction('SITE_FINAL_REPORT', getMockOcrPayload('SITE_FINAL_REPORT'));
    const reportDraft = mapSiteFinalReportToDraft(finalReport, {
      orderId: 'ord-6',
      siteAssignmentId: 'as-6',
    });
    expect(reportDraft).toMatchObject({
      orderId: 'ord-6',
      deliveredVolumeM3: 32.5,
      emptyCylindersCount: 6,
      details: { curingExplained: true },
    });
    expect(reportDraft.additivesUsed).toHaveLength(1);
  });

  it('extracts and validates all 4 new document types cleanly in mock mode', async () => {
    const dummyImage = new Blob(['mock'], { type: 'image/jpeg' });
    for (const docType of NEW_4_DOC_TYPES) {
      const res = await extractDocumentWithOcr({
        docType,
        image: dummyImage,
        mode: 'mock',
      });
      expect(res.docType).toBe(docType);
      expect(res.meta.source).toBe('mock');
    }
  });
});
