import type {
  DispatchedTruckSummary,
  SampleBreakTest,
  SiteSample,
} from '../types';

export interface DispatchToolItem {
  key: string;
  label: string;
  detail: string;
  category: 'essential' | 'recommended';
  icon: string;
}

export const DEFAULT_DISPATCH_TOOLS: readonly DispatchToolItem[] = [
  {
    key: 'molds',
    label: 'قالب‌های تمیز و روغن‌کاری‌شده (مکعبی/استوانه‌ای)',
    detail: 'به تعداد پیشنهادی یا تأییدشده همراه با پیچ و مهره‌های محکم',
    category: 'essential',
    icon: 'ph:cube-fill',
  },
  {
    key: 'marker',
    label: 'ماژیک ضدآب (پاک‌نشدنی)',
    detail: 'برای درج کد سری نمونه روی بدنه قالب و برچسب',
    category: 'essential',
    icon: 'ph:pencil-simple-fill',
  },
  {
    key: 'spec_sheets',
    label: 'برگه‌های مشخصات بتن‌ریزی و نمونه‌ها',
    detail: 'جهت قرار دادن زیر/کنار قالب‌های پرشده در محل پروژه',
    category: 'essential',
    icon: 'ph:file-text-fill',
  },
  {
    key: 'ruler',
    label: 'خط‌کش / متر فلزی دقیق',
    detail: 'اندازه‌گیری افت اسلامپ با دقت میلی‌متری',
    category: 'essential',
    icon: 'ph:ruler-fill',
  },
  {
    key: 'hammer',
    label: 'چکش لاستیکی / پلاستیکی',
    detail: 'ضربه‌زدن به دیواره قالب جهت خروج حباب‌های هوا',
    category: 'essential',
    icon: 'ph:hammer-fill',
  },
  {
    key: 'trowel',
    label: 'ماله',
    detail: 'تسطیح و پرداخت دقیق سطح نهایی نمونه داخل قالب',
    category: 'essential',
    icon: 'ph:wrench-fill',
  },
  {
    key: 'thermometer',
    label: 'دماسنج دیجیتال (بتن و محیط)',
    detail: 'بررسی شارژ باتری و کالیبراسیون پیش از حرکت',
    category: 'essential',
    icon: 'ph:thermometer-fill',
  },
  {
    key: 'pen',
    label: 'خودکار',
    detail: 'ثبت برگه‌های کارگاهی و امضای نماینده پروژه',
    category: 'essential',
    icon: 'ph:pencil-simple-fill',
  },
  {
    key: 'slump_kit',
    label: 'ست کامل آزمایش اسلامپ (مخروط آبرمز، سینی پایه، میله کوبنده، قیف، بیلچه)',
    detail: 'تمیز و بدون بتن خشک‌شده از مأموریت قبلی',
    category: 'essential',
    icon: 'ph:gauge-fill',
  },
  {
    key: 'gloves',
    label: 'دستکش کار ایمنی (مقاوم به قلیایی سیمان)',
    detail: 'حفاظت دست هنگام نمونه‌برداری و تمیزکاری',
    category: 'essential',
    icon: 'ph:check-circle-fill',
  },
  {
    key: 'nylon_cover',
    label: 'نایلون / پوشش محافظ مرطوب‌کننده قالب‌ها',
    detail: 'جلوگیری از تبخیر و ترک‌خوردگی نمونه‌ها تا تحویل فردا',
    category: 'recommended',
    icon: 'ph:package-fill',
  },
  {
    key: 'brush_cloth',
    label: 'فرچه سیمی، کاردک و دستمال مرطوب',
    detail: 'تمیزکاری مخروط و صفحه پایه بین تست تراک‌میکسرها',
    category: 'recommended',
    icon: 'ph:wrench-fill',
  },
  {
    key: 'bucket_shovel',
    label: 'سطل یا فرغون غیرجاذب تمیز + بیل نمونه‌برداری',
    detail: 'تهیه نمونه مرکب یکنواخت پیش از پر کردن قالب و مخروط',
    category: 'recommended',
    icon: 'ph:tray-fill',
  },
  {
    key: 'oil_wrench',
    label: 'آچار مناسب و بطری روغن قالب',
    detail: 'آماده‌سازی یا بستن قالب‌های اضافی در صورت افزایش حجم در کارگاه',
    category: 'recommended',
    icon: 'ph:wrench-fill',
  },
  {
    key: 'ppe_powerbank',
    label: 'تجهیزات ایمنی فردی (کلاه، جلیقه، کفش ایمنی) + پاوربانک',
    detail: 'ورود ایمن به کارگاه و اطمینان از شارژ گوشی برای ثبت آفلاین',
    category: 'recommended',
    icon: 'ph:warning-circle-fill',
  },
] as const;

export interface SuggestedSamplingResult {
  groups: number;
  moldsPerGroup: number;
  totalMolds: number;
  ruleSummary: string;
}

/**
 * Standard concrete QC sampling rule (1 sampling group per 50 m³, minimum 1 group).
 * Default 9 molds per group = 3 specimens × 3 break ages (3, 7, 28 days).
 */
