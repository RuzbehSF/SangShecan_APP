import type { OcrDocumentType, ValidatedOcrExtraction } from './types';

export interface IncomingOcrPayload {
  token: string;
  docType: OcrDocumentType;
  validated: ValidatedOcrExtraction;
}

export type OcrCategoryGroup = 'orders' | 'site' | 'lab';

export const OCR_CATEGORY_GROUPS: Record<
  OcrCategoryGroup,
  { titleFa: string; subtitleFa: string }
> = {
  orders: {
    titleFa: 'سفارش و بچینگ',
    subtitleFa: 'برگه‌های ثبت سفارش، طرح اختلاط، قبض میکسر و برنامه ارسال',
  },
  site: {
    titleFa: 'عملیات کارگاه',
    subtitleFa: 'چک‌لیست اعزام، کنترل بتن تازه، نمونه‌گیری و گزارش نهایی',
  },
  lab: {
    titleFa: 'آزمایشگاه',
    subtitleFa: 'برگه‌ها و دفاتر نتایج شکست مقاومت فشاری',
  },
};

export interface OcrCategoryMeta {
  docType: OcrDocumentType;
  group: OcrCategoryGroup;
  titleFa: string;
  subtitleFa: string;
  icon: string;
  targetTabIndex: 0 | 1 | 2 | 3;
  targetSiteStep?: 0 | 1 | 2 | 3;
  requiresActiveOrder: boolean;
}

export const OCR_CATEGORY_CATALOG: readonly OcrCategoryMeta[] = [
  {
    docType: 'ORDER_MIX_DESIGN',
    group: 'orders',
    titleFa: 'برگه سفارش / طرح اختلاط',
    subtitleFa: 'کارفرما، پروژه، رده بتن، حجم، اسلامپ، عیار سیمان و نسبت آب به سیمان',
    icon: 'ph:factory-fill',
    targetTabIndex: 0,
    requiresActiveOrder: false,
  },
  {
    docType: 'BATCH_TICKET_TRUCKS',
    group: 'orders',
    titleFa: 'قبض بچینگ / لیست میکسرها',
    subtitleFa: 'شماره قبض، پلاک تراک‌میکسر، راننده، حجم حمل و ساعت خروج',
    icon: 'ph:file-text-fill',
    targetTabIndex: 0,
    requiresActiveOrder: false,
  },
  {
    docType: 'DISPATCH_SCHEDULE',
    group: 'orders',
    titleFa: 'برنامه زمان‌بندی ارسال بتن',
    subtitleFa: 'جدول روزانه سفارش‌ها: مشتری، آدرس، متراژ، عیار، پمپ و ساعت',
    icon: 'ph:calendar-blank-fill',
    targetTabIndex: 3,
    requiresActiveOrder: false,
  },
  {
    docType: 'PRE_POUR_DISPATCH_CHECKLIST',
    group: 'site',
    titleFa: 'چک‌لیست اعزام و پیش از بتن‌ریزی',
    subtitleFa: 'تعداد قالب، وسایل اعزام، روان‌کننده، مقطع سازه و تیک‌های ۷گانه',
    icon: 'ph:list-checks-fill',
    targetTabIndex: 1,
    targetSiteStep: 0,
    requiresActiveOrder: true,
  },
  {
    docType: 'FRESH_CONCRETE_LOG',
    group: 'site',
    titleFa: 'جدول کنترل بتن تازه',
    subtitleFa: 'پلاک، اسلامپ اولیه و نهایی، دمای بتن و محیط، آب و افزودنی',
    icon: 'ph:drop-fill',
    targetTabIndex: 1,
    targetSiteStep: 1,
    requiresActiveOrder: true,
  },
  {
    docType: 'SITE_SAMPLING_LOG',
    group: 'site',
    titleFa: 'برگه ثبت نمونه‌گیری کارگاه',
    subtitleFa: 'کد نمونه، پلاک، نوع و تعداد قالب، موقعیت سازه و شرایط نگهداری',
    icon: 'ph:cube-fill',
    targetTabIndex: 1,
    targetSiteStep: 2,
    requiresActiveOrder: true,
  },
  {
    docType: 'SITE_FINAL_REPORT',
    group: 'site',
    titleFa: 'گزارش نهایی بتن‌ریزی',
    subtitleFa: 'حجم تحویلی، قالب‌های عودتی، افزودنی‌ها، کیورینگ و متن گزارش',
    icon: 'ph:certificate',
    targetTabIndex: 1,
    targetSiteStep: 3,
    requiresActiveOrder: true,
  },
  {
    docType: 'LAB_BREAK_SHEET',
    group: 'lab',
    titleFa: 'برگه شکست یک نمونه',
    subtitleFa: 'کد نمونه، سن آزمایش، وزن، نیروی گسیختگی (kN) و مقاومت (MPa)',
    icon: 'ph:flask-fill',
    targetTabIndex: 2,
    requiresActiveOrder: false,
  },
  {
    docType: 'LAB_DAILY_BREAK_LOG',
    group: 'lab',
    titleFa: 'دفتر روزانه شکست چند نمونه',
    subtitleFa: 'ثبت گروهی ردیف‌های جک آزمایشگاه به تفکیک کد نمونه و سن شکست',
    icon: 'ph:flask-fill',
    targetTabIndex: 2,
    requiresActiveOrder: false,
  },
  {
    docType: 'PROJECT_BREAK_LEDGER',
    group: 'lab',
    titleFa: 'دفتر شکست مقاومت فشاری پروژه‌ها',
    subtitleFa: 'دفتر سیمی کارخانه: شماره نمونه، پروژه، رده، نتایج ۷ و ۲۸ روزه',
    icon: 'ph:flask-fill',
    targetTabIndex: 3,
    requiresActiveOrder: false,
  },
];

export const ALL_OCR_DOC_TYPES: OcrDocumentType[] = OCR_CATEGORY_CATALOG.map(
  (item) => item.docType,
);

export const OCR_CATEGORY_BY_TYPE: Record<OcrDocumentType, OcrCategoryMeta> =
  OCR_CATEGORY_CATALOG.reduce(
    (acc, item) => {
      acc[item.docType] = item;
      return acc;
    },
    {} as Record<OcrDocumentType, OcrCategoryMeta>,
  );
