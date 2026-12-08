# گزارش ممیزی و اعتبارسنجی عملیاتی زیرساخت فاز ۱ (Phase 1.1)

**پروژه:** SangShecan Site Lab (`ORBIT LAB`)  
**شاخه Git:** `main`  
**تاریخ بررسی:** `2026-12-08`

این گزارش حاصل ممیزی دقیق معماری، تست‌های واقعی موتور SQLite (روی دیسک)، تست واقعی IndexedDB در مرورگر Chrome همراه با Reload کامل صفحه، اعتبارسنجی مهاجرت غیرمخرب و Build نهایی APK اندروید برای زیرساخت فاز ۱ است.

---

## ۱. معماری بررسی‌شده

فایل‌های زیر در این ممیزی به صورت کامل بررسی شدند:

- `src/features/site-reports/types/domain.ts`
- `src/features/site-reports/repositories/qcRepository.ts`
- `src/features/site-reports/repositories/sqliteQcRepository.ts`
- `src/features/site-reports/repositories/indexedDbQcRepository.ts`
- `src/features/site-reports/repositories/index.ts`
- `src/features/site-reports/repositories/legacyMigration.ts`
- `src/features/site-reports/validation/persianNumber.ts`
- `src-tauri/src/lib.rs`
- `src-tauri/Cargo.toml`
- `src-tauri/capabilities/default.json`
- کد منبع افزونه `tauri-plugin-sql-2.7.0` و `sqlx-sqlite-0.9.1` در کش Cargo برای راستی‌آزمایی رفتار `Pool<Sqlite>` و `PRAGMA foreign_keys`

### خلاصه تطبیق سوالات ممیزی معماری

- **روابط سه‌گانه `PourSession`، `TruckDelivery` و `SamplingEvent`:** در `domain.ts` و اسکیمای SQL (`src-tauri/src/lib.rs`)، `TruckDelivery.pourSessionId` به `pour_sessions(id)` و `SamplingEvent` هم‌زمان به `pour_sessions(id)` و `truck_deliveries(id)` با `ON DELETE RESTRICT` متصل است. در لایه Repository (`sqliteQcRepository.ts` و `indexedDbQcRepository.ts`) تطابق `delivery.pourSessionId === input.pourSessionId` پیش از ثبت `SamplingEvent` کنترل می‌شود.
- **استقلال شناسه `TruckDelivery` از پلاک خودرو:** کلید اصلی `id` از `generateUuid()` تولید می‌شود و هیچ محدودیت `UNIQUE` روی `plate_number` وجود ندارد؛ ایندکس `idx_truck_deliveries_plate` غیرتکراری است و `sequence_in_pour` شماره تردد هر نوبت را حفظ می‌کند.
- **اتصال دقیق `SamplingEvent` به مراجعه مشخص:** فیلد `truckDeliveryId` در `CreateSamplingEventInput` و ستون `truck_delivery_id NOT NULL` اجباری است. متد `getSamplingTraceability` زنجیره `SamplingEvent → TruckDelivery → PourSession` را از روی کلید یکتای مراجعه بازسازی می‌کند.
- **حفظ و بازیابی `ProjectSpecificationSnapshot`:** در `PourSession.specSnapshot` به صورت آبجکت نسخه دار ذخیره می‌شود (در SQLite درون `spec_snapshot_json TEXT NOT NULL` و در IndexedDB مستقیم) و بدون تغییر در بازیابی برمی‌گردد.
- **دقت `NumericInputValue`:** شامل `rawValue`، `normalizedValue: string` و `unit` (به همراه `precision` و `isVerified`) بدون تبدیل به عدد شناور IEEE-754 است.
- **انتخاب قطعی SQLite در برابر IndexedDB و ایزوله‌سازی خرابی:** تابع `isTauriRuntime()` صرفاً بر اساس وجود `window.__TAURI_INTERNALS__` یا `window.__TAURI__` تصمیم می‌گیرد و در `getQcRepository()` هیچ `try/catch` با fallback به IndexedDB وجود ندارد؛ بنابراین خرابی SQLite در محیط Tauri هرگز منجر به نوشتن پنهان در IndexedDB (split-brain) نمی‌شود.

