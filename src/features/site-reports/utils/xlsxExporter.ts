import { displayDate, displayDateTime } from '@/features/orders/utils/display';
import { pumpTypeLabel } from '@/features/orders/constants/pump-types';
import type { DigitalSignatureRecord, SiteAssignment, SiteReport, SiteSample, TruckCheck } from '../types';
import {
  calculateSuggestedSampling,
  calculateVolumeBalance,
  DEFAULT_DISPATCH_TOOLS,
  parseTargetStrengthMpa,
} from './qcCalculations';

export type ReportExportStage = 'dispatch' | 'pour' | 'sampling' | 'strength' | 'full';

export interface ReportExportPayload {
  stage: ReportExportStage;
  assignment: SiteAssignment;
  truckChecks: TruckCheck[];
  samples: SiteSample[];
  reports: SiteReport[];
}

type CellTone = 'title' | 'header' | 'data' | 'alt' | 'pass' | 'warn' | 'total';

interface SheetCell {
  value: string | number;
  tone?: CellTone;
  formula?: string;
}

interface SheetDef {
  name: string;
  colWidths: number[];
  rows: SheetCell[][];
  merges?: Array<{ sRow: number; sCol: number; eRow: number; eCol: number }>;
}

const encoder = new TextEncoder();

function formatSigCell(sig?: DigitalSignatureRecord | null): string {
  return sig ? `${sig.signerName} (${displayDateTime(sig.signedAt)})` : 'امضانشده';
}

