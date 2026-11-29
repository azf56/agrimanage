import express from 'express';
import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { defaultLookupItems } from './defaultLookups';
import { standardStoreProducts, matchProductsForTask } from './storeCatalogService';
import { getTodayJalali } from './jalaliDate';
import bcrypt from 'bcryptjs';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionStatus,
  User,
  hasActiveSubscription,
  parseSubscriptionDate
} from './types';
import {
  isMySQLConfigured,
  UsersRepo,
  OwnersRepo,
  WaterSourcesRepo,
  LandsRepo,
  VisitsRepo,
  LabAnalysesRepo,
  TasksRepo,
  MessagesRepo,
  LookupsRepo,
  OpTypesRepo,
  OperationsRepo,
  MarketProductsRepo,
  ConsultationsRepo,
  AppSettingsRepo,
  StoreOrdersRepo,
  StoreProductsCacheRepo,
  IntegrationAuditLogRepo,
  executeBatchSyncPush
} from './db';

dotenv.config();

// Safe directory resolution for both CommonJS (LiteSpeed lsnode.js / dist/server.cjs) and ESM/tsx dev
const getDirname = (): string => {
  if (typeof __dirname !== 'undefined' && __dirname) {
    return __dirname;
  }
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // fallback if import.meta.url is invalid
  }
  return process.cwd();
};

const appDir = getDirname();
// Detect if running from compiled dist/server.cjs or dev tsx server.ts
const isInsideDist = path.basename(appDir) === 'dist';
const projectRoot = isInsideDist ? path.dirname(appDir) : appDir;
const STORAGE_FILE = path.join(projectRoot, 'agri_storage.json');

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({
  limit: '50mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf ? buf.toString('utf8') : '';
  }
}));

interface AppDataStore {
  users: any[];
  owners: any[];
  water_sources: any[];
  lands: any[];
  visits: any[];
  lab_analyses: any[];
  tasks: any[];
  messages: any[];
  operations: any[];
  products: any[];
  op_types: any[];
  consultations: any[];
  lookups: any[];
}

const seedOwners = [
  { id: '1', name: 'حاج علی رضایی', nationalId: '0921234567', mobile: '09131234567', phone: '03433221100', userId: '101' },
  { id: '2', name: 'مهندس محمد حسینی', nationalId: '0947654321', mobile: '09129876543', phone: '03433221101', userId: '102' },
  { id: '3', name: 'محمدرضا سلطانی', nationalId: '0935544332', mobile: '09133445566', phone: '03433221102', userId: '103' }
];

const seedWaterSources = [
  { id: '1', name: 'چاه موتور عمیق شماره ۱ (دشت سبز)', wellDepth: 140, flowRate: '۳۵ لیتر بر ثانیه (۶ اینچ)', waterEc: '۳.۴', waterPh: '۷.۸', waterSar: '۴.۲', latitude: '35.116', longitude: '57.181' },
  { id: '2', name: 'چاه موتور شماره ۲ (قنات باقرآباد)', wellDepth: 95, flowRate: '۲۲ لیتر بر ثانیه (۴ اینچ)', waterEc: '۲.۱', waterPh: '۷.۵', waterSar: '۲.۸', latitude: '35.125', longitude: '57.195' }
];

const seedLands = [
  { 
    id: '1', 
    name: 'قطعه شماره ۱ - باغ پسته اکبری', 
    title: 'قطعه شماره ۱ - باغ پسته اکبری',
    areaHectares: 6.5, 
    ownerId: '1', 
    waterSourceId: '1', 
    pistachioRootstock: 'پیوند اکبری روی پایه بادامی زرندی', 
    plantingYear: 1382, 
    irrigationSystem: 'قطره‌ای تحت فشار بابلر', 
    irrigationPeriod: '۲۴ روزه', 
    latitude: '35.118', 
    longitude: '57.184' 
  },
  { 
    id: '2', 
    name: 'قطعه شماره ۲ - باغ کله‌قوچی و احمدآقایی', 
    title: 'قطعه شماره ۲ - باغ کله‌قوچی و احمدآقایی',
    areaHectares: 4.2, 
    ownerId: '2', 
    waterSourceId: '1', 
    pistachioRootstock: 'کله‌قوچی و احمدآقایی روی پایه UCB1', 
    plantingYear: 1390, 
    irrigationSystem: 'قطره‌ای نواری (تیپ)', 
    irrigationPeriod: '۱۸ روزه', 
    latitude: '35.122', 
    longitude: '57.189' 
  }
];

const seedVisits = [
  {
    id: '1',
    landId: '1',
    visitDate: '۱۴۰۴/۰۲/۱۵',
    cropYearStatus: 'سال بار (ON)',
    growthStage: 'تشکیل میوه و ارزنو شدن دانه‌ها',
    psyllid: 'مشاهده پوره در حاشیه برگ‌ها',
    psyllaDensity: 'متوسط (حدود ۶ پوره در هر برگ)',
    miteStatus: 'بدون آلودگی',
    stinkbugStatus: 'مشاهده سن سبز در علف‌های حاشیه',
    aphidStatus: 'بدون آلودگی',
    leafminerStatus: 'بدون آلودگی',
    otherPests: 'کمی زنبور مغزخوار پسته',
    gummosis: 'بدون علائم',
    dieback: 'خفیف در سرشاخه‌های غربی',
    alternariaStatus: 'بدون علائم',
    botrytisStatus: 'بدون علائم',
    rootRotStatus: 'بدون علائم',
    cankerStatus: 'بدون علائم',
    salinityInjury: 'سوختگی نوک برگ در ۱۰٪ درختان',
    sunburnStatus: 'بدون علائم',
    windDamage: 'بدون آسیب',
    treeVigor: 'مطلوب و شاداب',
    fruitLoad: 'خوب و پربار',
    earlySplitting: 'بدون مشکل',
    blankingRate: 'نرمال (زیر ۱۰٪)',
    irrigationStatus: 'خاک مرطوب و مناسب',
    soilMoisture: 'مناسب',
    nutrientDeficiency: 'کمبود روی و پتاسیم مشهود است',
    weedStatus: 'کنترل شده',
    temperature: 32,
    humidity: 26,
    windSpeed: 12,
    weatherCondition: 'آفتابی',
    visitDurationMin: 45,
    photosTaken: 3,
    ipmApplied: 'کارت زرد چسبنده، صابون محلول‌پاشی',
    labSampleTaken: true,
    nextVisitDate: '۱۴۰۴/۰۳/۰۱',
    privateNote: 'باغدار اقدامات تغذیه زمستانه را به خوبی اجرا کرده است.',
    expertRecommendation: 'محلول‌پاشی صابون گیاهی یا عصاره گوگردی جهت کنترل پسیل؛ همراه با کود سیلیکات پتاسیم و کلات روی جهت استحکام دانه‌ها.',
    isApproved: true,
    convertedToTaskId: '1'
  },
  {
    id: '2',
    landId: '2',
    visitDate: '۱۴۰۴/۰۲/۱۸',
    cropYearStatus: 'سال بار (ON)',
    growthStage: 'ارزنو شدن و شروع رشد جنین',
    psyllid: 'پوره‌های سن ۱ و ۲ در برگ‌های جوان',
    psyllaDensity: 'حدود ۴ پوره در برگ',
    miteStatus: 'مشاهده لکه‌های نقره‌ای ناشی از کنه گالی',
    stinkbugStatus: 'بدون آلودگی',
    aphidStatus: 'بدون آلودگی',
    leafminerStatus: 'بدون آلودگی',
    otherPests: 'مشاهده سنک تخم‌گذار در اطراف تنه',
    gummosis: 'بدون علائم',
    dieback: 'بدون علائم',
    alternariaStatus: 'بدون علائم',
    botrytisStatus: 'بدون علائم',
    rootRotStatus: 'بدون علائم',
    cankerStatus: 'بدون علائم',
    salinityInjury: 'سوختگی خفیف حاشیه برگ‌ها',
    sunburnStatus: 'بدون علائم',
    windDamage: 'بدون آسیب',
    treeVigor: 'بسیار خوب و باطراوت',
    fruitLoad: 'عالی (خوشه‌های متراکم)',
    earlySplitting: 'بدون مشکل',
    blankingRate: 'نرمال',
    irrigationStatus: 'آبیاری منظم قطره‌ای نواری',
    soilMoisture: 'مناسب و یکنواخت',
    nutrientDeficiency: 'کمبود کلسیم و بور مشاهده شد',
    weedStatus: 'مبارزه مکانیکی انجام شده',
    temperature: 30,
    humidity: 28,
    windSpeed: 8,
    weatherCondition: 'صاف و آفتابی',
    visitDurationMin: 40,
    photosTaken: 2,
    ipmApplied: 'تله فرومونی نظارتی، علف‌تراشی حاشیه باغ',
    labSampleTaken: false,
    nextVisitDate: '۱۴۰۴/۰۳/۰۵',
    privateNote: 'تراکم خوشه‌ها بسیار مطلوب است، نیاز به کلسیم-بور جهت جلوگیری از لکه پوست استخوانی.',
    expertRecommendation: 'محلول‌پاشی کلات کلسیم-بور (Calcium-Boron) به همراه عصاره جلبک دریایی در هوای خنک عصر؛ پایش مجدد کنه با کنه‌کش انویدور در صورت افزایش تراکم.',
    isApproved: false
  }
];

