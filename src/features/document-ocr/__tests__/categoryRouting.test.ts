import { describe, expect, it } from 'vitest';
import {
  ALL_OCR_DOC_TYPES,
  OCR_CATEGORY_BY_TYPE,
  OCR_CATEGORY_CATALOG,
  OCR_CATEGORY_GROUPS,
  OCR_RESPONSE_SCHEMAS,
  type OcrDocumentType,
} from '../index';

describe('Phase 7 — Unified Category Catalog & Auto-Routing', () => {
  it('covers every OcrDocumentType in OCR_RESPONSE_SCHEMAS 1-to-1 without duplicates', () => {
    const schemaKeys = Object.keys(OCR_RESPONSE_SCHEMAS).sort();
    const catalogKeys = OCR_CATEGORY_CATALOG.map((c) => c.docType).sort();
    const allTypesSorted = [...ALL_OCR_DOC_TYPES].sort();

    expect(catalogKeys).toEqual(schemaKeys);
    expect(allTypesSorted).toEqual(schemaKeys);
    expect(new Set(catalogKeys).size).toBe(schemaKeys.length);
  });

  it('defines valid Persian metadata, bundled Phosphor icons, and valid tab/step targets', () => {
    for (const docType of ALL_OCR_DOC_TYPES) {
      const meta = OCR_CATEGORY_BY_TYPE[docType];
      expect(meta).toBeDefined();
      expect(OCR_CATEGORY_GROUPS[meta.group]).toBeDefined();
      expect(meta.titleFa.trim().length).toBeGreaterThan(3);
      expect(meta.subtitleFa.trim().length).toBeGreaterThan(5);
      expect(meta.icon.startsWith('ph:')).toBe(true);
      expect([0, 1, 2, 3]).toContain(meta.targetTabIndex);
      if (meta.targetTabIndex === 1) {
        expect([0, 1, 2, 3]).toContain(meta.targetSiteStep);
      }
    }
  });

  it('marks site-ops forms as requiresActiveOrder=true and order/lab/archive categories as false', () => {
    const siteOpsTypes: OcrDocumentType[] = [
      'PRE_POUR_DISPATCH_CHECKLIST',
      'FRESH_CONCRETE_LOG',
      'SITE_SAMPLING_LOG',
      'SITE_FINAL_REPORT',
    ];
    for (const docType of ALL_OCR_DOC_TYPES) {
      expect(OCR_CATEGORY_BY_TYPE[docType].requiresActiveOrder).toBe(
        siteOpsTypes.includes(docType),
      );
    }
  });
});
