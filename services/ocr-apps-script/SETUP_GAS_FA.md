# راهنمای راه‌اندازی بک‌اند رایگان استخراج هوشمند برگه (Google Apps Script)

با استفاده از **Google Apps Script (GAS)** می‌توانید بدون نیاز به خرید سرور، دامنه، یا تنظیمات Cloudflare Worker، بک‌اند استخراج هوشمند برگه‌های آزمایشگاه (**ORBIT LAB**) را فقط با یک حساب جیمیل رایگان راه‌اندازی کنید.

---

## پیش‌نیازها
1. یک **حساب جیمیل (Gmail)**
2. یک **کلید رایگان Gemini API** از سایت [Google AI Studio](https://aistudio.google.com/apikey) *(فقط برای ساخت کلید API از IP غیرایرانی استفاده کنید؛ پس از ذخیره کلید در Google Apps Script، گوشی کارشناس در کارخانه بدون نیاز به فیلترشکن کار می‌کند)*.
3. *(اختیاری — برای پشتیبان خودکار)* یک کلید رایگان از [OpenRouter](https://openrouter.ai/keys).

---

## مرحله ۱: تولید فایل `Code.gs`
اگر تغییری در اسکیماهای برنامه داده‌اید، در ریشه پروژه دستور زیر را اجرا کنید (فایل خروجی از قبل آماده شده است):
```bash
npm run build:gas
```
فایل آماده در مسیر زیر قرار دارد:
`services/ocr-apps-script/dist/Code.gs`

---

## مرحله ۲: ساخت پروژه در Google Apps Script
1. وارد سایت [script.google.com](https://script.google.com) شوید و روی **New project** کلیک کنید.
2. نام پروژه را مثلاً **ORBIT LAB OCR** بگذارید.
3. تمام کد پیش‌فرض داخل فایل `Code.gs` را پاک کنید، محتوای کامل فایل `services/ocr-apps-script/dist/Code.gs` را کپی و در آن Paste کنید و دکمه **Save (Ctrl+S)** را بزنید.

---

## مرحله ۳: ثبت کلید API در Script Properties
1. از منوی سمت چپ وارد **Project Settings** (آیکون چرخ‌دنده) شوید.
2. به پایین صفحه بخش **Script Properties** بروید و روی **Add script property** بزنید:
   - **Property:** `GEMINI_API_KEY` — **Value:** کلید Gemini API شما
   - *(اختیاری)* **Property:** `OPENROUTER_API_KEY` — **Value:** کلید OpenRouter (برای Fallback)
   - *(اختیاری)* **Property:** `OCR_SHARED_SECRET` — **Value:** یک رمز دلخواه (در صورت تنظیم، باید همین رمز را در بخش توکن تنظیمات اپ وارد کنید)
3. روی **Save script properties** کلیک کنید.

---

## مرحله ۴: تأیید تنظیمات و دادن مجوزها
1. به بخش **Editor** (آیکون `<>`) برگردید.
2. از نوار بالا، تابع **`verifyConfiguration`** را انتخاب کرده و روی **Run** کلیک کنید.
3. اگر پنجره **Authorization required** باز شد:
   - روی **Review permissions** بزنید، حساب جیمیل خود را انتخاب کنید.
   - اگر اخطار *Google hasn't verified this app* دیدید، روی **Advanced** و سپس **Go to ORBIT LAB OCR (unsafe)** بزنید و **Allow** را تأیید کنید.
4. در پایین صفحه (Execution Log) باید `ok: true` و `hasGeminiKey: true` را ببینید.

---

## مرحله ۵: انتشار به‌عنوان Web App و دریافت لینک `/exec`
1. از گوشه بالا سمت راست روی **Deploy** > **New deployment** کلیک کنید.
2. کنار *Select type* آیکون چرخ‌دنده را بزنید و **Web app** را انتخاب کنید.
3. تنظیمات را دقیقاً به شکل زیر بگذارید:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` *(بسیار مهم: در غیر این صورت اپ به صفحه لاگین گوگل هدایت می‌شود و خطای دسترسی می‌دهد)*
4. روی **Deploy** کلیک کنید و **Web app URL** را که به `/exec` ختم می‌شود کپی کنید:
   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

---

## مرحله ۶: اتصال در برنامه ORBIT LAB
1. برنامه **ORBIT LAB** را باز کنید و وارد **تنظیمات سرور** شوید.
2. آدرس کامل کپی‌شده (منتهی به `/exec`) را در فیلد **آدرس سرور** وارد و ذخیره کنید.
   - برنامه به‌صورت خودکار آدرس `script.google.com` / `/exec` را تشخیص داده و تصاویر برگه‌ها را بدون خطای CORS ارسال می‌کند.
3. برای تست سریع: لینک `/exec` را در مرورگر باز کنید؛ باید پیام JSON شامل `"ok": true` و لیست ۱۰ نوع برگه را ببینید.
