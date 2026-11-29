# راهنمای دیپلوی خودکار و دستی (AgriManage - avinia.ir)

## اطلاعات سرور و مقصد
- **دامنه:** `avinia.ir`
- **مسیر ریپو و مقصد بیلد روی cPanel:** `/home/mjzgukzg/repositories/agrimanage`

---

## ۱. دیپلوی خودکار با GitHub Actions (FTP)

با هر بار **Push** روی برنچ **`main`**، ورک‌فلو `.github/workflows/deploy.yml` به صورت خودکار اجرا می‌شود:
1. کد پروژه دریافت و با **Node.js 22** آماده می‌شود (`npm install --no-audit --no-fund`).
2. بیلد نهایی تولید می‌شود (`npm run build`) و فایل `.htaccess` (در صورت وجود) داخل `dist` کپی می‌گردد.
3. محتویات `./dist/` از طریق FTP مستقیماً به مسیر **`/repositories/agrimanage/dist/`** روی سرور آپلود می‌شود.

> **⚠️ نکته مهم بعد از دیپلوی با FTP (جلوگیری از خطای `Cannot find module 'bcryptjs'` و پکیج‌های دیگر):**
> بیلد سرور (`dist/server.cjs`) با `esbuild --packages=external` ساخته می‌شود و از آن‌جایی که از طریق FTP فقط پوشه `dist` ارسال می‌شود و `node_modules` آپلود نمی‌شود، **بعد از دیپلوی روی سرور (یا هر زمان که `package.json` تغییر کرد) حتماً در مسیر `/home/mjzgukzg/repositories/agrimanage` دستور زیر را اجرا کنید** (یا از بخش **Setup Node.js App** در cPanel دکمه **Run NPM Install** را بزنید) و سپس سرویس را ری‌استارت کنید:
> ```bash
> cd /home/mjzgukzg/repositories/agrimanage
> npm install --omit=dev --no-audit --no-fund
> mkdir -p tmp && touch tmp/restart.txt
> ```
> همچنین مطمئن شوید فایل‌های `package.json` و `package-lock.json` به‌روز در همان مسیر `/home/mjzgukzg/repositories/agrimanage` قرار دارند.

### Secretهای لازم در GitHub
در مخزن GitHub به مسیر `Settings -> Secrets and variables -> Actions` بروید و این ۳ مورد را ثبت کنید:

| نام Secret | توضیح |
|---|---|
| `CPANEL_FTP_SERVER` | آدرس سرور FTP هاست (مثلاً `ftp.avinia.ir` یا IP سرور) |
| `CPANEL_FTP_USERNAME` | نام کاربری اکانت FTP متصل به ریشه اکانت سی‌پنل |
| `CPANEL_FTP_PASSWORD` | رمز عبور اکانت FTP |

---

## ۲. دیپلوی دستی روی سرور
- **از طریق cPanel Git Version Control (`.cpanel.yml`):** فایل‌های داخل `dist` در همین مسیر `/home/mjzgukzg/repositories/agrimanage` کپی/به‌روزرسانی شده و `tmp/restart.txt` ساخته می‌شود.
- **از طریق ترمینال / SSH (`update.sh`):** بیلد داخل `/home/mjzgukzg/repositories/agrimanage` اجرا شده، خروجی `dist` در همین پوشه به‌روز می‌ماند و در پایان `tmp/restart.txt` برای ری‌استارت Node/LiteSpeed ساخته می‌شود.