const seedLabAnalyses = [
  {
    id: '1',
    landId: '1',
    analysisDate: '۱۴۰۴/۰۱/۲۰',
    soilEc: 3.2,
    soilPh: 7.6,
    soilTexture: 'شنی لومی (Sandy Loam)',
    soilTnv: 18.5,
    soilOc: 0.85,
    soilSar: 3.1,
    leafN: 2.3,
    leafP: 0.16,
    leafRefK: 1.45,
    leafFe: 92,
    leafZn: 18,
    leafB: 48,
    leafInterpretation: 'وضعیت نیتروژن و فسفر در حد نرمال است. مقدار روی (Zn) و پتاسیم (K) نیازمند تغذیه برگی و تقویتی در فاز پر شدن مغز پسته می‌باشد.'
  }
];

const seedTasks = [
  {
    id: '1',
    landId: '1',
    visitId: '1',
    category: 'pest_control',
    title: 'محلول‌پاشی صابون ارگانیک پالیگان علیه پسیل پسته',
    description: 'محلول‌پاشی صابون کشاورزی با دوز ۲ در هزار در ساعات اولیه صبح یا غروب خنک جهت شستشوی عسلک و کنترل پوره‌های سن پایین پسیل پسته.',
    dueDate: '۱۴۰۴/۰۲/۲۵',
    createdBy: '1',
    createdByName: 'مهندس اکبری (سرکارشناس)',
    createdAt: '۱۴۰۴/۰۲/۱۵',
    farmerDone: true,
    farmerDoneAt: '۱۴۰۴/۰۲/۲۲',
    farmerNote: 'محلول‌پاشی با سمپاش توربولاینر با موفقیت انجام شد.',
    isConfirmed: true,
    confirmedBy: '1',
    confirmedByName: 'مدیر کل سامانه',
    confirmedAt: '۱۴۰۴/۰۲/۲۳'
  },
  {
    id: '2',
    landId: '1',
    visitId: '1',
    category: 'nutrition',
    title: 'محلول‌پاشی سیلیکات پتاسیم و کلات روی',
    description: 'جهت رفع تنش گرمایی تابستان و تقویت پوست استخوانی دانه پسته و پیشگیری از آفتاب‌سوختگی.',
    dueDate: '۱۴۰۴/۰۳/۰۵',
    createdBy: '1',
    createdByName: 'مهندس اکبری (سرکارشناس)',
    createdAt: '۱۴۰۴/۰۲/۱۵',
    farmerDone: false,
    isConfirmed: false
  },
  {
    id: '3',
    landId: '2',
    category: 'agronomy',
    title: 'تنظیم دور آبیاری و کنترل قطره‌چکان‌ها',
    description: 'بررسی گرفتگی نازل‌های آبیاری قطره‌ای و شستشوی خطوط لوله‌های فرعی با اسید فسفریک.',
    dueDate: '۱۴۰۴/۰۳/۱۰',
    createdBy: '1',
    createdByName: 'مهندس اکبری (سرکارشناس)',
    createdAt: '۱۴۰۴/۰۲/۱۶',
    farmerDone: false,
    isConfirmed: false
  }
];

const nowIso = new Date().toISOString();
const addDaysIso = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const seedUsers = [
  {
    id: '1',
    username: 'admin',
    password: '123',
    name: 'مدیر کل سامانه باغات پسته',
    role: 'admin',
    subscriptionStatus: 'active' as SubscriptionStatus,
    subscriptionPlan: 'annual',
    subscriptionStartsAt: nowIso,
    subscriptionEndsAt: addDaysIso(365)
  },
  {
    id: '2',
    username: 'operator1',
    password: '123',
    name: 'مهندس رمضانی (اپراتور سامانه)',
    role: 'operator',
    subscriptionStatus: 'active' as SubscriptionStatus,
    subscriptionPlan: 'quarterly',
    subscriptionStartsAt: nowIso,
    subscriptionEndsAt: addDaysIso(90)
  },
  {
    id: '3',
    username: 'expert1',
    password: '123',
    name: 'دکتر کریمی (متخصص گیاه‌پزشکی پسته)',
    role: 'expert',
    subscriptionStatus: 'active' as SubscriptionStatus,
    subscriptionPlan: 'annual',
    subscriptionStartsAt: nowIso,
    subscriptionEndsAt: addDaysIso(365)
  },
  {
    id: '101',
    username: '09131234567',
    password: '123',
    name: 'حاج علی رضایی (باغدار)',
    role: 'farmer',
    ownerId: '1',
    subscriptionStatus: 'trial' as SubscriptionStatus,
    subscriptionPlan: 'trial',
    subscriptionStartsAt: nowIso,
    subscriptionEndsAt: addDaysIso(14)
  }
];

const seedMessages = [
  {
    id: '1',
    ownerId: '1',
    senderRole: 'farmer',
    senderId: '101',
    senderName: 'حاج علی رضایی',
    text: 'سلام مهندس، بعد از محلول‌پاشی صابون، پسیل کاملاً مهار شد. برای مرحله بعد کود آهن تزریق کنیم؟',
    createdAt: '۱۴۰۴/۰۲/۲۴ ۱۰:۳۰',
    isRead: true
  },
  {
    id: '2',
    ownerId: '1',
    senderRole: 'expert',
    senderId: '3',
    senderName: 'دکتر کریمی (متخصص گیاه‌پزشکی)',
    text: 'سلام و خدا قوت حاج آقا. بله با شروع خرداد ماه و مدار آبیاری بعدی، کود سولفات پتاسیم و اسید هیومیک همراه آب مصرف شود.',
    createdAt: '۱۴۰۴/۰۲/۲۴ ۱۱:۱۵',
    isRead: true
  }
];

const defaultData: AppDataStore = {
  users: seedUsers,
  owners: seedOwners,
  water_sources: seedWaterSources,
  lands: seedLands,
  visits: seedVisits,
  lab_analyses: seedLabAnalyses,
  tasks: seedTasks,
  messages: seedMessages,
  operations: [],
  products: [],
  op_types: [
    { id: 'opt_1', label: 'مبارزه با آفات پسته (پسیل، سن، کنه)', category: 'material-based', iconName: 'ShieldAlert' },
    { id: 'opt_2', label: 'کوددهی و تغذیه برگی و خاکی', category: 'material-based', iconName: 'Sprout' },
    { id: 'opt_3', label: 'آبیاری منظم و مداربندی', category: 'labor-based', iconName: 'Droplet' },
    { id: 'opt_4', label: 'هرس و پیوند باغات', category: 'labor-based', iconName: 'Activity' },
    { id: 'opt_5', label: 'برداشت و فرآوری پسته', category: 'labor-based', iconName: 'ClipboardCheck' },
  ],
  consultations: [],
  lookups: defaultLookupItems
};

let localStore: AppDataStore = { ...defaultData };

function loadLocalStore() {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const raw = fs.readFileSync(STORAGE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const rawUsers = (parsed.users && parsed.users.length > 0) ? parsed.users : defaultData.users;
      const normalizedUsers = rawUsers.map((u: any) => {
        const seedMatch = seedUsers.find(su => su.id === u.id);
        return {
          ...u,
          subscriptionStatus: u.subscriptionStatus ?? seedMatch?.subscriptionStatus ?? 'none',
          subscriptionPlan: u.subscriptionPlan ?? seedMatch?.subscriptionPlan ?? null,
          subscriptionStartsAt: u.subscriptionStartsAt ?? seedMatch?.subscriptionStartsAt ?? null,
          subscriptionEndsAt: u.subscriptionEndsAt ?? seedMatch?.subscriptionEndsAt ?? null
        };
      });
      localStore = {
        ...defaultData,
        ...parsed,
        users: normalizedUsers,
        owners: (parsed.owners && parsed.owners.length > 0) ? parsed.owners : (parsed.farmers || defaultData.owners),
        water_sources: (parsed.water_sources && parsed.water_sources.length > 0) ? parsed.water_sources : defaultData.water_sources,
        lands: (parsed.lands && parsed.lands.length > 0) ? parsed.lands : defaultData.lands,
        visits: (parsed.visits && parsed.visits.length > 0) ? parsed.visits : defaultData.visits,
        lab_analyses: (parsed.lab_analyses && parsed.lab_analyses.length > 0) ? parsed.lab_analyses : defaultData.lab_analyses,
        tasks: (parsed.tasks && parsed.tasks.length > 0) ? parsed.tasks : defaultData.tasks,
        messages: (parsed.messages && parsed.messages.length > 0) ? parsed.messages : defaultData.messages,
        op_types: (parsed.op_types && parsed.op_types.length > 0) ? parsed.op_types : defaultData.op_types,
        lookups: (parsed.lookups && parsed.lookups.length > 0) ? parsed.lookups : defaultData.lookups,
      };
    } else {
      saveLocalStore();
    }
  } catch (e) {
    console.warn('Could not read local store file, initializing defaults:', e);
    localStore = { ...defaultData };
  }
}