---

## ۲. ایرادات پیدا شده

در جریان ممیزی کدهای فاز ۱، شش ایراد واقعی شناسایی شد:

1. **خطای حدس زدن مراجعه در داده‌های قدیمی مبهم (`legacyMigration.ts`):**  
   هنگامی که چند `TruckCheck` با پلاک یکسان برای یک سفارش ثبت شده بود (`candidates.length > 1`)، کد قبلی نمونه قدیمی را به `candidates[0]` متصل می‌کرد و در `createSamplingEvent` به‌طور ناخواسته `ticketNumberSnapshot` را از بارنامه تراک اول کپی می‌کرد. این رفتار در عمل به معنای حدس زدن تراک اول برای نمونه مبهم بود.
2. **آسیب‌پذیری نسبت به توقف میانی در Migration (`legacyMigration.ts`):**  
   اگر برنامه پس از درج `PourSession` یا `TruckDelivery` یا `SamplingEvent` و پیش از اجرای `recordLegacyMigrationEntry` متوقف می‌شد، در اجرای بعدی `getLegacyMigrationEntry` خالی بود و رکورد تکراری ایجاد می‌کرد. همچنین در اجرای جزئی بعدی (وقتی تنها `samples` ارسال شود)، نگاشت `orderToPourId` از دیتابیس فعلی پر نمی‌شد و نمونه‌ها جا می‌افتادند.
3. **قفل شدن دائم `init()` پس از اولین خطا (`sqliteQcRepository.ts` و `indexedDbQcRepository.ts`):**  
   در صورت شکست اولین فراخوانی `init()` (مثل قفل موقت دیسک یا رد دسترسی)، `this.initPromise` با Promise ردشده باقی می‌ماند و پاک نمی‌شد؛ در نتیجه تمام تلاش‌های بعدی بدون اجرای مجدد شکست می‌خوردند.
4. **بلعیدن پنهان JSON خراب در `parseJson` (`sqliteQcRepository.ts`):**  
   اگر `spec_snapshot_json` در SQLite آسیب دیده بود، تابع قبلی `parseJson` خطا را نادیده می‌گرفت و یک اسنپ‌شات پیش‌فرض ساختگی برمی‌گرداند به جای آنکه خرابی داده را آشکار کند.
5. **نبود مدیریت `onabort` و `onblocked` در IndexedDB (`indexedDbQcRepository.ts`):**  
   تراکنش‌های IndexedDB فقط `tx.onerror` را مدیریت می‌کردند و در صورت `tx.onabort` (مثلاً خطای سهمیه یا لغو تراکنش) یا `req.onblocked` هنگام باز شدن، خطا یا تعلیق به‌درستی مدیریت نمی‌شد.
6. **نرمال‌سازی منفیِ صفر و علامت منهای یونیکد (`persianNumber.ts`):**  
   ورودی‌هایی مثل `-۰٫۰۰` با `allowNegative: true` مقدار `"-0.00"` تولید می‌کردند (فقط `"0"` استثنا شده بود) و کاراکتر منهای ریاضی یونیکد (`−` / `\u2212`) نیز پشتیبانی نمی‌شد.

