# راهنمای دیپلوی خودکار و دستی (AgriManage - agri.avinia.ir)

## اطلاعات سرور و مقصد
- **زیر‌دامنه:** `agri.avinia.ir` (با DocumentRoot اختصاصی مانند `/home/mjzgukzg/agri.avinia.ir` خارج از `public_html`)
- **مسیر ریپو و مقصد بیلد روی cPanel:** `/home/mjzgukzg/repositories/agrimanage`

---

## ۱. تنظیمات Setup Node.js App در cPanel (یک‌بار)
- **Node.js Version:** `22.x`
- **Application Mode:** `Production`
- **Application Root:** `repositories/agrimanage`
- **Application URL:** `agri.avinia.ir`
- **Application Startup File:** `dist/server.cjs`
- **Environment Variables:** `NODE_ENV=production` و `APP_URL=https://agri.avinia.ir` (به همراه متغیرهای PostgreSQL)

> **نکته مهم `.htaccess`:** روی پوشه `DocumentRoot` زیر‌دامنه (`agri.avinia.ir`) فایل `.htaccess` دستی قرار ندهید تا بلوک خودکار `CLOUDLINUX PASSENGER` که cPanel می‌سازد دست‌نخورده بماند و خطای `403` یا تداخل با سایت‌های دیگر رخ ندهد.

---

## ۲. دیپلوی خودکار با GitHub Actions (FTP)

با هر بار **Push** روی برنچ **`main`**، ورک‌فلو `.github/workflows/deploy.yml` به صورت خودکار اجرا می‌شود:
1. کد پروژه دریافت و با **Node.js 22** آماده می‌شود (`npm install --no-audit --no-fund`).
2. بیلد نهایی تولید می‌شود (`npm run build`).
3. محتویات `./dist/` از طریق FTP به مسیر **`/dist/`** (نسبت به ریشه اکانت FTP که روی `/home/mjzgukzg/repositories/agrimanage` تنظیم شده) آپلود می‌شود تا خروجی دقیقاً در **`/home/mjzgukzg/repositories/agrimanage/dist/`** قرار گیرد.

> **نکته اجرای سرور با خروجی `dist`:**
> بیلد سرور (`dist/server.cjs`) همه وابستگی‌های اجرایی بک‌اند (از جمله `bcryptjs`، `express`، `pg`، `mysql2`، `cors`، `dotenv` و `@supabase/supabase-js`) را داخل خود باندل می‌کند و فقط `vite` (مربوط به محیط توسعه) external مانده است.

### Secretهای لازم در GitHub
در مخزن GitHub به مسیر `Settings -> Secrets and variables -> Actions` بروید و این ۳ مورد را ثبت کنید:

| نام Secret | توضیح |
|---|---|
| `CPANEL_FTP_SERVER` | آدرس سرور FTP هاست (مثلاً `ftp.avinia.ir` یا IP سرور) |
| `CPANEL_FTP_USERNAME` | نام کاربری اکانت FTP متصل به مسیر `/home/mjzgukzg/repositories/agrimanage` |
| `CPANEL_FTP_PASSWORD` | رمز عبور اکانت FTP |

---

## ۳. دیپلوی دستی روی سرور
- **از طریق cPanel Git Version Control (`.cpanel.yml`):** دسترسی پوشه `dist` را اصلاح و `tmp/restart.txt` را لمس می‌کند.
- **از طریق ترمینال / SSH (`update.sh`):** بیلد داخل `/home/mjzgukzg/repositories/agrimanage` اجرا شده، دسترسی `755/644` روی `dist` اعمال می‌شود و `tmp/restart.txt` برای ری‌استارت Node/LiteSpeed ساخته می‌شود.