function saveLocalStore() {
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(localStore, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving local store:', e);
  }
}

// Initialize on startup
loadLocalStore();

// --- Supabase Client (Fault-tolerant with auto fallback) ---
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';

let supabase: any = null;
let isSupabaseConfigured = false;

if (supabaseUrl && supabaseKey && supabaseUrl.startsWith('http')) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    isSupabaseConfigured = true;
  } catch (e) {
    console.warn('Supabase initialization failed:', e);
    supabase = null;
  }
}

// App Settings (AI Configuration - Optional)
interface AppSettingsState {
  aiEnabled: boolean;
  labExtractionEnabled: boolean;
  provider: 'local_smart' | 'gemini';
  customApiKey?: string;
  clinicAdvisorEnabled: boolean;
}

let currentSettings: AppSettingsState = {
  aiEnabled: false,
  labExtractionEnabled: false,
  provider: 'local_smart',
  customApiKey: '',
  clinicAdvisorEnabled: false
};

// Normalize table names
function normalizeTableName(table: string): keyof AppDataStore {
  const map: Record<string, keyof AppDataStore> = {
    'farmers': 'owners',
    'owners': 'owners',
    'water_sources': 'water_sources',
    'waterSources': 'water_sources',
    'water_tests': 'water_sources',
    'lands': 'lands',
    'visits': 'visits',
    'lab_analyses': 'lab_analyses',
    'labAnalyses': 'lab_analyses',
    'soil_tests': 'lab_analyses',
    'plant_tests': 'lab_analyses',
    'tasks': 'tasks',
    'messages': 'messages',
    'users': 'users',
    'operations': 'operations',
    'products': 'products',
    'op_types': 'op_types',
    'opTypes': 'op_types',
    'consultations': 'consultations',
    'lookups': 'lookups',
    'base_tables': 'lookups',
    'baseTables': 'lookups'
  };
  return map[table] || (table as keyof AppDataStore);
}

// API Routes
app.get('/api/status', (req, res) => {
  const dbStatus = isMySQLConfigured() ? 'mysql_cpanel' : (isSupabaseConfigured ? 'configured' : 'local_storage');
  res.json({
    database: dbStatus,
    provider: isMySQLConfigured()
      ? 'سامانه مدیریت باغات پسته (پایگاه داده رابطه‌ای MySQL هاست cPanel)'
      : 'سامانه مدیریت باغات پسته (ذخیره‌ساز بومی پایدار و آماده cPanel)',
    siteTitle: 'سامانه جامع مدیریت باغات پسته',
    themeColor: '#1a5c2a',
    offlineSupported: true,
    serverTime: new Date().toISOString()
  });
});

const SESSION_RUNTIME_SECRET =
  process.env.JWT_SECRET ||
  process.env.SESSION_SECRET ||
  process.env.STORE_SHARED_SECRET ||
  crypto.randomBytes(32).toString('hex');

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function signSessionToken(user: { id: string; role: string }): string {
  const nowSec = Math.floor(Date.now() / 1000);
  return createSignedJwt(
    {
      sub: user.id,
      role: user.role,
      iat: nowSec,
      exp: nowSec + 60 * 60 * 24 * 7 // 7 days
    },
    SESSION_RUNTIME_SECRET
  );
}

function verifySessionToken(token?: string | null): { id: string; role: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [b64Header, b64Payload, b64Sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_RUNTIME_SECRET)
    .update(`${b64Header}.${b64Payload}`)
    .digest('base64url');

  const sigBuf = Buffer.from(b64Sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(b64Payload, 'base64url').toString('utf8'));
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { id: String(payload.sub), role: String(payload.role || 'farmer') };
  } catch {
    return null;
  }
}

function getSessionFromRequest(req: express.Request): { id: string; role: string } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const verified = verifySessionToken(authHeader.slice(7).trim());
    if (verified) return verified;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies.agrimanage_session;
  if (cookieToken) {
    // Verify Origin / X-Requested-With for cookie-authenticated mutating calls
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const origin = req.headers.origin;
      const expectedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
      const hasCustomHeader = Boolean(req.headers['x-requested-with']);
      if (origin && expectedHost) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== expectedHost && !hasCustomHeader) {
            return null;
          }
        } catch {
          return null;
        }
      }
    }
    return verifySessionToken(cookieToken);
  }

  return null;
}

function formatPublicUser(u: any): User {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    ownerId: u.ownerId || u.farmerId,
    isFirstLogin: Boolean(u.isFirstLogin),
    subscriptionStatus: (u.subscriptionStatus || 'none') as SubscriptionStatus,
    subscriptionPlan: u.subscriptionPlan || null,
    subscriptionStartsAt: u.subscriptionStartsAt || null,
    subscriptionEndsAt: u.subscriptionEndsAt || null
  };
}

async function resolveCurrentUser(userId: string): Promise<User | null> {
  if (isMySQLConfigured()) {
    try {
      const dbUser = await UsersRepo.findById(userId);
      if (dbUser) return dbUser;
    } catch (err) {
      console.error('resolveCurrentUser MySQL error:', err);
    }
  }
  const localUser = (localStore.users || []).find((u: any) => u.id === userId);
  return localUser ? formatPublicUser(localUser) : null;
}

function setSessionCookie(res: express.Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `agrimanage_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${60 * 60 * 24 * 7}`
  );
}

// Auth Login endpoint (Supports both Web and Mobile App clients)
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'نام کاربری و کلمه عبور الزامی است.' });
  }

  if (isMySQLConfigured()) {
    try {
      const user = await UsersRepo.findByUsername(username);
      if (user) {
        const isMatch = await UsersRepo.verifyPassword(password.trim(), user.passwordHash);
        if (isMatch) {
          const token = signSessionToken({ id: user.id, role: user.role });
          setSessionCookie(res, token);
          return res.json({
            success: true,
            token,
            user: formatPublicUser(user)
          });
        }
      }
      return res.status(401).json({ error: 'نام کاربری یا کلمه عبور اشتباه است.' });
    } catch (err: any) {
      console.error('MySQL Auth fallback:', err);
    }
  }

  // Fallback to localStore
  const user = (localStore.users || []).find((u: any) => {
    if (u.username.toLowerCase() !== String(username).trim().toLowerCase()) return false;
    const rawPass = String(password).trim();
    if (u.passwordHash && (u.passwordHash.startsWith('$2a$') || u.passwordHash.startsWith('$2b$'))) {
      return bcrypt.compareSync(rawPass, u.passwordHash);
    }
    return u.password === rawPass;
  });

  if (!user) {
    return res.status(401).json({ error: 'نام کاربری یا کلمه عبور اشتباه است.' });
  }

  const token = signSessionToken({ id: user.id, role: user.role });
  setSessionCookie(res, token);

  res.json({
    success: true,
    token,
    user: formatPublicUser(user)
  });
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader(
    'Set-Cookie',
    'agrimanage_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
  );
  res.json({ success: true });
});

// Self-service subscription renewal endpoint for authenticated user
app.post('/api/subscription/renew', async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({ error: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' });
  }

  const { planId } = req.body || {};
  const matchedPlan = SUBSCRIPTION_PLANS.find(p => p.id === planId);
  const isTrial = planId === 'trial';

  if (!matchedPlan && !isTrial) {
    return res.status(400).json({ error: 'پلن اشتراک انتخاب‌شده معتبر نیست.' });
  }

  const durationDays = isTrial ? 14 : matchedPlan!.durationDays;
  const targetStatus: SubscriptionStatus = isTrial ? 'trial' : 'active';
  const targetPlan = isTrial ? 'trial' : matchedPlan!.id;

  const currentUser = await resolveCurrentUser(session.id);
  if (!currentUser) {
    return res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
  }

  const now = new Date();
  const existingEnd = parseSubscriptionDate(currentUser.subscriptionEndsAt);
  const baseDate = existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;
  const startsAt = now.toISOString();
  const endsAt = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();

  if (isMySQLConfigured()) {
    try {
      await UsersRepo.update(session.id, {
        subscriptionStatus: targetStatus,
        subscriptionPlan: targetPlan,
        subscriptionStartsAt: startsAt,
        subscriptionEndsAt: endsAt
      });
    } catch (err: any) {
      console.error('MySQL subscription renew error:', err);
      return res.status(500).json({ error: 'خطا در ثبت تمدید اشتراک در پایگاه داده.' });
    }
  }

  localStore.users = (localStore.users || []).map((u: any) =>
    u.id === session.id
      ? {
          ...u,
          subscriptionStatus: targetStatus,
          subscriptionPlan: targetPlan,
          subscriptionStartsAt: startsAt,
          subscriptionEndsAt: endsAt
        }
      : u
  );
  saveLocalStore();

  const updatedUser = (await resolveCurrentUser(session.id)) || {
    ...currentUser,
    subscriptionStatus: targetStatus,
    subscriptionPlan: targetPlan,
    subscriptionStartsAt: startsAt,
    subscriptionEndsAt: endsAt
  };

  res.json({
    success: true,
    message: 'اشتراک شما با موفقیت تمدید و فعال شد.',
    user: updatedUser
  });
});