function escapeXml(raw: unknown): string {
  const s = String(raw ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(zeroBasedCol: number): string {
  let n = zeroBasedCol + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const STYLE_INDEX: Record<CellTone, number> = {
  data: 0,
  title: 1,
  header: 2,
  alt: 3,
  pass: 4,
  warn: 5,
  total: 6,
};

function buildWorksheetXml(sheet: SheetDef, isFirst: boolean): string {
  const colsXml = sheet.colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = sheet.rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const heightAttr = rIdx === 0 ? ' ht="28" customHeight="1"' : ' ht="21" customHeight="1"';
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const style = STYLE_INDEX[cell.tone ?? 'data'];
          if (cell.formula) {
            return `<c r="${ref}" s="${style}"><f>${escapeXml(cell.formula)}</f></c>`;
          }
          if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
            return `<c r="${ref}" s="${style}"><v>${cell.value}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}"${heightAttr}>${cellsXml}</row>`;
    })
    .join('');

  const mergesXml =
    sheet.merges && sheet.merges.length > 0
      ? `<mergeCells count="${sheet.merges.length}">${sheet.merges
          .map(
            (m) =>
              `<mergeCell ref="${colLetter(m.sCol)}${m.sRow + 1}:${colLetter(m.eCol)}${m.eRow + 1}"/>`,
          )
          .join('')}</mergeCells>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView rightToLeft="1" tabSelected="${isFirst ? 1 : 0}" workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="10"/><name val="Tahoma"/><color rgb="FF111827"/></font>
    <font><b/><sz val="12"/><name val="Tahoma"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Tahoma"/><color rgb="FF1E3A8A"/></font>
    <font><b/><sz val="10"/><name val="Tahoma"/><color rgb="FF067647"/></font>
    <font><b/><sz val="10"/><name val="Tahoma"/><color rgb="FFB42318"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF64748B"/></top>
      <bottom style="thin"><color rgb="FF64748B"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="7" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

// IEEE 802.3 CRC-32 for uncompressed Store ZIP archive
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipArchive(entries: Array<{ path: string; content: string }>): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.byteLength, true);
    lv.setUint32(22, dataBytes.byteLength, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.byteLength, true);
    cv.setUint32(24, dataBytes.byteLength, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.byteLength + dataBytes.byteLength;
  }

  const centralSize = centralChunks.reduce((s, c) => s + c.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalBytes = offset + centralSize + eocd.byteLength;
  const result = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of localChunks) {
    result.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  for (const chunk of centralChunks) {
    result.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  result.set(eocd, cursor);
  return result;
}

function buildDispatchSheet(payload: ReportExportPayload): SheetDef {
  const { assignment } = payload;
  const s = assignment.orderSummary;
  const orderNumber = s?.orderNumber || assignment.order?.orderNumber || assignment.orderId;
  const vol = s?.volumeM3 ?? null;
  const trucks = assignment.dispatchedTrucks ?? [];
  const balance = calculateVolumeBalance(vol, trucks);
  const suggested = calculateSuggestedSampling(vol);
  const mix = s?.mixDesignPaper;

  const rows: SheetCell[][] = [
    [
      { value: `ORBIT LAB — پرونده سفارش و چک‌لیست اعزام (${orderNumber})`, tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
    ],
    [
      { value: 'مشخصه', tone: 'header' },
      { value: 'مقدار', tone: 'header' },
      { value: 'مشخصه', tone: 'header' },
      { value: 'مقدار', tone: 'header' },
    ],
    [
      { value: 'پروژه / کارفرما', tone: 'alt' },
      { value: s?.customerName || assignment.order?.customer?.displayName || '—', tone: 'data' },
      { value: 'تاریخ بتن‌ریزی', tone: 'alt' },
      { value: displayDate(assignment.assignedDate), tone: 'data' },
    ],
    [
      { value: 'ساعت تولید در کارخانه', tone: 'alt' },
      { value: s?.productionStartTime || '—', tone: 'data' },
      { value: 'ساعت بتن‌ریزی', tone: 'alt' },
      { value: assignment.scheduledTime || s?.pourStartTime || '—', tone: 'data' },
    ],
    [
      { value: 'رده و نوع بتن', tone: 'alt' },
      { value: `${s?.concreteGrade || '—'} (${s?.concreteType || 'ORDINARY'})`, tone: 'data' },
      { value: 'اسلامپ درخواستی (mm)', tone: 'alt' },
      { value: s?.slumpMm ?? '—', tone: 'data' },
    ],
    [
      { value: 'حجم کل سفارش (m³)', tone: 'alt' },
      { value: vol ?? '—', tone: 'data' },
      { value: 'نوع تخلیه / پمپ', tone: 'alt' },
      { value: pumpTypeLabel(s?.pumpType), tone: 'data' },
    ],
    [
      { value: 'کد طرح اختلاط (کاغذی)', tone: 'alt' },
      { value: s?.mixDesignCode || mix?.code || '—', tone: 'data' },
      { value: 'پیشنهاد نمونه‌گیری', tone: 'alt' },
      { value: `${suggested.groups} سری (${suggested.totalMolds} قالب)`, tone: 'pass' },
    ],
    [
      { value: 'عیار سیمان / نسبت W/C', tone: 'alt' },
      {
        value: `${mix?.cementKgM3 ? `${mix.cementKgM3} kg/m³` : '—'} | W/C: ${mix?.waterCementRatio || '—'}`,
        tone: 'data',
      },
      { value: 'آدرس پروژه', tone: 'alt' },
      { value: s?.destinationAddress || assignment.order?.destinationAddress || '—', tone: 'data' },
    ],
    [
      { value: 'لیست تراک‌میکسرهای اختصاص‌یافته', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
    ],
    [
      { value: 'ردیف', tone: 'header' },
      { value: 'شماره پلاک', tone: 'header' },
      { value: 'نام راننده', tone: 'header' },
      { value: 'حجم بار (m³)', tone: 'header' },
    ],
  ];

  const merges: SheetDef['merges'] = [
    { sRow: 0, sCol: 0, eRow: 0, eCol: 3 },
    { sRow: 8, sCol: 0, eRow: 8, eCol: 3 },
  ];

  const truckStartRow = rows.length + 1; // 1-indexed for Excel SUM
  if (trucks.length === 0) {
    rows.push([
      { value: '—', tone: 'data' },
      { value: 'تراک اختصاص‌یافته‌ای ثبت نشده', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: 0, tone: 'data' },
    ]);
  } else {
    trucks.forEach((t, idx) => {
      const tone: CellTone = idx % 2 === 1 ? 'alt' : 'data';
      rows.push([
        { value: idx + 1, tone },
        { value: t.plateNumber, tone },
        { value: t.driverName || '—', tone },
        { value: t.plannedVolumeM3 ?? 0, tone },
      ]);
    });
  }
  const truckEndRow = rows.length;

  rows.push([
    { value: 'جمع حجم تراک‌ها', tone: 'total' },
    { value: balance.label, tone: balance.isBalanced ? 'pass' : 'warn' },
    { value: `کل سفارش: ${vol ?? 0} m³`, tone: 'total' },
    { value: 0, formula: `SUM(D${truckStartRow}:D${truckEndRow})`, tone: 'total' },
  ]);

  const toolsTitleIdx = rows.length;
  rows.push([
    { value: 'چک‌لیست تجهیزات اعزام', tone: 'title' },
    { value: '', tone: 'title' },
    { value: '', tone: 'title' },
    { value: '', tone: 'title' },
  ]);
  merges.push({ sRow: toolsTitleIdx, sCol: 0, eRow: toolsTitleIdx, eCol: 3 });

  rows.push([
    { value: 'ردیف', tone: 'header' },
    { value: 'ابزار', tone: 'header' },
    { value: 'توضیح', tone: 'header' },
    { value: 'وضعیت', tone: 'header' },
  ]);

  const checkedMap = assignment.checklistPrePour?.equipmentChecked ?? {};
  DEFAULT_DISPATCH_TOOLS.forEach((tool, idx) => {
    const ok = Boolean(checkedMap[tool.key]);
    rows.push([
      { value: idx + 1, tone: idx % 2 === 1 ? 'alt' : 'data' },
      { value: tool.label, tone: idx % 2 === 1 ? 'alt' : 'data' },
      { value: tool.detail, tone: idx % 2 === 1 ? 'alt' : 'data' },
      { value: ok ? 'آماده ✓' : 'تأییدنشده', tone: ok ? 'pass' : 'warn' },
    ]);
  });

  rows.push([
    { value: 'امضای دیجیتال اعزام', tone: 'header' },
    { value: assignment.checklistPrePour?.signature?.signerName || 'امضانشده', tone: assignment.checklistPrePour?.signature ? 'pass' : 'warn' },
    { value: 'تاریخ و ساعت امضا', tone: 'header' },
    { value: assignment.checklistPrePour?.signature ? displayDateTime(assignment.checklistPrePour.signature.signedAt) : '—', tone: 'data' },
  ]);

  return {
    name: 'سفارش و اعزام',
    colWidths: [24, 32, 28, 24],
    rows,
    merges,
  };
}

function buildPourSheet(payload: ReportExportPayload): SheetDef {
  const { assignment, truckChecks } = payload;
  const orderNumber = assignment.orderSummary?.orderNumber || assignment.orderId;
  const rows: SheetCell[][] = [
    [
      { value: `ORBIT LAB — کنترل بتن‌ریزی و تراک‌ها (${orderNumber})`, tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
    ],
    [
      { value: 'ردیف', tone: 'header' },
      { value: 'پلاک تراک', tone: 'header' },
      { value: 'دمای هوا (°C)', tone: 'header' },
      { value: 'دمای بتن (°C)', tone: 'header' },
      { value: 'اسلامپ (mm)', tone: 'header' },
      { value: 'تعداد نمونه', tone: 'header' },
      { value: 'وضعیت پذیرش', tone: 'header' },
      { value: 'امضای دیجیتال', tone: 'header' },
    ],
  ];

  if (truckChecks.length === 0) {
    rows.push([
      { value: '—', tone: 'data' },
      { value: 'هنوز ترددی ثبت نشده است', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
    ]);
  } else {
    truckChecks.forEach((tc, idx) => {
      const tone: CellTone = idx % 2 === 1 ? 'alt' : 'data';
      rows.push([
        { value: idx + 1, tone },
        { value: tc.plateNumber, tone },
        { value: tc.ambientTempC ?? '—', tone },
        { value: tc.temperatureC, tone },
        { value: tc.slumpMm, tone },
        { value: tc.confirmedMoldCount ?? '—', tone },
        { value: tc.isRejected ? 'رد شده' : 'تأیید ✓', tone: tc.isRejected ? 'warn' : 'pass' },
        { value: formatSigCell(tc.signature), tone: tc.signature ? 'pass' : tone },
      ]);
    });
  }

  return {
    name: 'کنترل کارگاه',
    colWidths: [10, 22, 16, 16, 16, 16, 18, 30],
    rows,
    merges: [{ sRow: 0, sCol: 0, eRow: 0, eCol: 7 }],
  };
}

function buildSamplingSheet(payload: ReportExportPayload): SheetDef {
  const { assignment, samples } = payload;
  const orderNumber = assignment.orderSummary?.orderNumber || assignment.orderId;
  const rows: SheetCell[][] = [
    [
      { value: `ORBIT LAB — شناسنامه نمونه‌برداری (${orderNumber})`, tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
    ],
    [
      { value: 'کد نمونه', tone: 'header' },
      { value: 'پلاک تراک', tone: 'header' },
      { value: 'نوع قالب', tone: 'header' },
      { value: 'تعداد قالب', tone: 'header' },
      { value: 'دمای هوا (°C)', tone: 'header' },
      { value: 'زمان نمونه‌گیری', tone: 'header' },
      { value: 'وضعیت تحویل', tone: 'header' },
      { value: 'امضای دیجیتال', tone: 'header' },
    ],
  ];

  if (samples.length === 0) {
    rows.push([
      { value: '—', tone: 'data' },
      { value: 'نمونه‌ای ثبت نشده است', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: 0, tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
    ]);
  } else {
    samples.forEach((smp, idx) => {
      const tone: CellTone = idx % 2 === 1 ? 'alt' : 'data';
      const shapeLabel = smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای (۱۵×۳۰)' : 'مکعبی (۱۵×۱۵)';
      const custodyLabel =
        smp.custodyStatus === 'TESTED'
          ? 'آزمایش‌شده'
          : smp.custodyStatus === 'RECEIVED_AT_LAB'
            ? 'تحویل آزمایشگاه'
            : 'در محل پروژه';
      rows.push([
        { value: smp.sampleCode, tone },
        { value: smp.plateNumber, tone },
        { value: shapeLabel, tone },
        { value: smp.cubeCount, tone },
        { value: smp.ambientTempC ?? '—', tone },
        { value: displayDateTime(smp.sampledAt), tone },
        { value: custodyLabel, tone: smp.custodyStatus === 'AT_SITE' ? 'warn' : 'pass' },
        { value: formatSigCell(smp.signature), tone: smp.signature ? 'pass' : tone },
      ]);
    });
  }

  return {
    name: 'نمونه‌برداری',
    colWidths: [18, 22, 22, 14, 16, 22, 20, 30],
    rows,
    merges: [{ sRow: 0, sCol: 0, eRow: 0, eCol: 7 }],
  };
}

function buildStrengthSheet(payload: ReportExportPayload): SheetDef {
  const { assignment, samples } = payload;
  const orderNumber = assignment.orderSummary?.orderNumber || assignment.orderId;
  const targetMpa = parseTargetStrengthMpa(
    assignment.orderSummary?.concreteGrade,
    assignment.orderSummary?.targetStrengthMpa,
  );

  const rows: SheetCell[][] = [
    [
      { value: `ORBIT LAB — نتایج مقاومت فشاری ۳، ۷ و ۲۸ روزه (${orderNumber})`, tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
      { value: '', tone: 'title' },
    ],
    [
      { value: 'کد نمونه', tone: 'header' },
      { value: 'سن (روز)', tone: 'header' },
      { value: 'نوع قالب', tone: 'header' },
      { value: 'نیروی شکست (kN)', tone: 'header' },
      { value: 'مقاومت فشاری (MPa)', tone: 'header' },
      { value: `مقاومت هدف (${targetMpa ?? '—'} MPa)`, tone: 'header' },
      { value: 'ارزیابی', tone: 'header' },
      { value: 'امضای دیجیتال', tone: 'header' },
    ],
  ];

  const breakRows: Array<{
    sampleCode: string;
    ageDays: number;
    shapeLabel: string;
    loadKn: number | string;
    strengthMpa: number;
    passed?: boolean;
    signature?: DigitalSignatureRecord | null;
  }> = [];

  samples.forEach((smp) => {
    const shapeLabel = smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای' : 'مکعبی';
    (smp.breakTests ?? []).forEach((bt) => {
      breakRows.push({
        sampleCode: smp.sampleCode,
        ageDays: bt.ageDays,
        shapeLabel,
        loadKn: bt.breakingLoadKn ?? '—',
        strengthMpa: bt.compressiveStrengthMpa,
        passed: bt.passed,
        signature: bt.signature,
      });
    });
  });

  if (breakRows.length === 0) {
    rows.push([
      { value: '—', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: 'نتیجه شکستی ثبت نشده است', tone: 'data' },
      { value: '—', tone: 'data' },
      { value: 0, tone: 'data' },
      { value: targetMpa ?? '—', tone: 'data' },
      { value: 'در انتظار آزمایش', tone: 'warn' },
      { value: '—', tone: 'data' },
    ]);
  } else {
    const startRow = rows.length + 1;
    breakRows.forEach((br, idx) => {
      const tone: CellTone = idx % 2 === 1 ? 'alt' : 'data';
      rows.push([
        { value: br.sampleCode, tone },
        { value: br.ageDays, tone },
        { value: br.shapeLabel, tone },
        { value: br.loadKn, tone },
        { value: br.strengthMpa, tone },
        { value: targetMpa ?? '—', tone },
        { value: br.passed === false ? 'مردود ✗' : 'قبول ✓', tone: br.passed === false ? 'warn' : 'pass' },
        { value: formatSigCell(br.signature), tone: br.signature ? 'pass' : tone },
      ]);
    });
    const endRow = rows.length;
    rows.push([
      { value: 'میانگین کل مقاومت ثبت‌شده', tone: 'total' },
      { value: '', tone: 'total' },
      { value: '', tone: 'total' },
      { value: '', tone: 'total' },
      { value: 0, formula: `AVERAGE(E${startRow}:E${endRow})`, tone: 'total' },
      { value: targetMpa ?? '—', tone: 'total' },
      { value: `${breakRows.length} نوبت`, tone: 'total' },
      {
        value: payload.reports[0]?.signature
          ? `گزارش نهایی: ${payload.reports[0].signature.signerName}`
          : '—',
        tone: 'total',
      },
    ]);
  }

  return {
    name: 'مقاومت فشاری',
    colWidths: [18, 14, 18, 18, 22, 22, 18, 30],
    rows,
    merges: [{ sRow: 0, sCol: 0, eRow: 0, eCol: 7 }],
  };
}

export function exportStageToXlsx(payload: ReportExportPayload): Uint8Array {
  const sheets: SheetDef[] = [];
  if (payload.stage === 'dispatch' || payload.stage === 'full') {
    sheets.push(buildDispatchSheet(payload));
  }
  if (payload.stage === 'pour' || payload.stage === 'full') {
    sheets.push(buildPourSheet(payload));
  }
  if (payload.stage === 'sampling' || payload.stage === 'full') {
    sheets.push(buildSamplingSheet(payload));
  }
  if (payload.stage === 'strength' || payload.stage === 'full') {
    sheets.push(buildStrengthSheet(payload));
  }

  const entries: Array<{ path: string; content: string }> = [
    {
      path: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('\n  ')}
</Types>`,
    },
    {
      path: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      path: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join('\n    ')}
  </sheets>
</workbook>`,
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      path: 'xl/styles.xml',
      content: buildStylesXml(),
    },
  ];

  sheets.forEach((sheet, i) => {
    entries.push({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(sheet, i === 0),
    });
  });

  return createZipArchive(entries);
}

export function downloadStageXlsx(payload: ReportExportPayload): string {
  const bytes = exportStageToXlsx(payload);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const orderNumber =
    payload.assignment.orderSummary?.orderNumber ||
    payload.assignment.order?.orderNumber ||
    payload.assignment.orderId;
  const safeOrder = orderNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `ORBIT-LAB-${safeOrder}-${payload.stage}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