**نکات ساختاری ممیزی‌شده بدون تغییر در Migration v1 (حفظ سازگاری و عدم تغییر بدون ضرورت):**
- ستون `conflict_payload_json` در `domain.ts` (`SyncMetadata`) پیش‌بینی شده ولی در جداول نسخه ۱ `src-tauri/src/lib.rs` وجود ندارد (در فاز همگام‌سازی ORBIT باید با Migration v2 اضافه شود تا checksum نسخه ۱ نشکند).
- تطابق `sampling_events.pour_session_id` با `truck_deliveries.pour_session_id` در سطح کد TypeScript قاطعانه بررسی و رد می‌شود؛ در SQLite نسخه ۱، FK مجزا روی هر دو ستون تعریف شده است (قید ترکیبی `UNIQUE(id, pour_session_id)` در v2 قابل افزودن است).
- بررسی سورس `tauri-plugin-sql-2.7.0` (`wrapper.rs`) و `sqlx-sqlite-0.9.1` (`options/mod.rs:188`) نشان داد `sqlx` به‌صورت پیش‌فرض روی تمام کانکشن‌های استخر `foreign_keys = ON` می‌گذارد، اما از آنجا که `DbPool::Sqlite` از استخر چنداتصاله (`Pool<Sqlite>`) استفاده می‌کند، تراکنش‌های چندمرحله‌ای `BEGIN ... COMMIT` نباید به صورت چند فراخوانی جداگانه JS IPC روی استخر اجرا شوند (نیازمند تک‌دستور اتمی یا پیاده‌سازی تراکنش در Rust در فازهای بعدی).

---

## ۳. اصلاحات انجام‌شده

تمامی اصلاحات زیر با رعایت حداقل تغییر و بدون دستکاری فرم‌های قدیمی، داده‌های فعلی یا منطق ORBIT انجام شد:

1. **`src/features/site-reports/repositories/legacyMigration.ts`:**
   - مقداردهی اولیه نقشه‌های بازیابی از رکوردهای موجود در `repo` (`legacyAssignmentId`، `legacyTruckCheckId`، `legacySampleId`، `idempotencyKey`) برای بازیابی کامل پس از توقف میانی و بازراه‌اندازی.
   - تخصیص `idempotencyKey` قطعی (`legacy-${sourceKey}` و `legacy-placeholder:${sourceKey}`) و ترمیم خودکار `legacy_migration_log` در صورت قطع عملیات بین درج رکورد و ثبت لاگ.
   - حذف حدس زدن `candidates[0]` برای نمونه‌های مبهم چندپلاکی: در صورت وجود بیش از یک تراک هم‌پلاک، یک رکورد `TruckDelivery` نامشخص با `ticketMissingReason: 'LEGACY_MIGRATION_AMBIGUOUS_PLATE_MATCH'` و `ticketNumber: null` ایجاد/بازیابی می‌شود و `SamplingEvent` با `ticketNumberSnapshot: null` و `needsManualVerification: true` به آن متصل می‌شود تا هیچ بارنامه یا تراکی به‌اشتباه به نمونه منتسب نشود.
2. **`src/features/site-reports/repositories/sqliteQcRepository.ts`:**
   - افزودن `try/catch` به `init()` و پاک کردن `this.initPromise = null` در زمان خطا برای امکان تلاش مجدد.
   - جایگزینی `parseJson` با `parseJsonStrict` برای گزارش آشکار خطای JSON خراب (به‌ویژه در `spec_snapshot_json`).
   - افزودن متد `isForeignKeysEnabled()` برای بررسی عملیاتی `PRAGMA foreign_keys`.
3. **`src/features/site-reports/repositories/indexedDbQcRepository.ts`:**
   - پاک کردن `this.initPromise = null` در خطای `init()` و افزودن `req.onblocked` و پیام خطای روشن.
   - افزودن `tx.onabort` روی عملیات `getByKey`، `getAll` و `put`.
4. **`src/features/site-reports/validation/persianNumber.ts`:**
   - پشتیبانی از منهای یونیکد (`\u2212`) و رفع باگ `"-0.00"` به `"0.00"` با حفظ دقیق تعداد اعشار.