// Admin manual subscription update endpoint
app.patch('/api/users/:id/subscription', async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }

  const actor = await resolveCurrentUser(session.id);
  if (!actor || actor.role !== 'admin') {
    return res.status(403).json({ error: 'فقط مدیر ارشد سامانه مجاز به تغییر دستی اشتراک کاربران است.' });
  }

  const { id } = req.params;
  const { subscriptionStatus, subscriptionPlan, subscriptionStartsAt, subscriptionEndsAt } = req.body || {};
  const allowedStatuses: SubscriptionStatus[] = ['active', 'expired', 'trial', 'none'];
  if (!allowedStatuses.includes(subscriptionStatus)) {
    return res.status(400).json({ error: 'وضعیت اشتراک نامعتبر است.' });
  }

  const normalizedStarts = subscriptionStartsAt ? String(subscriptionStartsAt) : null;
  const normalizedEnds = subscriptionEndsAt ? String(subscriptionEndsAt) : null;
  const normalizedPlan = subscriptionPlan ? String(subscriptionPlan).slice(0, 50) : null;

  if (isMySQLConfigured()) {
    try {
      await UsersRepo.update(id, {
        subscriptionStatus,
        subscriptionPlan: normalizedPlan,
        subscriptionStartsAt: normalizedStarts,
        subscriptionEndsAt: normalizedEnds
      });
    } catch (err: any) {
      console.error('MySQL admin subscription update error:', err);
      return res.status(500).json({ error: 'خطا در به‌روزرسانی اشتراک کاربر در پایگاه داده.' });
    }
  }

  let foundInLocal = false;
  localStore.users = (localStore.users || []).map((u: any) => {
    if (u.id === id) {
      foundInLocal = true;
      return {
        ...u,
        subscriptionStatus,
        subscriptionPlan: normalizedPlan,
        subscriptionStartsAt: normalizedStarts,
        subscriptionEndsAt: normalizedEnds
      };
    }
    return u;
  });
  if (foundInLocal) {
    saveLocalStore();
  }

  const updatedTarget = await resolveCurrentUser(id);
  if (!updatedTarget) {
    return res.status(404).json({ error: 'کاربر مورد نظر یافت نشد.' });
  }

  res.json({
    success: true,
    user: updatedTarget
  });
});

app.get('/api/settings', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const dbSettings = await AppSettingsRepo.getAll();
      if (Object.keys(dbSettings).length > 0) {
        currentSettings.aiEnabled = dbSettings.ai_enabled === 'true';
        currentSettings.labExtractionEnabled = dbSettings.lab_extraction_enabled === 'true';
        if (dbSettings.provider === 'local_smart' || dbSettings.provider === 'gemini') {
          currentSettings.provider = dbSettings.provider;
        }
        currentSettings.clinicAdvisorEnabled = dbSettings.clinic_advisor_enabled === 'true';
      }
    } catch (err: any) {
      console.error('MySQL settings fetch error:', err);
    }
  }

  res.json({
    ...currentSettings,
    hasCustomKey: !!currentSettings.customApiKey,
    customApiKey: currentSettings.customApiKey ? '********' : ''
  });
});

app.post('/api/settings', async (req, res) => {
  const { aiEnabled, labExtractionEnabled, provider, customApiKey, clinicAdvisorEnabled } = req.body;
  if (typeof aiEnabled === 'boolean') currentSettings.aiEnabled = aiEnabled;
  if (typeof labExtractionEnabled === 'boolean') currentSettings.labExtractionEnabled = labExtractionEnabled;
  if (provider === 'local_smart' || provider === 'gemini') currentSettings.provider = provider;
  if (typeof clinicAdvisorEnabled === 'boolean') currentSettings.clinicAdvisorEnabled = clinicAdvisorEnabled;
  if (typeof customApiKey === 'string' && customApiKey !== '********') {
    currentSettings.customApiKey = customApiKey.trim();
  }

  if (isMySQLConfigured()) {
    try {
      await Promise.all([
        AppSettingsRepo.set('ai_enabled', String(currentSettings.aiEnabled)),
        AppSettingsRepo.set('lab_extraction_enabled', String(currentSettings.labExtractionEnabled)),
        AppSettingsRepo.set('provider', currentSettings.provider),
        AppSettingsRepo.set('clinic_advisor_enabled', String(currentSettings.clinicAdvisorEnabled))
      ]);
    } catch (err: any) {
      console.error('MySQL settings save error:', err);
    }
  }

  res.json({ success: true, settings: { ...currentSettings, customApiKey: currentSettings.customApiKey ? '********' : '' } });
});

// Full Data Fetch Endpoint
app.get('/api/data', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const [
        users, owners, waterSources, lands, visits, labAnalyses,
        tasks, messages, operations, lookups, opTypes, products, consultations
      ] = await Promise.all([
        UsersRepo.getAll(),
        OwnersRepo.getAll(),
        WaterSourcesRepo.getAll(),
        LandsRepo.getAll(),
        VisitsRepo.getAll(),
        LabAnalysesRepo.getAll(),
        TasksRepo.getAll(),
        MessagesRepo.getAll(),
        OperationsRepo.getAll(),
        LookupsRepo.getAll(),
        OpTypesRepo.getAll(),
        MarketProductsRepo.getAll(),
        ConsultationsRepo.getAll()
      ]);

      return res.json({
        users: users.length ? users : (localStore.users || defaultData.users),
        owners: owners.length ? owners : (localStore.owners || defaultData.owners),
        farmers: owners.length ? owners : (localStore.owners || defaultData.owners),
        waterSources: waterSources.length ? waterSources : (localStore.water_sources || defaultData.water_sources),
        water_sources: waterSources.length ? waterSources : (localStore.water_sources || defaultData.water_sources),
        lands: lands.length ? lands : (localStore.lands || defaultData.lands),
        visits: visits.length ? visits : (localStore.visits || defaultData.visits),
        labAnalyses: labAnalyses.length ? labAnalyses : (localStore.lab_analyses || defaultData.lab_analyses),
        lab_analyses: labAnalyses.length ? labAnalyses : (localStore.lab_analyses || defaultData.lab_analyses),
        tasks: tasks.length ? tasks : (localStore.tasks || defaultData.tasks),
        messages: messages.length ? messages : (localStore.messages || defaultData.messages),
        operations: operations.length ? operations : (localStore.operations || []),
        products: products.length ? products : (localStore.products || []),
        opTypes: opTypes.length ? opTypes : (localStore.op_types || defaultData.op_types),
        op_types: opTypes.length ? opTypes : (localStore.op_types || defaultData.op_types),
        consultations: consultations.length ? consultations : (localStore.consultations || []),
        lookups: lookups.length ? lookups : (localStore.lookups || defaultLookupItems),
        baseTables: lookups.length ? lookups : (localStore.lookups || defaultLookupItems)
      });
    } catch (err: any) {
      console.error('MySQL /api/data error, falling back to localStore:', err);
    }
  }

  res.json({
    users: localStore.users || defaultData.users,
    owners: localStore.owners || defaultData.owners,
    farmers: localStore.owners || defaultData.owners, // alias
    waterSources: localStore.water_sources || defaultData.water_sources,
    water_sources: localStore.water_sources || defaultData.water_sources,
    lands: localStore.lands || defaultData.lands,
    visits: localStore.visits || defaultData.visits,
    labAnalyses: localStore.lab_analyses || defaultData.lab_analyses,
    lab_analyses: localStore.lab_analyses || defaultData.lab_analyses,
    tasks: localStore.tasks || defaultData.tasks,
    messages: localStore.messages || defaultData.messages,
    operations: localStore.operations || [],
    products: localStore.products || [],
    opTypes: localStore.op_types || defaultData.op_types,
    op_types: localStore.op_types || defaultData.op_types,
    consultations: localStore.consultations || [],
    lookups: localStore.lookups || defaultData.lookups,
    baseTables: localStore.lookups || defaultData.lookups
  });
});

// --- Delta Sync Endpoints (For Mobile App & Web Offline Engine) ---

