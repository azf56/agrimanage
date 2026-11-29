#!/bin/bash
# ==============================================================================
# اسکریپت بروزرسانی و بیلد دستی سامانه پسته (AgriManage) روی سرور cPanel
# مسیر ریپو و مقصد نهایی خروجی: /home/mjzgukzg/repositories/agrimanage (دامنه avinia.ir)
# ==============================================================================
set -e

REPO_DIR="/home/mjzgukzg/repositories/agrimanage"
NVENV_ACTIVATE="/home/mjzgukzg/nodevenv/repositories/agrimanage/20/bin/activate"
NVENV_ACTIVATE_22="/home/mjzgukzg/nodevenv/repositories/agrimanage/22/bin/activate"

echo "--------------------------------------------------------"
echo "  شروع بروزرسانی و بیلد در مسیر: $REPO_DIR"
echo "--------------------------------------------------------"

# ۱. ورود به مسیر ریپو
if [ ! -d "$REPO_DIR" ]; then
  echo " [خطا] مسیر ریپو یافت نشد: $REPO_DIR"
  exit 1
fi
cd "$REPO_DIR"

# ۲. فعال‌سازی محیط Node.js در cPanel (در صورت وجود)
if [ -f "$NVENV_ACTIVATE_22" ]; then
  # shellcheck source=/dev/null
  source "$NVENV_ACTIVATE_22"
elif [ -f "$NVENV_ACTIVATE" ]; then
  # shellcheck source=/dev/null
  source "$NVENV_ACTIVATE"
fi

echo " -> مسیر جاری: $(pwd)"
echo " -> نسخه Node: $(node -v 2>/dev/null || echo 'پیش‌فرض سیستم')"

# ۳. دریافت آخرین تغییرات از گیت (در صورت وجود مخزن گیت)
if [ -d ".git" ]; then
  echo " [۱/۴] دریافت آخرین تغییرات از GitHub..."
  git fetch --all
  CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "main")
  git reset --hard "origin/$CURRENT_BRANCH" 2>/dev/null || git pull origin "$CURRENT_BRANCH"
fi

# ۴. نصب وابستگی‌ها و اجرای بیلد داخل همین مسیر (خروجی در dist باقی می‌ماند)
echo " [۲/۴] نصب وابستگی‌ها و اجرای بیلد (npm run build)..."
export NODE_ENV=development
export PATH="$(pwd)/node_modules/.bin:$PATH"

if [ -f "package-lock.json" ]; then
  npm ci --include=dev --no-audit --no-fund
else
  npm install --include=dev --no-audit --no-fund
fi

npm run build
export NODE_ENV=production

# ۵. کپی .htaccess در صورت وجود و تنظیم سطح دسترسی امن روی dist
echo " [۳/۴] به‌روزرسانی dist و تنظیم دسترسی‌ها..."
if [ -f ".htaccess" ]; then
  cp -f .htaccess dist/.htaccess
fi
chmod 755 . 2>/dev/null || true
chmod -R 755 dist 2>/dev/null || true
find dist -type f -exec chmod 644 {} + 2>/dev/null || true

# ۶. ساخت tmp/restart.txt جهت ری‌استارت Node / LiteSpeed
echo " [۴/۴] ری‌استارت سرویس Node.js / LiteSpeed..."
mkdir -p "$REPO_DIR/tmp"
touch "$REPO_DIR/tmp/restart.txt"

echo "--------------------------------------------------------"
echo "  ✓ بیلد با موفقیت در $REPO_DIR/dist انجام و سرویس ری‌استارت شد."
echo "  دامنه: https://avinia.ir"
echo "--------------------------------------------------------"