5. **`src/features/site-reports/__tests__/qcRepository.test.ts` و `src/features/site-reports/__tests__/phase1Audit.test.ts`:**
   - به‌روزرسانی انتظار تست مهاجرت مبهم مطابق اصلاح عدم حدس زدن (`migratedTruckDeliveries = 3` شامل ۲ تراک اصلی + ۱ رکورد نامشخص برای نمونه مبهم و صفر نمونه اشتباه زیر تراک اول و دوم).
   - افزودن مجموعه تست جامع ممیزی روی SQLite واقعی فایل‌محور (`node:sqlite` / `libsqlite3`).

---

## ۴. تست‌های موفق

### ۴.۱. مجموعه تست خودکار Vitest (`npm test`) پس از آخرین ویرایش
هر **۹ تست** در **۲ فایل تست** در `255ms` بدون خطا یا skip پاس شدند:

1. `src/features/site-reports/__tests__/qcRepository.test.ts` (**۳/۳ تست موفق**):
   - تبدیل ارقام فارسی و حفظ رشته اعشاری دقیق (`۳۵٫۶۰` → `"35.60"`).
   - ثبت ۳ مراجعه تکراری با یک پلاک (`۲۱ ع ۴۵۶ ایران ۱۱`)، سه شناسه و شماره تردد مستقل، اتصال نمونه به مراجعه دوم و بازیابی کامل پس از راه‌اندازی مجدد روی درایور حافظه.
   - مهاجرت تکرارپذیر بدون حذف داده‌های قدیمی و بدون نسبت دادن نمونه مبهم به تراک اول یا دوم.
2. `src/features/site-reports/__tests__/phase1Audit.test.ts` (**۶/۶ تست موفق**):
   - **تست SQLite واقعی روی فایل دیسک (با موتور C `libsqlite3` از طریق `node:sqlite`):** اجرای دقیق رشته SQL مایگریشن نسخه ۱ استخراج‌شده از `src-tauri/src/lib.rs`، تأیید واقعی `PRAGMA foreign_keys === 1`، ثبت `PourSession` + `ProjectSpecificationSnapshot`، ثبت ۳ تردد هم‌پلاک با ۳ UUID مستقل، اتصال `SamplingEvent` فقط به مراجعه دوم، رد شدن رکوردهای یتیم در سطح دیتابیس (`FOREIGN KEY constraint failed`)، تست **تراکنش ناموفق و `ROLLBACK`** (صفر رکورد نیمه‌کاره)، بستن فایل `.db`، بازکردن مجدد از دیسک، اجرای مجدد SQL مایگریشن بدون تخریب، و بازیابی کامل زنجیره `PourSession → TruckDelivery → SamplingEvent`.
   - **تست گزارش‌دهی آشکار خطاهای SQLite:** بازگشت موفقیت‌آمیز `init()` پس از شکست موقت اولیه، و پرتاب خطای آشکار هنگام خواندن `spec_snapshot_json` خراب.
   - **تست قطع میانی Migration و بازیابی (روی SQLite واقعی):** شبیه‌سازی قطع عملیات وسط حلقه Migration (`simulated power loss`)، بستن و بازکردن مجدد فایل `.db`، اجرای مجدد و تأیید صفر رکورد تکراری، ترمیم خودکار لاگ مهاجرت، حفظ رکورد فاقد `ticketNumber` بدون جعل شماره، عدم انتساب نمونه مبهم به تراک ۱ یا ۲، تکرارپذیری اجراهای بعدی و دست‌نخورده ماندن داده‌های منبع قدیمی.
   - **تست کامل دقت عددی `parseNumericInput`:** ارقام فارسی، ارقام عربی (`٢٤،٥٠`)، ارقام لاتین، ممیز فارسی (`٫`)، کامای فارسی (`،`) و نقطه لاتین، منفی عادی و یونیکد (`-۱۲٫۵` و `−۱۲٫۵`)، نرمال‌سازی `-۰٫۰۰` به `"0.00"`، حفظ دقت بلند `"0.10000000000000000555"` بدون خطای float، رد منفی غیرمجاز، رد ورودی خالی/فضای سفید، رد `NaN`، رد اسلش (`12/5`) و رد ورودی دارای چند جداکننده (`12.3.4`، `۱۲٫۳،۴`، `1,250.50`).
   - **تست `generateUuid`:** بررسی الگو و یکتایی ۲۰۰ UUID v4 متوالی در حالت استاندارد `crypto.randomUUID` و حالت fallback با `crypto.getRandomValues` (مشابه WebView قدیمی).
   - **تست جداسازی محیط اجرا (`index.ts`):** تأیید `isTauriRuntime()` در نبود و وجود `window.__TAURI_INTERNALS__` و خطای آشکار `IndexedDbQcRepository` در نبود `indexedDB`.