// 1. Sync PUSH: Process batch offline operations from mobile/web outbox queue
app.post('/api/sync/push', async (req, res) => {
  const { queue, deviceId, clientTime } = req.body;
  if (!Array.isArray(queue)) {
    return res.status(400).json({ error: 'فرمت صف همگام‌سازی نامعتبر است.' });
  }

  if (isMySQLConfigured()) {
    try {
      const appliedIds = await executeBatchSyncPush(queue, deviceId || 'unknown');
      return res.json({
        success: true,
        appliedIds,
        serverTime: new Date().toISOString()
      });
    } catch (err: any) {
      console.error('MySQL batch sync push error, using local fallback:', err);
    }
  }

  const appliedIds: string[] = [];

  for (const item of queue) {
    const { id, table, action, recordId, data } = item;
    const normKey = normalizeTableName(table);
    let tableArray: any[] = (localStore as any)[normKey] || [];

    if (action === 'insert') {
      const existsIndex = tableArray.findIndex(r => r.id === (recordId || data?.id));
      if (existsIndex >= 0) {
        tableArray[existsIndex] = { ...tableArray[existsIndex], ...data };
      } else {
        tableArray = [data, ...tableArray];
      }
      appliedIds.push(id);
    } else if (action === 'update') {
      tableArray = tableArray.map(r => r.id === (recordId || data?.id) ? { ...r, ...data } : r);
      appliedIds.push(id);
    } else if (action === 'delete') {
      tableArray = tableArray.filter(r => r.id !== (recordId || data?.id));
      appliedIds.push(id);
    }

    (localStore as any)[normKey] = tableArray;
  }

  saveLocalStore();

  res.json({
    success: true,
    appliedIds,
    serverTime: new Date().toISOString()
  });
});

// 2. Sync PULL: Delta sync changes for mobile apps (Honors 'since' parameter)
app.get('/api/sync/pull', async (req, res) => {
  const since = req.query.since as string;

  if (isMySQLConfigured()) {
    try {
      const [owners, lands, waterSources, visits, tasks, labAnalyses, lookups, messages] = await Promise.all([
        OwnersRepo.getAll(since),
        LandsRepo.getAll(since),
        WaterSourcesRepo.getAll(since),
        VisitsRepo.getAll(since),
        TasksRepo.getAll(since),
        LabAnalysesRepo.getAll(since),
        LookupsRepo.getAll(since),
        MessagesRepo.getAll(since)
      ]);

      return res.json({
        serverTime: new Date().toISOString(),
        data: {
          owners,
          lands,
          waterSources,
          visits,
          tasks,
          labAnalyses,
          lookups,
          messages
        }
      });
    } catch (err: any) {
      console.error('MySQL sync pull error, using local fallback:', err);
    }
  }

  res.json({
    serverTime: new Date().toISOString(),
    data: {
      owners: localStore.owners,
      lands: localStore.lands,
      waterSources: localStore.water_sources,
      visits: localStore.visits,
      tasks: localStore.tasks,
      labAnalyses: localStore.lab_analyses,
      lookups: localStore.lookups,
      messages: localStore.messages
    }
  });
});

// Middleware: if caller is authenticated, verify active subscription on content write routes
async function enforceActiveSubscriptionIfAuthenticated(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const session = getSessionFromRequest(req);
  if (!session) return next();
  const user = await resolveCurrentUser(session.id);
  if (user && !hasActiveSubscription(user)) {
    return res.status(403).json({
      error: 'اشتراک شما به پایان رسیده است. لطفاً ابتدا اشتراک خود را تمدید کنید.',
      code: 'SUBSCRIPTION_EXPIRED'
    });
  }
  return next();
}

// Generic Table Sync Endpoint
app.post('/api/sync/:table', async (req, res) => {
  const { table } = req.params;
  const data = req.body;
  const normKey = normalizeTableName(table);

  const session = getSessionFromRequest(req);
  if (session) {
    const actor = await resolveCurrentUser(session.id);
    if (actor && !hasActiveSubscription(actor) && normKey !== 'users') {
      return res.status(403).json({
        error: 'اشتراک شما به پایان رسیده است. امکان ثبت یا تغییر اطلاعات جدید وجود ندارد.',
        code: 'SUBSCRIPTION_EXPIRED'
      });
    }
  }

  if (Array.isArray(data)) {
    (localStore as any)[normKey] = data;
    saveLocalStore();
  }

  res.json({ success: true, count: Array.isArray(data) ? data.length : 0 });
});

// --- Dedicated REST Endpoints for Mobile & Third-party Integrations ---

// Lands CRUD
app.get('/api/lands', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const lands = await LandsRepo.getAll();
      return res.json(lands);
    } catch (err: any) {
      console.error('MySQL get lands error:', err);
    }
  }
  res.json(localStore.lands || []);
});

app.post('/api/lands', enforceActiveSubscriptionIfAuthenticated, async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const created = await LandsRepo.create(req.body);
      return res.status(201).json(created);
    } catch (err: any) {
      console.error('MySQL create land error:', err);
    }
  }
  const newLand = { id: req.body.id || Math.random().toString(36).substring(2, 9), ...req.body };
  localStore.lands = [newLand, ...(localStore.lands || [])];
  saveLocalStore();
  res.status(201).json(newLand);
});

app.put('/api/lands/:id', async (req, res) => {
  const { id } = req.params;
  if (isMySQLConfigured()) {
    try {
      await LandsRepo.update(id, req.body);
      return res.json({ success: true });
    } catch (err: any) {
      console.error('MySQL update land error:', err);
    }
  }
  localStore.lands = (localStore.lands || []).map(l => l.id === id ? { ...l, ...req.body } : l);
  saveLocalStore();
  res.json({ success: true });
});

app.delete('/api/lands/:id', async (req, res) => {
  const { id } = req.params;
  if (isMySQLConfigured()) {
    try {
      await LandsRepo.delete(id);
      return res.json({ success: true });
    } catch (err: any) {
      console.error('MySQL delete land error:', err);
    }
  }
  localStore.lands = (localStore.lands || []).filter(l => l.id !== id);
  saveLocalStore();
  res.json({ success: true });
});

// Visits CRUD
app.get('/api/visits', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const visits = await VisitsRepo.getAll();
      return res.json(visits);
    } catch (err: any) {
      console.error('MySQL get visits error:', err);
    }
  }
  res.json(localStore.visits || []);
});

app.post('/api/visits', enforceActiveSubscriptionIfAuthenticated, async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const created = await VisitsRepo.create(req.body);
      return res.status(201).json(created);
    } catch (err: any) {
      console.error('MySQL create visit error:', err);
    }
  }
  const newVisit = { id: req.body.id || Math.random().toString(36).substring(2, 9), ...req.body };
  localStore.visits = [newVisit, ...(localStore.visits || [])];
  saveLocalStore();
  res.status(201).json(newVisit);
});

app.put('/api/visits/:id', async (req, res) => {
  const { id } = req.params;
  if (isMySQLConfigured()) {
    try {
      await VisitsRepo.update(id, req.body);
      return res.json({ success: true });
    } catch (err: any) {
      console.error('MySQL update visit error:', err);
    }
  }
  localStore.visits = (localStore.visits || []).map(v => v.id === id ? { ...v, ...req.body } : v);
  saveLocalStore();
  res.json({ success: true });
});

// Tasks CRUD
app.get('/api/tasks', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const tasks = await TasksRepo.getAll();
      return res.json(tasks);
    } catch (err: any) {
      console.error('MySQL get tasks error:', err);
    }
  }
  res.json(localStore.tasks || []);
});

app.post('/api/tasks', enforceActiveSubscriptionIfAuthenticated, async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const created = await TasksRepo.create(req.body);
      return res.status(201).json(created);
    } catch (err: any) {
      console.error('MySQL create task error:', err);
    }
  }
  const newTask = { id: req.body.id || Math.random().toString(36).substring(2, 9), ...req.body };
  localStore.tasks = [newTask, ...(localStore.tasks || [])];
  saveLocalStore();
  res.status(201).json(newTask);
});

app.put('/api/tasks/:id', async (req, res) => {
  const { id } = req.params;
  if (isMySQLConfigured()) {
    try {
      await TasksRepo.update(id, req.body);
      return res.json({ success: true });
    } catch (err: any) {
      console.error('MySQL update task error:', err);
    }
  }
  localStore.tasks = (localStore.tasks || []).map(t => t.id === id ? { ...t, ...req.body } : t);
  saveLocalStore();
  res.json({ success: true });
});

// Lookups / Base Tables
app.get('/api/lookups', async (req, res) => {
  if (isMySQLConfigured()) {
    try {
      const lookups = await LookupsRepo.getAll();
      return res.json(lookups);
    } catch (err: any) {
      console.error('MySQL get lookups error:', err);
    }
  }
  res.json(localStore.lookups || defaultLookupItems);
});

// cPanel MySQL Schema Download / View Endpoint
app.get('/api/database/sql-schema', (req, res) => {
  try {
    const schemaPath1 = path.join(projectRoot, 'schema.sql');
    const schemaPath2 = path.join(projectRoot, 'cpanel_schema.sql');
    const targetPath = fs.existsSync(schemaPath1) ? schemaPath1 : schemaPath2;
    if (fs.existsSync(targetPath)) {
      const sqlContent = fs.readFileSync(targetPath, 'utf8');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(sqlContent);
    }
  } catch (e) {
    console.error('Error serving sql schema:', e);
  }
  res.status(404).send('فایل schema.sql یافت نشد.');
});

