# سنگ‌شکن — اپلیکیشن موبایل کارشناس آزمایشگاه کارخانجات بتن آماده

اپلیکیشن موبایل اختصاصی **کارشناسان آزمایشگاه محل پروژه (کنترل کیفیت کارگاهی)** در کارخانجات بتن آماده، ساخته‌شده با **React 19 + TypeScript + Vite + MUI v7 (RTL)** بر بستر **Tauri v2**.

---

## امکانات فعلی
- **مدیریت مأموریت‌های بتن‌ریزی کارگاه:** مشاهده سفارش‌های تخصیص‌یافته، جزئیات رده بتن، اسلامپ هدف، آدرس، مسیریابی و تماس با کارفرما
- **چک‌لیست پیش از بتن‌ریزی:** ثبت و تأیید موارد آماده کارخانه و کارگاه
- **کنترل تراک‌میکسرها:** ثبت اسلامپ اولیه و نهایی، دمای بتن، افزودنی/آب افزوده‌شده، رد بتن و پیوست عکس با مهر زمان و مشخصات پروژه
- **نمونه‌گیری کارگاهی:** ثبت کد نمونه، تعداد قالب، دما/شرایط جوی و مستندسازی عینی
- **گزارش نهایی و کارتابل:** ثبت گزارش پایان بتن‌ریزی و مشاهده کارهای ارجاع‌شده
- **کارکرد آفلاین (Offline Outbox):** ذخیره گزارش‌ها و نمونه‌ها در حالت قطع اینترنت و همگام‌سازی خودکار پس از اتصال

---

## پیش‌نیازهای محیط توسعه و بیلد

| ابزار | حداقل نیاز / وضعیت |
|---|---|
| **Node.js & npm** | Node 20+ (تست‌شده با `v24.11.1`) |
| **Rust & Cargo** | Rust stable (تست‌شده با `1.99.1`) |
| **Android Studio / SDK** | تنظیم `ANDROID_HOME` و `JAVA_HOME` (JBR) |
| **Android NDK** | نصب از SDK Manager و تنظیم متغیر محیطی `NDK_HOME` |
| **تارگت‌های Rust اندروید** | `aarch64-linux-android`, `armv7-linux-androideabi`, `i686-linux-android`, `x86_64-linux-android` |

در صورت نبود تارگت‌های Rust اندروید:

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

---

## نصب و تنظیم اولیه

```powershell
# ۱. نصب وابستگی‌های فرانت‌اند
npm install

# ۲. (اختیاری) تنظیم آدرس بک‌اند در حالت توسعه
copy .env.example .env
```

> همچنین آدرس سرور مرکزی (`API`) از داخل صفحه ورود یا منوی تنظیمات بالای اپلیکیشن قابل تغییر و ذخیره است.

---

## دستورات کامل پروژه

### توسعه و بررسی کد
```powershell
# اجرای سرور توسعه وب (پورت 1420)
npm run dev

# تایپ‌چک TypeScript و بیلد تولید فرانت‌اند در پوشه dist/
npm run build

# پیش‌نمایش بیلد تولید وب
npm run preview

# بررسی کامپایل Rust / Tauri بدون ساخت خروجی نهایی
cargo check --manifest-path "src-tauri/Cargo.toml"
```

### اجرای Tauri (دسکتاپ و پیش‌نمایش موبایل)
```powershell
# اجرای اپلیکیشن در پنجره Tauri (ابعاد شبیه‌ساز موبایل 430x860)
npm run tauri:dev

# ساخت بیلد Release دسکتاپ (ویندوز)
npm run tauri:build
```

---

## ساخت بیلد Release اندروید با Tauri v2

### ۱. مقداردهی اولیه پروژه اندروید (فقط بار اول)
پس از اطمینان از تنظیم `ANDROID_HOME`، `JAVA_HOME` و `NDK_HOME`:

```powershell
npm run android:init
```
این دستور پوشه بومی اندروید را در مسیر زیر ایجاد می‌کند:
```text
src-tauri/gen/android/
```

### ۲. اجرای دیباگ روی گوشی یا شبیه‌ساز متصل (ADB)
```powershell
npm run android:dev
```

### ۳. ساخت بیلد Release اندروید (APK و AAB)
```powershell
# ساخت هم‌زمان APK و AAB در حالت Release برای تمام معماری‌ها
npm run android:build

# ساخت فقط APK در حالت Release
npm run tauri -- android build --apk

# ساخت فقط AAB (برای انتشار در مارکت‌ها)
npm run tauri -- android build --aab

# ساخت سریع‌تر فقط برای گوشی‌های ۶۴ بیتی (ARM64)
npm run tauri -- android build --apk --target aarch64

# ساخت APK جداگانه به ازای هر معماری (کاهش حجم فایل)
npm run tauri -- android build --apk --split-per-abi
```

### ۴. امضای دیجیتال بیلد Release اندروید (Signing)
فایل `APK` یا `AAB` تولیدشده در حالت Release برای نصب روی گوشی و انتشار نیازمند امضا (`keystore`) است:
1. ساخت فایل `keystore` (یک‌بار با `keytool`):
   ```powershell
   keytool -genkey -v -keystore release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias sangshecan
   ```
2. ایجاد فایل `src-tauri/gen/android/keystore.properties` (این فایل را در Git کامیت نکنید):
   ```properties
   password=YOUR_KEYSTORE_PASSWORD
   keyAlias=sangshecan
   storeFile=PATH_TO/release-key.jks
   ```
3. اجرای مجدد `npm run tauri -- android build --apk` تا خروجی امضاشده تولید شود.

---

## مسیر دقیق فایل‌های خروجی بیلد در پروژه

| نوع بیلد | مسیر دقیق خروجی |
|---|---|
| **فرانت‌اند وب (Vite)** | `dist/` |
| **پروژه تولیدشده اندروید** | `src-tauri/gen/android/` |
| **APK امضاشده / Release** | `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk` (یا در پوشه `arm64-v8a/release/` هنگام استفاده از `--split-per-abi`) |
| **APK دیباگ** | `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` |
| **AAB (Android App Bundle)** | `src-tauri/gen/android/app/build/outputs/bundle/universalRelease/app-universal-release.aab` |
| **نصب‌کننده دسکتاپ ویندوز** | `src-tauri/target/release/bundle/nsis/` و `src-tauri/target/release/bundle/msi/` |
