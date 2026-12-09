import { displayDate, displayDateTime } from '@/features/orders/utils/display';
import { pumpTypeLabel } from '@/features/orders/constants/pump-types';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import {
  calculateSuggestedSampling,
  calculateVolumeBalance,
  DEFAULT_DISPATCH_TOOLS,
  parseTargetStrengthMpa,
} from './qcCalculations';
import type { DigitalSignatureRecord } from '../types';
import type { ReportExportPayload, ReportExportStage } from './xlsxExporter';

function formatSigStamp(sig?: DigitalSignatureRecord | null): string {
  if (!sig) return '';
  const hasImg = typeof sig.dataUrl === 'string' && sig.dataUrl.startsWith('data:image/');
  return `
    <div class="stage-sign">
      ${hasImg ? `<img class="sign-thumb" src="${esc(sig.dataUrl)}" alt="امضا" />` : ''}
      <span>امضای دیجیتال: <strong>${esc(sig.signerName)}</strong> (${esc(displayDateTime(sig.signedAt))})</span>
    </div>
  `;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getStageTitle(stage: ReportExportStage): string {
  switch (stage) {
    case 'dispatch':
      return 'گزارش مشخصات سفارش، طرح اختلاط و چک‌لیست اعزام';
    case 'pour':
      return 'گزارش کنترل بتن‌ریزی و تردد تراک‌میکسرها';
    case 'sampling':
      return 'شناسنامه نمونه‌برداری بتن در محل پروژه';
    case 'strength':
      return 'گزارش نتایج مقاومت فشاری ۳، ۷ و ۲۸ روزه';
    case 'full':
    default:
      return 'پرونده جامع کنترل کیفیت بتن (از اعزام تا شکست ۲۸ روزه)';
  }
}

export function buildPrintableReportHtml(payload: ReportExportPayload): string {
  const { stage, assignment, truckChecks, samples, reports } = payload;
  const s = assignment.orderSummary;
  const orderNumber = s?.orderNumber || assignment.order?.orderNumber || assignment.orderId;
  const customer =
    s?.customerName || assignment.order?.customer?.displayName || 'کارفرمای پروژه';
  const address = s?.destinationAddress || assignment.order?.destinationAddress || '—';
  const vol = s?.volumeM3 ?? null;
  const trucks = assignment.dispatchedTrucks ?? [];
  const balance = calculateVolumeBalance(vol, trucks);
  const suggested = calculateSuggestedSampling(vol);
  const targetMpa = parseTargetStrengthMpa(s?.concreteGrade, s?.targetStrengthMpa);
  const mix = s?.mixDesignPaper;
  const checkedMap = assignment.checklistPrePour?.equipmentChecked ?? {};

  const showDispatch = stage === 'dispatch' || stage === 'full';
  const showPour = stage === 'pour' || stage === 'full';
  const showSampling = stage === 'sampling' || stage === 'full';
  const showStrength = stage === 'strength' || stage === 'full';

  const dispatchSection = showDispatch
    ? `
      <section class="sec">
        <h2>۱. مشخصات سفارش، زمان‌بندی و طرح اختلاط (روی کاغذ)</h2>
        <div class="meta-grid">
          <div><span>پروژه / کارفرما:</span><strong>${esc(customer)}</strong></div>
          <div><span>تاریخ بتن‌ریزی:</span><strong>${esc(displayDate(assignment.assignedDate))}</strong></div>
          <div><span>ساعت تولید کارخانه:</span><strong>${esc(toPersianNumber(s?.productionStartTime || '—'))}</strong></div>
          <div><span>ساعت شروع بتن‌ریزی:</span><strong>${esc(toPersianNumber(assignment.scheduledTime || s?.pourStartTime || '—'))}</strong></div>
          <div><span>رده و نوع بتن:</span><strong>${esc(toPersianNumber(s?.concreteGrade || '—'))} (${esc(s?.concreteType || 'ORDINARY')})</strong></div>
          <div><span>اسلامپ درخواستی:</span><strong>${s?.slumpMm ? `${toPersianNumber(s.slumpMm)} mm` : '—'}</strong></div>
          <div><span>حجم کل سفارش:</span><strong>${vol ? `${toPersianNumber(vol)} m³` : '—'}</strong></div>
          <div><span>روش تخلیه:</span><strong>${esc(pumpTypeLabel(s?.pumpType))}</strong></div>
          <div class="span-2"><span>آدرس پروژه:</span><strong>${esc(address)}</strong></div>
          <div class="span-2"><span>طرح اختلاط:</span><strong>کد ${esc(toPersianNumber(s?.mixDesignCode || mix?.code || '—'))} | سیمان: ${mix?.cementKgM3 ? `${toPersianNumber(mix.cementKgM3)} kg/m³` : '—'} | W/C: ${esc(toPersianNumber(mix?.waterCementRatio || '—'))}</strong></div>
          <div class="span-2"><span>پیشنهاد نمونه‌گیری:</span><strong>${esc(toPersianNumber(suggested.ruleSummary))}</strong></div>
        </div>
        <h3>لیست تراک‌میکسرهای اعزامی</h3>
        <table>
          <thead><tr><th>#</th><th>شماره پلاک</th><th>نام راننده</th><th>حجم (m³)</th></tr></thead>
          <tbody>
            ${
              trucks.length === 0
                ? '<tr><td colspan="4" class="empty">تراک ازپیش‌تعیین‌شده ثبت نشده است</td></tr>'
                : trucks
                    .map(
                      (t, i) =>
                        `<tr><td>${toPersianNumber(i + 1)}</td><td>${esc(toPersianNumber(t.plateNumber))}</td><td>${esc(t.driverName || '—')}</td><td>${t.plannedVolumeM3 != null ? toPersianNumber(t.plannedVolumeM3) : '—'}</td></tr>`,
                    )
                    .join('')
            }
            <tr class="total-row"><td colspan="3">جمع حجم تراک‌ها: ${esc(toPersianNumber(balance.label))}</td><td>${toPersianNumber(balance.trucksSumM3)} m³</td></tr>
          </tbody>
        </table>
        <h3>چک‌لیست تجهیزات اعزام (${toPersianNumber(Object.values(checkedMap).filter(Boolean).length)} از ${toPersianNumber(DEFAULT_DISPATCH_TOOLS.length)} آماده)</h3>
        <div class="tools-grid">
          ${DEFAULT_DISPATCH_TOOLS.map((tool) => {
            const ok = Boolean(checkedMap[tool.key]);
            return `<div class="tool-item ${ok ? 'ok' : ''}">${ok ? '☑' : '☐'} ${esc(tool.label)}</div>`;
          }).join('')}
        </div>
        ${formatSigStamp(assignment.checklistPrePour?.signature)}
      </section>
    `
    : '';

  const pourSection = showPour
    ? `
      <section class="sec">
        <h2>۲. کنترل کیفیت حین بتن‌ریزی و تراک‌ها</h2>
        <table>
          <thead><tr><th>#</th><th>پلاک تراک</th><th>دمای هوا</th><th>دمای بتن</th><th>اسلامپ</th><th>تعداد نمونه</th><th>وضعیت</th><th>امضا</th></tr></thead>
          <tbody>
            ${
              truckChecks.length === 0
                ? '<tr><td colspan="8" class="empty">ترددی ثبت نشده است</td></tr>'
                : truckChecks
                    .map(
                      (tc, i) => `
                        <tr>
                          <td>${toPersianNumber(i + 1)}</td>
                          <td>${esc(toPersianNumber(tc.plateNumber))}</td>
                          <td>${tc.ambientTempC != null ? `${toPersianNumber(tc.ambientTempC)} °C` : '—'}</td>
                          <td>${toPersianNumber(tc.temperatureC)} °C</td>
                          <td>${toPersianNumber(tc.slumpMm)} mm</td>
                          <td>${tc.confirmedMoldCount != null ? `${toPersianNumber(tc.confirmedMoldCount)} قالب` : '—'}</td>
                          <td><span class="pill ${tc.isRejected ? 'fail' : 'pass'}">${tc.isRejected ? 'رد شده' : 'تأیید'}</span></td>
                          <td>${tc.signature ? esc(tc.signature.signerName) : '—'}</td>
                        </tr>`,
                    )
                    .join('')
            }
          </tbody>
        </table>
        ${formatSigStamp(truckChecks.find((tc) => Boolean(tc.signature))?.signature)}
      </section>
    `
    : '';

  const samplingSection = showSampling
    ? `
      <section class="sec">
        <h2>۳. شناسنامه نمونه‌برداری</h2>
        <table>
          <thead><tr><th>کد نمونه</th><th>پلاک</th><th>نوع قالب</th><th>تعداد</th><th>دمای هوا</th><th>زمان ثبت</th><th>وضعیت</th><th>امضا</th></tr></thead>
          <tbody>
            ${
              samples.length === 0
                ? '<tr><td colspan="8" class="empty">نمونه‌ای ثبت نشده است</td></tr>'
                : samples
                    .map((smp) => {
                      const shape = smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای (۱۵×۳۰)' : 'مکعبی (۱۵×۱۵)';
                      const custody =
                        smp.custodyStatus === 'TESTED'
                          ? 'آزمایش‌شده'
                          : smp.custodyStatus === 'RECEIVED_AT_LAB'
                            ? 'تحویل آزمایشگاه'
                            : 'در محل پروژه';
                      return `
                        <tr>
                          <td><strong>${esc(toPersianNumber(smp.sampleCode))}</strong></td>
                          <td>${esc(toPersianNumber(smp.plateNumber))}</td>
                          <td>${shape}</td>
                          <td>${toPersianNumber(smp.cubeCount)}</td>
                          <td>${smp.ambientTempC != null ? `${toPersianNumber(smp.ambientTempC)} °C` : '—'}</td>
                          <td>${esc(displayDateTime(smp.sampledAt))}</td>
                          <td>${custody}</td>
                          <td>${smp.signature ? esc(smp.signature.signerName) : '—'}</td>
                        </tr>`;
                    })
                    .join('')
            }
          </tbody>
        </table>
        ${formatSigStamp(samples.find((smp) => Boolean(smp.signature))?.signature)}
      </section>
    `
    : '';

  const breakRows = samples.flatMap((smp) =>
    (smp.breakTests ?? []).map((bt) => ({ smp, bt })),
  );

  const strengthSection = showStrength
    ? `
      <section class="sec">
        <h2>۴. نتایج آزمایش مقاومت فشاری (۳، ۷ و ۲۸ روزه)</h2>
        <table>
          <thead><tr><th>کد نمونه</th><th>سن (روز)</th><th>قالب</th><th>نیرو (kN)</th><th>مقاومت (MPa)</th><th>هدف (${targetMpa ? toPersianNumber(targetMpa) : '—'})</th><th>نتیجه</th><th>امضا</th></tr></thead>
          <tbody>
            ${
              breakRows.length === 0
                ? '<tr><td colspan="8" class="empty">نتیجه شکستی ثبت نشده است</td></tr>'
                : breakRows
                    .map(
                      ({ smp, bt }) => `
                        <tr>
                          <td><strong>${esc(toPersianNumber(smp.sampleCode))}</strong></td>
                          <td>${toPersianNumber(bt.ageDays)} روزه</td>
                          <td>${smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای' : 'مکعبی'}</td>
                          <td>${bt.breakingLoadKn != null ? toPersianNumber(bt.breakingLoadKn) : '—'}</td>
                          <td><strong>${toPersianNumber(bt.compressiveStrengthMpa)} MPa</strong></td>
                          <td>${targetMpa ? `${toPersianNumber(targetMpa)} MPa` : '—'}</td>
                          <td><span class="pill ${bt.passed === false ? 'fail' : 'pass'}">${bt.passed === false ? 'نیاز به بررسی' : 'قبول'}</span></td>
                          <td>${bt.signature ? esc(bt.signature.signerName) : '—'}</td>
                        </tr>`,
                    )
                    .join('')
            }
          </tbody>
        </table>
        ${formatSigStamp(breakRows.find(({ bt }) => Boolean(bt.signature))?.bt.signature)}
        ${
          reports.length > 0
            ? `<div class="note-box"><strong>جمع‌بندی گزارش نهایی کارگاه:</strong> ${esc(reports[0].reportText)}${formatSigStamp(reports[0].signature)}</div>`
            : ''
        }
      </section>
    `
    : '';

  const primarySignature: DigitalSignatureRecord | null | undefined =
    stage === 'dispatch'
      ? assignment.checklistPrePour?.signature
      : stage === 'pour'
        ? truckChecks.find((tc) => Boolean(tc.signature))?.signature
        : stage === 'sampling'
          ? samples.find((smp) => Boolean(smp.signature))?.signature
          : stage === 'strength'
            ? breakRows.find(({ bt }) => Boolean(bt.signature))?.bt.signature ?? reports[0]?.signature
            : reports[0]?.signature ??
              breakRows.find(({ bt }) => Boolean(bt.signature))?.bt.signature ??
              samples.find((smp) => Boolean(smp.signature))?.signature ??
              truckChecks.find((tc) => Boolean(tc.signature))?.signature ??
              assignment.checklistPrePour?.signature;

  const hasFooterSignatureImg =
    typeof primarySignature?.dataUrl === 'string' && primarySignature.dataUrl.startsWith('data:image/');

  return `
    <div class="orbit-a4-sheet" dir="rtl">
      <header class="doc-header">
        <div class="brand">
          <div class="brand-badge">ORBIT LAB</div>
          <div>
            <h1>${esc(getStageTitle(stage))}</h1>
            <div class="sub">شماره سفارش: <strong>${esc(toPersianNumber(orderNumber))}</strong> · تاریخ چاپ: ${esc(displayDate(new Date().toISOString()))}</div>
          </div>
        </div>
      </header>
      ${dispatchSection}
      ${pourSection}
      ${samplingSection}
      ${strengthSection}
      <footer class="sign-footer">
        <div>
          <span>تنظیم و کنترل میدانی:</span>
          ${
            hasFooterSignatureImg
              ? `<img class="sign-img" src="${esc(primarySignature!.dataUrl)}" alt="امضای کارشناس آزمایشگاه" />`
              : ''
          }
          <div class="${hasFooterSignatureImg ? 'sign-line signed' : 'sign-line'}">
            کارشناس آزمایشگاه بتن${primarySignature ? ` — ${esc(primarySignature.signerName)}` : ''}
          </div>
          ${
            primarySignature
              ? `<div class="sign-meta">ثبت امضای دیجیتال: ${esc(displayDateTime(primarySignature.signedAt))}</div>`
              : ''
          }
        </div>
        <div><span>تأیید و نظارت فنی:</span><div class="sign-line">مدیر کنترل کیفیت کارخانه</div></div>
      </footer>
    </div>
  `;
}

export const PRINTABLE_REPORT_CSS = `
  .orbit-a4-sheet {
    font-family: 'Vazirmatn', Tahoma, sans-serif;
    color: #111827;
    background: #ffffff;
    direction: rtl;
    line-height: 1.55;
    font-size: 11.5px;
    padding: 8px;
  }
  .doc-header {
    border-bottom: 2px solid #1E3A8A;
    padding-bottom: 10px;
    margin-bottom: 14px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand-badge {
    background: #1E3A8A;
    color: #fff;
    font-weight: 900;
    font-size: 13px;
    padding: 8px 12px;
    border-radius: 8px;
    letter-spacing: 0.04em;
    flex-shrink: 0;
  }
  .doc-header h1 {
    margin: 0;
    font-size: 14.5px;
    font-weight: 800;
    color: #111827;
  }
  .doc-header .sub {
    color: #4B5563;
    font-size: 11px;
    margin-top: 2px;
  }
  .sec {
    margin-bottom: 16px;
    break-inside: avoid;
  }
  .sec h2 {
    font-size: 12.5px;
    font-weight: 800;
    color: #1E3A8A;
    background: #EEF2FF;
    padding: 5px 10px;
    border-radius: 6px;
    margin: 0 0 8px 0;
  }
  .sec h3 {
    font-size: 11.5px;
    font-weight: 800;
    margin: 10px 0 6px 0;
    color: #1F2937;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 12px;
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 8px 10px;
    background: #F8FAFC;
  }
  .meta-grid .span-2 {
    grid-column: span 2;
  }
  .meta-grid span {
    color: #64748B;
    margin-inline-end: 6px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 4px;
    font-size: 11px;
  }
  th, td {
    border: 1px solid #CBD5E1;
    padding: 5px 7px;
    text-align: right;
  }
  th {
    background: #F1F5F9;
    color: #1E3A8A;
    font-weight: 800;
  }
  .total-row td {
    background: #F1F5F9;
    font-weight: 800;
  }
  .empty {
    text-align: center;
    color: #6B7280;
  }
  .tools-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px 10px;
    font-size: 10.5px;
  }
  .tool-item {
    color: #64748B;
  }
  .tool-item.ok {
    color: #067647;
    font-weight: 700;
  }
  .pill {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 10px;
  }
  .pill.pass {
    background: #ECFDF3;
    color: #067647;
  }
  .pill.fail {
    background: #FEF3F2;
    color: #B42318;
  }
  .note-box {
    margin-top: 8px;
    padding: 8px 10px;
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    background: #F9FAFB;
  }
  .sign-footer {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 24px;
    margin-top: 24px;
    padding-top: 12px;
    border-top: 1px dashed #CBD5E1;
    text-align: center;
  }
  .sign-line {
    margin-top: 28px;
    border-top: 1px solid #94A3B8;
    padding-top: 4px;
    font-weight: 700;
    color: #334155;
  }
  .sign-line.signed {
    margin-top: 6px;
  }
  .sign-img {
    display: block;
    margin: 8px auto 4px;
    max-height: 54px;
    max-width: 180px;
    object-fit: contain;
  }
  .sign-meta {
    margin-top: 2px;
    font-size: 9.5px;
    color: #64748B;
  }
  .stage-sign {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    padding: 4px 8px;
    border-radius: 6px;
    background: #F8FAFC;
    border: 1px dashed #CBD5E1;
    font-size: 10px;
    color: #334155;
  }
  .sign-thumb {
    max-height: 24px;
    max-width: 84px;
    object-fit: contain;
  }
`;