// Test Remote MySQL Connection (Simulated/Direct driver test for cPanel hosts)
app.post('/api/database/test-mysql', async (req, res) => {
  const { host, port, database, user, password } = req.body;
  if (!host || !database || !user) {
    return res.status(400).json({ success: false, error: 'آدرس هاست، نام دیتابیس و نام‌کاربری الزامی است.' });
  }

  try {
    // Dynamic import to prevent crash if mysql2 module is lazy loaded
    const mysql = await import('mysql2/promise');
    const connection = await mysql.createConnection({
      host,
      port: Number(port) || 3306,
      database,
      user,
      password,
      connectTimeout: 5000
    });

    await connection.ping();
    await connection.end();

    res.json({
      success: true,
      message: `ارتباط با پایگاه‌داده MySQL هاست (${database}@${host}) با موفقیت برقرار گردید.`
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: `عدم برقراری ارتباط با هاست: ${err.message || 'لطفاً Remote MySQL را در cPanel فعال کنید.'}`
    });
  }
});

// =========================================================================
// INTERCONNECTION & STORE INTEGRATION APIS (سامانه فروش نهاده‌های کشاورزی)
// =========================================================================

const STORE_SHARED_SECRET = process.env.STORE_SHARED_SECRET || '';
const STORE_ALLOWED_HOSTS = (process.env.STORE_ALLOWED_HOSTS || 'localhost,127.0.0.1,shop.avinia.ir')
  .split(',')
  .map(h => h.trim().toLowerCase())
  .filter(Boolean);
const JWT_SECRET = process.env.JWT_SECRET || STORE_SHARED_SECRET || SESSION_RUNTIME_SECRET;

let storeApiUrl = process.env.STORE_API_URL || 'https://shop.avinia.ir';

// Initialize storeApiUrl from app_settings if present in MySQL
if (isMySQLConfigured()) {
  AppSettingsRepo.get('store_api_url').then(url => {
    if (url) storeApiUrl = url.trim();
  }).catch(() => {});
}

function normalizePhone(p: string | undefined | null): string {
  if (!p) return '';
  const eng = p.toString()
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
  const clean = eng.replace(/[\s\-\+]/g, '');
  if (clean.startsWith('98')) return '0' + clean.slice(2);
  if (!clean.startsWith('0') && clean.length === 10) return '0' + clean;
  return clean;
}

function maskMobile(mobile: string | undefined | null): string {
  if (!mobile) return '';
  const clean = normalizePhone(mobile);
  if (clean.length >= 8) {
    return clean.slice(0, 4) + '***' + clean.slice(-4);
  }
  return clean;
}

function createSignedJwt(payload: object, secret: string): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const b64Header = Buffer.from(JSON.stringify(header)).toString('base64url');
  const b64Payload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret)
    .update(`${b64Header}.${b64Payload}`)
    .digest('base64url');
  return `${b64Header}.${b64Payload}.${signature}`;
}

// In-Memory Rate Limiting
interface RateLimitBucket {
  count: number;
  resetAt: number;
}
const ipRateLimits = new Map<string, RateLimitBucket>();
const nationalIdRateLimits = new Map<string, RateLimitBucket>();

function checkRateLimit(bucketMap: Map<string, RateLimitBucket>, key: string, maxRequests: number, windowMs: number = 60000): boolean {
  const now = Date.now();
  const bucket = bucketMap.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucketMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count++;
  return true;
}

// IP-based Rate Limiter Middleware for integration endpoints (30 req / min)
function integrationRateLimitMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1';
  if (!checkRateLimit(ipRateLimits, clientIp, 30, 60000)) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 429);
    }
    return res.status(429).json({
      success: false,
      error: 'تعداد درخواست‌ها بیش از سقف مجاز است (حداکثر ۳۰ درخواست در دقیقه). لطفاً کمی بعد تلاش فرمایید.'
    });
  }
  next();
}

// HMAC-SHA256 Verification Middleware
function verifyHmacMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1';

  // 1. If STORE_SHARED_SECRET is not configured, return 503 Service Unavailable (endpoint is closed, not open!)
  if (!STORE_SHARED_SECRET) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 503);
    }
    return res.status(503).json({
      success: false,
      error: 'سرویس یکپارچه‌سازی به دلیل عدم تنظیم کلید امنیتی (STORE_SHARED_SECRET) در متغیرهای محیطی سرور غیرفعال است.'
    });
  }

  // 2. Reject apiKey in query string (Requirement 5: Headers only)
  if (req.query.apiKey) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 400);
    }
    return res.status(400).json({
      success: false,
      error: 'ارسال کلید امنیتی از طریق Query String مجاز نمی‌باشد. احراز هویت صرفاً از طریق هدرهای X-Timestamp و X-Signature پذیرفته می‌شود.'
    });
  }

  const timestampHeader = (req.headers['x-timestamp'] as string) || '';
  const signatureHeader = (req.headers['x-signature'] as string) || '';

  if (!timestampHeader || !signatureHeader) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 401);
    }
    return res.status(401).json({
      success: false,
      error: 'هدرهای امنیتی X-Timestamp و X-Signature الزامی هستند.'
    });
  }

  const timestampNum = parseInt(timestampHeader, 10);
  if (isNaN(timestampNum)) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 401);
    }
    return res.status(401).json({
      success: false,
      error: 'فرمت مقدار X-Timestamp نامعتبر است.'
    });
  }

  // 3. 5-minute replay window check
  const now = Date.now();
  if (Math.abs(now - timestampNum) > 5 * 60 * 1000) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 401);
    }
    return res.status(401).json({
      success: false,
      error: 'پنجره زمانی درخواست منقضی شده است (حداکثر ۵ دقیقه مجاز است).'
    });
  }

  // 4. HMAC-SHA256 signature computation over timestamp + rawBody
  const rawBody = (req as any).rawBody || '';
  const payloadToSign = timestampHeader + rawBody;
  const expectedHmac = crypto.createHmac('sha256', STORE_SHARED_SECRET).update(payloadToSign).digest('hex');

  const receivedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedHmac.toLowerCase(), 'utf8');

  // Compare using crypto.timingSafeEqual
  if (receivedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(receivedBuf, expectedBuf)) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log(req.path, clientIp, 401);
    }
    return res.status(401).json({
      success: false,
      error: 'امضای دیجیتال درخواست (HMAC-SHA256) نامعتبر است.'
    });
  }

  next();
}

// Admin Role verification for sensitive config
function requireAdminRole(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ success: false, error: 'احراز هویت مدیر الزامی است.' });
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  let userRole: string | null = null;

  if (token.startsWith('agri_')) {
    try {
      const decoded = Buffer.from(token.slice(5), 'base64').toString('utf8');
      const parts = decoded.split(':');
      if (parts.length >= 2) {
        userRole = parts[1];
      }
    } catch {}
  }

  if (userRole !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'دسترسی غیرمجاز. ویرایش تنظیمات یکپارچه‌سازی صرفاً در اختیار مدیر سیستم (Admin) است.'
    });
  }

  next();
}

// 1. Integration Status & Documentation
app.get('/api/v1/integration/status', (req, res) => {
  res.json({
    success: true,
    version: '2.0.0',
    service: 'AgriManage Store Interconnection Engine (HMAC Protected)',
    storeApiUrl,
    isKeyConfigured: Boolean(STORE_SHARED_SECRET),
    metrics: {
      totalOwners: localStore.owners?.length || 0,
      totalLands: localStore.lands?.length || 0,
      totalTasks: localStore.tasks?.length || 0,
      pendingTasks: (localStore.tasks || []).filter((t: any) => !t.farmerDone).length
    },
    endpoints: {
      prescriptions: '/api/v1/integration/prescriptions?mobile=09131234567 (HMAC GET)',
      orderSync: '/api/v1/integration/order-sync (HMAC POST)',
      storeCatalog: '/api/v1/store/products (GET with 5min cache)',
      ssoHandoff: '/api/v1/integration/sso-token (POST JWT)'
    }
  });
});

// Update Store Integration Settings (Admin-only + Whitelist validation)
app.post('/api/v1/integration/config', requireAdminRole, async (req, res) => {
  const { newStoreUrl, autoSyncOrders } = req.body;
  if (!newStoreUrl) {
    return res.status(400).json({ success: false, error: 'آدرس فروشگاه الزامی است.' });
  }

  let parsedHost: string;
  try {
    const urlObj = new URL(newStoreUrl.trim());
    parsedHost = urlObj.hostname.toLowerCase();
  } catch {
    return res.status(400).json({ success: false, error: 'فرمت آدرس URL نامعتبر است.' });
  }

  // Validate domain against STORE_ALLOWED_HOSTS
  const isAllowed = STORE_ALLOWED_HOSTS.some(allowed => 
    parsedHost === allowed || parsedHost.endsWith('.' + allowed)
  );

  if (!isAllowed) {
    return res.status(400).json({
      success: false,
      error: `دامنه ${parsedHost} در فهرست دامنه‌های مجاز سامانه (STORE_ALLOWED_HOSTS) قرار ندارد.`
    });
  }

  storeApiUrl = newStoreUrl.trim();

  // Persist integration settings to app_settings (Requirement 14)
  if (isMySQLConfigured()) {
    try {
      await AppSettingsRepo.set('store_api_url', storeApiUrl, 'آدرس درگاه وب سرویس سامانه فروش نهاده');
      if (typeof autoSyncOrders === 'boolean') {
        await AppSettingsRepo.set('store_auto_sync_orders', String(autoSyncOrders), 'همگام‌سازی خودکار سفارش‌های فروشگاه');
      }
      await AppSettingsRepo.set('store_last_sync_at', new Date().toISOString(), 'زمان آخرین همگام‌سازی تنظیمات');
    } catch (err: any) {
      console.error('Failed to persist integration config to DB:', err);
    }
  }

  res.json({
    success: true,
    storeApiUrl,
    allowedHosts: STORE_ALLOWED_HOSTS,
    message: 'تنظیمات یکپارچه‌سازی با موفقیت ذخیره شد.'
  });
});