### ۴.۲. تست عملیاتی واقعی IndexedDB در مرورگر Google Chrome
از طریق راه‌اندازی Vite (`http://localhost:5179`) و اتصال کنترل‌شده DevTools (`chrome.exe --headless=new`) به ماژول واقعی `src/features/site-reports/repositories/index.ts` موارد زیر با موفقیت کامل اجرا و تأیید شد:

- شناسایی خودکار محیط وب (`isTauriRuntime === false`, `backendKind === "indexeddb"`).
- ایجاد `PourSession` به همراه `ProjectSpecificationSnapshot`، ثبت ۳ تردد هم‌پلاک با ۳ UUID مجزا، و ثبت `SamplingEvent` صرفاً برای مراجعه دوم.
- رد صریح عملیات نامعتبر با خطای `TruckDelivery "non-existent-delivery" یافت نشد` بدون ایجاد رکورد ناقص.
- **اجرای `Page.reload` کامل مرورگر** و بازیابی مجدد از IndexedDB (`sangshecan_qc_v2`): تعداد نوبت `1`، `specVersion: 1`، تعداد مراجعات `3` با `3` شناسه متمایز، بازیابی کامل زنجیره به مراجعه دوم (`ticketNumber: "T-2"`) و صفر بودن نمونه روی مراجعات اول و سوم.

---

## ۵. تست‌های ناموفق

- پس از آخرین اصلاحات انجام‌شده در این مرحله، **هیچ تست ناموفقی وجود ندارد** (`9/9` تست Vitest، تست IndexedDB در Chrome، `npm run build`، `cargo check` و بیلد APK همگی با کد خروج `0` تمام شدند).
- (توضیح تاریخی داخل ممیزی: پیش از اصلاح `legacyMigration.ts` و `qcRepository.test.ts`، رفتار قبلی در مواجهه با نمونه مبهم چندپلاکی آن را به `candidates[0]` متصل می‌کرد که پس از اصلاح ریشه‌ای در کد و هم‌ترازی تست، برطرف شد.)

---

## ۶. مواردی که به علت نبود دستگاه یا محیط مناسب بررسی نشدند

1. **اجرای واقعی روی گوشی یا امولاتور Android (`adb devices` خالی بود):**
   - بارگذاری `sqlite:sangshecan_qc.db` از طریق WebView واقعی اندروید و پل IPC تیوری (`@tauri-apps/plugin-sql` + `sqlx-sqlite`) روی دستگاه فیزیکی اجرا و راستی‌آزمایی **نشده است**.
   - بررسی قفل/هم‌زمانی واقعی چندکوئری روی استخر `sqlx::Pool<Sqlite>` درون باینری اندروید و بررسی رفتار بسته‌شدن اجباری اپ (`OS kill`) روی گوشی **بررسی نشده است**.
2. **همگام‌سازی واقعی ORBIT برای موجودیت‌های جدید فاز ۱:**
   - مطابق محدوده تعیین‌شده فاز ۱ و ۱.۱، endpoint جدیدی روی سرور ORBIT فراخوانی یا تست نشده و جریان موجود ORBIT در `siteReportsApi.ts` دست‌نخورده باقی مانده است.

---

## ۷. نتیجه Migration

