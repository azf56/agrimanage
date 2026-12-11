import React, { useState, useEffect } from 'react';
import { 
  X, 
  Database, 
  Smartphone, 
  Server, 
  Copy, 
  Check, 
  Download, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Wifi, 
  WifiOff,
  Code,
  HardDrive,
  Globe,
  GitBranch,
  Terminal,
  ExternalLink,
  ShieldCheck,
  FileCode
} from 'lucide-react';
import { getOfflineQueue, clearOfflineQueue, getDeviceId, getLastSyncTimeFormatted } from '../offlineSync';

interface CpanelDbModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  onTriggerSync: () => void;
  isSyncing: boolean;
}

export const CpanelDbModal: React.FC<CpanelDbModalProps> = ({
  isOpen,
  onClose,
  isOnline,
  onTriggerSync,
  isSyncing
}) => {
  const [activeTab, setActiveTab] = useState<'sql' | 'mysql_test' | 'mobile_api' | 'offline_engine' | 'github_deploy'>('github_deploy');
  const [sqlSchema, setSqlSchema] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [copiedCpanelYml, setCopiedCpanelYml] = useState(false);
  const [copiedActionYml, setCopiedActionYml] = useState(false);
  const [copiedHtaccess, setCopiedHtaccess] = useState(false);
  const [copiedNodeConfig, setCopiedNodeConfig] = useState(false);
  const [copiedCloneFixCmd, setCopiedCloneFixCmd] = useState(false);
  const [copiedUpdateCmd, setCopiedUpdateCmd] = useState(false);
  const [loadingSql, setLoadingSql] = useState(false);

  // Database Engine & Connection Test State (PostgreSQL default)
  const [dbType, setDbType] = useState<'postgres' | 'mysql'>('postgres');
  const [dbHost, setDbHost] = useState('localhost');
  const [dbPort, setDbPort] = useState('5432');
  const [dbName, setDbName] = useState('mjzgukzg_agrimanage');
  const [dbUser, setDbUser] = useState('');
  const [dbPass, setDbPass] = useState('');
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Offline Queue State
  const [queueCount, setQueueCount] = useState(0);
  const [deviceId, setDeviceId] = useState('');

  useEffect(() => {
    if (isOpen) {
      setQueueCount(getOfflineQueue().length);
      setDeviceId(getDeviceId());
      fetchSqlSchema(dbType);
    }
  }, [isOpen, dbType]);

  const fetchSqlSchema = async (dialect: 'postgres' | 'mysql' = dbType) => {
    setLoadingSql(true);
    try {
      const res = await fetch(`/api/database/sql-schema?dialect=${dialect}`);
      if (res.ok) {
        const text = await res.text();
        setSqlSchema(text);
      }
    } catch (e) {
      console.error('Error fetching sql schema:', e);
    } finally {
      setLoadingSql(false);
    }
  };

  const handleDbTypeChange = (nextType: 'postgres' | 'mysql') => {
    setDbType(nextType);
    setDbPort(nextType === 'postgres' ? '5432' : '3306');
    setTestResult(null);
  };

  const handleCopySql = () => {
    if (!sqlSchema) return;
    navigator.clipboard.writeText(sqlSchema);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadSql = () => {
    const element = document.createElement('a');
    const file = new Blob([sqlSchema], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = dbType === 'postgres' ? 'cpanel_postgres_schema.sql' : 'cpanel_schema.sql';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleTestDbConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingConnection(true);
    setTestResult(null);

    const endpoint = dbType === 'postgres' ? '/api/database/test-postgres' : '/api/database/test-mysql';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: dbHost,
          port: dbPort,
          database: dbName,
          user: dbUser,
          password: dbPass
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({ success: true, message: data.message });
      } else {
        setTestResult({
          success: false,
          message: data.error || `خطا در برقراری اتصال با سرور ${dbType === 'postgres' ? 'PostgreSQL' : 'MySQL'}`
        });
      }
    } catch (err: any) {
      setTestResult({ success: false, message: err.message || 'عدم دسترسی به سرور API' });
    } finally {
      setTestingConnection(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-gray-100 flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <Database className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-black">پایگاه داده cPanel، سینک آفلاین و وب‌سرویس موبایل</h2>
              <p className="text-xs text-emerald-200 font-medium">پشتیبانی یکپارچه از هاست اشتراکی cPanel، اپلیکیشن Native و پنل تحت وب</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/15 rounded-xl transition text-white/80 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-200 bg-gray-50/70 px-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('sql')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap ${
              activeTab === 'sql'
                ? 'border-emerald-600 text-emerald-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Server className="w-4 h-4" />
            اسکریپت پایگاه داده (PostgreSQL / MySQL)
          </button>

          <button
            onClick={() => setActiveTab('mysql_test')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap ${
              activeTab === 'mysql_test'
                ? 'border-emerald-600 text-emerald-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Database className="w-4 h-4" />
            تست اتصال دیتابیس
          </button>

          <button
            onClick={() => setActiveTab('offline_engine')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap ${
              activeTab === 'offline_engine'
                ? 'border-emerald-600 text-emerald-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            موتور آفلاین گوشی و صف سینک
            {queueCount > 0 && (
              <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
                {queueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('mobile_api')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap ${
              activeTab === 'mobile_api'
                ? 'border-emerald-600 text-emerald-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            مستندات REST API اپ موبایل
          </button>

          <button
            onClick={() => setActiveTab('github_deploy')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap ${
              activeTab === 'github_deploy'
                ? 'border-emerald-600 text-emerald-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            اتصال به گیت‌هاب و استقرار (Git & Deploy)
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          
          {/* TAB 1: SQL Schema for cPanel */}
          {activeTab === 'sql' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDbTypeChange('postgres')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                    dbType === 'postgres'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  PostgreSQL (پورت ۵۴۳۲ - پیش‌فرض)
                </button>
                <button
                  type="button"
                  onClick={() => handleDbTypeChange('mysql')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                    dbType === 'mysql'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  MySQL (پورت ۳۳۰۶)
                </button>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-2">
                <div className="flex items-center gap-2 font-black text-sm text-emerald-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  {dbType === 'postgres'
                    ? 'دستورالعمل اتصال به PostgreSQL در cPanel (ساخت خودکار جداول):'
                    : 'دستورالعمل استقرار MySQL در هاست اشتراکی cPanel:'}
                </div>
                {dbType === 'postgres' ? (
                  <ol className="list-decimal list-inside space-y-1.5 pr-2 text-gray-700 leading-relaxed font-medium">
                    <li>در cPanel به بخش <strong>PostgreSQL Databases</strong> بروید و مطمئن شوید کاربر دیتابیس به پایگاه‌داده <code className="bg-white px-1.5 py-0.5 rounded border">mjzgukzg_agrimanage</code> متصل است.</li>
                    <li>در بخش <strong>Setup Node.js App</strong> متغیرهای <code className="bg-white px-1.5 py-0.5 rounded border">PGHOST=localhost</code>، <code className="bg-white px-1.5 py-0.5 rounded border">PGPORT=5432</code>، <code className="bg-white px-1.5 py-0.5 rounded border">PGDATABASE=mjzgukzg_agrimanage</code>، <code className="bg-white px-1.5 py-0.5 rounded border">PGUSER</code> و <code className="bg-white px-1.5 py-0.5 rounded border">PGPASSWORD</code> را ثبت و برنامه را <strong>Restart</strong> کنید.</li>
                    <li>جداول به صورت خودکار در اولین اتصال ساخته می‌شوند (در صورت تمایل می‌توانید اسکریپت زیر را در <strong>phpPgAdmin</strong> نیز اجرا کنید).</li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1.5 pr-2 text-gray-700 leading-relaxed font-medium">
                    <li>وارد کنترل‌پنل <strong>cPanel</strong> هاست خود شوید و به بخش <strong>MySQL Databases</strong> بروید.</li>
                    <li>یک پایگاه‌داده و کاربر بسازید و دسترسی کامل (ALL PRIVILEGES) را بدهید.</li>
                    <li>وارد بخش <strong>phpMyAdmin</strong> شده و اسکریپت SQL زیر را اجرا کنید.</li>
                  </ol>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                  <Code className="w-4 h-4 text-gray-500" />
                  محتوای فایل <code className="bg-gray-100 px-2 py-0.5 rounded text-gray-800">{dbType === 'postgres' ? 'cpanel_postgres_schema.sql' : 'cpanel_schema.sql'}</code>:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopySql}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 transition"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'کپی شد!' : 'کپی اسکریپت SQL'}
                  </button>
                  <button
                    onClick={handleDownloadSql}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    دانلود فایل .sql
                  </button>
                </div>
              </div>

              <div className="relative border border-gray-200 rounded-xl overflow-hidden bg-gray-900">
                <pre className="p-4 text-[11px] font-mono text-emerald-400 overflow-x-auto max-h-72 leading-relaxed dir-ltr text-left">
                  {loadingSql ? 'در حال بارگذاری فایل SQL...' : (sqlSchema || '-- SQL Schema is ready for export --')}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: PostgreSQL / MySQL Connection Tester */}
          {activeTab === 'mysql_test' && (
            <div className="space-y-6 max-w-xl mx-auto">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDbTypeChange('postgres')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    dbType === 'postgres'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  PostgreSQL (پورت ۵۴۳۲)
                </button>
                <button
                  type="button"
                  onClick={() => handleDbTypeChange('mysql')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    dbType === 'mysql'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  MySQL (پورت ۳۳۰۶)
                </button>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 space-y-1">
                <p className="font-bold flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-600" />
                  آزمایش ارتباط زنده با سرور دیتابیس {dbType === 'postgres' ? 'PostgreSQL' : 'MySQL'} cPanel
                </p>
                <p className="text-gray-600">
                  اطلاعات پایگاه داده را وارد کنید و دکمه تست اتصال را بزنید. برای اتصال دائمی، همین مقادیر را در متغیرهای محیطی Setup Node.js App ثبت نمایید.
                </p>
              </div>

              <form onSubmit={handleTestDbConnection} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">آدرس سرور (Host)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={dbHost}
                      onChange={e => setDbHost(e.target.value)}
                      placeholder="localhost"
                      className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">پورت (Port)</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={dbPort}
                      onChange={e => setDbPort(e.target.value)}
                      placeholder={dbType === 'postgres' ? '5432' : '3306'}
                      className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">نام پایگاه داده (Database Name)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={dbName}
                    onChange={e => setDbName(e.target.value)}
                    placeholder="mjzgukzg_agrimanage"
                    className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">نام کاربری دیتابیس (DB User)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={dbUser}
                      onChange={e => setDbUser(e.target.value)}
                      placeholder="mjzgukzg_dbuser"
                      className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">کلمه عبور (DB Password)</label>
                    <input
                      type="password"
                      dir="ltr"
                      value={dbPass}
                      onChange={e => setDbPass(e.target.value)}
                      placeholder="••••••••"
                      className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={testingConnection}
                  className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${testingConnection ? 'animate-spin' : ''}`} />
                  {testingConnection
                    ? `در حال برقراری اتصال با ${dbType === 'postgres' ? 'PostgreSQL' : 'MySQL'}...`
                    : `تست زنده اتصال به ${dbType === 'postgres' ? 'PostgreSQL' : 'MySQL'}`}
                </button>
              </form>

              {testResult && (
                <div className={`p-4 rounded-xl border text-xs flex items-start gap-2.5 ${
                  testResult.success 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}>
                  {testResult.success ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="font-bold">{testResult.success ? 'اتصال موفقیت‌آمیز' : 'خطا در اتصال'}</p>
                    <p className="leading-relaxed">{testResult.message}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Offline Engine & Sync Queue */}
          {activeTab === 'offline_engine' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                  <span className="text-xs text-gray-500 font-bold block">وضعیت شبکه دستگاه</span>
                  <div className="flex items-center gap-2 text-sm font-black">
                    {isOnline ? (
                      <>
                        <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping" />
                        <span className="text-emerald-700">آنلاین و متصل به سرور</span>
                      </>
                    ) : (
                      <>
                        <span className="w-2.5 h-2.5 bg-amber-500 rounded-full" />
                        <span className="text-amber-700">آفلاین (ذخیره روی گوشی)</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                  <span className="text-xs text-gray-500 font-bold block">صف انتظار ارسال (Outbox)</span>
                  <span className="text-lg font-black text-gray-800">
                    {queueCount} رکورد جدید
                  </span>
                </div>

                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                  <span className="text-xs text-gray-500 font-bold block">آخرین همگام‌سازی موفق</span>
                  <span className="text-xs font-bold text-gray-700">
                    {getLastSyncTimeFormatted()}
                  </span>
                </div>
              </div>

              <div className="p-4 border border-emerald-200 bg-emerald-50/50 rounded-xl space-y-3">
                <h4 className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-emerald-700" />
                  سازوکار کارکرد آفلاین در باغات پسته (Offline-First Architecture)
                </h4>
                <p className="text-xs text-gray-700 leading-relaxed font-medium">
                  تمامی اطلاعات اراضی، پایش‌ها و دستورالعمل‌ها به صورت اتوماتیک در پایگاه‌داده محلی مرورگر و گوشی کارشناس (IndexedDB / LocalStorage) ذخیره می‌شوند. کارشناس در وسط باغ بدون اینترنت می‌تواند بازدیدها را ثبت کند. به محض اتصال مجدد به اینترنت، موتور سینک داده‌ها را به سرور cPanel منتقل می‌کند.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    onClick={() => {
                      onTriggerSync();
                      setQueueCount(getOfflineQueue().length);
                    }}
                    disabled={isSyncing || !isOnline}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'در حال همگام‌سازی...' : 'همگام‌سازی فوری با سرور مرکزی'}
                  </button>

                  <button
                    onClick={() => {
                      clearOfflineQueue();
                      setQueueCount(0);
                    }}
                    className="px-3 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl font-bold text-xs transition"
                  >
                    تخلیه دستی صف ارسال
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-gray-500 font-mono flex items-center justify-between border-t pt-3">
                <span>شناسه یکتای دستگاه (Device UUID):</span>
                <span className="font-bold text-gray-700 dir-ltr">{deviceId}</span>
              </div>
            </div>
          )}

          {/* TAB 4: Mobile App REST API Specification */}
          {activeTab === 'mobile_api' && (
            <div className="space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs space-y-2">
                <h4 className="font-black text-gray-900 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-emerald-700" />
                  اندپوینت‌های آماده جهت استفاده در اپلیکیشن Native (React Native / Flutter / Kotlin / Swift)
                </h4>
                <p className="text-gray-600 leading-relaxed font-medium">
                  اپلیکیشن موبایل از طریق این وب‌سرویس‌ها با سرور و دیتابیس MySQL هاست cPanel تبادل اطلاعات می‌نماید:
                </p>
              </div>

              <div className="space-y-3 font-mono text-xs">
                
                {/* Auth */}
                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="bg-blue-600 text-white px-2 py-0.5 rounded text-[10px] font-bold">POST</span>
                      <span className="font-bold text-gray-800">/api/auth/login</span>
                    </div>
                    <span className="text-[10px] font-sans text-gray-500">احراز هویت باغدار یا کارشناس</span>
                  </div>
                  <pre className="text-[11px] text-gray-600 bg-gray-50 p-2 rounded dir-ltr text-left">
{`{
  "username": "09131234567",
  "password": "123"
}`}
                  </pre>
                </div>

                {/* Push Sync */}
                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[10px] font-bold">POST</span>
                      <span className="font-bold text-gray-800">/api/sync/push</span>
                    </div>
                    <span className="text-[10px] font-sans text-emerald-700 font-bold">ارسال بسته‌ای رکوردهای ثبت‌شده در حالت آفلاین</span>
                  </div>
                  <pre className="text-[11px] text-gray-600 bg-gray-50 p-2 rounded dir-ltr text-left">
{`{
  "deviceId": "dev_phone_uuid",
  "queue": [
    { "table": "visits", "action": "insert", "recordId": "v_101", "data": { ... } },
    { "table": "tasks", "action": "update", "recordId": "t_2", "data": { "farmerDone": true } }
  ]
}`}
                  </pre>
                </div>

                {/* Pull Sync */}
                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="bg-purple-600 text-white px-2 py-0.5 rounded text-[10px] font-bold">GET</span>
                      <span className="font-bold text-gray-800">/api/sync/pull?since=2026-08-01</span>
                    </div>
                    <span className="text-[10px] font-sans text-gray-500">دریافت آخرین تغییرات و دستورالعمل‌ها</span>
                  </div>
                </div>

                {/* Direct REST CRUD */}
                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="bg-teal-600 text-white px-2 py-0.5 rounded text-[10px] font-bold">REST</span>
                      <span className="font-bold text-gray-800">/api/lands | /api/visits | /api/tasks | /api/lookups</span>
                    </div>
                    <span className="text-[10px] font-sans text-gray-500">سرویس‌های CRUD استاندارد</span>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 5: GitHub & cPanel Deployment Guide */}
          {activeTab === 'github_deploy' && (
            <div className="space-y-6">
              
              {/* Introduction Banner & Multi-site Notice */}
              <div className="bg-gradient-to-l from-slate-900 to-indigo-950 text-white p-5 rounded-2xl shadow-sm border border-slate-700/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
                      <GitBranch className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-black text-white">تنظیمات اختصاصی دامنه avinia.ir در هاست چندسایتی cPanel</h3>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                    با توجه به میزبانی سایر وب‌سایت‌ها روی این هاست (مانند سایت اصلی روی <code className="text-emerald-300 font-mono">public_html</code>)، تمام تنظیمات به صورت کاملاً تفکیک‌شده و ایزوله برای دامنه <strong className="text-white">avinia.ir</strong> و پوشه مخزن <strong className="text-emerald-300 font-mono">repositories/agrimanage</strong> آماده شده است تا کمترین تداخلی با سایر سایت‌های هاست شما به وجود نیاید.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 text-xs bg-slate-800/90 px-3.5 py-2.5 rounded-xl border border-slate-700 font-mono text-emerald-300 shrink-0">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span>avinia.ir</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-300">
                    <HardDrive className="w-3.5 h-3.5 text-indigo-400" />
                    <span>repositories/agrimanage</span>
                  </div>
                </div>
              </div>

              {/* QUICK UPDATE BANNER (Latest Changes from GitHub) */}
              <div className="border-2 border-emerald-500 bg-emerald-950 text-white rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 bg-emerald-500 text-gray-950 rounded-xl font-black">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    </span>
                    <div>
                      <h4 className="text-sm font-black text-emerald-300">
                        بروزرسانی مستقیم پروژه از گیت‌هاب به آخرین نسخه
                      </h4>
                      <p className="text-xs text-emerald-100">
                        اگر پروژه قبلاً در <code className="text-emerald-300 font-mono">repositories/agrimanage</code> ذخیره شده و می‌خواهید آخرین تغییرات را اعمال کنید:
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const updateCmd = `source /home/mjzgukzg/nodevenv/repositories/agrimanage/22/bin/activate && cd /home/mjzgukzg/repositories/agrimanage && bash update.sh\n`;
                      navigator.clipboard.writeText(updateCmd);
                      setCopiedUpdateCmd(true);
                      setTimeout(() => setCopiedUpdateCmd(false), 2500);
                    }}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-gray-950 rounded-xl font-black text-xs flex items-center gap-1.5 transition shadow-sm shrink-0"
                  >
                    {copiedUpdateCmd ? <Check className="w-4 h-4 text-emerald-950" /> : <Copy className="w-4 h-4" />}
                    {copiedUpdateCmd ? 'دستور کپی شد!' : 'کپی دستور بروزرسانی خودکار با Node 22'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Option A: Terminal */}
                  <div className="bg-slate-900/90 border border-emerald-800/80 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold">
                      <Terminal className="w-4 h-4" />
                      <span>روش ۱ (پیشنهادی و تضمینی): اجرای اسکریپت خودکار در ترمینال</span>
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed">
                      در cPanel به منوی <strong>Terminal</strong> بروید و این دستور را پیست کرده و اینتر بزنید. اسکریپت در محیط اختصاصی <code className="text-emerald-300 font-mono">Node.js 22</code> فعال شده و تمام مراحل پول گیت، بیلد فرانت‌اند/بک‌اند، اصلاح دسترسی‌ها (755/644) و ری‌استارت را اتوماتیک انجام می‌دهد:
                    </p>
                    <pre className="p-2.5 bg-black/60 text-emerald-300 rounded-lg font-mono text-[11px] dir-ltr text-left overflow-x-auto border border-emerald-900">
{`source /home/mjzgukzg/nodevenv/repositories/agrimanage/22/bin/activate && cd /home/mjzgukzg/repositories/agrimanage && bash update.sh`}
                    </pre>
                  </div>

                  {/* Option B: cPanel GUI */}
                  <div className="bg-slate-900/90 border border-emerald-800/80 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-indigo-400 font-bold">
                      <GitBranch className="w-4 h-4" />
                      <span>روش ۲: از طریق محیط گرافیکی Git Version Control</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-slate-300 text-[11px] pr-1 leading-relaxed">
                      <li>در cPanel به <strong>Git™ Version Control</strong> بروید.</li>
                      <li>در ردیف <code className="text-emerald-300 font-mono">agrimanage</code> دکمه <strong>Manage</strong> را بزنید.</li>
                      <li>به تب <strong>Pull or Deploy</strong> بروید و روی <strong>Update from Remote</strong> کلیک کنید.</li>
                      <li>سپس دکمه <strong>Deploy HEAD Commit</strong> را بزنید.</li>
                      <li>به منوی <strong>Setup Node.js App</strong> رفته و روی <strong>Restart</strong> کلیک کنید.</li>
                    </ol>
                  </div>
                </div>

                {/* Important notice if local changes error happens */}
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <strong className="text-amber-300">در صورت مواجهه با خطای Your local changes would be overwritten by merge:</strong>
                    <p className="text-slate-300 leading-relaxed">
                      اگر قبلاً در هاست تغییری دستی روی فایل‌ها داده‌اید و گیت خطای مغایرت داد، کافیست دستور <code className="text-amber-300 font-mono bg-black/40 px-1 py-0.5 rounded dir-ltr">git fetch --all && git reset --hard origin/main</code> را در ترمینال بزنید تا کدهای هاست فوراً دقیقاً منطبق با آخرین نسخه گیت‌هاب شود.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 1: Addon Domain in cPanel */}
              <div className="border border-emerald-200 bg-emerald-50/50 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-emerald-700 text-white text-xs px-2.5 py-0.5 rounded-full font-bold">گام ۰</span>
                    <h4 className="text-xs font-black text-emerald-950">ایجاد دامنه افزوده (Addon Domain) در cPanel بدون تداخل با سایت‌های دیگر</h4>
                  </div>
                  <span className="text-[11px] text-emerald-800 font-bold bg-white px-2 py-0.5 rounded-md border border-emerald-200">مهم برای عدم بازنویسی سایت‌های دیگر</span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  در cPanel به بخش <strong>Domains</strong> (یا <strong>Addon Domains</strong>) بروید و دامنه <code className="bg-white px-1.5 py-0.5 rounded font-mono text-emerald-800 font-bold">avinia.ir</code> را اضافه کنید.
                  دقت کنید که گزینه <strong>Document Root</strong> حتماً مسیر اختصاصی مانند <code className="bg-white px-1.5 py-0.5 rounded font-mono text-emerald-800 font-bold">public_html/avinia.ir</code> یا <code className="bg-white px-1.5 py-0.5 rounded font-mono text-emerald-800 font-bold">avinia.ir</code> باشد و به هیچ وجه ریشه <code className="bg-red-100 text-red-800 px-1.5 py-0.5 rounded font-mono">public_html/</code> انتخاب نشود تا سایت اصلی شما دست‌نخورده باقی بماند.
                </p>
              </div>

              {/* Step 2: Setup Node.js App in cPanel */}
              <div className="border border-blue-200 bg-blue-50/40 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-blue-700 text-white text-xs px-2 py-0.5 rounded-full font-bold">بخش بک‌اند</span>
                    <h4 className="text-xs font-black text-blue-950">تنظیم سرویس اجرای بک‌اند در cPanel (Setup Node.js App)</h4>
                  </div>
                  <button
                    onClick={() => {
                      const cfg = `Node.js Version: 22.x (or 20.x)\nApplication Mode: Production\nApplication Root: repositories/agrimanage\nApplication URL: avinia.ir\nApplication Startup File: dist/server.cjs\nEnvironment Variables:\nPORT=3000\nNODE_ENV=production\nVITE_API_BASE_URL=https://avinia.ir/api\nPGHOST=localhost\nPGPORT=5432\nPGDATABASE=mjzgukzg_agrimanage\nPGUSER=YOUR_PG_USER\nPGPASSWORD=YOUR_PG_PASSWORD\nPGSSL=false\n`;
                      navigator.clipboard.writeText(cfg);
                      setCopiedNodeConfig(true);
                      setTimeout(() => setCopiedNodeConfig(false), 2500);
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition shadow-sm"
                  >
                    {copiedNodeConfig ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedNodeConfig ? 'کپی شد!' : 'کپی مشخصات Setup Node.js App'}
                  </button>
                </div>
                <p className="text-xs text-blue-900 leading-relaxed font-medium">
                  در cPanel وارد منوی <strong>Setup Node.js App</strong> شوید و روی <strong>Create Application</strong> کلیک کنید و مقادیر زیر را درج نمایید:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200">
                    <span className="text-gray-500 block text-[11px]">نسخه نودجی‌اس (Node.js version):</span>
                    <span className="font-bold font-mono text-blue-900">20.x یا 18.x (LTS)</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200">
                    <span className="text-gray-500 block text-[11px]">حالت برنامه (Application mode):</span>
                    <span className="font-bold text-blue-900">Production</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200">
                    <span className="text-gray-500 block text-[11px]">پوشه ریشه برنامه (Application root):</span>
                    <span className="font-bold font-mono text-emerald-700 dir-ltr text-right block">repositories/agrimanage</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200">
                    <span className="text-gray-500 block text-[11px]">آدرس دامنه برنامه (Application URL):</span>
                    <span className="font-bold font-mono text-blue-900 dir-ltr text-right block">avinia.ir</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-blue-200 md:col-span-2">
                    <span className="text-gray-500 block text-[11px]">فایل راه‌انداز اولیه (Application startup file):</span>
                    <span className="font-bold font-mono text-blue-900">dist/server.cjs</span>
                    <span className="text-[11px] text-gray-500 mr-2">(تولید شده توسط اسکریپت بیلد esbuild سرور Express)</span>
                  </div>
                </div>
                <p className="text-[11px] text-blue-800">پس از ایجاد، دکمه <strong>Run NPM Install</strong> را در همان صفحه بزنید تا کتابخانه‌ها نصب شوند و سپس روی <strong>Start / Restart</strong> کلیک کنید.</p>
              </div>

              {/* Step 3: cPanel Git™ Version Control */}
              <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white shadow-sm">
                <div className="bg-gray-50/80 px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-emerald-700 text-white text-xs px-2 py-0.5 rounded-full font-bold">روش ۱</span>
                    <h4 className="text-xs font-black text-gray-900">کلون در repositories/agrimanage با cPanel Git™ Version Control</h4>
                  </div>
                  <span className="text-[11px] text-gray-500 font-medium">اتصال مستقیم از GitHub</span>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  {/* Step 3.1 */}
                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                      ۱
                    </div>
                    <div className="space-y-1 flex-1">
                      <div className="font-bold text-gray-900">دریافت کلید SSH در cPanel و ثبت به عنوان Deploy Key در GitHub:</div>
                      <p className="text-gray-600 leading-relaxed font-medium">
                        در منوی <strong>SSH Access</strong> در cPanel روی <strong>Manage SSH Keys</strong> و سپس <strong>Generate a New Key</strong> کلیک کرده، پس از ساخت کلید عمومی (Public Key) را کپی و روی <strong>Authorize</strong> بزنید. در مخزن GitHub به <strong>Settings &larr; Deploy Keys</strong> بروید و کلید را اضافه کنید.
                      </p>
                    </div>
                  </div>

                  {/* Step 3.2 */}
                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                      ۲
                    </div>
                    <div className="space-y-3 flex-1">
                      <div className="font-bold text-gray-900">ایجاد ریپازیتوری در cPanel (در پوشه repositories/agrimanage):</div>
                      <p className="text-gray-600 leading-relaxed font-medium">
                        در منوی <strong>Git™ Version Control</strong> در cPanel دکمه <strong>Create</strong> را بزنید:
                      </p>
                      <ul className="list-disc list-inside space-y-1 pr-2 text-gray-700 bg-gray-50 p-3 rounded-xl border border-gray-200/80">
                        <li><strong>Clone URL:</strong> آدرس SSH مخزن گیت‌هاب (مثلاً <code className="text-emerald-700 font-mono dir-ltr">git@github.com:YOUR_USER/agrimanage.git</code>)</li>
                        <li><strong>Repository Path:</strong> <code className="text-gray-900 font-bold font-mono dir-ltr">repositories/agrimanage</code></li>
                        <li><strong>Repository Name:</strong> <code className="text-gray-900 font-bold font-mono">agrimanage</code></li>
                      </ul>

                      {/* Troubleshooting Banner for 'Initiated Clone Process' Silent Failure */}
                      <div className="border-2 border-amber-300 bg-amber-50/70 rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="p-1.5 bg-amber-200 text-amber-900 rounded-lg">
                              <AlertCircle className="w-4 h-4" />
                            </span>
                            <div>
                              <h5 className="text-xs font-black text-amber-950">
                                عیب‌یابی خطای «The system successfully initiated the clone process...» و ساخته‌نشدن پوشه
                              </h5>
                              <span className="text-[10px] text-amber-800">چرا این پیام نمایش داده می‌شود اما مخزن کلون نمی‌شود؟</span>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              const fixCmds = `# ۱. اعتبارسنجی اولیه کلید SSH و ثبت اثر انگشت گیت‌هاب (کلمه yes را تایپ کنید):\nssh -T git@github.com\n\n# ۲. حذف پوشه نیمه‌کاره احتمالی از تلاش‌های قبلی:\nrm -rf ~/repositories/agrimanage\n\n# ۳. کلون مستقیم و آنی مخزن بدون واسطه:\nmkdir -p ~/repositories\ngit clone git@github.com:YOUR_USER/agrimanage.git ~/repositories/agrimanage\n`;
                              navigator.clipboard.writeText(fixCmds);
                              setCopiedCloneFixCmd(true);
                              setTimeout(() => setCopiedCloneFixCmd(false), 2500);
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition shadow-xs shrink-0"
                          >
                            {copiedCloneFixCmd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedCloneFixCmd ? 'فرمان‌ها کپی شد!' : 'کپی ۳ فرمان حل فوری در ترمینال'}
                          </button>
                        </div>

                        <p className="text-[11px] text-amber-900 leading-relaxed font-medium">
                          در cPanel وقتی روی <strong>Create</strong> کلیک می‌کنید، کلون گیت به صف پس‌زمینه (Background Queue) ارسال می‌شود. اگر خطایی رخ دهد، cPanel آن را در صفحه نشان نمی‌دهد و بدون هیچ خروجی متوقف می‌شود. شایع‌ترین دلایل:
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="bg-white/90 p-2.5 rounded-xl border border-amber-200 space-y-1">
                            <strong className="text-amber-950 block">۱. پرسش اثر انگشت گیت‌هاب (Known Hosts):</strong>
                            <p className="text-gray-600 text-[10px] leading-relaxed">
                              در نخستین اتصال SSH، سرور پیام <code className="dir-ltr text-[10px]">Are you sure you want to continue (yes/no)?</code> می‌پرسد. فرآیند پس‌زمینه چون محیط تعاملی ندارد، متوقف و منهدم می‌شود.
                            </p>
                          </div>
                          <div className="bg-white/90 p-2.5 rounded-xl border border-amber-200 space-y-1">
                            <strong className="text-amber-950 block">۲. مجاز نشدن کلید (Authorize):</strong>
                            <p className="text-gray-600 text-[10px] leading-relaxed">
                              در cPanel &larr; SSH Access، حتماً روی دکمه <strong>Authorize</strong> کلید ساخته‌شده کلیک کنید؛ در غیر اینصورت کلید شما بلاک است.
                            </p>
                          </div>
                          <div className="bg-white/90 p-2.5 rounded-xl border border-amber-200 space-y-1">
                            <strong className="text-amber-950 block">۳. وجود پوشه خالی یا نیمه‌کاره:</strong>
                            <p className="text-gray-600 text-[10px] leading-relaxed">
                              اگر از قبل پوشه‌ای به نام <code className="font-mono text-[10px]">repositories/agrimanage</code> ایجاد شده باشد، گیت کلون را لغو می‌کند.
                            </p>
                          </div>
                          <div className="bg-white/90 p-2.5 rounded-xl border border-amber-200 space-y-1">
                            <strong className="text-amber-950 block">۴. عدم ثبت Deploy Key در گیت‌هاب:</strong>
                            <p className="text-gray-600 text-[10px] leading-relaxed">
                              باید Public Key کلید cPanel در گیت‌هاب &larr; Settings &larr; Deploy Keys ثبت شده باشد.
                            </p>
                          </div>
                        </div>

                        {/* Fast Terminal Solution */}
                        <div className="space-y-1.5 pt-1">
                          <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5 text-amber-800" />
                            راه‌حل قطعی ۲ دقیقه‌ای (اجرا در منوی Terminal سی‌پنل):
                          </span>
                          <pre className="p-3 bg-slate-900 text-amber-300 rounded-xl font-mono text-[11px] dir-ltr text-left overflow-x-auto border border-slate-800">
{`# گام ۱: تایید اثر انگشت GitHub (اگر سوالی پرسید کلمه yes را بنویسید و اینتر بزنید)
ssh -T git@github.com

# گام ۲: پاکسازی پوشه قبلی در صورت وجود
rm -rf ~/repositories/agrimanage

# گام ۳: کلون مستقیم پروژه در مسیر استاندارد
mkdir -p ~/repositories
git clone git@github.com:YOUR_GITHUB_USER/agrimanage.git ~/repositories/agrimanage`}
                          </pre>
                          <p className="text-[10px] text-gray-500">
                            * پس از کلون در ترمینال، اگر به منوی Git™ Version Control در cPanel برگردید، مخزن در لیست ظاهر می‌شود یا با وارد کردن مسیر <code className="font-mono">repositories/agrimanage</code> بدون زدن تیک Clone به سرعت شناسایی می‌شود.
                          </p>
                          <p className="text-[10px] text-gray-500">
                            * برای دیدن متن دقیق خطای cPanel می‌توانید لاگ‌های ذخیره‌شده را در مسیر <code className="font-mono text-slate-700">~/.cpanel/logs/vc_*</code> در File Manager مشاهده کنید.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Step 3.3: .cpanel.yml */}
                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-xs">
                      ۳
                    </div>
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-gray-900">فایل استقرار خودکار (<code className="text-emerald-800 font-mono">.cpanel.yml</code>) مخصوص avinia.ir:</div>
                        <button
                          onClick={() => {
                            const yaml = `---\ndeployment:\n  tasks:\n    - export DEPLOYPATH=$(if [ -d "/home/$USER/public_html/avinia.ir" ]; then echo "/home/$USER/public_html/avinia.ir/"; else echo "/home/$USER/avinia.ir/"; fi)\n    - /bin/mkdir -p $DEPLOYPATH\n    - /bin/cp -R dist/* $DEPLOYPATH/\n    - /bin/cp .htaccess $DEPLOYPATH/ 2>/dev/null || true\n`;
                            navigator.clipboard.writeText(yaml);
                            setCopiedCpanelYml(true);
                            setTimeout(() => setCopiedCpanelYml(false), 2500);
                          }}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition"
                        >
                          {copiedCpanelYml ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedCpanelYml ? 'کپی شد!' : 'کپی فایل .cpanel.yml'}
                        </button>
                      </div>
                      <p className="text-gray-600 leading-relaxed font-medium">
                        این فایل از پیش در ریشه پروژه شما ایجاد شده است. این اسکریپت هوشمند مسیر دامنه <code className="text-gray-800 font-mono">avinia.ir</code> را شناسایی کرده و فایل‌ها را فقط در همان پوشه کپی می‌کند تا سایت اصلی هاست آسیبی نبیند:
                      </p>
                      <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] dir-ltr text-left overflow-x-auto border border-slate-800">
{`---
deployment:
  tasks:
    - export DEPLOYPATH=$(if [ -d "/home/$USER/public_html/avinia.ir" ]; then echo "/home/$USER/public_html/avinia.ir/"; else echo "/home/$USER/avinia.ir/"; fi)
    - /bin/mkdir -p $DEPLOYPATH
    - /bin/cp -R dist/* $DEPLOYPATH/
    - /bin/cp .htaccess $DEPLOYPATH/ 2>/dev/null || true`}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 4: .htaccess for avinia.ir */}
              <div className="border border-purple-200 bg-purple-50/40 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-purple-700 text-white text-xs px-2 py-0.5 rounded-full font-bold">وب‌سرور آپاچی</span>
                    <h4 className="text-xs font-black text-purple-950">فایل تنظیمات .htaccess اختصاصی دامنه avinia.ir (پشتیبانی از React SPA و SSL)</h4>
                  </div>
                  <button
                    onClick={() => {
                      const htContent = `# .htaccess for avinia.ir\nOptions -Indexes\nServerSignature Off\n\n<IfModule mod_rewrite.c>\n  RewriteEngine On\n  RewriteBase /\n\n  # Force HTTPS\n  RewriteCond %{HTTPS} off\n  RewriteCond %{HTTP_HOST} ^(www\\.)?avinia\\.ir$ [NC]\n  RewriteRule ^(.*)$ https://avinia.ir/$1 [L,R=301]\n\n  # SPA Fallback\n  RewriteCond %{REQUEST_FILENAME} -f [OR]\n  RewriteCond %{REQUEST_FILENAME} -d\n  RewriteRule ^ - [L]\n\n  RewriteCond %{REQUEST_URI} ^/api [NC]\n  RewriteRule ^ - [L]\n\n  RewriteRule ^ index.html [L]\n</IfModule>\n`;
                      navigator.clipboard.writeText(htContent);
                      setCopiedHtaccess(true);
                      setTimeout(() => setCopiedHtaccess(false), 2500);
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 text-purple-800 border border-purple-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition shadow-sm"
                  >
                    {copiedHtaccess ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedHtaccess ? 'کپی شد!' : 'کپی فایل .htaccess'}
                  </button>
                </div>
                <p className="text-xs text-purple-900 leading-relaxed">
                  فایل <code className="bg-white px-1.5 py-0.5 rounded font-mono font-bold text-purple-800">.htaccess</code> در پوشه دامنه <code className="font-mono">avinia.ir</code> قرار می‌گیرد و تضمین می‌کند که روت‌های ری‌اکت در هنگام رفرش صفحه با خطای ۴۰۴ مواجه نشوند و درخواست‌های <code className="font-mono">/api</code> به درستی هدایت شوند.
                </p>
                <pre className="p-3 bg-slate-900 text-purple-300 rounded-xl font-mono text-[11px] dir-ltr text-left overflow-x-auto border border-slate-800">
{`# React SPA Rewrite & HTTPS for avinia.ir
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]
  RewriteRule ^ index.html [L]
</IfModule>`}
                </pre>
              </div>

              {/* Method 2: GitHub Actions CI/CD for avinia.ir */}
              <div className="border border-indigo-200 bg-indigo-50/40 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-indigo-700 text-white text-xs px-2 py-0.5 rounded-full font-bold">روش ۲</span>
                    <h4 className="text-xs font-black text-indigo-950">استقرار خودکار به دامنه avinia.ir با GitHub Actions (بدون مصرف رم سرور)</h4>
                  </div>
                  <button
                    onClick={() => {
                      const actionYml = `name: Deploy AgriManage to cPanel (avinia.ir)\n\non:\n  push:\n    branches: [ main ]\n\njobs:\n  build-and-deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - run: npm ci\n      - run: npm run build\n      - name: Sync to avinia.ir\n        uses: SamKirkland/FTP-Deploy-Action@v4.3.5\n        with:\n          server: \${{ secrets.CPANEL_FTP_SERVER }}\n          username: \${{ secrets.CPANEL_FTP_USERNAME }}\n          password: \${{ secrets.CPANEL_FTP_PASSWORD }}\n          local-dir: ./dist/\n          server-dir: /public_html/avinia.ir/\n`;
                      navigator.clipboard.writeText(actionYml);
                      setCopiedActionYml(true);
                      setTimeout(() => setCopiedActionYml(false), 2500);
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-lg font-bold text-[11px] flex items-center gap-1 transition shadow-sm"
                  >
                    {copiedActionYml ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedActionYml ? 'کپی شد!' : 'کپی workflow اختصاصی avinia.ir'}
                  </button>
                </div>
                <p className="text-xs text-gray-700 leading-relaxed font-medium">
                  با این متد، پروژه بر روی سرورهای GitHub کامپایل شده و خروجی پوشه <code className="bg-white px-1 py-0.5 rounded border font-mono">dist</code> مستقیماً از طریق اکانت FTP به مسیر <code className="bg-white px-1.5 py-0.5 rounded border font-mono font-bold text-indigo-900">/public_html/avinia.ir/</code> منتقل می‌گردد و هیچ تداخلی با سایر سایت‌های هاست شما ندارد.
                </p>
                <div className="bg-white p-3 rounded-xl border border-indigo-200 text-xs space-y-2">
                  <div className="font-bold text-indigo-900">اقدامات ساده راه‌اندازی:</div>
                  <ol className="list-decimal list-inside space-y-1 text-gray-700 pr-1">
                    <li>فایل آماده <code className="text-indigo-800 font-mono">.github/workflows/deploy.yml</code> با مقصد <code className="font-mono font-bold">/public_html/avinia.ir/</code> تنظیم شده است.</li>
                    <li>در cPanel وارد <strong>FTP Accounts</strong> شوید و یک اکانت FTP برای دامنه <code className="font-mono">avinia.ir</code> با دسترسی به همان پوشه بسازید.</li>
                    <li>در GitHub به <strong>Settings &larr; Secrets and variables &larr; Actions</strong> بروید و ۳ مقدار <code className="font-mono">CPANEL_FTP_SERVER</code>، <code className="font-mono">CPANEL_FTP_USERNAME</code> و <code className="font-mono">CPANEL_FTP_PASSWORD</code> را تعریف کنید.</li>
                  </ol>
                </div>
              </div>

              {/* Troubleshooting Card for MODULE_NOT_FOUND & 403 Assets */}
              <div className="border border-rose-300 bg-rose-50/70 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="bg-rose-600 text-white text-xs px-2.5 py-0.5 rounded-full font-bold">رفع خطاهای رایج هاست (تضمینی)</span>
                  <h4 className="text-xs font-black text-rose-950">حل خطای «Cannot find module dist/server.cjs» و خطای «403 Forbidden / MIME type»</h4>
                </div>
                <div className="text-xs text-rose-950 space-y-2">
                  <p className="leading-relaxed">
                    <strong>علت خطای ۱ (Cannot find module):</strong> نودجی‌اس به دنبال فایل بیلدشده <code className="bg-white px-1.5 py-0.5 rounded font-mono text-rose-800">dist/server.cjs</code> می‌گردد اما هنوز دستور <code className="bg-white px-1.5 py-0.5 rounded font-mono">npm run build</code> در پوشه پروژه اجرا نشده است. همچنین می‌توانید فایل آغازین (Startup File) را در cPanel برابر <code className="bg-white px-1.5 py-0.5 rounded font-mono text-emerald-800 font-bold">app.js</code> بگذارید.
                  </p>
                  <p className="leading-relaxed">
                    <strong>علت خطای ۲ (403 Forbidden و MIME Type):</strong> دسترسی پوشه <code className="bg-white px-1.5 py-0.5 rounded font-mono">assets</code> یا فایل‌های آن بعد از آپلود یا اکسترکت روی <code className="bg-white px-1.5 py-0.5 rounded font-mono">600</code> یا <code className="bg-white px-1.5 py-0.5 rounded font-mono">700</code> مانده است که وب‌سرور لایت‌اسپید مانع دانلود آن می‌شود.
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-rose-900 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-rose-700" />
                    دستور ۳۰ ثانیه‌ای حل کامل هر دو خطا در Terminal سی‌پنل:
                  </span>
                  <pre className="p-3 bg-slate-900 text-rose-300 rounded-xl font-mono text-[11px] dir-ltr text-left overflow-x-auto border border-slate-800">
{`# ۱. رفتن به پوشه و بیلد کامل فرانت‌اند و بک‌اند
cd ~/repositories/agrimanage
npm install
npm run build

# ۲. اصلاح پرمیشن‌ها (پوشه‌ها 755 و فایل‌ها 644) جهت رفع خطای 403
chmod 755 ~/repositories/agrimanage
chmod -R 755 ~/repositories/agrimanage/dist
find ~/repositories/agrimanage/dist -type f -exec chmod 644 {} +

# ۳. اگر فایل‌ها در public_html/avinia.ir کپی شده‌اند:
chmod -R 755 ~/public_html/avinia.ir/assets 2>/dev/null || true
find ~/public_html/avinia.ir -type f -exec chmod 644 {} + 2>/dev/null || true`}
                  </pre>
                </div>
              </div>

              {/* SSH Terminal Quick Commands */}
              <div className="bg-gray-900 text-gray-100 p-4 rounded-2xl border border-gray-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-gray-300">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    دستورات خط فرمان ترمینال cPanel برای مسیر repositories/agrimanage:
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono">Bash Shell</span>
                </div>
                <pre className="text-[11px] text-emerald-300 font-mono bg-black/50 p-3 rounded-xl dir-ltr text-left overflow-x-auto leading-relaxed border border-gray-800">
{`# 1. رفتن به پوشه مخازن و کلون یا آپدیت کد
mkdir -p ~/repositories && cd ~/repositories
git clone git@github.com:YOUR_USERNAME/agrimanage.git
cd agrimanage

# 2. نصب وابستگی‌ها و ایجاد خروجی فرانت و بک‌اند
npm install
npm run build

# 3. انتقال فرانت‌اند به داکیومنت روت دامنه avinia.ir
mkdir -p ~/public_html/avinia.ir
cp -r dist/* ~/public_html/avinia.ir/
cp .htaccess ~/public_html/avinia.ir/`}
                </pre>
              </div>

            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 flex justify-between items-center text-xs">
          <span className="text-gray-500 font-bold">سامانه پسته | ساختار وب، موبایل Native و cPanel MySQL</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-xl font-bold transition"
          >
            بستن پنجره
          </button>
        </div>

      </div>
    </div>
  );
};

export default CpanelDbModal;