export function calculateSuggestedSampling(
  volumeM3?: number | null,
  moldsPerGroup = 9,
): SuggestedSamplingResult {
  const validVol = typeof volumeM3 === 'number' && Number.isFinite(volumeM3) && volumeM3 > 0 ? volumeM3 : 0;
  const groups = validVol > 0 ? Math.max(1, Math.ceil(validVol / 50)) : 1;
  const safePerGroup = Math.max(1, Math.round(moldsPerGroup));
  const totalMolds = groups * safePerGroup;

  const ruleSummary =
    validVol > 0
      ? `بر اساس حجم ${validVol} مترمکعب (هر ۵۰ م.م ۱ سری): ${groups} سری نمونه‌گیری (${totalMolds} قالب برای سنین ۳، ۷ و ۲۸ روزه)`
      : `حداقل استاندارد کارگاهی: ۱ سری نمونه‌گیری (${totalMolds} قالب برای سنین ۳، ۷ و ۲۸ روزه)`;

  return { groups, moldsPerGroup: safePerGroup, totalMolds, ruleSummary };
}

export interface VolumeBalanceResult {
  orderVolumeM3: number;
  trucksSumM3: number;
  diffM3: number;
  hasTruckVolumes: boolean;
  isBalanced: boolean;
  label: string;
}

export function calculateVolumeBalance(
  orderVolumeM3?: number | null,
  trucks: DispatchedTruckSummary[] = [],
): VolumeBalanceResult {
  const orderVol = typeof orderVolumeM3 === 'number' && Number.isFinite(orderVolumeM3) ? orderVolumeM3 : 0;
  const trucksSumM3 = Number(
    trucks
      .reduce((sum, t) => sum + (typeof t.plannedVolumeM3 === 'number' && Number.isFinite(t.plannedVolumeM3) ? t.plannedVolumeM3 : 0), 0)
      .toFixed(2),
  );
  const hasTruckVolumes = trucks.some((t) => typeof t.plannedVolumeM3 === 'number' && t.plannedVolumeM3 > 0);
  const diffM3 = Number((trucksSumM3 - orderVol).toFixed(2));
  const isBalanced = orderVol > 0 && hasTruckVolumes && Math.abs(diffM3) < 0.05;

  let label = 'برنامه تراک‌ها هنوز ثبت نشده';
  if (hasTruckVolumes && orderVol > 0) {
    if (isBalanced) {
      label = `تراز دقیق (${trucksSumM3} از ${orderVol} م.م ✓)`;
    } else if (diffM3 < 0) {
      label = `${Math.abs(diffM3)} م.م کمتر از حجم سفارش`;
    } else {
      label = `${diffM3} م.م بیشتر از حجم سفارش`;
    }
  } else if (trucks.length > 0) {
    label = `${trucks.length} تراک ثبت‌شده (حجم هر تراک نامشخص)`;
  }

  return { orderVolumeM3: orderVol, trucksSumM3, diffM3, hasTruckVolumes, isBalanced, label };
}

export function parseTargetStrengthMpa(
  concreteGrade?: string | null,
  explicitMpa?: number | null,
): number | null {
  if (typeof explicitMpa === 'number' && Number.isFinite(explicitMpa) && explicitMpa > 0) {
    return explicitMpa;
  }
  if (!concreteGrade) return null;
  const match = concreteGrade.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Converts breaking load (kN) to compressive strength (MPa):
 * - CUBE (150×150 mm): area = 22,500 mm²
 * - CYLINDER (150×300 mm): area = π × 75² ≈ 17,671.458676 mm²
 */
export function computeStrengthMpaFromLoad(
  loadKn: number,
  shape: 'CUBE' | 'CYLINDER' = 'CUBE',
): number {
  if (!Number.isFinite(loadKn) || loadKn <= 0) return 0;
  const areaMm2 = shape === 'CYLINDER' ? Math.PI * 75 * 75 : 150 * 150;
  return Number(((loadKn * 1000) / areaMm2).toFixed(2));
}

export type BreakAgeStatus = 'DONE' | 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING';

export interface BreakScheduleItem {
  ageDays: number;
  dueDateIso: string;
  daysUntilDue: number;
  status: BreakAgeStatus;
  recordedTest?: SampleBreakTest;
}

function getTehranDayStamp(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function computeBreakSchedule(
  sampledAtIso?: string | null,
  breakTests: SampleBreakTest[] = [],
  ages: number[] = [3, 7, 28],
  nowDate: Date = new Date(),
): BreakScheduleItem[] {
  const baseDate = sampledAtIso ? new Date(sampledAtIso) : nowDate;
  const safeBase = Number.isNaN(baseDate.getTime()) ? nowDate : baseDate;
  const todayStamp = getTehranDayStamp(nowDate);
  const todayMidnightMs = new Date(`${todayStamp}T00:00:00Z`).getTime();

  return ages.map((ageDays) => {
    const due = new Date(safeBase.getTime() + ageDays * 86_400_000);
    const dueDateIso = getTehranDayStamp(due);
    const dueMidnightMs = new Date(`${dueDateIso}T00:00:00Z`).getTime();
    const daysUntilDue = Math.round((dueMidnightMs - todayMidnightMs) / 86_400_000);

    const recordedTest = breakTests.find((bt) => bt.ageDays === ageDays);
    let status: BreakAgeStatus = 'UPCOMING';
    if (recordedTest) {
      status = 'DONE';
    } else if (daysUntilDue < 0) {
      status = 'OVERDUE';
    } else if (daysUntilDue === 0) {
      status = 'DUE_TODAY';
    }

    return {
      ageDays,
      dueDateIso,
      daysUntilDue,
      status,
      recordedTest,
    };
  });
}

export function isSampleAwaitingPickup(sample: SiteSample): boolean {
  if (sample.custodyStatus === 'RECEIVED_AT_LAB' || sample.custodyStatus === 'TESTED') {
    return false;
  }
  if ((sample.breakTests?.length ?? 0) > 0) {
    return false;
  }
  return true;
}