// 2. Prescriptions endpoint for Store (HMAC Authenticated, Rate Limited, Confirmed & Approved Only)
app.get('/api/v1/integration/prescriptions', integrationRateLimitMiddleware, verifyHmacMiddleware, async (req, res) => {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1';
  const { mobile, nationalId } = req.query;

  if (!mobile && !nationalId) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log('/api/v1/integration/prescriptions', clientIp, 400);
    }
    return res.status(400).json({ 
      success: false, 
      error: 'ارسال شماره موبایل (mobile) یا کدملی (nationalId) جهت یافتن باغدار الزامی است.' 
    });
  }

  // Stricter rate limit on nationalId search (max 10 / min)
  if (nationalId) {
    if (!checkRateLimit(nationalIdRateLimits, clientIp, 10, 60000)) {
      if (isMySQLConfigured()) {
        IntegrationAuditLogRepo.log('/api/v1/integration/prescriptions', clientIp, 429);
      }
      return res.status(429).json({
        success: false,
        error: 'سقف جستجو بر اساس کدملی تکمیل شده است (حداکثر ۱۰ جستجو در دقیقه). لطفاً کمی بعد تلاش فرمایید.'
      });
    }
  }

  const normTarget = normalizePhone(mobile as string);

  // Search owner (MySQL or localStore)
  let owner: any = null;
  if (isMySQLConfigured()) {
    if (mobile) {
      owner = await OwnersRepo.findByMobile(mobile as string);
    }
    if (!owner && nationalId) {
      owner = await OwnersRepo.findByNationalId(nationalId as string);
    }
  } else {
    owner = (localStore.owners || []).find((o: any) => {
      const oPhone = normalizePhone(o.mobile || o.phone);
      if (normTarget && oPhone && oPhone === normTarget) return true;
      if (nationalId && o.nationalId === nationalId) return true;
      return false;
    });
  }

  if (!owner) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log('/api/v1/integration/prescriptions', clientIp, 404);
    }
    return res.status(404).json({
      success: false,
      error: `باغداری با مشخصات ارسالی در سامانه باغات پسته یافت نشد.`
    });
  }

  // Find farmer lands
  let lands: any[] = [];
  if (isMySQLConfigured()) {
    lands = await LandsRepo.findByOwnerId(owner.id);
  } else {
    lands = (localStore.lands || []).filter((l: any) => l.ownerId === owner.id);
  }
  const landMap = new Map(lands.map((l: any) => [l.id, l]));
  const landIds = new Set(lands.map((l: any) => l.id));

  // Find tasks: Requirement 7: ONLY isConfirmed=true AND farmerDone=false
  let allTasks: any[] = [];
  if (isMySQLConfigured()) {
    allTasks = await TasksRepo.getAll();
  } else {
    allTasks = localStore.tasks || [];
  }
  const activeConfirmedTasks = allTasks.filter((t: any) => 
    landIds.has(t.landId) && 
    Boolean(t.isConfirmed) === true && 
    Boolean(t.farmerDone) === false
  );

  // Find visits: Requirement 7: ONLY isApproved=true
  let allVisits: any[] = [];
  if (isMySQLConfigured()) {
    allVisits = await VisitsRepo.getAll();
  } else {
    allVisits = localStore.visits || [];
  }
  const approvedVisits = allVisits.filter((v: any) => 
    landIds.has(v.landId) && 
    Boolean(v.isApproved) === true && 
    (v.expertRecommendation || v.notes)
  );

  // Build structured prescriptions response - purely agronomic & dynamic
  const prescriptions = activeConfirmedTasks.map((task: any) => {
    const land = landMap.get(task.landId) || { name: 'قطعه نامشخص', areaHectares: 1 };
    const area = land.areaHectares ? Number(land.areaHectares) : 1;
    const matchedInputs = matchProductsForTask(task, land);

    // Primary matched product dynamic specs (Requirement 9: rate and unit directly from product)
    const primaryMatch = matchedInputs[0];
    const dosePerHectare = primaryMatch?.product?.standardRatePerHectare || (task.category === 'nutrition' ? 10 : 2);
    const unit = primaryMatch?.product?.unit || (task.category === 'nutrition' ? 'کیلوگرم' : 'لیتر');
    const totalNetQuantity = Math.round(dosePerHectare * area * 10) / 10;

    const agronomicNeed = {
      title: task.title,
      category: task.category,
      categoryLabel: task.category === 'pest_control' ? 'آفات و بیماری‌ها' : task.category === 'nutrition' ? 'تغذیه و کوددهی' : 'عملیات باغبانی',
      landAreaHectares: area,
      requiredUnit: unit,
      recommendedDosePerHectare: dosePerHectare,
      totalNetQuantityNeeded: totalNetQuantity,
      notes: task.sourceRecommendation || task.description || ''
    };

    return {
      taskId: task.id,
      landId: task.landId,
      landName: land.name || land.title,
      areaHectares: area,
      pistachioRootstock: land.pistachioRootstock || 'نامشخص',
      category: task.category,
      categoryTitle: agronomicNeed.categoryLabel,
      title: task.title,
      description: task.description || '',
      sourceRecommendation: task.sourceRecommendation || '',
      dueDate: task.dueDate || '',
      createdByName: task.createdByName || 'کارشناس باغات',
      createdAt: task.createdAt,
      agronomicNeed,
      // Matched inputs from store catalog (empty if no match, calculated via packSizeValue)
      matchedInputs: matchedInputs.map(m => ({
        productId: m.product.id,
        productName: m.product.name,
        brand: m.product.brand,
        category: m.product.category,
        categoryLabel: m.product.categoryLabel,
        activeIngredient: m.product.activeIngredient,
        pricePerUnit: m.product.pricePerUnit,
        unit: m.unit,
        packSize: m.product.packSize,
        packSizeValue: m.product.packSizeValue,
        recommendedAmount: m.recommendedAmount,
        estimatedCost: m.estimatedCost,
        applicationRatePer1000L: m.product.applicationRatePer1000L,
        inStock: m.product.inStock,
        reason: m.reason
      }))
    };
  });

  if (isMySQLConfigured()) {
    IntegrationAuditLogRepo.log('/api/v1/integration/prescriptions', clientIp, 200, owner.id);
  }

  res.json({
    success: true,
    farmer: {
      id: owner.id,
      name: owner.name,
      // Requirement 7: nationalId is excluded, mobile is masked
      mobile: maskMobile(owner.mobile || owner.phone)
    },
    landsCount: lands.length,
    activePrescriptionsCount: prescriptions.length,
    prescriptions,
    recentVisitsSummary: approvedVisits.slice(0, 3).map((v: any) => ({
      visitId: v.id,
      visitDate: v.visitDate,
      landName: landMap.get(v.landId)?.name || 'نامشخص',
      recommendation: v.expertRecommendation || v.notes,
      growthStage: v.growthStage
    }))
  });
});

