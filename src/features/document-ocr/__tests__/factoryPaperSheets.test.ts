import { describe, expect, it } from 'vitest';
import {
  addExtractionRow,
  buildVlmExtractionPrompt,
  countPendingReviewIssues,
  getMockOcrPayload,
  mapDispatchScheduleToOrderInputs,
  mapProjectBreakLedgerToImportPlan,
  OCR_RESPONSE_SCHEMAS,
  parseJalaliDateToIsoDate,
  removeExtractionRow,
  toggleFieldVerified,
  updateOcrFieldValue,
  validateOcrExtraction,
  verifyAllWarnings,
  type OcrDocumentType,
} from '../index';

const NEW_LEDGER_TYPES: OcrDocumentType[] = ['DISPATCH_SCHEDULE', 'PROJECT_BREAK_LEDGER'];

describe('Factory Paper Ledgers — DISPATCH_SCHEDULE & PROJECT_BREAK_LEDGER', () => {
  it('defines strict Draft-07 schemas, Persian VLM prompts, and mock fixtures', () => {
    for (const docType of NEW_LEDGER_TYPES) {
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

  it('parses Persian month Jalali dates and full/short numeric Jalali dates to YYYY-MM-DD', () => {
    expect(parseJalaliDateToIsoDate('۱۹ مرداد ماه ۱۴۰۵')).toBe('2026-08-10');
    expect(parseJalaliDateToIsoDate('1405/05/19')).toBe('2026-08-10');
    expect(parseJalaliDateToIsoDate('05/14', 1405)).toBe('2026-08-05');
  });

  it('validates DISPATCH_SCHEDULE total volume mismatch and maps all 5 rows to CreateLocalOrderInput', () => {
    const validated = validateOcrExtraction(
      'DISPATCH_SCHEDULE',
      getMockOcrPayload('DISPATCH_SCHEDULE'),
    );

    expect(validated.rows).toHaveLength(5);
    expect(validated.totalVolumeM3.warnings.some((w) => w.code === 'TOTAL_VOLUME_MISMATCH')).toBe(true);

    const reviewed = verifyAllWarnings(validated);
    expect(countPendingReviewIssues(reviewed).canApply).toBe(true);

    const orders = mapDispatchScheduleToOrderInputs(reviewed);
    expect(orders).toHaveLength(5);
    expect(orders[0]).toMatchObject({
      orderNumber: 'ORD-6956',
      customerName: 'کاشانی ۶۹۵۶',
      destinationTitle: 'دیوار ستون لابی',
      concreteGrade: 'C35',
      targetStrengthMpa: 35,
      volumeM3: 50,
      assignedDate: '2026-08-10',
      scheduledTime: '11:00',
    });
    expect(orders[1].mixDesignPaper?.cementKgM3).toBe(475);
    expect(orders[4].notes).toContain('بازاریاب: فتاحی');
  });

  it('inherits ditto marks, excludes cancelled "-" rows, and computes 7d/28d MPa in PROJECT_BREAK_LEDGER', () => {
    const validated = validateOcrExtraction(
      'PROJECT_BREAK_LEDGER',
      getMockOcrPayload('PROJECT_BREAK_LEDGER'),
    );

    expect(validated.rows).toHaveLength(4);
    // Row 830 inherited ditto marks from row 829
    expect(validated.rows[1].customerNameOrCode.value).toBe('حسنی');
    expect(validated.rows[1].technicianName.value).toBe('مرادی');
    expect(validated.rows[1].customerNameOrCode.warnings.some((w) => w.code === 'DITTO_INHERITED')).toBe(true);

    // Row 835 is cancelled "-" and does not block verification
    expect(validated.rows[2].isCancelledRow.value).toBe(true);

    const reviewed = verifyAllWarnings(validated);
    expect(countPendingReviewIssues(reviewed).canApply).toBe(true);

    const plan = mapProjectBreakLedgerToImportPlan(reviewed);
    // Cancelled row 835 must be skipped
    expect(plan).toHaveLength(3);
    expect(plan.map((item) => item.sampleNumber)).toEqual(['829', '830', '841']);

    const row829 = plan[0];
    expect(row829.orderInput.assignedDate).toBe('2026-08-05');
    expect(row829.breakTests).toHaveLength(2);
    expect(row829.breakTests[0].ageDays).toBe(7);
    expect(row829.breakTests[0].compressiveStrengthMpa).toBe(25); // 562.5 kN / 22,500 mm²
    expect(row829.breakTests[1].ageDays).toBe(28);
    expect(row829.breakTests[1].specimens).toHaveLength(2);
    expect(row829.breakTests[1].compressiveStrengthMpa).toBe(33.5); // mean(33.0, 34.0)
  });

  it('supports reviewState editing, toggling isCancelledRow, and row add/remove for both types', () => {
    let schedule = validateOcrExtraction('DISPATCH_SCHEDULE', getMockOcrPayload('DISPATCH_SCHEDULE'));
    schedule = updateOcrFieldValue(schedule, { rowIndex: 0, field: 'volumeM3' }, '70');
    expect(schedule.rows[0].volumeM3.value).toBe(70);
    expect(schedule.rows[0].volumeM3.isVerified).toBe(true);
    // 70 + 180 + 50 + 70 + 130 = 500 -> mismatch warning cleared
    expect(schedule.totalVolumeM3.warnings).toHaveLength(0);

    schedule = addExtractionRow(schedule);
    expect(schedule.rows).toHaveLength(6);
    schedule = removeExtractionRow(schedule, 5);
    expect(schedule.rows).toHaveLength(5);

    let ledger = validateOcrExtraction('PROJECT_BREAK_LEDGER', getMockOcrPayload('PROJECT_BREAK_LEDGER'));
    ledger = updateOcrFieldValue(ledger, { rowIndex: 0, field: 'isCancelledRow' }, true);
    expect(ledger.rows[0].isCancelledRow.value).toBe(true);
    ledger = toggleFieldVerified(ledger, { rowIndex: 3, field: 'concreteGrade' }, true);
    expect(ledger.rows[3].concreteGrade.isVerified).toBe(true);
    ledger = addExtractionRow(ledger);
    expect(ledger.rows).toHaveLength(5);
    ledger = removeExtractionRow(ledger, 4);
    expect(ledger.rows).toHaveLength(4);
  });
});
