import { describe, expect, it } from 'vitest';
import {
  addExtractionRow,
  applyReviewGuards,
  countPendingReviewIssues,
  removeExtractionRow,
  toggleFieldVerified,
  updateOcrFieldValue,
  validateOcrExtraction,
  verifyAllWarnings,
} from '../index';

describe('Document OCR Review State — Immutable Edits, Guards & Verification', () => {
  it('immutably updates fields and re-runs kN -> MPa cross-check on LAB_BREAK_SHEET', () => {
    const initial = validateOcrExtraction('LAB_BREAK_SHEET', {
      sampleCode: { value: 'SMP-101', confidence: 'high' },
      specimenShape: { value: 'CUBE', confidence: 'high' },
      ageDays: { value: 28, confidence: 'high' },
      specimens: [
        {
          index: 1,
          weightKg: { value: 8.1, confidence: 'high' },
          breakingLoadKn: { value: 675, confidence: 'high' },
          // Mismatch: 675 kN -> 30 MPa, handwritten 35 MPa
          reportedStrengthMpa: { value: '۳۵', confidence: 'medium' },
        },
      ],
    });

    expect(initial.specimens[0].reportedStrengthMpa.warnings[0]?.code).toBe('STRENGTH_LOAD_MISMATCH');
    expect(initial.specimens[0].reportedStrengthMpa.isVerified).toBe(false);
    expect(countPendingReviewIssues(initial).canApply).toBe(false);

    // Fix handwritten MPa to 30 -> error clears and edited field is marked isVerified: true
    const fixed = updateOcrFieldValue(initial, { rowIndex: 0, field: 'reportedStrengthMpa' }, '۳۰');
    expect(fixed.specimens[0].reportedStrengthMpa.value).toBe(30);
    expect(fixed.specimens[0].reportedStrengthMpa.warnings).toHaveLength(0);
    expect(fixed.specimens[0].reportedStrengthMpa.isVerified).toBe(true);
    expect(countPendingReviewIssues(fixed).canApply).toBe(true);
    // Original remained immutable
    expect(initial.specimens[0].reportedStrengthMpa.value).toBe(35);

    // Editing breakingLoadKn to 900 kN (40 MPa) introduces a new mismatch error on reportedStrengthMpa
    const reBroken = updateOcrFieldValue(fixed, { rowIndex: 0, field: 'breakingLoadKn' }, '900');
    expect(reBroken.specimens[0].breakingLoadKn.isVerified).toBe(true);
    expect(reBroken.specimens[0].reportedStrengthMpa.warnings[0]?.code).toBe('STRENGTH_LOAD_MISMATCH');
    expect(reBroken.specimens[0].reportedStrengthMpa.isVerified).toBe(false);
    expect(countPendingReviewIssues(reBroken).canApply).toBe(false);
  });

  it('enforces critical blank guard on FRESH_CONCRETE_LOG so 0 is never silently applied', () => {
    const raw = validateOcrExtraction('FRESH_CONCRETE_LOG', {
      rows: [
        {
          plateNumber: { value: '۲۱ ع ۴۵۶-۷۷', confidence: 'high' },
          initialSlumpMm: { value: null, confidence: 'high' },
          finalSlumpMm: { value: null, confidence: 'low' },
          concreteTempC: { value: null, confidence: 'low' },
          ambientTempC: { value: 25, confidence: 'high' },
          waterAddedLiters: { value: 0, confidence: 'high' },
          isRejected: { value: false, confidence: 'high' },
          rejectionReason: { value: null, confidence: 'high' },
        },
      ],
    });

    const guarded = applyReviewGuards(raw);
    expect(guarded.rows[0].finalSlumpMm.warnings.map((w) => w.code)).toContain('CRITICAL_SLUMP_MISSING');
    expect(guarded.rows[0].concreteTempC.warnings.map((w) => w.code)).toContain('CRITICAL_TEMP_MISSING');
    expect(countPendingReviewIssues(guarded).canApply).toBe(false);

    // verifyAllWarnings must NOT verify critical error fields
    const afterVerifyWarnings = verifyAllWarnings(guarded);
    expect(afterVerifyWarnings.rows[0].finalSlumpMm.isVerified).toBe(false);
    expect(afterVerifyWarnings.rows[0].concreteTempC.isVerified).toBe(false);
    expect(countPendingReviewIssues(afterVerifyWarnings).canApply).toBe(false);
  });

  it('supports adding/removing rows with specimen re-indexing and selective verifyAllWarnings', () => {
    const breakSheet = applyReviewGuards(
      validateOcrExtraction('LAB_BREAK_SHEET', {
        sampleCode: { value: 'SMP-202', confidence: 'low' },
        specimenShape: { value: 'CUBE', confidence: 'high' },
        ageDays: { value: 7, confidence: 'high' },
        specimens: [
          {
            index: 1,
            weightKg: { value: 8.1, confidence: 'high' },
            breakingLoadKn: { value: 450, confidence: 'high' },
            reportedStrengthMpa: { value: null, confidence: 'low' }, // auto-computed warning
          },
          {
            index: 2,
            weightKg: { value: 8.2, confidence: 'high' },
            breakingLoadKn: { value: 675, confidence: 'high' },
            reportedStrengthMpa: { value: 38, confidence: 'medium' }, // mismatch error
          },
        ],
      }),
    );

    // verifyAllWarnings verifies low-confidence sampleCode & auto-computed warning, NOT mismatch error
    const verifiedWarnings = verifyAllWarnings(breakSheet);
    expect(verifiedWarnings.sampleCode.isVerified).toBe(true);
    expect(verifiedWarnings.specimens[0].reportedStrengthMpa.isVerified).toBe(true);
    expect(verifiedWarnings.specimens[1].reportedStrengthMpa.isVerified).toBe(false);
    expect(countPendingReviewIssues(verifiedWarnings)).toEqual({
      errorCount: 1,
      warningCount: 0,
      lowConfidenceCount: 0,
      canApply: false,
    });

    // Add row then remove row #1 -> remaining specimens re-indexed cleanly
    const withAdded = addExtractionRow(verifiedWarnings);
    expect(withAdded.specimens).toHaveLength(3);
    expect(withAdded.specimens[2].index).toBe(3);

    const afterRemove = removeExtractionRow(withAdded, 0);
    expect(afterRemove.specimens).toHaveLength(2);
    expect(afterRemove.specimens[0].index).toBe(1);
    expect(afterRemove.specimens[1].index).toBe(2);

    // Explicit toggleFieldVerified works
    const toggled = toggleFieldVerified(afterRemove, 'ageDays', true);
    expect(toggled.ageDays.isVerified).toBe(true);
  });
});
