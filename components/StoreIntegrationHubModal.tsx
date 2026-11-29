import React, { useState } from 'react';
import { 
  X, Check, Copy, ExternalLink, ArrowRight, RefreshCw, Send, CheckCircle2, 
  AlertCircle, ShieldCheck, Database, ShoppingBag, Code, Terminal, Key, Globe, Lock
} from 'lucide-react';
import { toPersianNumbers } from '../jalaliDate';

interface StoreIntegrationHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshData?: () => void;
}

// تولید امضای HMAC-SHA256 با استفاده از Web Crypto API استاندارد مرورگر
async function computeBrowserHmac(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export const StoreIntegrationHubModal: React.FC<StoreIntegrationHubModalProps> = ({
  isOpen,
  onClose,
  onRefreshData
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'endpoints' | 'tester' | 'guide'>('tester');
  const [testMobile, setTestMobile] = useState('09131234567');
  const [testSharedSecret, setTestSharedSecret] = useState('');
  const [isLoadingTest, setIsLoadingTest] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [testError, setTestError] = useState<string | null>(null);

  // Webhook simulation state
  const [isSimulatingOrder, setIsSimulatingOrder] = useState(false);
  const [webhookResult, setWebhookResult] = useState<any>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // تست لایو اندپوینت نسخه‌ها با امضای امنیتی HMAC-SHA256
  const handleRunPrescriptionTest = async () => {
    try {
      setIsLoadingTest(true);
      setTestError(null);
      setTestResult(null);

      const secret = testSharedSecret.trim();
      if (!secret) {
        setTestError('لطفاً کلید رمز مشترک (STORE_SHARED_SECRET) را جهت تولید امضای HMAC وارد کنید.');
        setIsLoadingTest(false);
        return;
      }

      const timestamp = Date.now().toString();
      // For GET request, raw body is empty, signature is on timestamp
      const signature = await computeBrowserHmac(secret, timestamp);

      const url = `/api/v1/integration/prescriptions?mobile=${encodeURIComponent(testMobile)}`;
      const res = await fetch(url, {
        headers: {
          'X-Timestamp': timestamp,
          'X-Signature': signature
        }
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setTestError(data.error || `خطای HTTP ${res.status}`);
      } else {
        setTestResult(data);
      }
    } catch (err: any) {
      setTestError('عدم برقراری ارتباط با وب‌سرویس: ' + err.message);
    } finally {
      setIsLoadingTest(false);
    }
  };

  // تست وب‌هوک سفارش از فروشگاه با امضای HMAC روی بدنه
  const handleSimulateOrderWebhook = async () => {
    try {
      setIsSimulatingOrder(true);
      setWebhookResult(null);
      setTestError(null);

      const secret = testSharedSecret.trim();
      if (!secret) {
        setTestError('جهت ارسال وب‌هوک باید کلید رمز مشترک (STORE_SHARED_SECRET) وارد شود.');
        setIsSimulatingOrder(false);
        return;
      }

      const payload = {
        mobile: testMobile,
        orderId: 'STORE-ORD-' + Math.floor(1000 + Math.random() * 9000),
        storeInvoiceNumber: 'INV-' + Math.floor(100000 + Math.random() * 900000),
        totalAmount: 3300000,
        items: [
          { name: 'صابون محلول‌پاشی ارگانیک پالیگان (گالن ۲۰ لیتری)', quantity: 1, unit: 'گالن', price: 1850000 },
          { name: 'کلات کلسیم-بور مایع غلیظ (Cal-Bor)', quantity: 1, unit: 'بطری ۵ لیتری', price: 1450000 }
        ]
      };

      const rawBody = JSON.stringify(payload);
      const timestamp = Date.now().toString();
      const signature = await computeBrowserHmac(secret, timestamp + rawBody);

      const res = await fetch('/api/v1/integration/order-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Timestamp': timestamp,
          'X-Signature': signature
        },
        body: rawBody
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setTestError(data.error || `خطای وب‌هوک HTTP ${res.status}`);
      } else {
        setWebhookResult(data);
        if (onRefreshData) onRefreshData();
      }
    } catch (err: any) {
      setTestError('خطا در تست وب‌هوک: ' + err.message);
    } finally {
      setIsSimulatingOrder(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-hidden shadow-2xl border border-gray-100 flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 text-white p-5 rounded-t-3xl flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center backdrop-blur-md">
              <Globe className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-black">مرکز اتصال امن به سامانه فروش نهاده‌ها (Integration Hub)</h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                احراز هویت HMAC-SHA256 دوطرفه، کلیدهای محرمانه و وب‌سرویس‌های اختصاصی
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Subtabs */}
        <div className="flex border-b border-gray-200 bg-gray-50 px-5 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('tester')}
            className={`px-4 py-2 text-xs font-black rounded-t-xl transition flex items-center gap-1.5 ${
              activeTab === 'tester'
                ? 'bg-white text-emerald-800 border-t border-x border-gray-200 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Send className="w-3.5 h-3.5" /> تستر آنلاین و امن API
          </button>

          <button
            onClick={() => setActiveTab('endpoints')}
            className={`px-4 py-2 text-xs font-black rounded-t-xl transition flex items-center gap-1.5 ${
              activeTab === 'endpoints'
                ? 'bg-white text-emerald-800 border-t border-x border-gray-200 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Key className="w-3.5 h-3.5" /> آدرس‌ها و تنظیمات امنیتی
          </button>

          <button
            onClick={() => setActiveTab('guide')}
            className={`px-4 py-2 text-xs font-black rounded-t-xl transition flex items-center gap-1.5 ${
              activeTab === 'guide'
                ? 'bg-white text-emerald-800 border-t border-x border-gray-200 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Code className="w-3.5 h-3.5" /> راهنمای امضای HMAC و JWT
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* TAB 1: LIVE TESTER */}
          {activeTab === 'tester' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-xs space-y-2">
                <div className="flex items-center gap-2 font-black text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>تست اعتبارسنجی امضای HMAC-SHA256 و وب‌سرویس</span>
                </div>
                <p className="text-gray-600 leading-relaxed">
                  درخواست‌ها باید دارای هدرهای <code className="font-mono bg-white px-1 py-0.5 rounded border">X-Timestamp</code> و <code className="font-mono bg-white px-1 py-0.5 rounded border">X-Signature</code> باشند. در صورت عدم تطابق امضا یا سپری شدن بیش از ۵ دقیقه، درخواست رد می‌شود.
                </p>
              </div>

              {/* Input Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-2xl border border-gray-200">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">شماره موبایل باغدار:</label>
                  <input
                    type="text"
                    value={testMobile}
                    onChange={e => setTestMobile(e.target.value)}
                    placeholder="مثال: 09131234567"
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <div className="flex gap-2 mt-1.5 text-[11px] text-gray-400">
                    <span>شماره‌های تستی:</span>
                    <button
                      type="button"
                      onClick={() => setTestMobile('09131234567')}
                      className="text-emerald-700 hover:underline font-mono"
                    >
                      09131234567 (حاج علی)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">کلید رمز مشترک (STORE_SHARED_SECRET):</label>
                  <input
                    type="password"
                    value={testSharedSecret}
                    onChange={e => setTestSharedSecret(e.target.value)}
                    placeholder="کلید تعریف‌شده در فایل .env هاست"
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-gray-400 mt-1 block">کلید محرمانه هرگز در کد ذخیره نمی‌شود.</span>
                </div>

                <div className="sm:col-span-2 pt-2 flex flex-wrap gap-2">
                  <button
                    onClick={handleRunPrescriptionTest}
                    disabled={isLoadingTest}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 rounded-xl font-black text-xs shadow-sm flex items-center gap-2 transition disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isLoadingTest ? 'در حال ارسال درخواست...' : 'تست فراخوانی نسخه‌های تاییدشده (GET با HMAC)'}</span>
                  </button>

                  <button
                    onClick={handleSimulateOrderWebhook}
                    disabled={isSimulatingOrder}
                    className="bg-gray-800 hover:bg-gray-900 text-white px-5 py-2.5 rounded-xl font-black text-xs shadow-sm flex items-center gap-2 transition disabled:opacity-50"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{isSimulatingOrder ? 'در حال ارسال...' : 'تست وب‌هوک ثبت سفارش تسویه شده (POST)'}</span>
                  </button>
                </div>
              </div>

              {/* Error Output */}
              {testError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{testError}</span>
                </div>
              )}

              {/* Webhook Result Alert */}
              {webhookResult && (
                <div className="bg-emerald-100 border border-emerald-300 text-emerald-900 p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div>
                      <span>{webhookResult.message}</span>
                      <span className="block text-[11px] font-mono text-emerald-800 mt-0.5">
                        شناسه سفارش: {webhookResult.storeOrderId} | عملیات مالی: {webhookResult.operationId}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-200/80 px-2 py-0.5 rounded-md font-mono">200 OK</span>
                </div>
              )}

              {/* JSON Live Response */}
              {testResult && (
                <div className="bg-gray-900 text-emerald-400 p-4 rounded-2xl text-xs font-mono overflow-x-auto space-y-2 border border-gray-800 shadow-inner">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-800 text-gray-400 text-[11px]">
                    <span>پاسخ دریافتی زنده از API (HTTP 200 OK):</span>
                    <span>{testResult.activePrescriptionsCount} نسخه تایید شده یافت شد</span>
                  </div>
                  <pre className="text-[11px] leading-relaxed">
                    {JSON.stringify(testResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ENDPOINTS INFO */}
          {activeTab === 'endpoints' && (
            <div className="space-y-4">
              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-gray-800">۱. وب‌سرویس دریافت نسخه‌های فعال باغدار:</span>
                  <span className="text-[10px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md font-bold">GET</span>
                </div>
                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 flex items-center justify-between font-mono text-xs text-gray-800">
                  <span className="truncate">/api/v1/integration/prescriptions?mobile=09131234567</span>
                  <button
                    onClick={() => copyToClipboard('/api/v1/integration/prescriptions?mobile=09131234567', 'ep1')}
                    className="p-1 text-gray-500 hover:text-emerald-700 transition"
                  >
                    {copiedKey === 'ep1' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="text-[11px] text-gray-600 space-y-1">
                  <p>• هدرهای امنیتی الزامی: <code className="font-mono bg-gray-100 px-1 py-0.5 rounded">X-Timestamp</code> و <code className="font-mono bg-gray-100 px-1 py-0.5 rounded">X-Signature</code></p>
                  <p>• خروجی شامل وظایف تأییدشده (<code className="font-mono">isConfirmed=true</code>) و پایش‌های مصوب (<code className="font-mono">isApproved=true</code>) با موبایل ماسک‌شده است.</p>
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-gray-800">۲. وب‌هوک اعلام خرید فاکتور (Order Sync Webhook):</span>
                  <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-bold">POST</span>
                </div>
                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 flex items-center justify-between font-mono text-xs text-gray-800">
                  <span className="truncate">/api/v1/integration/order-sync</span>
                  <button
                    onClick={() => copyToClipboard('/api/v1/integration/order-sync', 'ep2')}
                    className="p-1 text-gray-500 hover:text-emerald-700 transition"
                  >
                    {copiedKey === 'ep2' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-gray-500">
                  فروشگاه پس از پرداخت مشتری، فاکتور را ارسال کرده و سامانه به صورت Idempotent آن را در جدول <code className="font-mono">store_orders</code> و هزینه‌های قطعه باغ ثبت می‌کند.
                </p>
              </div>

              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-gray-800">۳. کلید رمزنگاری مشترک (STORE_SHARED_SECRET):</span>
                  <span className="text-[10px] font-mono bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md font-bold">ENV ONLY</span>
                </div>
                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 flex items-center justify-between font-mono text-xs text-gray-600">
                  <span>••••••••••••••••••••••••••••••••</span>
                  <span className="text-[11px] text-emerald-700 font-sans font-bold flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> تعریف‌شده در فایل .env
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">
                  به جهت رعایت الزامات امنیتی، کلید محرمانه در فرانت‌اند نگهداری نمی‌شود و تنها در متغیر محیطی <code className="font-mono">STORE_SHARED_SECRET</code> سرور ذخیره می‌گردد.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: DEVELOPER CODE SAMPLES */}
          {activeTab === 'guide' && (
            <div className="space-y-4">
              <div className="bg-gray-900 text-gray-100 p-4 rounded-2xl text-xs font-mono space-y-2 border border-gray-800">
                <div className="flex items-center justify-between text-gray-400 pb-2 border-b border-gray-800">
                  <span>تولید هدرهای HMAC در سمت فروشگاه (Node.js):</span>
                  <button
                    onClick={() => copyToClipboard(`const crypto = require('crypto');

function createAuthHeaders(secret, rawBody = '') {
  const timestamp = Date.now().toString();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(timestamp + rawBody)
    .digest('hex');

  return {
    'X-Timestamp': timestamp,
    'X-Signature': signature
  };
}`, 'code_node')}
                    className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-sans"
                  >
                    <Copy className="w-3.5 h-3.5" /> کپی کد
                  </button>
                </div>
                <pre className="text-[11px] text-emerald-300 leading-relaxed overflow-x-auto">
{`const crypto = require('crypto');

function createAuthHeaders(secret, rawBody = '') {
  const timestamp = Date.now().toString();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(timestamp + rawBody)
    .digest('hex');

  return {
    'X-Timestamp': timestamp,
    'X-Signature': signature
  };
}`}
                </pre>
              </div>

              <div className="bg-gray-900 text-gray-100 p-4 rounded-2xl text-xs font-mono space-y-2 border border-gray-800">
                <div className="flex items-center justify-between text-gray-400 pb-2 border-b border-gray-800">
                  <span>تولید هدرهای HMAC در سمت فروشگاه (PHP / Laravel):</span>
                </div>
                <pre className="text-[11px] text-cyan-300 leading-relaxed overflow-x-auto">
{`$timestamp = (string) round(microtime(true) * 1000);
$signature = hash_hmac('sha256', $timestamp . $rawBody, env('STORE_SHARED_SECRET'));

$response = Http::withHeaders([
    'X-Timestamp' => $timestamp,
    'X-Signature' => $signature,
    'Content-Type' => 'application/json'
])->post($agriUrl . '/api/v1/integration/order-sync', $payload);`}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="bg-gray-800 hover:bg-gray-900 text-white px-5 py-2 rounded-xl text-xs font-black transition"
          >
            بستن پنجره
          </button>
        </div>
      </div>
    </div>
  );
};