- تابع `migrateLegacyRecordsNonDestructive` روی SQLite واقعی (فایل دیسک) و شرایط قطع میانی عملیات، بازراه‌اندازی و اجرای مکرر آزموده شد.
- داده‌های قدیمی (`assignments`، `truckChecks`، `samples`) و شناسه‌های پیشین دستکاری یا حذف نمی‌شوند.
- بارنامه‌های مفقود هرگز جعل نمی‌شوند (`ticketNumber: null`, `ticketMissingReason: 'LEGACY_MIGRATION_NO_TICKET'`).
- نمونه‌های مبهم با چند تراک هم‌پلاک به تراک اول یا دوم نسبت داده نمی‌شوند و با `needsManualVerification: true` به رکورد نامشخص (`LEGACY_MIGRATION_AMBIGUOUS_PLATE_MATCH`) متصل می‌گردند.
- اجرای مجدد پس از تکمیل یا پس از خرابی میانی کاملاً تکرارپذیر (`idempotent`) است.

---

## ۸. وضعیت SQLite واقعی

- **وضعیت اسکیما و موتور SQL:** اسکیمای واقعی نسخه ۱ استخراج‌شده از `src-tauri/src/lib.rs` روی موتور واقعی SQLite (`libsqlite3` در Node v24.11.1 `node:sqlite`) همراه با فایل `.db` روی دیسک با موفقیت اجرا شد.
- **بررسی `PRAGMA foreign_keys`:** تأیید شد `PRAGMA foreign_keys = ON` واقعی است (`PRAGMA foreign_keys` مقدار `1` برمی‌گرداند) و درج رکورد یتیم را در سطح موتور دیتابیس با خطای `FOREIGN KEY constraint failed` مسدود می‌کند؛ همچنین در بررسی کد منبع `sqlx-sqlite-0.9.1/src/options/mod.rs` تأیید شد `sqlx` این پراگما را برای تمام اتصال‌های استخر فعال می‌کند.
- **تراکنش و ماندگاری:** برگشت اتمی با `BEGIN IMMEDIATE ... ROLLBACK` روی خطای قید خارجی و بازیابی کامل پس از بستن و بازکردن فایل `.db` تأیید شد.
- **محدودیت شناخته‌شده پل Tauri:** اجرای فعلی SQLite واقعی در تست Vitest از طریق `RealNodeSqliteExecutor` انجام شده و اجرای درون‌پروسه‌ای `tauri_plugin_sql::DbPool` داخل خود برنامه Android Tauri بدون اتصال دستگاه اندروید قابل تست روی سخت‌افزار نبود.

---

## ۹. وضعیت IndexedDB

- **تأیید شده در مرورگر واقعی Chrome (همراه با Vite و Reload صفحه):** ذخیره، نگهداری اسنپ‌شات مشخصات فنی، ثبت مراجعات هم‌پلاک با شناسه‌های مجزا، پیوند `SamplingEvent` به مراجعه دقیق، رد خطاهای مرجع، مدیریت `tx.onabort` / `req.onblocked` و بازیابی پس از بارگذاری مجدد صفحه با موفقیت تست شد.
- **عدم تداخل با SQLite:** `getQcRepository()` در یک نشست فقط یکی از دو بک‌اند (`sqlite` یا `indexeddb`) را انتخاب می‌کند و هیچ مسیر نوشتن هم‌زمان یا fallback پنهانی بین آن دو وجود ندارد.

---

## ۱۰. وضعیت Build اندروید

### وضعیت ابزارها
- `rustc`: `1.99.1 (58cf8f9c3 2026-10-13)`
- `cargo`: `1.99.1 (5f94df478 2026-08-27)`
- `java`: `17.0.2 LTS`
- `Node.js`: `v24.11.1`
- `ANDROID_HOME`: `C:\Users\ruzis\AppData\Local\Android\Sdk`
- `NDK_HOME`: `C:\Users\ruzis\AppData\Local\Android\Sdk\ndk\30.0.16248370`
- دستگاه Android متصل (`adb devices`): ندارد

