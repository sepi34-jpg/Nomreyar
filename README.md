# نمره‌یار | سامانه مدیریت نمرات پایه هشتم

سامانه فارسی و راست‌چین مدیریت نمرات چهار کلاس پایه هشتم:
- خیام
- فردوسی
- حافظ
- مولانا

## فناوری
- رابط کاربری: HTML/CSS/JavaScript
- سرور و API: Node.js (فایل‌های `server.js` و `api.js`)
- میزبانی: Render
- پایگاه داده: Airtable
- مخزن: GitHub

## استقرار روی Render
1. در Render یک سرویس از نوع **Web Service** بسازید و مخزن `sepi34-jpg/Nomreyar` را متصل کنید.
2. شاخه موردنظر را انتخاب کنید.
3. محیط اجرا را روی **Node** قرار دهید.
4. Build Command را `npm install` و Start Command را `npm start` تنظیم کنید.
5. متغیرهای محیطی زیر را در بخش Environment اضافه کنید:
   - `AIRTABLE_TOKEN` (Secret): توکن Airtable با دسترسی لازم به Base.
   - `SESSION_SECRET` (Secret): یک مقدار تصادفی و طولانی برای امضای نشست‌ها.
   - `ADMIN_EMAIL`: ایمیل مدیر اولیه.
   - `ADMIN_PASSWORD` (Secret): رمز قوی مدیر.
      - `IRANROUTER_API_KEY` (Secret): کلید API ایران‌روتر.
   - `IRANROUTER_MODEL` (اختیاری): شناسه مدل؛ پیش‌فرض `openai/gpt-4o-mini` است.
     Base URL به‌صورت داخلی روی `https://iranrouter.net/api/v1` تنظیم شده است.
6. سرویس را Deploy کنید. Render مقدار `PORT` را در اختیار برنامه می‌گذارد و `server.js` از همان مقدار استفاده می‌کند.

## Airtable
Base ID: `app85fHkF9Jr8eXvF`

جدول‌های موردنیاز: `Classes`, `Students`, `Subjects`, `Grades`, `Exams`, `Teachers`, `Users`, `ActivityLogs`.

نام فیلدها باید مطابق ساختار Base باشد. در جدول Classes چهار رکورد فعال با نام‌های خیام، فردوسی، حافظ و مولانا و در جدول Subjects درس‌های مصوب مدرسه را وارد کنید. شاخه‌های علوم را جداگانه تعریف کنید. هیچ دانش‌آموز یا نمره فرضی ایجاد نکنید.

## اجرای محلی
Node.js نسخه 22 یا بالاتر نصب کنید، متغیرهای محیطی بالا را تنظیم کنید و سپس اجرا کنید:

```bash
npm install
npm start
```

## امنیت
توکن Airtable، کلید ایران‌روتر و رمزها را در فایل‌های مخزن قرار ندهید؛ فقط آن‌ها را در متغیرهای محیطی امن Render یا محیط محلی خود تنظیم کنید. از رمز نمونه یا قابل حدس استفاده نکنید.
