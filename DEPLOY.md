# راهنمای دیپلوی خودکار و دستی (AgriManage - avinia.ir)

## اطلاعات سرور و مقصد
- **دامنه:** `avinia.ir`
- **مسیر ریپو و مقصد بیلد روی cPanel:** `/home/mjzgukzg/repositories/agrimanage`

---

## ۱. دیپلوی خودکار با GitHub Actions (FTP)

با هر بار **Push** روی برنچ **`main`**، ورک‌فلو `.github/workflows/deploy.yml` به صورت خودکار اجرا می‌شود:
1. کد پروژه دریافت و با **Node.js 22** آماده می‌شود (`npm install --no-audit --no-fund`).
2. بیلد نهایی تولید می‌شود (`npm run build`) و فایل `.htaccess` (در صورت وجود) داخل `dist` کپی می‌گردد.
3. محتویات `./dist/` از طریق FTP به مسیر **`/dist/`** (نسبت به ریشه اکانت FTP که روی `/home/mjzgukzg/repositories/agrimanage` تنظیم شده) آپلود می‌شود تا خروجی دقیقاً در **`/home/mjzgukzg/repositories/agrimanage/dist/`** قرار گیرد.

> **نکته اجرای سرور با خروجی `dist`:**
> بیلد سرور (`dist/server.cjs`) همه وابستگی‌های اجرایی بک‌اند (از جمله `bcryptjs`، `express`، `mysql2`، `cors`، `dotenv` و `@supabase/supabase-js`) را داخل خود باندل می‌کند و فقط `vite` (مربوط به محیط توسعه) external مانده است. بنابراین با آپلود پوشه `dist` از طریق FTP دیگر نیازی به اجرای دستی `npm install` روی سرور نیست و برای اعمال نسخه جدید کافی است در صورت نیاز سرویس Node.js را ری‌استارت کنید (`touch tmp/restart.txt`).

### Secretهای لازم در GitHub
در مخزن GitHub به مسیر `Settings -> Secrets and variables -> Actions` بروید و این ۳ مورد را ثبت کنید:

| نام Secret | توضیح |
|---|---|
| `CPANEL_FTP_SERVER` | آدرس سرور FTP هاست (مثلاً `ftp.avinia.ir` یا IP سرور) |
| `CPANEL_FTP_USERNAME` | نام کاربری اکانت FTP متصل به مسیر `/home/mjzgukzg/repositories/agrimanage` |
| `CPANEL_FTP_PASSWORD` | رمز عبور اکانت FTP |

---

## ۲. دیپلوی دستی روی سرور
- **از طریق cPanel Git Version Control (`.cpanel.yml`):** فایل‌های داخل `dist` در همین مسیر `/home/mjzgukzg/repositories/agrimanage` کپی/به‌روزرسانی شده و `tmp/restart.txt` ساخته می‌شود.
- **از طریق ترمینال / SSH (`update.sh`):** بیلد داخل `/home/mjzgukzg/repositories/agrimanage` اجرا شده، خروجی `dist` در همین پوشه به‌روز می‌ماند و در پایان `tmp/restart.txt` برای ری‌استارت Node/LiteSpeed ساخته می‌شود.