### نتایج دستورات بررسی (پس از آخرین ویرایش)
| دستور | نتیجه | خروجی / توضیح |
| --- | --- | --- |
| `npm run build` | موفق (`exit code 0`) | `tsc --noEmit` بدون خطا، باندل Vite در `dist/` ساخته شد (`6.63s`) |
| `npm test` | موفق (`exit code 0`) | ۲ فایل تست، **۹/۹ تست پاس شده** (`255ms`) |
| `cargo check --manifest-path "src-tauri\Cargo.toml"` | موفق (`exit code 0`) | کرنل Rust و `tauri-plugin-sql` بدون خطا چک شدند (`0.35s` در بررسی مجدد) |
| `npm run tauri -- android build --apk --target aarch64` | موفق (`exit code 0`) | باینری بومی `libsangshecan_app_lib.so` (`aarch64-linux-android` شامل `libsqlite3-sys` و `sqlx-sqlite`) و APK نهایی تولید شد |

- **مسیر APK تولیدشده:**  
  `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk` (`8,715,334` بایت)
- **تأکید ضروری:** تولید موفق APK فقط صحت کامپایل و بسته‌بندی بومی (`aarch64`) را ثابت می‌کند و **جایگزین تست عملکرد واقعی SQLite روی گوشی یا امولاتور Android نیست.**

---

## ۱۱. ریسک‌های باقی‌مانده

1. **تست‌نشدن SQLite روی دستگاه/امولاتور واقعی Android:** تنها شکاف اجرایی باقی‌مانده است؛ پیش از اتصال فرم‌های عملیاتی به کاربر نهایی، نصب این APK روی یک گوشی Android و تست چرخه ساخت/بستن کامل اپ ضروری است.
2. **تراکنش‌های چندمرحله‌ای در `tauri-plugin-sql`:** چون `DbPool::Sqlite` در Rust از `Pool<Sqlite>` استفاده می‌کند، در فازهای آینده اگر نیاز به اجرای یک تراکنش اتمی شامل چند جدول (`SamplingEvent` + `Specimen` + `StrengthTestSession`) باشد، باید یک دستور SQL ترکیبی، یک `tauri::command` اختصاصی روی `DbInstances` در Rust، یا اجرای ایمن درون‌استخر طراحی شود.
3. **نبود ستون `conflict_payload_json` در جداول نسخه ۱:** برای فاز همگام‌سازی ORBIT لازم است در Migration نسخه ۲ به جداول SQLite اضافه شود.
4. **متدهای `listTruckDeliveriesByPour` در IndexedDB:** اکنون از `getAll()` و فیلتر حافظه استفاده می‌کنند؛ برای حجم داده‌های بزرگ میدانی در مرورگر، افزودن ایندکس IndexedDB (در ارتقای نسخه IndexedDB به `v2`) کارایی را بهتر خواهد کرد.

---

## ۱۲. پیشنهاد مرحله بعد

1. **Smoke Test روی گوشی یا امولاتور Android:** نصب `app-universal-release.apk`، بررسی ساخته شدن `sangshecan_qc.db`، ثبت یک `PourSession` + ۳ مراجعه یک پلاک + نمونه‌گیری روی مراجعه دوم، بستن کامل برنامه از Recent Apps و تأیید بازیابی مجدد روی دستگاه.
2. **ورود به فاز ۲ (اتصال تدریجی UI و پیاده‌سازی F02 تا F04):** اتصال گام‌به‌گام کنسول چک تراک و فرم نمونه‌گیری به `getQcRepository()` و افزودن موجودیت `Specimen` و لایه سه‌مرحله‌ای مقاومت (`StrengthTestSession`، `StrengthTestResult`، `StrengthTestSummary`) همراه با Migration نسخه ۲ در SQLite.