// 3. Webhook Order Sync (HMAC Authenticated, Rate Limited, Idempotent, 404 validation)
app.post('/api/v1/integration/order-sync', integrationRateLimitMiddleware, verifyHmacMiddleware, async (req, res) => {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1';
  const { mobile, orderId, items, totalAmount, landId, date, storeInvoiceNumber } = req.body;

  if (!mobile || !orderId || !items || !Array.isArray(items)) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log('/api/v1/integration/order-sync', clientIp, 400);
    }
    return res.status(400).json({ 
      success: false, 
      error: 'ارسال شناسه سفارش (orderId)، شماره موبایل و لیست اقلام الزامی است.' 
    });
  }

  const cleanOrderId = String(orderId).trim();

  // Find farmer (Requirement 10: 404 if not found)
  let owner: any = null;
  if (isMySQLConfigured()) {
    owner = await OwnersRepo.findByMobile(mobile);
  } else {
    const normTarget = normalizePhone(mobile);
    owner = (localStore.owners || []).find((o: any) => normalizePhone(o.mobile || o.phone) === normTarget);
  }

  if (!owner) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log('/api/v1/integration/order-sync', clientIp, 404);
    }
    return res.status(404).json({
      success: false,
      error: `باغداری با شماره موبایل ${mobile} در سامانه باغات پسته یافت نشد.`
    });
  }

  // Find target land (Requirement 10: 404 if not found)
  let lands: any[] = [];
  if (isMySQLConfigured()) {
    lands = await LandsRepo.findByOwnerId(owner.id);
  } else {
    lands = (localStore.lands || []).filter((l: any) => l.ownerId === owner.id);
  }

  const targetLand = lands.find((l: any) => l.id === landId) || (landId ? null : lands[0]);
  if (!targetLand) {
    if (isMySQLConfigured()) {
      IntegrationAuditLogRepo.log('/api/v1/integration/order-sync', clientIp, 404, owner.id);
    }
    return res.status(404).json({
      success: false,
      error: `قطعه باغ مورد نظر با شناسه ${landId || 'پیش‌فرض'} در سامانه باغات پسته یافت نشد.`
    });
  }

  // Check Idempotency (Requirement 10: Do not duplicate if orderId already synced)
  if (isMySQLConfigured()) {
    const existingOrder = await StoreOrdersRepo.findByStoreOrderId(cleanOrderId);
    if (existingOrder) {
      IntegrationAuditLogRepo.log('/api/v1/integration/order-sync', clientIp, 200, owner.id);
      return res.json({
        success: true,
        idempotent: true,
        message: 'این سفارش قبلاً همگام‌سازی شده است (پاسخ تکرارپذیر Idempotent).',
        orderId: existingOrder.storeOrderId,
        landName: targetLand.name || targetLand.title
      });
    }
  } else {
    const existingOp = (localStore.operations || []).find((op: any) => 
      op.id === `store_sync_${cleanOrderId}` || op.storeOrderId === cleanOrderId
    );
    if (existingOp) {
      return res.json({
        success: true,
        idempotent: true,
        message: 'این سفارش قبلاً همگام‌سازی شده است (پاسخ تکرارپذیر Idempotent).',
        operationId: existingOp.id,
        landName: targetLand.name || targetLand.title
      });
    }
  }

  // Date: Requirement 10: Default must be current moment
  const todayJalali = getTodayJalali();
  const currentDateStr = date || todayJalali.formatted;

  let createdRecordId = '';

  if (isMySQLConfigured()) {
    try {
      const saved = await StoreOrdersRepo.create({
        storeOrderId: cleanOrderId,
        invoiceNumber: storeInvoiceNumber || cleanOrderId,
        ownerId: owner.id,
        landId: targetLand.id,
        totalAmount: Number(totalAmount) || 0,
        currency: 'IRR',
        status: 'paid',
        rawSignatureOk: true,
        items: items.map((i: any) => ({
          productId: i.productId || i.id,
          name: i.name || i.productName || 'نهاده کشاورزی',
          quantity: Number(i.quantity || i.qty || 1),
          unit: i.unit || 'واحد',
          unitPrice: Number(i.price || i.unitPrice || 0),
          taskId: i.taskId || undefined
        }))
      });
      createdRecordId = saved.id;
      IntegrationAuditLogRepo.log('/api/v1/integration/order-sync', clientIp, 200, owner.id);
    } catch (err: any) {
      console.error('MySQL store order save failed:', err);
    }
  } else {
    const operationRecord = {
      id: `store_sync_${cleanOrderId}`,
      storeOrderId: cleanOrderId,
      landId: targetLand.id,
      date: currentDateStr,
      typeId: 'opt_2',
      title: `خرید مستقیم نهاده از فروشگاه (فاکتور #${storeInvoiceNumber || cleanOrderId})`,
      description: `خریداری شده توسط ${owner.name} - اقلام: ${items.map((i: any) => `${i.name || i.productName} (${i.quantity || i.qty} ${i.unit || 'واحد'})`).join('، ')}`,
      materialsUsed: items.map((i: any) => `${i.name || i.productName}: ${i.quantity || i.qty} ${i.unit || ''} (مبلغ: ${Number(i.price || 0).toLocaleString('fa-IR')} ریال)`).join('\n'),
      cost: Number(totalAmount) || 0
    };

    localStore.operations = [operationRecord, ...(localStore.operations || [])];
    saveLocalStore();
    createdRecordId = operationRecord.id;
  }

  res.json({
    success: true,
    message: 'فاکتور خرید نهاده با موفقیت در ثبت هزینه‌های قطعه باغ پسته اعمال گردید.',
    orderId: cleanOrderId,
    operationId: createdRecordId,
    landName: targetLand.name || targetLand.title
  });
});

// 4. Products catalog endpoint (Requirement 11: 5-minute TTL cache from STORE_API_URL with stale offline fallback)
interface ProductCacheState {
  products: any[];
  timestamp: number;
}
let catalogCache: ProductCacheState | null = null;
const CATALOG_TTL_MS = 5 * 60 * 1000; // 5 minutes

app.get('/api/v1/store/products', async (req, res) => {
  const now = Date.now();

  // 1. Return fresh in-memory cache if valid
  if (catalogCache && (now - catalogCache.timestamp < CATALOG_TTL_MS)) {
    return res.json({
      success: true,
      total: catalogCache.products.length,
      products: catalogCache.products,
      cached: true,
      isStale: false
    });
  }

  // 2. Fetch fresh catalog from STORE_API_URL
  if (storeApiUrl && storeApiUrl.startsWith('http')) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const targetUrl = `${storeApiUrl.replace(/\/+$/, '')}/api/v1/store/products`;
      const response = await fetch(targetUrl, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        const prods = Array.isArray(data) ? data : (data.products || []);
        if (prods.length > 0) {
          const freshProds = prods.map((p: any) => ({ ...p, isStale: false }));
          catalogCache = { products: freshProds, timestamp: now };

          if (isMySQLConfigured()) {
            StoreProductsCacheRepo.upsertBatch(freshProds).catch(() => {});
          }

          return res.json({
            success: true,
            total: freshProds.length,
            products: freshProds,
            cached: false,
            isStale: false
          });
        }
      }
    } catch (err: any) {
      console.warn(`[StoreCatalog] Could not reach remote store (${storeApiUrl}): ${err.message}`);
    }
  }

  // 3. Fallback: read from database cache if available
  if (isMySQLConfigured()) {
    try {
      const dbCached = await StoreProductsCacheRepo.getAll();
      if (dbCached && dbCached.length > 0) {
        return res.json({
          success: true,
          total: dbCached.length,
          products: dbCached.map(p => ({ ...p, isStale: true })),
          cached: true,
          isStale: true,
          note: 'کاتالوگ ذخیره‌شده از همگام‌سازی قبلی (Stale Database Cache)'
        });
      }
    } catch {}
  }

  // 4. Fallback: offline standard catalog marked with isStale: true
  const staleOfflineProducts = standardStoreProducts.map(p => ({
    ...p,
    isStale: true
  }));

  res.json({
    success: true,
    total: staleOfflineProducts.length,
    products: staleOfflineProducts,
    cached: false,
    isStale: true,
    note: 'کاتالوگ استاندارد آفلاین پسته (Stale Offline Fallback)'
  });
});

// 5. Generate SSO token (Requirement 4: Signed JWT with 3-minute expiry and one-time jti, no prices in URL)
app.post('/api/v1/integration/sso-token', integrationRateLimitMiddleware, (req, res) => {
  const { mobile, name, landName, items } = req.body;
  if (!mobile) {
    return res.status(400).json({ error: 'شماره موبایل کاربر الزامی است.' });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const jwtPayload = {
    jti: crypto.randomUUID(),
    sub: normalizePhone(mobile),
    name: name || 'باغدار گرامی',
    land: landName || 'باغ پسته',
    // Requirement 4: items with ID and quantity only, store calculates actual prices itself
    items: Array.isArray(items) ? items.map((i: any) => ({
      productId: i.productId,
      quantity: i.quantity,
      unit: i.unit
    })) : [],
    iat: nowSec,
    exp: nowSec + 180 // 3 minutes expiration
  };

  const signedJwtToken = createSignedJwt(jwtPayload, JWT_SECRET);
  const storeRedirectUrl = `${storeApiUrl.replace(/\/+$/, '')}/checkout/sso-bridge?token=${signedJwtToken}`;

  res.json({
    success: true,
    token: signedJwtToken,
    redirectUrl: storeRedirectUrl
  });
});

// Start Server
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production' || (isInsideDist && fs.existsSync(path.join(appDir, 'index.html')));
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = isInsideDist ? appDir : path.join(projectRoot, 'dist');
    console.log(`[AgriManage] Serving production static files from: ${distPath}`);

    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath, {
        index: 'index.html',
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.css')) {
            res.setHeader('Content-Type', 'text/css');
          } else if (filePath.endsWith('.js') || filePath.endsWith('.cjs') || filePath.endsWith('.mjs')) {
            res.setHeader('Content-Type', 'application/javascript');
          }
        }
      }));

      // SPA fallback middleware compatible with Express 4 and Express 5 (prevents path-to-regexp wildcard syntax error)
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api')) {
          return next();
        }
        const indexHtml = path.join(distPath, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('فایل index.html در پوشه dist یافت نشد.');
        }
      });
    } else {
      app.get('/', (req, res) => {
        res.send('سامانه فعال است. جهت بارگذاری رابط کاربری وب، لطفاً دستور npm run build را در پوشه repositories/agrimanage اجرا نمایید.');
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pistachio Management Server running on http://localhost:${PORT}`);
  });
}

startServer();
