# راهنمای راه‌اندازی سرور رایگان هوش مصنوعی (Cloudflare Worker) برای ORBIT LAB

این راهنما تمام مراحل راه‌اندازی بک‌اند رایگان استخراج هوشمند برگه‌ها را به زبان ساده توضیح می‌دهد. تمام درخواست‌های تصویر از گوشی مستقیماً به این Worker می‌روند و کلیدهای API هرگز داخل اپلیکیشن اندروید قرار نمی‌گیرند.

---

## گام ۱: دریافت کلید رایگان Google AI Studio (اجباری)
1. وارد سایت **Google AI Studio** به آدرس `https://aistudio.google.com/apikey` شوید و با حساب گوگل وارد شوید.
2. روی **Create API Key** کلیک کنید و کلید ساخته‌شده را کپی و در جایی امن نگه دارید (این کلید در گام ۳ وارد می‌شود).

### (اختیاری) کلید پشتیبان رایگان OpenRouter
اگر سهمیه رایگان جمنای موقتاً پر شد، Worker به‌صورت خودکار سراغ مدل رایگان OpenRouter می‌رود:
1. وارد `https://openrouter.ai/keys` شوید و یک کلید رایگان بسازید.

> **نکته درباره نام مدل‌ها:** نام مدل‌های فعال در فایل `services/ocr-llm-worker/wrangler.toml` زیر بخش `[vars]` تنظیم شده‌اند (`GEMINI_PRIMARY_MODEL`، `GEMINI_FALLBACK_MODEL`، `OPENROUTER_FALLBACK_MODEL`). هر زمان مدل جدیدتری منتشر شد، بدون تغییر کد فقط نام مدل را در `wrangler.toml` عوض کنید و دوباره `npm run deploy` بزنید.

---

## گام ۲: ورود به Cloudflare و استقرار (Deploy)
ترمینال را داخل پوشهٔ زیر باز کنید:
```powershell
cd "services/ocr-llm-worker"
```

۱. نصب پکیج‌ها (اگر قبلاً نصب نشده):
```powershell
npm install
```

۲. ورود به حساب رایگان Cloudflare (صفحهٔ مرورگر باز می‌شود؛ روی Allow کلیک کنید):
```powershell
npx wrangler login
```

۳. ثبت امن کلید Google AI Studio در Cloudflare:
```powershell
npx wrangler secret put GEMINI_API_KEY
```
*(وقتی پرسید، کلید کپی‌شده از گام ۱ را Paste کنید و Enter بزنید.)*

۴. *(اختیاری)* ثبت کلید پشتیبان OpenRouter:
```powershell
npx wrangler secret put OPENROUTER_API_KEY
```

۵. استقرار نهایی روی اینترنت:
```powershell
npm run deploy
```
در خروجی این دستور، آدرس زندهٔ شما نمایش داده می‌شود؛ مثلاً:
`https://orbit-lab-ocr-worker.YOUR-SUBDOMAIN.workers.dev`

---

## گام ۳: تست سلامت سرور در مرورگر
آدرس زیر را در مرورگر باز کنید (به‌جای `<worker-url>` آدرس خروجی گام قبل را بگذارید):
```text
https://<worker-url>/api/v1/health
```
باید پاسخ JSON شبیه زیر ببینید:
```json
{
  "status": "ok",
  "configuredProviders": { "gemini": true, "openrouter": false },
  "models": {
    "geminiPrimary": "gemini-2.5-flash",
    "geminiFallback": "gemini-2.5-flash-lite",
    "openrouterFallback": "google/gemma-3-27b-it:free"
  },
  "supportedDocTypes": ["ORDER_MIX_DESIGN", "..."]
}
```

---

## گام ۴: اتصال اپلیکیشن ORBIT LAB به سرور واقعی
تا زمانی که آدرس سرور خالی باشد، برنامه روی حالت آزمایشی (**Mock**) کار می‌کند. برای فعال‌شدن استخراج واقعی روی عکس دوربین:
1. در نوار بالای برنامه (`AppShell`) روی آیکون **چرخ‌دنده (تنظیمات)** بزنید.
2. پنجرهٔ **«تنظیمات اتصال به سرور»** باز می‌شود.
3. در فیلد **«آدرس سرور مرکزی (API)»** آدرس Worker خود را وارد کنید (بدون `/api/v1` در انتها):
   ```text
   https://orbit-lab-ocr-worker.YOUR-SUBDOMAIN.workers.dev
   ```
4. روی **ذخیره** بزنید. از این لحظه اسکن هوشمند با دوربین واقعی به هوش مصنوعی متصل است.

---

## گام ۵: حفظ فایل‌های بومی اندروید در Git و ساخت APK
فایل‌های بومی اندروید (اسکنر ML Kit فاز ۵ و پل چاپ PDF) در پوشهٔ `src-tauri/gen/android/app/` قرار دارند و در `.gitignore` ریشهٔ پروژه برای ثبت در Git استثناگذاری شده‌اند.

برای ثبت تغییرات و گرفتن فایل نصبی APK اندروید از ریشهٔ پروژه اجرا کنید:
```powershell
git add .gitignore src-tauri/gen/android/app/build.gradle.kts src-tauri/gen/android/app/proguard-rules.pro src-tauri/gen/android/app/src/main/AndroidManifest.xml src-tauri/gen/android/app/src/main/java/
```

سپس بیلد APK برای گوشی (معماری `aarch64`):
```powershell
$env:NDK_HOME = "$env:LOCALAPPDATA\Android\Sdk\ndk\30.0.16248370"
npm run tauri -- android build --apk --target aarch64
```
