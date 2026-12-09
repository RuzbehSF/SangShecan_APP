import { displayDate, displayDateTime } from '@/features/orders/utils/display';
import { pumpTypeLabel } from '@/features/orders/constants/pump-types';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import {
  calculateSuggestedSampling,
  calculateVolumeBalance,
  parseTargetStrengthMpa,
} from './qcCalculations';
import type { DigitalSignatureRecord } from '../types';
import type { ReportExportPayload, ReportExportStage } from './xlsxExporter';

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

  const showDispatch = stage === 'dispatch' || stage === 'full';
  const showPour = stage === 'pour' || stage === 'full';
  const showSampling = stage === 'sampling' || stage === 'full';
  const showStrength = stage === 'strength' || stage === 'full';

  const dispatchSection = showDispatch
    ? `
      <section class="sec">
        <h2>۱. مشخصات سفارش، زمان‌بندی و طرح اختلاط</h2>
        <table class="spec-table">
          <tbody>
            <tr>
              <th>پروژه / کارفرما</th>
              <td><strong>${esc(customer)}</strong></td>
              <th>تاریخ بتن‌ریزی</th>
              <td><strong>${esc(displayDate(assignment.assignedDate))}</strong></td>
            </tr>
            <tr>
              <th>ساعت تولید کارخانه</th>
              <td>${esc(toPersianNumber(s?.productionStartTime || '—'))}</td>
              <th>ساعت شروع بتن‌ریزی</th>
              <td>${esc(toPersianNumber(assignment.scheduledTime || s?.pourStartTime || '—'))}</td>
            </tr>
            <tr>
              <th>رده و نوع بتن</th>
              <td><strong>${esc(toPersianNumber(s?.concreteGrade || '—'))}</strong> (${esc(s?.concreteType || 'ORDINARY')})</td>
              <th>اسلامپ درخواستی</th>
              <td>${s?.slumpMm ? `${toPersianNumber(s.slumpMm)} mm` : '—'}</td>
            </tr>
            <tr>
              <th>حجم کل سفارش</th>
              <td><strong>${vol ? `${toPersianNumber(vol)} m³` : '—'}</strong></td>
              <th>روش تخلیه</th>
              <td>${esc(pumpTypeLabel(s?.pumpType))}</td>
            </tr>
            <tr>
              <th>آدرس پروژه</th>
              <td colspan="3">${esc(address)}</td>
            </tr>
            <tr>
              <th>طرح اختلاط</th>
              <td colspan="3">کد ${esc(toPersianNumber(s?.mixDesignCode || mix?.code || '—'))} &nbsp;|&nbsp; عیار سیمان: ${mix?.cementKgM3 ? `${toPersianNumber(mix.cementKgM3)} kg/m³` : '—'} &nbsp;|&nbsp; نسبت W/C: ${esc(toPersianNumber(mix?.waterCementRatio || '—'))}</td>
            </tr>
            <tr>
              <th>برنامه نمونه‌گیری</th>
              <td colspan="3">${esc(toPersianNumber(suggested.ruleSummary))}</td>
            </tr>
          </tbody>
        </table>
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
            <tr class="total-row"><td colspan="3">جمع حجم تراک‌ها (${esc(toPersianNumber(balance.label))})</td><td>${toPersianNumber(balance.trucksSumM3)} m³</td></tr>
          </tbody>
        </table>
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
        ${
          reports.length > 0
            ? `<div class="note-box"><strong>جمع‌بندی گزارش نهایی کارگاه:</strong> ${esc(reports[0].reportText)}</div>`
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
          <div class="title-block">
            <div class="eyebrow">گزارش رسمی آزمایشگاه کنترل کیفیت بتن آماده</div>
            <h1>${esc(getStageTitle(stage))}</h1>
          </div>
        </div>
        <div class="doc-meta-box">
          <div><span>شماره سفارش:</span><strong>${esc(toPersianNumber(orderNumber))}</strong></div>
          <div><span>تاریخ چاپ:</span><strong>${esc(displayDate(new Date().toISOString()))}</strong></div>
        </div>
      </header>
      ${dispatchSection}
      ${pourSection}
      ${samplingSection}
      ${strengthSection}
      <footer class="sign-footer">
        <div class="sign-card">
          <div class="sign-title">تنظیم و کنترل میدانی</div>
          ${
            hasFooterSignatureImg
              ? `<img class="sign-img" src="${esc(primarySignature!.dataUrl)}" alt="امضای کارشناس آزمایشگاه" />`
              : '<div class="sign-spacer"></div>'
          }
          <div class="sign-line">
            کارشناس آزمایشگاه بتن${primarySignature ? ` — ${esc(primarySignature.signerName)}` : ''}
          </div>
          ${
            primarySignature
              ? `<div class="sign-meta">ثبت امضای دیجیتال: ${esc(displayDateTime(primarySignature.signedAt))}</div>`
              : ''
          }
        </div>
        <div class="sign-card">
          <div class="sign-title">تأیید و نظارت فنی</div>
          <div class="sign-spacer"></div>
          <div class="sign-line">مدیر کنترل کیفیت کارخانه</div>
        </div>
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
    line-height: 1.65;
    font-size: 12px;
    padding: 18px 22px;
  }
  .doc-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    border-bottom: 2px solid #1E3A8A;
    padding-bottom: 12px;
    margin-bottom: 18px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .brand-badge {
    background: #1E3A8A;
    color: #ffffff;
    font-weight: 900;
    font-size: 13px;
    padding: 10px 14px;
    border-radius: 8px;
    letter-spacing: 0.04em;
    flex-shrink: 0;
  }
  .eyebrow {
    font-size: 10.5px;
    font-weight: 700;
    color: #3B5BDB;
    margin-bottom: 2px;
  }
  .doc-header h1 {
    margin: 0;
    font-size: 15px;
    font-weight: 800;
    color: #0F172A;
  }
  .doc-meta-box {
    flex-shrink: 0;
    border: 1px solid #CBD5E1;
    background: #F8FAFC;
    border-radius: 8px;
    padding: 7px 12px;
    font-size: 11px;
    line-height: 1.7;
  }
  .doc-meta-box span {
    color: #64748B;
    margin-inline-end: 6px;
  }
  .sec {
    margin-bottom: 20px;
  }
  .sec h2 {
    font-size: 13px;
    font-weight: 800;
    color: #1E3A8A;
    background: #EEF2FF;
    border-right: 4px solid #1E3A8A;
    padding: 7px 12px;
    border-radius: 6px;
    margin: 0 0 10px 0;
    break-after: avoid;
  }
  .sec h3 {
    font-size: 12px;
    font-weight: 800;
    margin: 14px 0 8px 0;
    color: #1F2937;
    break-after: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;
    font-size: 11.5px;
  }
  tr {
    break-inside: avoid;
  }
  th, td {
    border: 1px solid #CBD5E1;
    padding: 7px 10px;
    text-align: right;
    vertical-align: middle;
  }
  thead th {
    background: #F1F5F9;
    color: #1E3A8A;
    font-weight: 800;
    border-bottom: 1.5px solid #94A3B8;
  }
  tbody tr:nth-child(even) td {
    background: #FAFBFC;
  }
  .spec-table th {
    width: 18%;
    background: #F8FAFC;
    color: #475569;
    font-weight: 700;
  }
  .spec-table td {
    width: 32%;
    background: #ffffff !important;
    color: #0F172A;
  }
  .total-row td {
    background: #EEF2FF !important;
    color: #1E3A8A;
    font-weight: 800;
  }
  .empty {
    text-align: center;
    color: #6B7280;
    padding: 12px;
  }
  .pill {
    display: inline-block;
    padding: 2px 9px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 10.5px;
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
    margin-top: 12px;
    padding: 10px 14px;
    border: 1px solid #CBD5E1;
    border-right: 4px solid #3B5BDB;
    border-radius: 6px;
    background: #F8FAFC;
    line-height: 1.7;
  }
  .sign-footer {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
    margin-top: 24px;
    break-inside: avoid;
  }
  .sign-card {
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 12px 16px;
    background: #FAFBFC;
    text-align: center;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .sign-title {
    font-weight: 800;
    font-size: 11.5px;
    color: #1E3A8A;
  }
  .sign-spacer {
    height: 76px;
  }
  .sign-line {
    border-top: 1px solid #94A3B8;
    padding-top: 6px;
    font-weight: 700;
    font-size: 11px;
    color: #334155;
  }
  .sign-img {
    display: block;
    margin: 6px auto;
    max-height: 78px;
    max-width: 240px;
    object-fit: contain;
    mix-blend-mode: multiply;
  }
  .sign-meta {
    margin-top: 3px;
    font-size: 10px;
    color: #64748B;
  }
`;
