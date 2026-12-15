import express from 'express';
import { createClient } from '@supabase/supabase-js';
import mysql from 'mysql2/promise';
import type { Pool as MySqlPool, RowDataPacket } from 'mysql2/promise';
import { Pool as PgPool } from 'pg';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { defaultLookupItems } from './defaultLookups';
import { standardStoreProducts, matchProductsForTask } from './storeCatalogService';
import { POSTGRES_BOOTSTRAP_SQL } from './postgresSchemaInit';
import {
  generateVisitRecommendation,
  extractLabSheetFromDocument,
  interpretLabValues,
  formatGeminiError
} from './aiService';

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
app.set('trust proxy', 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'agrimanage_session';

function isAllowedCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    if (reqHost && parsed.host === reqHost) {
      return true;
    }
    const appUrl = process.env.APP_URL?.trim();
    if (appUrl) {
      try {
        if (new URL(appUrl).origin === parsed.origin) return true;
      } catch {
        // ignore invalid APP_URL
      }
    }
    if (parsed.hostname.endsWith('.run.app')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (isAllowedCorsOrigin(origin, reqHost)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true
  })(req, res, next);
});
app.use(express.json({ limit: '50mb' }));
app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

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
  weather_thresholds?: Record<string, any>;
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
    longitude: '57.184',
    priorHistory: {
      lastYearCropStatus: 'سال استراحت (OFF)',
      averageDryYieldKgPerHa: '۱۸۵۰',
      chronicIssues: ['طغیان پسیل پسته', 'شوری خاک و آب'],
      nutritionHistory: 'چالکود زمستانه با کود گاوی پوسیده + سولفات پتاسیم و گوگرد در دی‌ماه سال قبل',
      sprayingHistory: 'دو نوبت سمپاشی علیه پسیل (موونتو و استامی‌پراید) در بهار و تابستان سال گذشته',
      agronomyHistory: 'هرس فرم‌دهی و حذف شاخه‌های خشکیده در بهمن‌ماه؛ بدون تنش آبی شدید',
      generalNotes: 'باغ در بخش غربی کمی بافت سنگین‌تر دارد و نیاز به پایش دوره‌ای شوری و زهکشی دارد.',
      recordedAt: '۱۴۰۴/۰۱/۱۰'
    }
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
    longitude: '57.189',
    priorHistory: {
      lastYearCropStatus: 'سال بار (ON)',
      averageDryYieldKgPerHa: '۲۴۰۰',
      chronicIssues: ['کنه برگ‌خوار / گالی', 'کمبود کلسیم و روی'],
      nutritionHistory: 'تزریق کود کامل ۲۰-۲۰-۲۰ و هیومیک اسید همراه آبیاری قطره‌ای در سال قبل',
      sprayingHistory: 'یک نوبت کنه‌کش و محلول‌پاشی صابون گیاهی در خرداد سال گذشته',
      agronomyHistory: 'هرس سبک زمستانه و کنترل مکانیکی علف‌های هرز انجام شده است.',
      generalNotes: 'پایه‌های UCB1 رشد رویشی بسیار بالایی دارند و در سال بار نیاز به تغذیه منظم کلسیم-بور دارند.',
      recordedAt: '۱۴۰۴/۰۱/۱۲'
    }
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
    waterSourceId: '1',
    analysisDate: '۱۴۰۴/۰۱/۲۰',
    sampleDepth: '۰ تا ۳۰ سانتی‌متر',
    labName: 'آزمایشگاه مرجع خاک و آب رفسنجان',
    testTypes: ['soil', 'leaf'],
    selectedParams: [
      'soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar', 'soilP', 'soilK', 'soilZn',
      'leafN', 'leafP', 'leafRefK', 'leafFe', 'leafZn', 'leafB'
    ],
    soilValues: {
      soilEc: '3.2',
      soilPh: '7.6',
      soilTexture: 'شنی لومی (Sandy Loam)',
      soilTnv: '18.5',
      soilOc: '0.85',
      soilSar: '3.1',
      soilP: '14',
      soilK: '215',
      soilZn: '1.1'
    },
    leafValues: {
      leafN: '2.3',
      leafP: '0.16',
      leafRefK: '1.45',
      leafFe: '92',
      leafZn: '18',
      leafB: '48'
    },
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

const seedUsers = [
  { id: '1', username: 'admin', password: '123', name: 'مدیر کل سامانه باغات پسته', role: 'admin', subscriptionStatus: 'active', subscriptionPlan: 'annual' },
  { id: '2', username: 'operator1', password: '123', name: 'مهندس رمضانی (اپراتور سامانه)', role: 'operator', subscriptionStatus: 'active', subscriptionPlan: 'quarterly' },
  { id: '3', username: 'expert1', password: '123', name: 'دکتر کریمی (متخصص گیاه‌پزشکی پسته)', role: 'expert', subscriptionStatus: 'active', subscriptionPlan: 'annual' },
  { id: '101', username: '09131234567', password: '123', name: 'حاج علی رضایی', role: 'farmer', ownerId: '1', subscriptionStatus: 'trial', subscriptionPlan: 'trial' },
  { id: '102', username: '09129876543', password: '123', name: 'مهندس محمد حسینی', role: 'farmer', ownerId: '2', subscriptionStatus: 'trial', subscriptionPlan: 'trial' },
  { id: '103', username: '09133445566', password: '123', name: 'محمدرضا سلطانی', role: 'farmer', ownerId: '3', subscriptionStatus: 'trial', subscriptionPlan: 'trial' }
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
  lookups: defaultLookupItems,
  weather_thresholds: undefined
};

let localStore: AppDataStore = { ...defaultData };

function loadLocalStore() {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const raw = fs.readFileSync(STORAGE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      localStore = {
        ...defaultData,
        ...parsed,
        users: (parsed.users && parsed.users.length > 0) ? parsed.users : defaultData.users,
        owners: (parsed.owners && parsed.owners.length > 0) ? parsed.owners : (parsed.farmers || defaultData.owners),
        water_sources: (parsed.water_sources && parsed.water_sources.length > 0) ? parsed.water_sources : defaultData.water_sources,
        lands: (parsed.lands && parsed.lands.length > 0) ? parsed.lands : defaultData.lands,
        visits: (parsed.visits && parsed.visits.length > 0) ? parsed.visits : defaultData.visits,
        lab_analyses: (parsed.lab_analyses && parsed.lab_analyses.length > 0) ? parsed.lab_analyses : defaultData.lab_analyses,
        tasks: (parsed.tasks && parsed.tasks.length > 0) ? parsed.tasks : defaultData.tasks,
        messages: (parsed.messages && parsed.messages.length > 0) ? parsed.messages : defaultData.messages,
        op_types: (parsed.op_types && parsed.op_types.length > 0) ? parsed.op_types : defaultData.op_types,
        lookups: (parsed.lookups && parsed.lookups.length > 0) ? parsed.lookups : defaultData.lookups,
        weather_thresholds: parsed.weather_thresholds && typeof parsed.weather_thresholds === 'object' ? parsed.weather_thresholds : undefined,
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

// =========================================================================
// اتصال واقعی به پایگاه‌داده PostgreSQL (اولویت اول) یا MySQL با Fallback خودکار به JSON
// =========================================================================

type ActiveDbEngine = 'postgresql' | 'mysql' | 'json';

interface ColumnMeta {
  dataType: string;
  isNullable: boolean;
  columnDefault: string | null;
}

// جدول‌های مجاز جهت جلوگیری از SQL Injection
const CORE_TABLES: ReadonlyArray<keyof AppDataStore> = [
  'users',
  'owners',
  'water_sources',
  'lands',
  'visits',
  'lab_analyses',
  'tasks',
  'messages',
  'lookups',
  'operations',
  'products',
  'op_types',
  'consultations'
];

// ستون‌های بولی
const BOOLEAN_COLUMNS = new Set([
  'is_active',
  'is_first_login',
  'is_deleted',
  'lab_sample_taken',
  'is_approved',
  'created_offline',
  'farmer_done',
  'is_confirmed',
  'is_read'
]);

// ستون‌های عددی که درایورها برای DECIMAL/NUMERIC ممکن است به صورت رشته برگردانند
const NUMERIC_COLUMNS = new Set([
  'area_hectares',
  'well_depth',
  'planting_year',
  'temperature',
  'humidity',
  'wind_speed',
  'visit_duration_min',
  'photos_taken',
  'soil_ec',
  'soil_ph',
  'soil_tnv',
  'soil_oc',
  'soil_sar',
  'leaf_n',
  'leaf_p',
  'leaf_ref_k',
  'leaf_fe',
  'leaf_zn',
  'leaf_b',
  'display_order',
  'sort_order',
  'version',
  'cost',
  'timestamp'
]);

const JSON_COLUMNS = new Set([
  'prior_history',
  'attachment',
  'test_types',
  'selected_params',
  'water_values',
  'soil_values',
  'leaf_values'
]);

let activeDbEngine: ActiveDbEngine = 'json';
let pgPool: PgPool | null = null;
let mysqlPool: MySqlPool | null = null;
let isPostgresConnected = false;
let isMySQLConnected = false;
let activeDbName: string | null = null;
let dbLastError: string | null = null;
const dbSchemaCache = new Map<string, Map<string, ColumnMeta>>();

function quoteIdent(ident: string, engine: 'postgresql' | 'mysql'): string {
  return engine === 'postgresql' ? `"${ident}"` : `\`${ident}\``;
}

function isBcryptHash(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return /^\$2[aby]\$\d{2}\$/.test(value);
}

function stripSensitiveUserFields(table: keyof AppDataStore, record: Record<string, any>): Record<string, any> {
  if (table !== 'users') return record;
  const cleaned = { ...record };
  delete cleaned.password;
  delete cleaned.passwordHash;
  delete cleaned.password_hash;
  return cleaned;
}

// تبدیل ارقام فارسی/عربی به انگلیسی برای فیلدهای عددی دیتابیس
function toEnglishDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
}

// تبدیل camelCase به snake_case (سازگار با ورودی‌های از پیش snake_case)
function toSnakeCase(key: string): string {
  return key.replace(/([A-Z])/g, '_$1').toLowerCase();
}

// تبدیل snake_case به camelCase
function toCamelCase(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

// فرمت تاریخ برای ستون‌های TIMESTAMP / TIMESTAMPTZ / DATETIME
function formatSqlTimestamp(value: unknown, engine: 'postgresql' | 'mysql'): string | null {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return engine === 'postgresql'
      ? value.toISOString()
      : value.toISOString().slice(0, 19).replace('T', ' ');
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(trimmed)) {
      if (engine === 'postgresql') {
        const parsed = new Date(trimmed.replace(' ', 'T'));
        return !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : trimmed;
      }
      return trimmed.slice(0, 19).replace('T', ' ');
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime()) && /^\d{4}-/.test(trimmed)) {
      return engine === 'postgresql'
        ? parsed.toISOString()
        : parsed.toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  return null;
}

function isTimestampColumnType(dataType: string): boolean {
  return dataType.includes('timestamp') || dataType === 'datetime';
}

function isIntegerColumnType(dataType: string): boolean {
  return ['int', 'integer', 'tinyint', 'smallint', 'mediumint', 'bigint'].includes(dataType);
}

function isDecimalColumnType(dataType: string): boolean {
  return ['decimal', 'numeric', 'float', 'double', 'real', 'double precision'].includes(dataType);
}

// بررسی و ساخت خودکار ساختار جداول در PostgreSQL (با قفل مشاوره‌ای برای جلوگیری از تداخل همزمان ورکرها)
async function loadAndEnsurePostgresSchema(pool: PgPool): Promise<void> {
  const client = await pool.connect();
  const LOCK_ID = 78451239;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

    // ایجاد خودکار تمام جداول پایه در صورت نبود (Idempotent)
    await client.query(POSTGRES_BOOTSTRAP_SQL);

    const fetchColumns = async () => {
      dbSchemaCache.clear();
      const { rows } = await client.query(
        `SELECT table_name, column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public'`
      );
      for (const row of rows) {
        const tableName = String(row.table_name);
        if (!dbSchemaCache.has(tableName)) {
          dbSchemaCache.set(tableName, new Map());
        }
        dbSchemaCache.get(tableName)!.set(String(row.column_name), {
          dataType: String(row.data_type).toLowerCase(),
          isNullable: String(row.is_nullable).toUpperCase() === 'YES',
          columnDefault: row.column_default !== null && row.column_default !== undefined ? String(row.column_default) : null
        });
      }
    };

    await fetchColumns();

    // اطمینان از وجود ستون‌های کلیدی در صورت ایمپورت اسکیمای قدیمی‌تر
    let schemaAltered = false;
    for (const table of CORE_TABLES) {
      const cols = dbSchemaCache.get(table);
      if (!cols) continue;

      if (!cols.has('is_deleted')) {
        try {
          await client.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "is_deleted" BOOLEAN NOT NULL DEFAULT FALSE`);
          schemaAltered = true;
        } catch (err: any) {
          console.warn(`[PostgreSQL] عدم امکان افزودن ستون is_deleted به جدول ${table}:`, err?.message);
        }
      }
      if (!cols.has('version')) {
        try {
          await client.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1`);
          schemaAltered = true;
        } catch (err: any) {
          console.warn(`[PostgreSQL] عدم امکان افزودن ستون version به جدول ${table}:`, err?.message);
        }
      }
      if (!cols.has('updated_at')) {
        try {
          await client.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
          schemaAltered = true;
        } catch (err: any) {
          console.warn(`[PostgreSQL] عدم امکان افزودن ستون updated_at به جدول ${table}:`, err?.message);
        }
      }
      if (table === 'lands' && !cols.has('prior_history')) {
        try {
          await client.query(`ALTER TABLE "lands" ADD COLUMN IF NOT EXISTS "prior_history" JSONB DEFAULT NULL`);
          schemaAltered = true;
        } catch (err: any) {
          console.warn('[PostgreSQL] عدم امکان افزودن ستون prior_history به جدول lands:', err?.message);
        }
      }
      if (table === 'tasks' && !cols.has('operation_type')) {
        try {
          await client.query(`ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "operation_type" VARCHAR(40) DEFAULT NULL`);
          schemaAltered = true;
        } catch (err: any) {
          console.warn('[PostgreSQL] عدم امکان افزودن ستون operation_type به جدول tasks:', err?.message);
        }
      }
      if (table === 'lab_analyses') {
        const extraPgCols: Array<[string, string]> = [
          ['water_source_id', 'VARCHAR(36) DEFAULT NULL'],
          ['sample_depth', 'VARCHAR(80) DEFAULT NULL'],
          ['lab_name', 'VARCHAR(150) DEFAULT NULL'],
          ['test_types', 'JSONB DEFAULT NULL'],
          ['selected_params', 'JSONB DEFAULT NULL'],
          ['water_values', 'JSONB DEFAULT NULL'],
          ['soil_values', 'JSONB DEFAULT NULL'],
          ['leaf_values', 'JSONB DEFAULT NULL'],
          ['attachment', 'JSONB DEFAULT NULL']
        ];
        for (const [colName, colDef] of extraPgCols) {
          if (!cols.has(colName)) {
            try {
              await client.query(`ALTER TABLE "lab_analyses" ADD COLUMN IF NOT EXISTS "${colName}" ${colDef}`);
              schemaAltered = true;
            } catch (err: any) {
              console.warn(`[PostgreSQL] عدم امکان افزودن ستون ${colName} به جدول lab_analyses:`, err?.message);
            }
          }
        }
      }
    }

    if (!dbSchemaCache.has('app_settings')) {
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS "app_settings" (
            "key_name" VARCHAR(100) PRIMARY KEY,
            "value_text" TEXT DEFAULT NULL,
            "description" VARCHAR(255) DEFAULT NULL,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        schemaAltered = true;
      } catch (err: any) {
        console.warn('[PostgreSQL] عدم امکان ساخت جدول app_settings:', err?.message);
      }
    }

    if (schemaAltered) {
      await fetchColumns();
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

// راه‌اندازی Connection Pool دیتابیس PostgreSQL
async function initPostgreSQL(): Promise<boolean> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const hasPgUrl = Boolean(databaseUrl && /^postgres(ql)?:\/\//i.test(databaseUrl));

  const pgDatabase = (process.env.PGDATABASE || process.env.POSTGRES_DATABASE || process.env.POSTGRES_DB || '').trim();
  const pgUser = (process.env.PGUSER || process.env.POSTGRES_USER || '').trim();
  const pgHost = (process.env.PGHOST || process.env.POSTGRES_HOST || 'localhost').trim();
  const pgPortRaw = process.env.PGPORT || process.env.POSTGRES_PORT || '5432';
  const pgPort = parseInt(pgPortRaw, 10);
  const pgPassword = process.env.PGPASSWORD ?? process.env.POSTGRES_PASSWORD ?? '';
  const pgSslMode = (process.env.PGSSL || process.env.PGSSLMODE || '').trim().toLowerCase();

  const hasDiscreteConfig = Boolean(pgDatabase && pgUser);
  if (!hasPgUrl && !hasDiscreteConfig) {
    return false;
  }

  const sslOption =
    pgSslMode === 'true' || pgSslMode === 'require' || pgSslMode === '1'
      ? { rejectUnauthorized: false }
      : undefined;

  let candidatePool: PgPool | null = null;
  try {
    candidatePool = hasPgUrl
      ? new PgPool({
          connectionString: databaseUrl,
          ssl: sslOption,
          max: 10,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000
        })
      : new PgPool({
          host: pgHost,
          port: Number.isFinite(pgPort) ? pgPort : 5432,
          database: pgDatabase,
          user: pgUser,
          password: pgPassword,
          ssl: sslOption,
          max: 10,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000
        });

    const pingRes = await candidatePool.query('SELECT current_database() AS db, version() AS ver');
    const connectedDb = String(pingRes.rows[0]?.db || pgDatabase || 'postgresql');

    await loadAndEnsurePostgresSchema(candidatePool);

    pgPool = candidatePool;
    isPostgresConnected = true;
    activeDbEngine = 'postgresql';
    activeDbName = connectedDb;
    dbLastError = null;
    console.log(`[AgriManage] اتصال به پایگاه‌داده PostgreSQL (${connectedDb}@${pgHost}:${Number.isFinite(pgPort) ? pgPort : 5432}) با موفقیت برقرار شد.`);
    return true;
  } catch (err: any) {
    isPostgresConnected = false;
    dbLastError = err?.message || 'خطا در برقراری ارتباط با PostgreSQL';
    if (candidatePool) {
      try {
        await candidatePool.end();
      } catch {
        // ignore close errors
      }
    }
    pgPool = null;
    console.warn(`[AgriManage] اتصال به PostgreSQL ناموفق بود (${dbLastError})؛ بررسی گزینه جایگزین انجام می‌شود.`);
    return false;
  }
}

// بررسی ساختار جداول موجود در MySQL و افزودن خودکار ستون‌های Soft Delete و Version در صورت نبود
async function loadAndEnsureMySQLSchema(pool: MySqlPool): Promise<void> {
  const fetchColumns = async () => {
    dbSchemaCache.clear();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()`
    );
    for (const row of rows) {
      const tableName = String(row.TABLE_NAME);
      if (!dbSchemaCache.has(tableName)) {
        dbSchemaCache.set(tableName, new Map());
      }
      dbSchemaCache.get(tableName)!.set(String(row.COLUMN_NAME), {
        dataType: String(row.DATA_TYPE).toLowerCase(),
        isNullable: String(row.IS_NULLABLE).toUpperCase() === 'YES',
        columnDefault: row.COLUMN_DEFAULT !== null && row.COLUMN_DEFAULT !== undefined ? String(row.COLUMN_DEFAULT) : null
      });
    }
  };

  await fetchColumns();

  // اطمینان از وجود ستون‌های is_deleted، version و updated_at روی جداول اصلی موجود
  let schemaAltered = false;
  for (const table of CORE_TABLES) {
    const cols = dbSchemaCache.get(table);
    if (!cols) continue;

    if (!cols.has('is_deleted')) {
      try {
        await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0`);
        schemaAltered = true;
      } catch (err: any) {
        console.warn(`[MySQL] عدم امکان افزودن ستون is_deleted به جدول ${table}:`, err?.message);
      }
    }

    if (!cols.has('version')) {
      try {
        await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`version\` INT NOT NULL DEFAULT 1`);
        schemaAltered = true;
      } catch (err: any) {
        console.warn(`[MySQL] عدم امکان افزودن ستون version به جدول ${table}:`, err?.message);
      }
    }

    if (!cols.has('updated_at')) {
      try {
        await pool.query(
          `ALTER TABLE \`${table}\` ADD COLUMN \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`
        );
        schemaAltered = true;
      } catch (err: any) {
        console.warn(`[MySQL] عدم امکان افزودن ستون updated_at به جدول ${table}:`, err?.message);
      }
    }
    if (table === 'lands' && !cols.has('prior_history')) {
      try {
        await pool.query('ALTER TABLE `lands` ADD COLUMN `prior_history` TEXT DEFAULT NULL');
        schemaAltered = true;
      } catch (err: any) {
        console.warn('[MySQL] عدم امکان افزودن ستون prior_history به جدول lands:', err?.message);
      }
    }
    if (table === 'tasks' && !cols.has('operation_type')) {
      try {
        await pool.query('ALTER TABLE `tasks` ADD COLUMN `operation_type` VARCHAR(40) NULL DEFAULT NULL');
        schemaAltered = true;
      } catch (err: any) {
        console.warn('[MySQL] عدم امکان افزودن ستون operation_type به جدول tasks:', err?.message);
      }
    }
    if (table === 'lab_analyses') {
      const extraMysqlCols: Array<[string, string]> = [
        ['water_source_id', 'VARCHAR(36) DEFAULT NULL'],
        ['sample_depth', 'VARCHAR(80) DEFAULT NULL'],
        ['lab_name', 'VARCHAR(150) DEFAULT NULL'],
        ['test_types', 'TEXT DEFAULT NULL'],
        ['selected_params', 'TEXT DEFAULT NULL'],
        ['water_values', 'TEXT DEFAULT NULL'],
        ['soil_values', 'TEXT DEFAULT NULL'],
        ['leaf_values', 'TEXT DEFAULT NULL'],
        ['attachment', 'LONGTEXT DEFAULT NULL']
      ];
      for (const [colName, colDef] of extraMysqlCols) {
        if (!cols.has(colName)) {
          try {
            await pool.query(`ALTER TABLE \`lab_analyses\` ADD COLUMN \`${colName}\` ${colDef}`);
            schemaAltered = true;
          } catch (err: any) {
            console.warn(`[MySQL] عدم امکان افزودن ستون ${colName} به جدول lab_analyses:`, err?.message);
          }
        }
      }
    }
  }

  if (!dbSchemaCache.has('app_settings')) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`app_settings\` (
          \`key_name\` VARCHAR(100) NOT NULL,
          \`value_text\` LONGTEXT NULL DEFAULT NULL,
          \`description\` VARCHAR(255) NULL DEFAULT NULL,
          \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (\`key_name\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      schemaAltered = true;
    } catch (err: any) {
      console.warn('[MySQL] عدم امکان ساخت جدول app_settings:', err?.message);
    }
  }

  if (schemaAltered) {
    await fetchColumns();
  }
}

// راه‌اندازی Connection Pool دیتابیس MySQL با Fallback امن به فایل JSON
async function initMySQL(): Promise<boolean> {
  const host = process.env.MYSQL_HOST?.trim();
  const database = process.env.MYSQL_DATABASE?.trim();
  const user = process.env.MYSQL_USER?.trim();
  const password = process.env.MYSQL_PASSWORD ?? '';
  const port = process.env.MYSQL_PORT ? parseInt(process.env.MYSQL_PORT, 10) : 3306;

  if (!host || !database || !user) {
    return false;
  }

  try {
    const pool = mysql.createPool({
      host,
      port: Number.isFinite(port) ? port : 3306,
      database,
      user,
      password,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      connectTimeout: 5000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000
    });

    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();

    await loadAndEnsureMySQLSchema(pool);

    mysqlPool = pool;
    isMySQLConnected = true;
    activeDbEngine = 'mysql';
    activeDbName = database;
    dbLastError = null;
    console.log(`[AgriManage] اتصال به پایگاه‌داده MySQL (${database}@${host}:${port}) با موفقیت برقرار شد.`);
    return true;
  } catch (err: any) {
    isMySQLConnected = false;
    dbLastError = err?.message || 'خطا در برقراری ارتباط با MySQL';
    if (mysqlPool) {
      try {
        await mysqlPool.end();
      } catch {
        // ignore close errors
      }
      mysqlPool = null;
    }
    console.warn(`[AgriManage] اتصال به MySQL ناموفق بود (${dbLastError})؛ Fallback خودکار به agri_storage.json فعال شد.`);
    return false;
  }
}

// راه‌اندازی یکپارچه دیتابیس (اولویت: PostgreSQL ← MySQL ← JSON Fallback)
async function initDatabase(): Promise<ActiveDbEngine> {
  if (await initPostgreSQL()) {
    return 'postgresql';
  }
  if (await initMySQL()) {
    return 'mysql';
  }
  activeDbEngine = 'json';
  console.log('[AgriManage] متغیرهای پایگاه‌داده (PostgreSQL/MySQL) تنظیم نشده یا در دسترس نیستند؛ ذخیره‌ساز بومی JSON (agri_storage.json) فعال شد.');
  return 'json';
}

// بررسی اینکه آیا جدول مورد نظر در دیتابیس فعال (PostgreSQL یا MySQL) در دسترس است یا خیر
function canUseSqlForTable(table: keyof AppDataStore): boolean {
  if (activeDbEngine === 'postgresql') {
    return Boolean(isPostgresConnected && pgPool && dbSchemaCache.has(table));
  }
  if (activeDbEngine === 'mysql') {
    return Boolean(isMySQLConnected && mysqlPool && dbSchemaCache.has(table));
  }
  return false;
}

// نگاشت نام فیلد ورودی (camelCase یا snake_case) به نام ستون واقعی دیتابیس
function resolveDbColumnName(table: keyof AppDataStore, rawKey: string, cols: Map<string, ColumnMeta>): string | null {
  if (cols.has(rawKey)) return rawKey;

  if (table === 'lookups' && (rawKey === 'order' || rawKey === 'displayOrder')) {
    if (cols.has('display_order')) return 'display_order';
    if (cols.has('sort_order')) return 'sort_order';
    return null;
  }
  if ((table === 'users' || table === 'lands') && rawKey === 'farmerId') {
    return cols.has('owner_id') ? 'owner_id' : null;
  }
  if (table === 'lands' && rawKey === 'area') {
    return cols.has('area_hectares') ? 'area_hectares' : null;
  }
  if (table === 'users' && rawKey === 'password') {
    if (cols.has('password')) return 'password';
    if (cols.has('password_hash')) return 'password_hash';
    return null;
  }

  const snake = toSnakeCase(rawKey);
  if (cols.has(snake)) return snake;

  return null;
}

// پاکسازی و تطبیق نوع داده مقدار ورودی با نوع ستون در PostgreSQL / MySQL
function coerceValueForColumn(
  colName: string,
  rawValue: any,
  meta: ColumnMeta,
  engine: 'postgresql' | 'mysql'
): any {
  if (rawValue === undefined) return undefined;
  if (rawValue === null) return null;

  if (BOOLEAN_COLUMNS.has(colName) || meta.dataType === 'boolean') {
    let boolVal = false;
    if (typeof rawValue === 'boolean') boolVal = rawValue;
    else if (typeof rawValue === 'number') boolVal = rawValue !== 0;
    else if (typeof rawValue === 'string') {
      const lower = rawValue.trim().toLowerCase();
      boolVal = lower === '1' || lower === 'true' || lower === 't' || lower === 'yes';
    }
    return meta.dataType === 'boolean' ? boolVal : (boolVal ? 1 : 0);
  }

  if (meta.dataType === 'jsonb' || meta.dataType === 'json') {
    if (typeof rawValue === 'string') {
      try {
        JSON.parse(rawValue);
        return rawValue;
      } catch {
        return JSON.stringify(rawValue);
      }
    }
    return JSON.stringify(rawValue);
  }

  if (isTimestampColumnType(meta.dataType)) {
    return formatSqlTimestamp(rawValue, engine);
  }

  if (isIntegerColumnType(meta.dataType)) {
    if (rawValue === '') return null;
    const cleaned = typeof rawValue === 'string' ? toEnglishDigits(rawValue).trim() : rawValue;
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  if (isDecimalColumnType(meta.dataType)) {
    if (rawValue === '') return null;
    const cleaned = typeof rawValue === 'string' ? toEnglishDigits(rawValue).trim() : rawValue;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  if (typeof rawValue === 'object') {
    return JSON.stringify(rawValue);
  }

  return String(rawValue);
}

// تبدیل ردیف دیتابیس (snake_case) به آبجکت سازگار با فرانت‌اند (camelCase)
function mapDbRowToClientRecord(table: keyof AppDataStore, row: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};

  for (const [col, val] of Object.entries(row)) {
    if (col === 'is_deleted') {
      continue;
    }

    const camelKey =
      table === 'lookups' && (col === 'display_order' || col === 'sort_order')
        ? 'order'
        : toCamelCase(col);

    if (val === null || val === undefined) {
      continue;
    }

    if (BOOLEAN_COLUMNS.has(col)) {
      result[camelKey] = val === true || val === 1 || val === '1' || val === 't' || val === 'true';
    } else if (NUMERIC_COLUMNS.has(col)) {
      const num = Number(val);
      result[camelKey] = Number.isFinite(num) ? num : val;
    } else if (val instanceof Date) {
      result[camelKey] = val.toISOString();
    } else if (JSON_COLUMNS.has(col) && typeof val === 'string') {
      try {
        result[camelKey] = JSON.parse(val);
      } catch {
        result[camelKey] = col === 'prior_history' ? { generalNotes: val } : val;
      }
    } else if (col === 'latitude' || col === 'longitude') {
      result[camelKey] = String(val);
    } else {
      result[camelKey] = val;
    }
  }

  // حفظ سازگاری با فیلدهای معادل در رابط کاربری
  if (table === 'lands' && !result.title && result.name) {
    result.title = result.name;
  }
  if (table === 'users' && result.ownerId && !result.farmerId) {
    result.farmerId = result.ownerId;
  }

  return result;
}

// تبدیل رکورد ورودی (camelCase یا snake_case) به ستون‌های معتبر دیتابیس
function mapRecordToDbColumns(
  table: keyof AppDataStore,
  record: Record<string, any>,
  isInsert: boolean,
  engine: 'postgresql' | 'mysql'
): Record<string, any> {
  const cols = dbSchemaCache.get(table);
  if (!cols) return {};

  const dbPayload: Record<string, any> = {};

  for (const [rawKey, rawVal] of Object.entries(record || {})) {
    const colName = resolveDbColumnName(table, rawKey, cols);
    if (!colName) continue;
    if (colName === 'updated_at') continue;

    // هش امن کلمه عبور کاربران در دیتابیس
    if (table === 'users' && (colName === 'password' || colName === 'password_hash')) {
      if (!rawVal || String(rawVal).trim() === '') {
        continue;
      }
      const pwdStr = String(rawVal).trim();
      dbPayload[colName] = isBcryptHash(pwdStr) ? pwdStr : bcrypt.hashSync(pwdStr, 10);
      continue;
    }

    const meta = cols.get(colName)!;
    const coerced = coerceValueForColumn(colName, rawVal, meta, engine);

    if (isTimestampColumnType(meta.dataType) && coerced === null) {
      continue;
    }
    if (coerced !== undefined) {
      dbPayload[colName] = coerced;
    }
  }

  // تکمیل مقادیر اجباری (NOT NULL بدون پیش‌فرض) در حالت درج جدید
  if (isInsert) {
    for (const [colName, meta] of cols.entries()) {
      if (colName === 'id' || colName === 'updated_at' || colName === 'is_deleted' || colName === 'version') {
        continue;
      }
      if (!meta.isNullable && meta.columnDefault === null && (dbPayload[colName] === undefined || dbPayload[colName] === null)) {
        if (table === 'users' && (colName === 'password' || colName === 'password_hash')) {
          dbPayload[colName] = bcrypt.hashSync('123', 10);
        } else if (meta.dataType === 'boolean') {
          dbPayload[colName] = false;
        } else if (meta.dataType.includes('char') || meta.dataType === 'text') {
          dbPayload[colName] = '';
        } else if (isIntegerColumnType(meta.dataType) || isDecimalColumnType(meta.dataType)) {
          dbPayload[colName] = 0;
        }
      }
    }
  }

  return dbPayload;
}

// فیلتر رکوردهای فعال (حذف‌نشده) در حالت JSON Fallback
function filterActiveJsonRecords(records: any[]): any[] {
  return (records || []).filter((r: any) => r && r.isDeleted !== true && Number(r.is_deleted) !== 1);
}

// نرمال‌سازی کلیدهای snake_case به camelCase برای ذخیره یکپارچه در JSON Fallback
function normalizeRecordKeysForJson(table: keyof AppDataStore, data: Record<string, any>): Record<string, any> {
  const normalized: Record<string, any> = {};
  for (const [key, val] of Object.entries(data || {})) {
    if (table === 'lookups' && (key === 'display_order' || key === 'sort_order')) {
      normalized.order = val;
    } else if (key.includes('_') && key !== 'is_deleted' && key !== 'updated_at') {
      normalized[toCamelCase(key)] = val;
    } else {
      normalized[key] = val;
    }
  }
  return normalized;
}

// --- توابع لایه دسترسی به داده (PostgreSQL / MySQL با Fallback خودکار به JSON) ---

// خواندن تمام رکوردهای فعال یک جدول (با فیلتر Soft Delete و پشتیبانی اختیاری از since)
async function getTableRows(table: keyof AppDataStore, since?: string, includeSensitive = false): Promise<any[]> {
  if (canUseSqlForTable(table)) {
    const cols = dbSchemaCache.get(table)!;
    const isDeletedMeta = cols.get('is_deleted');
    const orderCol = cols.has('display_order') ? 'display_order' : cols.has('sort_order') ? 'sort_order' : null;

    if (activeDbEngine === 'postgresql' && pgPool) {
      try {
        const conditions: string[] = [];
        const params: any[] = [];

        if (isDeletedMeta) {
          conditions.push(
            isDeletedMeta.dataType === 'boolean'
              ? 'COALESCE("is_deleted", FALSE) = FALSE'
              : 'COALESCE("is_deleted", 0) = 0'
          );
        }
        if (since && cols.has('updated_at')) {
          const formattedSince = formatSqlTimestamp(since, 'postgresql');
          if (formattedSince) {
            params.push(formattedSince);
            conditions.push(`"updated_at" >= $${params.length}`);
          }
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const orderClause = orderCol ? `ORDER BY "${orderCol}" ASC` : '';
        const { rows } = await pgPool.query(
          `SELECT * FROM "${table}" ${whereClause} ${orderClause}`,
          params
        );
        return rows.map((row) => {
          const mapped = mapDbRowToClientRecord(table, row);
          return includeSensitive ? mapped : stripSensitiveUserFields(table, mapped);
        });
      } catch (err: any) {
        console.warn(`[PostgreSQL] خطا در خواندن جدول ${table}؛ بازگشت به JSON:`, err?.message);
      }
    } else if (activeDbEngine === 'mysql' && mysqlPool) {
      try {
        const conditions: string[] = [];
        const params: any[] = [];

        if (isDeletedMeta) {
          conditions.push('COALESCE(`is_deleted`, 0) = 0');
        }
        if (since && cols.has('updated_at')) {
          const formattedSince = formatSqlTimestamp(since, 'mysql');
          if (formattedSince) {
            conditions.push('`updated_at` >= ?');
            params.push(formattedSince);
          }
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const orderClause = orderCol ? `ORDER BY \`${orderCol}\` ASC` : '';
        const [rows] = await mysqlPool.query<RowDataPacket[]>(
          `SELECT * FROM \`${table}\` ${whereClause} ${orderClause}`,
          params
        );
        return rows.map((row) => {
          const mapped = mapDbRowToClientRecord(table, row);
          return includeSensitive ? mapped : stripSensitiveUserFields(table, mapped);
        });
      } catch (err: any) {
        console.warn(`[MySQL] خطا در خواندن جدول ${table}؛ بازگشت به JSON:`, err?.message);
      }
    }
  }

  const jsonRows = filterActiveJsonRecords((localStore as any)[table] || (defaultData as any)[table] || []);
  return includeSensitive ? jsonRows : jsonRows.map((row: any) => stripSensitiveUserFields(table, row));
}

// درج یا به‌روزرسانی رکورد (با مدیریت خودکار updated_at و version)
async function upsertTableRecord(
  table: keyof AppDataStore,
  action: 'insert' | 'update',
  recordId: string,
  rawData: Record<string, any>
): Promise<{ id: string; version: number; updatedAt: string }> {
  const id = String(recordId || rawData?.id || Math.random().toString(36).substring(2, 11));
  const nowIso = new Date().toISOString();

  if (canUseSqlForTable(table) && activeDbEngine === 'postgresql' && pgPool) {
    try {
      const cols = dbSchemaCache.get(table)!;
      const hasVersion = cols.has('version');
      const hasUpdatedAt = cols.has('updated_at');
      const isDeletedMeta = cols.get('is_deleted');
      const falseDeletedLit = isDeletedMeta?.dataType === 'boolean' ? 'FALSE' : '0';
      const falseDeletedVal = isDeletedMeta?.dataType === 'boolean' ? false : 0;

      const existingRes = await pgPool.query(
        hasVersion
          ? `SELECT "id", "version" FROM "${table}" WHERE "id" = $1 LIMIT 1`
          : `SELECT "id" FROM "${table}" WHERE "id" = $1 LIMIT 1`,
        [id]
      );

      const exists = existingRes.rows.length > 0;

      if (exists && action === 'update') {
        const currentVersion = hasVersion ? Number(existingRes.rows[0].version) || 1 : 1;
        const dbPayload = mapRecordToDbColumns(table, rawData, false, 'postgresql');
        delete dbPayload.id;
        delete dbPayload.version;
        delete dbPayload.is_deleted;

        const setParts: string[] = [];
        const params: any[] = [];

        for (const [col, val] of Object.entries(dbPayload)) {
          params.push(val);
          setParts.push(`"${col}" = $${params.length}`);
        }

        if (isDeletedMeta) {
          setParts.push(`"is_deleted" = ${falseDeletedLit}`);
        }
        if (hasUpdatedAt) {
          setParts.push('"updated_at" = NOW()');
        }
        if (hasVersion) {
          setParts.push('"version" = COALESCE("version", 1) + 1');
        }

        if (setParts.length > 0) {
          params.push(id);
          await pgPool.query(`UPDATE "${table}" SET ${setParts.join(', ')} WHERE "id" = $${params.length}`, params);
        }

        return { id, version: currentVersion + 1, updatedAt: nowIso };
      }

      // حالت insert یا upsert در PostgreSQL با ON CONFLICT
      const dbPayload = mapRecordToDbColumns(table, { ...rawData, id }, true, 'postgresql');
      dbPayload.id = id;
      if (isDeletedMeta) {
        dbPayload.is_deleted = falseDeletedVal;
      }
      if (hasVersion) {
        dbPayload.version = Number(rawData?.version) > 0 ? Number(rawData.version) : 1;
      }

      const colNames = Object.keys(dbPayload);
      const placeholders = colNames.map((_, i) => `$${i + 1}`).join(', ');
      const values = colNames.map((c) => dbPayload[c]);

      const updateParts: string[] = [];
      for (const col of colNames) {
        if (col === 'id' || col === 'version' || col === 'is_deleted') continue;
        if (col === 'created_at' && isTimestampColumnType(cols.get(col)?.dataType || '')) continue;
        // اگر در آپدیت کاربر پسورد جدیدی ارسال نشده، پسورد فعلی دیتابیس حفظ شود
        if (table === 'users' && (col === 'password' || col === 'password_hash') && !rawData?.password && !rawData?.password_hash) {
          continue;
        }
        updateParts.push(`"${col}" = EXCLUDED."${col}"`);
      }
      if (isDeletedMeta) {
        updateParts.push(`"is_deleted" = ${falseDeletedLit}`);
      }
      if (hasUpdatedAt) {
        updateParts.push('"updated_at" = NOW()');
      }
      if (hasVersion) {
        updateParts.push(`"version" = COALESCE("${table}"."version", 1) + 1`);
      }

      const conflictClause =
        updateParts.length > 0
          ? `ON CONFLICT ("id") DO UPDATE SET ${updateParts.join(', ')}`
          : 'ON CONFLICT ("id") DO NOTHING';

      const sql = `INSERT INTO "${table}" (${colNames.map((c) => `"${c}"`).join(', ')})
                   VALUES (${placeholders})
                   ${conflictClause}`;

      await pgPool.query(sql, values);
      const nextVersion = exists ? (Number(existingRes.rows[0].version) || 1) + 1 : (Number(dbPayload.version) || 1);
      return { id, version: nextVersion, updatedAt: nowIso };
    } catch (err: any) {
      console.warn(`[PostgreSQL] خطا در ذخیره رکورد در جدول ${table}؛ بازگشت به JSON:`, err?.message);
    }
  } else if (canUseSqlForTable(table) && activeDbEngine === 'mysql' && mysqlPool) {
    try {
      const cols = dbSchemaCache.get(table)!;
      const hasVersion = cols.has('version');
      const hasUpdatedAt = cols.has('updated_at');
      const hasIsDeleted = cols.has('is_deleted');

      const [existingRows] = await mysqlPool.query<RowDataPacket[]>(
        hasVersion
          ? `SELECT \`id\`, \`version\` FROM \`${table}\` WHERE \`id\` = ? LIMIT 1`
          : `SELECT \`id\` FROM \`${table}\` WHERE \`id\` = ? LIMIT 1`,
        [id]
      );

      const exists = existingRows.length > 0;

      if (exists && action === 'update') {
        const currentVersion = hasVersion ? Number(existingRows[0].version) || 1 : 1;
        const dbPayload = mapRecordToDbColumns(table, rawData, false, 'mysql');
        delete dbPayload.id;
        delete dbPayload.version;
        delete dbPayload.is_deleted;

        const setParts: string[] = [];
        const params: any[] = [];

        for (const [col, val] of Object.entries(dbPayload)) {
          setParts.push(`\`${col}\` = ?`);
          params.push(val);
        }

        if (hasIsDeleted) {
          setParts.push('`is_deleted` = 0');
        }
        if (hasUpdatedAt) {
          setParts.push('`updated_at` = CURRENT_TIMESTAMP');
        }
        if (hasVersion) {
          setParts.push('`version` = COALESCE(`version`, 1) + 1');
        }

        if (setParts.length > 0) {
          params.push(id);
          await mysqlPool.query(`UPDATE \`${table}\` SET ${setParts.join(', ')} WHERE \`id\` = ?`, params);
        }

        return { id, version: currentVersion + 1, updatedAt: nowIso };
      }

      const dbPayload = mapRecordToDbColumns(table, { ...rawData, id }, true, 'mysql');
      dbPayload.id = id;
      if (hasIsDeleted) {
        dbPayload.is_deleted = 0;
      }
      if (hasVersion) {
        dbPayload.version = Number(rawData?.version) > 0 ? Number(rawData.version) : 1;
      }

      const colNames = Object.keys(dbPayload);
      const placeholders = colNames.map(() => '?').join(', ');
      const values = colNames.map((c) => dbPayload[c]);

      const updateParts: string[] = [];
      for (const col of colNames) {
        if (col === 'id' || col === 'version' || col === 'is_deleted') continue;
        if (col === 'created_at' && cols.get(col)?.dataType === 'timestamp') continue;
        if (table === 'users' && (col === 'password' || col === 'password_hash') && !rawData?.password && !rawData?.password_hash) {
          continue;
        }
        updateParts.push(`\`${col}\` = VALUES(\`${col}\`)`);
      }
      if (hasIsDeleted) {
        updateParts.push('`is_deleted` = 0');
      }
      if (hasUpdatedAt) {
        updateParts.push('`updated_at` = CURRENT_TIMESTAMP');
      }
      if (hasVersion) {
        updateParts.push('`version` = COALESCE(`version`, 1) + 1');
      }

      const sql = `INSERT INTO \`${table}\` (${colNames.map((c) => `\`${c}\``).join(', ')})
                   VALUES (${placeholders})
                   ON DUPLICATE KEY UPDATE ${updateParts.join(', ')}`;

      await mysqlPool.query(sql, values);
      const nextVersion = exists ? (Number(existingRows[0].version) || 1) + 1 : (Number(dbPayload.version) || 1);
      return { id, version: nextVersion, updatedAt: nowIso };
    } catch (err: any) {
      console.warn(`[MySQL] خطا در ذخیره رکورد در جدول ${table}؛ بازگشت به JSON:`, err?.message);
    }
  }

  // Fallback به فایل JSON با مدیریت version، updatedAt و is_deleted
  const normalizedData = normalizeRecordKeysForJson(table, rawData);
  if (table === 'users' && normalizedData.password && !isBcryptHash(normalizedData.password)) {
    normalizedData.password = bcrypt.hashSync(String(normalizedData.password).trim(), 10);
  }
  const tableArray: any[] = Array.isArray((localStore as any)[table]) ? [...(localStore as any)[table]] : [];
  const idx = tableArray.findIndex((r: any) => String(r.id) === id);

  let nextVersion = 1;
  if (idx >= 0) {
    nextVersion = (Number(tableArray[idx].version) || 1) + 1;
    // حفظ رمز عبور قبلی کاربر اگر در sync جدید ارسال نشده باشد
    const preservedPassword =
      table === 'users' && !normalizedData.password && tableArray[idx].password
        ? { password: tableArray[idx].password }
        : {};
    tableArray[idx] = {
      ...tableArray[idx],
      ...normalizedData,
      ...preservedPassword,
      id,
      isDeleted: false,
      is_deleted: 0,
      version: nextVersion,
      updatedAt: nowIso
    };
  } else {
    nextVersion = Number(normalizedData.version) > 0 ? Number(normalizedData.version) : 1;
    tableArray.unshift({
      ...normalizedData,
      id,
      isDeleted: false,
      is_deleted: 0,
      version: nextVersion,
      updatedAt: nowIso
    });
  }

  (localStore as any)[table] = tableArray;
  saveLocalStore();
  return { id, version: nextVersion, updatedAt: nowIso };
}

// =========================================================================
// همگام‌سازی خودکار باغدار (owners) با حساب کاربری (users)
// =========================================================================

function sanitizePhoneOrNationalId(value: unknown): string {
  if (value === undefined || value === null) return '';
  return toEnglishDigits(String(value)).replace(/\s+/g, '').trim();
}

async function updateOwnerUserIdLink(ownerId: string, userId: string): Promise<void> {
  if (!ownerId || !userId) return;
  if (canUseSqlForTable('owners')) {
    const cols = dbSchemaCache.get('owners');
    if (cols?.has('user_id')) {
      if (activeDbEngine === 'postgresql' && pgPool) {
        await pgPool.query(
          `UPDATE "owners" SET "user_id" = $1, "updated_at" = NOW() WHERE "id" = $2 AND COALESCE("user_id", '') <> $1`,
          [userId, ownerId]
        );
        return;
      }
      if (activeDbEngine === 'mysql' && mysqlPool) {
        await mysqlPool.query(
          `UPDATE \`owners\` SET \`user_id\` = ?, \`updated_at\` = CURRENT_TIMESTAMP WHERE \`id\` = ? AND COALESCE(\`user_id\`, '') <> ?`,
          [userId, ownerId, userId]
        );
        return;
      }
    }
  }
  const ownersArr = Array.isArray(localStore.owners) ? localStore.owners : [];
  const idx = ownersArr.findIndex((o: any) => String(o.id) === ownerId);
  if (idx >= 0 && ownersArr[idx].userId !== userId) {
    ownersArr[idx] = { ...ownersArr[idx], userId };
    saveLocalStore();
  }
}

async function ensureFarmerUserForOwner(ownerRaw: Record<string, any>): Promise<Record<string, any> | null> {
  if (!ownerRaw || !ownerRaw.id) return null;
  const ownerId = String(ownerRaw.id).trim();
  const ownerName = String(ownerRaw.name || '').trim() || 'باغدار';
  const normalizedMobile = sanitizePhoneOrNationalId(ownerRaw.mobile || ownerRaw.phone);
  const normalizedNationalId = sanitizePhoneOrNationalId(ownerRaw.nationalId || ownerRaw.national_id);
  const targetUsername = normalizedMobile || `farmer_${ownerId}`;

  const allUsers = await getTableRows('users', undefined, true);
  const existingUser =
    allUsers.find((u: any) => ownerRaw.userId && String(u.id) === String(ownerRaw.userId)) ||
    allUsers.find((u: any) => String(u.ownerId || u.farmerId || '') === ownerId) ||
    allUsers.find((u: any) => normalizedMobile && String(u.username || '').trim().toLowerCase() === normalizedMobile.toLowerCase());

  if (existingUser) {
    // اگر حساب قبلاً با نقش کارمندی/مدیریتی ثبت شده باشد، نقش آن را تغییر نمی‌دهیم و فقط به باغدار متصل می‌کنیم
    if (existingUser.role && existingUser.role !== 'farmer') {
      if (!existingUser.ownerId) {
        await upsertTableRecord('users', 'update', String(existingUser.id), {
          ownerId
        });
      }
      await updateOwnerUserIdLink(ownerId, String(existingUser.id));
      return stripSensitiveUserFields('users', { ...existingUser, ownerId: existingUser.ownerId || ownerId });
    }

    const usernameTakenByOther = allUsers.some(
      (u: any) =>
        String(u.id) !== String(existingUser.id) &&
        String(u.username || '').trim().toLowerCase() === targetUsername.toLowerCase()
    );

    const nextUsername = usernameTakenByOther ? existingUser.username : targetUsername;
    const needsUpdate =
      existingUser.name !== ownerName ||
      existingUser.username !== nextUsername ||
      String(existingUser.ownerId || '') !== ownerId ||
      existingUser.isActive === false;

    if (needsUpdate) {
      await upsertTableRecord('users', 'update', String(existingUser.id), {
        name: ownerName,
        username: nextUsername,
        role: 'farmer',
        ownerId,
        isActive: true
      });
    }
    await updateOwnerUserIdLink(ownerId, String(existingUser.id));
    return stripSensitiveUserFields('users', {
      ...existingUser,
      name: ownerName,
      username: nextUsername,
      role: 'farmer',
      ownerId,
      isActive: true
    });
  }

  // ایجاد حساب کاربری جدید برای باغدار
  const preferredId = ownerRaw.userId ? String(ownerRaw.userId).trim() : `owner_user_${ownerId}`;
  const candidateId = preferredId.slice(0, 36);
  const idCollision = allUsers.some((u: any) => String(u.id) === candidateId);
  const newUserId = idCollision ? `fu_${crypto.randomBytes(6).toString('hex')}` : candidateId;

  const usernameCollision = allUsers.some(
    (u: any) => String(u.username || '').trim().toLowerCase() === targetUsername.toLowerCase()
  );
  const safeUsername = usernameCollision ? `${targetUsername}_${ownerId.slice(0, 4)}` : targetUsername;

  const now = new Date();
  const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const newUserPayload = {
    id: newUserId,
    username: safeUsername,
    password: normalizedNationalId || '123',
    name: ownerName,
    role: 'farmer',
    ownerId,
    isActive: true,
    isFirstLogin: true,
    subscriptionStatus: 'trial',
    subscriptionPlan: 'trial',
    subscriptionStartsAt: now.toISOString(),
    subscriptionEndsAt: trialEnd.toISOString()
  };

  await upsertTableRecord('users', 'insert', newUserId, newUserPayload);
  await updateOwnerUserIdLink(ownerId, newUserId);
  return stripSensitiveUserFields('users', newUserPayload);
}

async function softDeleteLinkedFarmerUser(ownerId: string): Promise<void> {
  if (!ownerId) return;
  const allUsers = await getTableRows('users');
  const linkedFarmer = allUsers.find(
    (u: any) => u.role === 'farmer' && String(u.ownerId || u.farmerId || '') === String(ownerId)
  );
  if (linkedFarmer) {
    await softDeleteTableRecord('users', String(linkedFarmer.id));
  }
}

async function ensureUsersForAllOwners(): Promise<void> {
  try {
    const [owners, users] = await Promise.all([
      getTableRows('owners'),
      getTableRows('users')
    ]);
    for (const owner of owners) {
      if (!owner || !owner.id) continue;
      const mobile = sanitizePhoneOrNationalId(owner.mobile || owner.phone).toLowerCase();
      const hasLinkedUser = users.some(
        (u: any) =>
          (owner.userId && String(u.id) === String(owner.userId)) ||
          String(u.ownerId || u.farmerId || '') === String(owner.id) ||
          (mobile && String(u.username || '').trim().toLowerCase() === mobile)
      );
      if (!hasLinkedUser || !owner.userId) {
        await ensureFarmerUserForOwner(owner);
      }
    }
  } catch (err: any) {
    console.warn('[Owner-User Sync] خطا در همگام‌سازی خودکار باغداران و کاربران:', err?.message);
  }
}

const LAB_LOOKUP_CATEGORIES = new Set([
  'water_analysis_params',
  'soil_analysis_params',
  'leaf_analysis_params'
]);

async function ensureDefaultLabLookups(): Promise<void> {
  const labDefaults = defaultLookupItems.filter(item => LAB_LOOKUP_CATEGORIES.has(item.category));
  if (labDefaults.length === 0) return;

  try {
    if (canUseSqlForTable('lookups')) {
      const cols = dbSchemaCache.get('lookups')!;
      const orderCol = cols.has('display_order') ? 'display_order' : cols.has('sort_order') ? 'sort_order' : 'display_order';
      const existingIds = new Set<string>();

      if (activeDbEngine === 'postgresql' && pgPool) {
        const { rows } = await pgPool.query('SELECT "id" FROM "lookups"');
        for (const r of rows) existingIds.add(String(r.id));

        const missing = labDefaults.filter(item => !existingIds.has(item.id));
        for (const item of missing) {
          await pgPool.query(
            `INSERT INTO "lookups" ("id", "category", "title", "code", "scientific_name", "description", "recommended_stage", "tag", "is_active", "${orderCol}")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT ("id") DO NOTHING`,
            [
              item.id,
              item.category,
              item.title,
              item.code || null,
              item.scientificName || null,
              item.description || null,
              item.recommendedStage || null,
              item.tag || null,
              item.isActive !== false,
              item.order || 0
            ]
          );
        }
        return;
      }

      if (activeDbEngine === 'mysql' && mysqlPool) {
        const [rows] = await mysqlPool.query<RowDataPacket[]>('SELECT `id` FROM `lookups`');
        for (const r of rows) existingIds.add(String(r.id));

        const missing = labDefaults.filter(item => !existingIds.has(item.id));
        for (const item of missing) {
          await mysqlPool.query(
            `INSERT IGNORE INTO \`lookups\` (\`id\`, \`category\`, \`title\`, \`code\`, \`scientific_name\`, \`description\`, \`recommended_stage\`, \`tag\`, \`is_active\`, \`${orderCol}\`)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.id,
              item.category,
              item.title,
              item.code || null,
              item.scientificName || null,
              item.description || null,
              item.recommendedStage || null,
              item.tag || null,
              item.isActive !== false ? 1 : 0,
              item.order || 0
            ]
          );
        }
        return;
      }
    }

    // JSON Fallback
    const currentLookups = Array.isArray(localStore.lookups) ? [...localStore.lookups] : [];
    const existingIds = new Set(currentLookups.map((l: any) => String(l.id)));
    const missing = labDefaults.filter(item => !existingIds.has(item.id));
    if (missing.length > 0) {
      localStore.lookups = [...currentLookups, ...missing];
      saveLocalStore();
    }
  } catch (err: any) {
    console.warn('[Lab Lookups Seed] خطا در ثبت پارامترهای آزمایشگاهی پیش‌فرض:', err?.message);
  }
}

function mergeMissingLabCategories(rows: any[]): any[] {
  if (!Array.isArray(rows) || rows.length === 0) return defaultData.lookups;
  const presentCategories = new Set(rows.map((r: any) => String(r?.category || '')));
  const extraDefaults = defaultData.lookups.filter(
    item => LAB_LOOKUP_CATEGORIES.has(item.category) && !presentCategories.has(item.category)
  );
  return extraDefaults.length > 0 ? [...rows, ...extraDefaults] : rows;
}

// حذف نرم رکورد (Soft Delete: تنظیم is_deleted = true/1 و بروزرسانی updated_at و version)
async function softDeleteTableRecord(table: keyof AppDataStore, recordId: string): Promise<boolean> {
  const id = String(recordId);
  const nowIso = new Date().toISOString();

  if (canUseSqlForTable(table) && activeDbEngine === 'postgresql' && pgPool) {
    try {
      const cols = dbSchemaCache.get(table)!;
      const setParts: string[] = [];

      const isDeletedMeta = cols.get('is_deleted');
      const isActiveMeta = cols.get('is_active');
      if (isDeletedMeta) {
        setParts.push(isDeletedMeta.dataType === 'boolean' ? '"is_deleted" = TRUE' : '"is_deleted" = 1');
      } else if (isActiveMeta) {
        setParts.push(isActiveMeta.dataType === 'boolean' ? '"is_active" = FALSE' : '"is_active" = 0');
      }
      if (cols.has('updated_at')) {
        setParts.push('"updated_at" = NOW()');
      }
      if (cols.has('version')) {
        setParts.push('"version" = COALESCE("version", 1) + 1');
      }

      if (setParts.length > 0) {
        await pgPool.query(`UPDATE "${table}" SET ${setParts.join(', ')} WHERE "id" = $1`, [id]);
      } else {
        await pgPool.query(`DELETE FROM "${table}" WHERE "id" = $1`, [id]);
      }
      return true;
    } catch (err: any) {
      console.warn(`[PostgreSQL] خطا در حذف نرم رکورد از جدول ${table}؛ بازگشت به JSON:`, err?.message);
    }
  } else if (canUseSqlForTable(table) && activeDbEngine === 'mysql' && mysqlPool) {
    try {
      const cols = dbSchemaCache.get(table)!;
      const setParts: string[] = [];

      if (cols.has('is_deleted')) {
        setParts.push('`is_deleted` = 1');
      } else if (cols.has('is_active')) {
        setParts.push('`is_active` = 0');
      }
      if (cols.has('updated_at')) {
        setParts.push('`updated_at` = CURRENT_TIMESTAMP');
      }
      if (cols.has('version')) {
        setParts.push('`version` = COALESCE(`version`, 1) + 1');
      }

      if (setParts.length > 0) {
        await mysqlPool.query(`UPDATE \`${table}\` SET ${setParts.join(', ')} WHERE \`id\` = ?`, [id]);
      } else {
        await mysqlPool.query(`DELETE FROM \`${table}\` WHERE \`id\` = ?`, [id]);
      }
      return true;
    } catch (err: any) {
      console.warn(`[MySQL] خطا در حذف نرم رکورد از جدول ${table}؛ بازگشت به JSON:`, err?.message);
    }
  }

  // Fallback به Soft Delete روی JSON
  const tableArray: any[] = Array.isArray((localStore as any)[table]) ? [...(localStore as any)[table]] : [];
  (localStore as any)[table] = tableArray.map((r: any) =>
    String(r.id) === id
      ? {
          ...r,
          isDeleted: true,
          is_deleted: 1,
          version: (Number(r.version) || 1) + 1,
          updatedAt: nowIso
        }
      : r
  );
  saveLocalStore();
  return true;
}

// همگام‌سازی کامل آرایه یک جدول (مورد استفاده در رابط وب و صف‌های دسته‌ای)
async function replaceTableSnapshot(table: keyof AppDataStore, records: any[]): Promise<number> {
  if (!Array.isArray(records)) return 0;

  if (canUseSqlForTable(table)) {
    try {
      const incomingIds = new Set<string>();
      for (const rec of records) {
        if (!rec || !rec.id) continue;
        const id = String(rec.id);
        incomingIds.add(id);
        await upsertTableRecord(table, 'update', id, rec);
        if (table === 'owners') {
          await ensureFarmerUserForOwner({ ...rec, id });
        }
      }

      // رکوردهای حذف‌شده در کلاینت به صورت Soft Delete علامت‌گذاری می‌شوند
      const cols = dbSchemaCache.get(table)!;
      const isDeletedMeta = cols.get('is_deleted');
      if (isDeletedMeta) {
        let existingIds: string[] = [];
        if (activeDbEngine === 'postgresql' && pgPool) {
          const cond =
            isDeletedMeta.dataType === 'boolean'
              ? 'COALESCE("is_deleted", FALSE) = FALSE'
              : 'COALESCE("is_deleted", 0) = 0';
          const { rows } = await pgPool.query(`SELECT "id" FROM "${table}" WHERE ${cond}`);
          existingIds = rows.map((r: any) => String(r.id));
        } else if (activeDbEngine === 'mysql' && mysqlPool) {
          const [rows] = await mysqlPool.query<RowDataPacket[]>(
            `SELECT \`id\` FROM \`${table}\` WHERE COALESCE(\`is_deleted\`, 0) = 0`
          );
          existingIds = rows.map((r) => String(r.id));
        }

        for (const existingId of existingIds) {
          if (!incomingIds.has(existingId)) {
            await softDeleteTableRecord(table, existingId);
            if (table === 'owners') {
              await softDeleteLinkedFarmerUser(existingId);
            }
          }
        }
      }
      return records.length;
    } catch (err: any) {
      console.warn(`[${activeDbEngine}] خطا در همگام‌سازی دسته‌ای جدول ${table}؛ بازگشت به JSON:`, err?.message);
    }
  }

  // Fallback به JSON
  const nowIso = new Date().toISOString();
  const prevArray: any[] = Array.isArray((localStore as any)[table]) ? (localStore as any)[table] : [];
  const prevMap = new Map(prevArray.map((r: any) => [String(r.id), r]));
  const incomingIds = new Set<string>();

  const nextArray = records.map((rec: any) => {
    const id = String(rec.id || Math.random().toString(36).substring(2, 11));
    incomingIds.add(id);
    const prev = prevMap.get(id);
    const normalized = normalizeRecordKeysForJson(table, rec);
    if (table === 'users' && normalized.password && !isBcryptHash(normalized.password)) {
      normalized.password = bcrypt.hashSync(String(normalized.password).trim(), 10);
    }
    const preservedPassword =
      table === 'users' && !normalized.password && prev?.password
        ? { password: prev.password }
        : {};
    return {
      ...normalized,
      ...preservedPassword,
      id,
      isDeleted: false,
      is_deleted: 0,
      version: prev ? (Number(prev.version) || 1) + 1 : (Number(rec.version) || 1),
      updatedAt: nowIso
    };
  });

  // حفظ رکوردهای حذف‌شده به شکل Soft Delete در JSON
  for (const prev of prevArray) {
    const prevId = String(prev.id);
    if (!incomingIds.has(prevId)) {
      nextArray.push({
        ...prev,
        isDeleted: true,
        is_deleted: 1,
        version: (Number(prev.version) || 1) + 1,
        updatedAt: nowIso
      });
    }
  }

  (localStore as any)[table] = nextArray;
  saveLocalStore();

  if (table === 'owners') {
    for (const rec of records) {
      if (rec && rec.id) {
        await ensureFarmerUserForOwner({ ...rec, id: String(rec.id) });
      }
    }
    for (const prev of prevArray) {
      const prevId = String(prev.id);
      if (!incomingIds.has(prevId)) {
        await softDeleteLinkedFarmerUser(prevId);
      }
    }
  }

  return records.length;
}

// ثبت لاگ همگام‌سازی در جدول sync_logs
async function recordSyncLog(deviceId: string | undefined, syncType: 'push' | 'pull' | 'full', count: number, clientTime?: string) {
  if (!dbSchemaCache.has('sync_logs')) return;
  try {
    if (activeDbEngine === 'postgresql' && isPostgresConnected && pgPool) {
      await pgPool.query(
        'INSERT INTO "sync_logs" ("device_id", "sync_type", "records_synced", "client_time") VALUES ($1, $2, $3, $4)',
        [deviceId || 'web_client', syncType, count, clientTime || new Date().toISOString()]
      );
    } else if (activeDbEngine === 'mysql' && isMySQLConnected && mysqlPool) {
      await mysqlPool.query(
        'INSERT INTO `sync_logs` (`device_id`, `sync_type`, `records_synced`, `client_time`) VALUES (?, ?, ?, ?)',
        [deviceId || 'web_client', syncType, count, clientTime || new Date().toISOString()]
      );
    }
  } catch {
    // خطای لاگ نباید عملیات سینک را متوقف کند
  }
}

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
  const storageMode =
    activeDbEngine === 'postgresql'
      ? 'postgresql'
      : activeDbEngine === 'mysql'
        ? 'mysql'
        : 'json_fallback';

  res.json({
    database:
      activeDbEngine === 'postgresql'
        ? 'postgresql'
        : activeDbEngine === 'mysql'
          ? 'mysql'
          : isSupabaseConfigured
            ? 'configured'
            : 'local_storage',
    storageMode,
    postgresConnected: isPostgresConnected,
    mysqlConnected: isMySQLConnected,
    activeDatabase: activeDbName || undefined,
    provider:
      activeDbEngine === 'postgresql'
        ? `سامانه مدیریت باغات پسته (متصل به پایگاه‌داده PostgreSQL: ${activeDbName || 'mjzgukzg_agrimanage'})`
        : activeDbEngine === 'mysql'
          ? `سامانه مدیریت باغات پسته (متصل به پایگاه‌داده MySQL: ${activeDbName || 'cPanel'})`
          : 'سامانه مدیریت باغات پسته (ذخیره‌ساز بومی پایدار JSON - حالت Fallback)',
    siteTitle: 'سامانه جامع مدیریت باغات پسته',
    themeColor: '#1a5c2a',
    offlineSupported: true,
    serverTime: new Date().toISOString()
  });
});

function verifyUserPassword(plain: string, stored: unknown): boolean {
  if (!plain || typeof stored !== 'string' || !stored) return false;
  if (isBcryptHash(stored)) {
    return bcrypt.compareSync(plain, stored);
  }
  return plain === stored;
}

interface SessionClaims {
  userId: string;
  role: string;
  ownerId?: string;
  exp: number;
}

function createSignedSessionToken(claims: { userId: string; role: string; ownerId?: string }): string {
  const payload: SessionClaims = {
    userId: String(claims.userId),
    role: String(claims.role),
    ownerId: claims.ownerId ? String(claims.ownerId) : undefined,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySignedSessionToken(token: string): SessionClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionClaims;
    if (!parsed?.userId || !parsed?.role || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function getRequestSession(req: express.Request): SessionClaims | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const claims = verifySignedSessionToken(bearerToken);
    if (claims) return claims;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (isMutating) {
      const hasXrw = String(req.headers['x-requested-with'] || '').toLowerCase() === 'xmlhttprequest';
      const origin = req.headers.origin;
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let sameHostOrigin = false;
      if (origin && reqHost) {
        try {
          sameHostOrigin = new URL(origin).host === reqHost;
        } catch {
          sameHostOrigin = false;
        }
      }
      if (!hasXrw && !sameHostOrigin) {
        return null;
      }
    }
    return verifySignedSessionToken(cookieToken);
  }

  return null;
}

function setSessionCookie(res: express.Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  } as any);
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const session = getRequestSession(req);
  if (!session) {
    return res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد سامانه شوید.' });
  }
  (req as any).sessionUser = session;
  next();
}

function requireRoles(allowedRoles: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const session = getRequestSession(req);
    if (!session) {
      return res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد سامانه شوید.' });
    }
    if (!allowedRoles.includes(session.role)) {
      return res.status(403).json({ error: 'شما مجوز انجام این عملیات را ندارید.' });
    }
    (req as any).sessionUser = session;
    next();
  };
}

function buildPublicUserObject(user: Record<string, any>) {
  return {
    id: String(user.id),
    name: user.name,
    username: user.username,
    role: user.role,
    ownerId: user.ownerId || user.owner_id || user.farmerId || undefined,
    isFirstLogin: Boolean(user.isFirstLogin),
    subscriptionStatus: user.subscriptionStatus || 'none',
    subscriptionPlan: user.subscriptionPlan || null,
    subscriptionStartsAt: user.subscriptionStartsAt || null,
    subscriptionEndsAt: user.subscriptionEndsAt || null
  };
}

// احراز هویت کاربر با PostgreSQL / MySQL و Fallback خودکار به JSON
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'نام کاربری و کلمه عبور الزامی است.' });
  }

  const trimmedUsername = toEnglishDigits(String(username)).trim();
  const trimmedPassword = toEnglishDigits(String(password)).trim();
  let user: any = null;

  const findUserInJson = () =>
    filterActiveJsonRecords(localStore.users || []).find(
      (u: any) =>
        String(u.username || '').toLowerCase() === trimmedUsername.toLowerCase() &&
        verifyUserPassword(trimmedPassword, u.password || u.passwordHash) &&
        u.isActive !== false &&
        Number(u.is_active) !== 0
    );

  // ۱. احراز هویت از PostgreSQL
  if (canUseSqlForTable('users') && activeDbEngine === 'postgresql' && pgPool) {
    try {
      const cols = dbSchemaCache.get('users')!;
      const extraConds: string[] = [];
      const isDeletedMeta = cols.get('is_deleted');
      const isActiveMeta = cols.get('is_active');

      if (isDeletedMeta) {
        extraConds.push(
          isDeletedMeta.dataType === 'boolean'
            ? 'COALESCE("is_deleted", FALSE) = FALSE'
            : 'COALESCE("is_deleted", 0) = 0'
        );
      }
      if (isActiveMeta) {
        extraConds.push(
          isActiveMeta.dataType === 'boolean'
            ? 'COALESCE("is_active", TRUE) = TRUE'
            : 'COALESCE("is_active", 1) = 1'
        );
      }

      const extraWhere = extraConds.length > 0 ? ` AND ${extraConds.join(' AND ')}` : '';
      const { rows } = await pgPool.query(
        `SELECT * FROM "users" WHERE LOWER("username") = LOWER($1)${extraWhere} LIMIT 1`,
        [trimmedUsername]
      );

      if (rows.length > 0) {
        const storedPwd = rows[0].password ?? rows[0].password_hash;
        if (verifyUserPassword(trimmedPassword, storedPwd)) {
          user = mapDbRowToClientRecord('users', rows[0]);
          // ارتقای خودکار رمزهای قدیمی به هش bcrypt در PostgreSQL
          if (typeof storedPwd === 'string' && !isBcryptHash(storedPwd)) {
            const pwdCol = cols.has('password') ? 'password' : cols.has('password_hash') ? 'password_hash' : null;
            if (pwdCol) {
              const hashed = bcrypt.hashSync(trimmedPassword, 10);
              pgPool.query(`UPDATE "users" SET "${pwdCol}" = $1 WHERE "id" = $2`, [hashed, rows[0].id]).catch(() => {});
            }
          }
        }
      }
    } catch (err: any) {
      console.warn('[PostgreSQL] خطا در احراز هویت از PostgreSQL؛ بازگشت به JSON:', err?.message);
      user = findUserInJson();
    }
  } else if (canUseSqlForTable('users') && activeDbEngine === 'mysql' && mysqlPool) {
    // ۲. احراز هویت از MySQL
    try {
      const cols = dbSchemaCache.get('users')!;
      const extraConds: string[] = [];
      if (cols.has('is_deleted')) extraConds.push('COALESCE(`is_deleted`, 0) = 0');
      if (cols.has('is_active')) extraConds.push('COALESCE(`is_active`, 1) = 1');

      const extraWhere = extraConds.length > 0 ? ` AND ${extraConds.join(' AND ')}` : '';
      const [rows] = await mysqlPool.query<RowDataPacket[]>(
        `SELECT * FROM \`users\` WHERE LOWER(\`username\`) = LOWER(?)${extraWhere} LIMIT 1`,
        [trimmedUsername]
      );

      if (rows.length > 0) {
        const storedPwd = rows[0].password ?? rows[0].password_hash;
        if (verifyUserPassword(trimmedPassword, storedPwd)) {
          user = mapDbRowToClientRecord('users', rows[0]);
        }
      }
    } catch (err: any) {
      console.warn('[MySQL] خطا در احراز هویت از MySQL؛ بازگشت به JSON:', err?.message);
      user = findUserInJson();
    }
  } else {
    // ۳. حالت Fallback به فایل JSON
    user = findUserInJson();
  }

  if (!user) {
    return res.status(401).json({ error: 'نام کاربری یا کلمه عبور اشتباه است.' });
  }

  const publicUser = buildPublicUserObject(user);
  const token = createSignedSessionToken({
    userId: publicUser.id,
    role: publicUser.role,
    ownerId: publicUser.ownerId
  });
  setSessionCookie(res, token);

  res.json({
    success: true,
    token,
    user: publicUser
  });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const session = (req as any).sessionUser as SessionClaims;
  const allUsers = await getTableRows('users');
  const found = allUsers.find((u: any) => String(u.id) === String(session.userId));
  if (!found || found.isActive === false) {
    return res.status(401).json({ error: 'حساب کاربری یافت نشد یا غیرفعال است.' });
  }
  const publicUser = buildPublicUserObject(found);
  const refreshedToken = createSignedSessionToken({
    userId: publicUser.id,
    role: publicUser.role,
    ownerId: publicUser.ownerId
  });
  setSessionCookie(res, refreshedToken);
  res.json({ success: true, token: refreshedToken, user: publicUser });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/'
  } as any);
  res.json({ success: true });
});

app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const session = (req as any).sessionUser as SessionClaims;
  const { newPassword } = req.body || {};
  const trimmed = typeof newPassword === 'string' ? toEnglishDigits(newPassword).trim() : '';
  if (!trimmed || trimmed.length < 4) {
    return res.status(400).json({ error: 'گذرواژه جدید باید حداقل ۴ کاراکتر باشد.' });
  }

  await upsertTableRecord('users', 'update', session.userId, {
    password: trimmed,
    isFirstLogin: false
  });
  const allUsers = await getTableRows('users');
  const updated = allUsers.find((u: any) => String(u.id) === String(session.userId));
  res.json({
    success: true,
    user: updated ? buildPublicUserObject(updated) : undefined
  });
});

app.get('/api/settings', (req, res) => {
  res.json({
    ...currentSettings,
    hasCustomKey: !!currentSettings.customApiKey,
    customApiKey: currentSettings.customApiKey ? '********' : ''
  });
});

app.post('/api/settings', (req, res) => {
  const { aiEnabled, labExtractionEnabled, provider, customApiKey, clinicAdvisorEnabled } = req.body;
  if (typeof aiEnabled === 'boolean') currentSettings.aiEnabled = aiEnabled;
  if (typeof labExtractionEnabled === 'boolean') currentSettings.labExtractionEnabled = labExtractionEnabled;
  if (provider === 'local_smart' || provider === 'gemini') currentSettings.provider = provider;
  if (typeof clinicAdvisorEnabled === 'boolean') currentSettings.clinicAdvisorEnabled = clinicAdvisorEnabled;
  if (typeof customApiKey === 'string' && customApiKey !== '********') {
    currentSettings.customApiKey = customApiKey.trim();
  }
  res.json({ success: true, settings: { ...currentSettings, customApiKey: currentSettings.customApiKey ? '********' : '' } });
});

const DEFAULT_WEATHER_THRESHOLDS = {
  cultivarPreset: 'ohadi',
  sprayMaxWind: 18,
  sprayMaxTemp: 34,
  sprayMinHumidity: 25,
  frostWarningTemp: 2,
  frostCriticalTemp: -1,
  heatStressTemp: 39,
  fungalHumidityMin: 72,
  effectiveRainMm: 4,
  highEt0Threshold: 5.5,
  chillingMaxTemp: 7.2,
  chillingTargetHours: 800
};

function sanitizeWeatherThresholds(raw: any): typeof DEFAULT_WEATHER_THRESHOLDS {
  const src = raw && typeof raw === 'object' ? raw : {};
  const clampNum = (val: any, fallback: number, min: number, max: number, decimals = 1) => {
    const num = Number(toEnglishDigits(String(val ?? '')));
    if (!Number.isFinite(num)) return fallback;
    const bounded = Math.min(max, Math.max(min, num));
    const factor = Math.pow(10, decimals);
    return Math.round(bounded * factor) / factor;
  };
  const presetRaw = typeof src.cultivarPreset === 'string' ? src.cultivarPreset.trim().slice(0, 40) : DEFAULT_WEATHER_THRESHOLDS.cultivarPreset;
  const allowedPresets = ['ahmad_aghaei', 'ohadi', 'kalleh_ghouchi', 'akbari', 'custom'];
  return {
    cultivarPreset: allowedPresets.includes(presetRaw) ? presetRaw : 'custom',
    sprayMaxWind: clampNum(src.sprayMaxWind, DEFAULT_WEATHER_THRESHOLDS.sprayMaxWind, 8, 35, 0),
    sprayMaxTemp: clampNum(src.sprayMaxTemp, DEFAULT_WEATHER_THRESHOLDS.sprayMaxTemp, 24, 44, 0),
    sprayMinHumidity: clampNum(src.sprayMinHumidity, DEFAULT_WEATHER_THRESHOLDS.sprayMinHumidity, 10, 60, 0),
    frostWarningTemp: clampNum(src.frostWarningTemp, DEFAULT_WEATHER_THRESHOLDS.frostWarningTemp, -5, 8, 1),
    frostCriticalTemp: clampNum(src.frostCriticalTemp, DEFAULT_WEATHER_THRESHOLDS.frostCriticalTemp, -12, 4, 1),
    heatStressTemp: clampNum(src.heatStressTemp, DEFAULT_WEATHER_THRESHOLDS.heatStressTemp, 32, 48, 0),
    fungalHumidityMin: clampNum(src.fungalHumidityMin, DEFAULT_WEATHER_THRESHOLDS.fungalHumidityMin, 50, 95, 0),
    effectiveRainMm: clampNum(src.effectiveRainMm, DEFAULT_WEATHER_THRESHOLDS.effectiveRainMm, 1, 25, 1),
    highEt0Threshold: clampNum(src.highEt0Threshold, DEFAULT_WEATHER_THRESHOLDS.highEt0Threshold, 2, 12, 1),
    chillingMaxTemp: clampNum(src.chillingMaxTemp, DEFAULT_WEATHER_THRESHOLDS.chillingMaxTemp, 2, 12, 1),
    chillingTargetHours: clampNum(src.chillingTargetHours, DEFAULT_WEATHER_THRESHOLDS.chillingTargetHours, 200, 1500, 0)
  };
}

async function readWeatherThresholdsFromDb(): Promise<typeof DEFAULT_WEATHER_THRESHOLDS> {
  if (activeDbEngine === 'postgresql' && pgPool) {
    try {
      const { rows } = await pgPool.query(
        'SELECT "value_text" FROM "app_settings" WHERE "key_name" = $1 LIMIT 1',
        ['weather_thresholds']
      );
      if (rows[0]?.value_text) {
        return sanitizeWeatherThresholds(JSON.parse(String(rows[0].value_text)));
      }
    } catch (err: any) {
      console.warn('[PostgreSQL] خطا در خواندن weather_thresholds:', err?.message);
    }
  } else if (activeDbEngine === 'mysql' && mysqlPool) {
    try {
      const [rows] = await mysqlPool.query<RowDataPacket[]>(
        'SELECT `value_text` FROM `app_settings` WHERE `key_name` = ? LIMIT 1',
        ['weather_thresholds']
      );
      if (rows[0]?.value_text) {
        return sanitizeWeatherThresholds(JSON.parse(String(rows[0].value_text)));
      }
    } catch (err: any) {
      console.warn('[MySQL] خطا در خواندن weather_thresholds:', err?.message);
    }
  }

  if (localStore.weather_thresholds) {
    return sanitizeWeatherThresholds(localStore.weather_thresholds);
  }
  return { ...DEFAULT_WEATHER_THRESHOLDS };
}

async function saveWeatherThresholdsToDb(thresholds: typeof DEFAULT_WEATHER_THRESHOLDS): Promise<void> {
  const serialized = JSON.stringify(thresholds);
  const desc = 'آستانه‌های اقلیمی منطقه‌ای و نیاز سرمایی باغات پسته';

  if (activeDbEngine === 'postgresql' && pgPool) {
    await pgPool.query(
      `INSERT INTO "app_settings" ("key_name", "value_text", "description", "updated_at")
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT ("key_name") DO UPDATE
       SET "value_text" = EXCLUDED."value_text",
           "description" = EXCLUDED."description",
           "updated_at" = NOW()`,
      ['weather_thresholds', serialized, desc]
    );
  } else if (activeDbEngine === 'mysql' && mysqlPool) {
    await mysqlPool.query(
      `INSERT INTO \`app_settings\` (\`key_name\`, \`value_text\`, \`description\`)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
       \`value_text\` = VALUES(\`value_text\`),
       \`description\` = VALUES(\`description\`),
       \`updated_at\` = NOW()`,
      ['weather_thresholds', serialized, desc]
    );
  }

  localStore.weather_thresholds = thresholds;
  saveLocalStore();
}

app.get('/api/weather/thresholds', requireAuth, async (_req, res) => {
  try {
    const thresholds = await readWeatherThresholdsFromDb();
    res.json({ thresholds });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'خطا در دریافت آستانه‌های اقلیمی' });
  }
});

app.post('/api/weather/thresholds', requireRoles(['admin', 'operator', 'expert']), async (req, res) => {
  try {
    const clean = sanitizeWeatherThresholds(req.body?.thresholds || req.body);
    await saveWeatherThresholdsToDb(clean);
    res.json({ success: true, thresholds: clean });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'خطا در ذخیره آستانه‌های اقلیمی' });
  }
});

// دریافت کل داده‌های فعال سامانه (از MySQL و در صورت خطا از JSON)
app.get('/api/data', async (req, res) => {
  try {
    const [
      users,
      owners,
      waterSources,
      lands,
      visits,
      labAnalyses,
      tasks,
      messages,
      operations,
      products,
      opTypes,
      consultations,
      lookups
    ] = await Promise.all([
      getTableRows('users'),
      getTableRows('owners'),
      getTableRows('water_sources'),
      getTableRows('lands'),
      getTableRows('visits'),
      getTableRows('lab_analyses'),
      getTableRows('tasks'),
      getTableRows('messages'),
      getTableRows('operations'),
      getTableRows('products'),
      getTableRows('op_types'),
      getTableRows('consultations'),
      getTableRows('lookups')
    ]);

    let resolvedUsers = users;
    const hasMissingOwnerUser = owners.some((owner: any) => {
      if (!owner || !owner.id) return false;
      const mobile = sanitizePhoneOrNationalId(owner.mobile || owner.phone).toLowerCase();
      return !resolvedUsers.some(
        (u: any) =>
          (owner.userId && String(u.id) === String(owner.userId)) ||
          String(u.ownerId || u.farmerId || '') === String(owner.id) ||
          (mobile && String(u.username || '').trim().toLowerCase() === mobile)
      );
    });
    if (hasMissingOwnerUser) {
      await ensureUsersForAllOwners();
      resolvedUsers = await getTableRows('users');
    }

    // حفظ داده‌های پایه ضروری در صورت خالی بودن جداول اولیه (کاربران / واژگان / انواع عملیات)
    const safeUsers = (resolvedUsers.length > 0 ? resolvedUsers : defaultData.users).map((u: any) =>
      stripSensitiveUserFields('users', u)
    );
    const safeLookups = mergeMissingLabCategories(lookups);
    const safeOpTypes = opTypes.length > 0 ? opTypes : defaultData.op_types;

    res.json({
      users: safeUsers,
      owners,
      farmers: owners, // alias
      waterSources,
      water_sources: waterSources,
      lands,
      visits,
      labAnalyses,
      lab_analyses: labAnalyses,
      tasks,
      messages,
      operations,
      products,
      opTypes: safeOpTypes,
      op_types: safeOpTypes,
      consultations,
      lookups: safeLookups,
      baseTables: safeLookups
    });
  } catch (err: any) {
    console.error('[API /api/data] خطا در بارگذاری داده‌ها؛ بازگشت به JSON:', err?.message);
    res.json({
      users: filterActiveJsonRecords(localStore.users || defaultData.users).map((u: any) =>
        stripSensitiveUserFields('users', u)
      ),
      owners: filterActiveJsonRecords(localStore.owners || defaultData.owners),
      farmers: filterActiveJsonRecords(localStore.owners || defaultData.owners),
      waterSources: filterActiveJsonRecords(localStore.water_sources || defaultData.water_sources),
      water_sources: filterActiveJsonRecords(localStore.water_sources || defaultData.water_sources),
      lands: filterActiveJsonRecords(localStore.lands || defaultData.lands),
      visits: filterActiveJsonRecords(localStore.visits || defaultData.visits),
      labAnalyses: filterActiveJsonRecords(localStore.lab_analyses || defaultData.lab_analyses),
      lab_analyses: filterActiveJsonRecords(localStore.lab_analyses || defaultData.lab_analyses),
      tasks: filterActiveJsonRecords(localStore.tasks || defaultData.tasks),
      messages: filterActiveJsonRecords(localStore.messages || defaultData.messages),
      operations: filterActiveJsonRecords(localStore.operations || []),
      products: filterActiveJsonRecords(localStore.products || []),
      opTypes: filterActiveJsonRecords(localStore.op_types || defaultData.op_types),
      op_types: filterActiveJsonRecords(localStore.op_types || defaultData.op_types),
      consultations: filterActiveJsonRecords(localStore.consultations || []),
      lookups: filterActiveJsonRecords(localStore.lookups || defaultData.lookups),
      baseTables: filterActiveJsonRecords(localStore.lookups || defaultData.lookups)
    });
  }
});

// --- Delta Sync Endpoints (For Mobile App & Web Offline Engine) ---

// ۱. همگام‌سازی PUSH: پردازش صف آفلاین با پشتیبانی از Soft Delete، version و updated_at
app.post('/api/sync/push', async (req, res) => {
  const { queue, deviceId, clientTime } = req.body;
  if (!Array.isArray(queue)) {
    return res.status(400).json({ error: 'فرمت صف همگام‌سازی نامعتبر است.' });
  }

  const appliedIds: string[] = [];
  const failedItems: Array<{ id: string; error: string }> = [];

  for (const item of queue) {
    const { id, table, action, recordId, data } = item || {};
    if (!table || !action) continue;

    const normKey = normalizeTableName(String(table));
    if (!CORE_TABLES.includes(normKey)) {
      failedItems.push({ id: String(id || ''), error: `جدول نامعتبر: ${table}` });
      continue;
    }

    try {
      // پشتیبانی از حالت ارسال آرایه کامل در صف آفلاین رابط وب
      if (Array.isArray(data)) {
        await replaceTableSnapshot(normKey, data);
        if (id) appliedIds.push(id);
        continue;
      }

      const targetId = String(recordId || data?.id || '');

      if (action === 'insert') {
        await upsertTableRecord(normKey, 'insert', targetId, data || {});
        if (normKey === 'owners') {
          await ensureFarmerUserForOwner({ ...(data || {}), id: targetId });
        }
        if (id) appliedIds.push(id);
      } else if (action === 'update') {
        await upsertTableRecord(normKey, 'update', targetId, data || {});
        if (normKey === 'owners') {
          await ensureFarmerUserForOwner({ ...(data || {}), id: targetId });
        }
        if (id) appliedIds.push(id);
      } else if (action === 'delete') {
        if (targetId) {
          await softDeleteTableRecord(normKey, targetId);
          if (normKey === 'owners') {
            await softDeleteLinkedFarmerUser(targetId);
          }
        }
        if (id) appliedIds.push(id);
      }
    } catch (err: any) {
      console.error(`[Sync Push] خطا در پردازش آیتم ${id} جدول ${normKey}:`, err?.message);
      failedItems.push({ id: String(id || ''), error: err?.message || 'خطای ناشناخته' });
    }
  }

  await recordSyncLog(deviceId, 'push', appliedIds.length, clientTime);

  const storageMode = activeDbEngine === 'json' ? 'json_fallback' : activeDbEngine;
  res.json({
    success: failedItems.length === 0,
    appliedIds,
    failedItems: failedItems.length > 0 ? failedItems : undefined,
    storageMode,
    serverTime: new Date().toISOString()
  });
});

// ۲. همگام‌سازی PULL: دریافت تغییرات (با پشتیبانی اختیاری از پارامتر since)
app.get('/api/sync/pull', async (req, res) => {
  const since = typeof req.query.since === 'string' ? req.query.since : undefined;
  const [owners, lands, waterSources, visits, tasks, labAnalyses, lookups, messages] = await Promise.all([
    getTableRows('owners', since),
    getTableRows('lands', since),
    getTableRows('water_sources', since),
    getTableRows('visits', since),
    getTableRows('tasks', since),
    getTableRows('lab_analyses', since),
    getTableRows('lookups', since),
    getTableRows('messages', since)
  ]);

  const storageMode = activeDbEngine === 'json' ? 'json_fallback' : activeDbEngine;
  res.json({
    serverTime: new Date().toISOString(),
    storageMode,
    data: {
      owners,
      lands,
      waterSources,
      visits,
      tasks,
      labAnalyses,
      lookups: mergeMissingLabCategories(lookups),
      messages
    }
  });
});

// همگام‌سازی کامل یک جدول (مورد استفاده رابط وب)
app.post('/api/sync/:table', async (req, res) => {
  const { table } = req.params;
  const data = req.body;
  const normKey = normalizeTableName(table);

  if (!CORE_TABLES.includes(normKey)) {
    return res.status(400).json({ success: false, error: 'نام جدول نامعتبر است.' });
  }

  const count = Array.isArray(data) ? await replaceTableSnapshot(normKey, data) : 0;
  const storageMode = activeDbEngine === 'json' ? 'json_fallback' : activeDbEngine;
  res.json({
    success: true,
    count,
    storageMode
  });
});

// --- Dedicated REST Endpoints for Owners, Users & Mobile Integrations ---

// Owners CRUD (همگام‌سازی خودکار با جدول کاربران در دیتابیس)
app.get('/api/owners', async (req, res) => {
  res.json(await getTableRows('owners'));
});

app.post('/api/owners', requireRoles(['admin', 'operator', 'expert']), async (req, res) => {
  try {
    const rawName = String(req.body?.name || '').trim();
    const rawNationalId = sanitizePhoneOrNationalId(req.body?.nationalId);
    const rawMobile = sanitizePhoneOrNationalId(req.body?.mobile);
    const rawPhone = sanitizePhoneOrNationalId(req.body?.phone);

    if (!rawName || !rawNationalId || !rawMobile) {
      return res.status(400).json({ error: 'نام و نام خانوادگی، کد ملی و شماره همراه باغدار الزامی است.' });
    }

    const existingOwners = await getTableRows('owners');
    const duplicateOwner = existingOwners.find(
      (o: any) => sanitizePhoneOrNationalId(o.mobile) === rawMobile
    );
    if (duplicateOwner) {
      return res.status(409).json({ error: `باغداری با شماره همراه ${rawMobile} قبلاً ثبت شده است.` });
    }

    const newId = String(req.body?.id || '').trim() || `own_${crypto.randomBytes(5).toString('hex')}`;
    const ownerPayload = {
      id: newId,
      name: rawName,
      nationalId: rawNationalId,
      mobile: rawMobile,
      phone: rawPhone || undefined
    };

    const meta = await upsertTableRecord('owners', 'insert', newId, ownerPayload);
    const linkedUser = await ensureFarmerUserForOwner(ownerPayload);
    const freshOwners = await getTableRows('owners');
    const savedOwner = freshOwners.find((o: any) => String(o.id) === newId) || {
      ...ownerPayload,
      userId: linkedUser?.id,
      version: meta.version,
      updatedAt: meta.updatedAt
    };

    res.status(201).json({
      success: true,
      owner: savedOwner,
      user: linkedUser
    });
  } catch (err: any) {
    console.error('[POST /api/owners Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در ثبت اطلاعات باغدار در پایگاه‌داده.' });
  }
});

app.put('/api/owners/:id', requireRoles(['admin', 'operator', 'expert']), async (req, res) => {
  try {
    const { id } = req.params;
    const rawName = String(req.body?.name || '').trim();
    const rawNationalId = sanitizePhoneOrNationalId(req.body?.nationalId);
    const rawMobile = sanitizePhoneOrNationalId(req.body?.mobile);
    const rawPhone = sanitizePhoneOrNationalId(req.body?.phone);

    if (!rawName || !rawNationalId || !rawMobile) {
      return res.status(400).json({ error: 'نام و نام خانوادگی، کد ملی و شماره همراه باغدار الزامی است.' });
    }

    const existingOwners = await getTableRows('owners');
    const duplicateOwner = existingOwners.find(
      (o: any) => String(o.id) !== String(id) && sanitizePhoneOrNationalId(o.mobile) === rawMobile
    );
    if (duplicateOwner) {
      return res.status(409).json({ error: `شماره همراه ${rawMobile} متعلق به باغدار دیگری است.` });
    }

    const currentOwner = existingOwners.find((o: any) => String(o.id) === String(id));
    const ownerPayload = {
      id,
      name: rawName,
      nationalId: rawNationalId,
      mobile: rawMobile,
      phone: rawPhone || undefined,
      userId: currentOwner?.userId || req.body?.userId
    };

    const meta = await upsertTableRecord('owners', 'update', id, ownerPayload);
    const linkedUser = await ensureFarmerUserForOwner(ownerPayload);
    const freshOwners = await getTableRows('owners');
    const savedOwner = freshOwners.find((o: any) => String(o.id) === String(id)) || {
      ...ownerPayload,
      userId: linkedUser?.id || ownerPayload.userId,
      version: meta.version,
      updatedAt: meta.updatedAt
    };

    res.json({
      success: true,
      owner: savedOwner,
      user: linkedUser
    });
  } catch (err: any) {
    console.error('[PUT /api/owners/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در به‌روزرسانی اطلاعات باغدار در پایگاه‌داده.' });
  }
});

app.delete('/api/owners/:id', requireRoles(['admin', 'operator', 'expert']), async (req, res) => {
  try {
    const { id } = req.params;
    await softDeleteTableRecord('owners', id);
    await softDeleteLinkedFarmerUser(id);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[DELETE /api/owners/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در حذف باغدار از پایگاه‌داده.' });
  }
});

// Users CRUD & Subscriptions
app.get('/api/users', requireRoles(['admin', 'operator', 'expert']), async (req, res) => {
  const rows = await getTableRows('users');
  res.json(rows.map((u: any) => stripSensitiveUserFields('users', u)));
});

app.post('/api/users', requireRoles(['admin', 'operator']), async (req, res) => {
  try {
    const {
      id,
      username,
      password,
      name,
      role,
      ownerId,
      isFirstLogin,
      subscriptionStatus,
      subscriptionPlan,
      subscriptionStartsAt,
      subscriptionEndsAt
    } = req.body || {};

    const cleanName = String(name || '').trim();
    const cleanUsername = toEnglishDigits(String(username || '')).trim();
    const cleanPassword = toEnglishDigits(String(password || '')).trim();
    const cleanRole = String(role || 'operator').trim();

    if (!cleanName || !cleanUsername || !cleanPassword) {
      return res.status(400).json({ error: 'نام، نام کاربری و رمز عبور الزامی است.' });
    }
    if (!['admin', 'operator', 'expert', 'farmer', 'lab'].includes(cleanRole)) {
      return res.status(400).json({ error: 'نقش کاربری انتخاب‌شده نامعتبر است.' });
    }

    const session = (req as any).sessionUser as SessionClaims;
    if (cleanRole === 'admin' && session.role !== 'admin') {
      return res.status(403).json({ error: 'فقط مدیر ارشد می‌تواند کاربر مدیر ایجاد کند.' });
    }

    const existingUsers = await getTableRows('users');
    const duplicate = existingUsers.find(
      (u: any) => String(u.username || '').trim().toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ error: `نام کاربری «${cleanUsername}» قبلاً در سامانه ثبت شده است.` });
    }

    const newId = String(id || '').trim() || `usr_${crypto.randomBytes(5).toString('hex')}`;
    const userPayload = {
      id: newId,
      username: cleanUsername,
      password: cleanPassword,
      name: cleanName,
      role: cleanRole,
      ownerId: ownerId || undefined,
      isActive: true,
      isFirstLogin: isFirstLogin !== undefined ? Boolean(isFirstLogin) : true,
      subscriptionStatus: subscriptionStatus || 'none',
      subscriptionPlan: subscriptionPlan || null,
      subscriptionStartsAt: subscriptionStartsAt || null,
      subscriptionEndsAt: subscriptionEndsAt || null
    };

    await upsertTableRecord('users', 'insert', newId, userPayload);
    const freshUsers = await getTableRows('users');
    const saved = freshUsers.find((u: any) => String(u.id) === newId);
    res.status(201).json({
      success: true,
      user: saved ? buildPublicUserObject(saved) : buildPublicUserObject(userPayload)
    });
  } catch (err: any) {
    console.error('[POST /api/users Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در ایجاد حساب کاربری در پایگاه‌داده.' });
  }
});

app.patch('/api/users/:id/subscription', requireRoles(['admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const { subscriptionStatus, subscriptionPlan, subscriptionStartsAt, subscriptionEndsAt } = req.body || {};
    const validStatuses = ['active', 'trial', 'expired', 'none'];
    if (!validStatuses.includes(String(subscriptionStatus))) {
      return res.status(400).json({ error: 'وضعیت اشتراک نامعتبر است.' });
    }

    await upsertTableRecord('users', 'update', id, {
      subscriptionStatus,
      subscriptionPlan: subscriptionPlan || null,
      subscriptionStartsAt: subscriptionStartsAt || null,
      subscriptionEndsAt: subscriptionEndsAt || null
    });

    const freshUsers = await getTableRows('users');
    const updated = freshUsers.find((u: any) => String(u.id) === String(id));
    if (!updated) {
      return res.status(404).json({ error: 'کاربر مورد نظر یافت نشد.' });
    }
    res.json({ success: true, user: buildPublicUserObject(updated) });
  } catch (err: any) {
    console.error('[PATCH /api/users/:id/subscription Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در بروزرسانی اشتراک کاربر.' });
  }
});

app.post('/api/users/:id/reset-password', requireRoles(['admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const nextPassword = toEnglishDigits(String(req.body?.password || '123')).trim() || '123';
    await upsertTableRecord('users', 'update', id, {
      password: nextPassword,
      isFirstLogin: true
    });
    const freshUsers = await getTableRows('users');
    const updated = freshUsers.find((u: any) => String(u.id) === String(id));
    if (!updated) {
      return res.status(404).json({ error: 'کاربر مورد نظر یافت نشد.' });
    }
    res.json({ success: true, user: buildPublicUserObject(updated) });
  } catch (err: any) {
    console.error('[POST /api/users/:id/reset-password Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در بازنشانی رمز عبور کاربر.' });
  }
});

// --- Dedicated REST Endpoints for Mobile & Third-party Integrations ---

// Lands CRUD
app.get('/api/lands', async (req, res) => res.json(await getTableRows('lands')));
app.post('/api/lands', async (req, res) => {
  const newId = req.body.id || Math.random().toString(36).substring(2, 9);
  const meta = await upsertTableRecord('lands', 'insert', newId, { ...req.body, id: newId });
  res.status(201).json({ ...req.body, id: meta.id, version: meta.version, updatedAt: meta.updatedAt });
});
app.put('/api/lands/:id', async (req, res) => {
  const { id } = req.params;
  const meta = await upsertTableRecord('lands', 'update', id, req.body);
  res.json({ success: true, version: meta.version, updatedAt: meta.updatedAt });
});
app.delete('/api/lands/:id', async (req, res) => {
  const { id } = req.params;
  await softDeleteTableRecord('lands', id);
  res.json({ success: true });
});

// Visits CRUD
app.get('/api/visits', async (req, res) => res.json(await getTableRows('visits')));
app.post('/api/visits', async (req, res) => {
  const newId = req.body.id || Math.random().toString(36).substring(2, 9);
  const meta = await upsertTableRecord('visits', 'insert', newId, { ...req.body, id: newId });
  res.status(201).json({ ...req.body, id: meta.id, version: meta.version, updatedAt: meta.updatedAt });
});
app.put('/api/visits/:id', async (req, res) => {
  const { id } = req.params;
  const meta = await upsertTableRecord('visits', 'update', id, req.body);
  res.json({ success: true, version: meta.version, updatedAt: meta.updatedAt });
});

// Tasks CRUD
app.get('/api/tasks', async (req, res) => res.json(await getTableRows('tasks')));
app.post('/api/tasks', async (req, res) => {
  const newId = req.body.id || Math.random().toString(36).substring(2, 9);
  const meta = await upsertTableRecord('tasks', 'insert', newId, { ...req.body, id: newId });
  res.status(201).json({ ...req.body, id: meta.id, version: meta.version, updatedAt: meta.updatedAt });
});
app.put('/api/tasks/:id', async (req, res) => {
  const { id } = req.params;
  const meta = await upsertTableRecord('tasks', 'update', id, req.body);
  res.json({ success: true, version: meta.version, updatedAt: meta.updatedAt });
});

// Helper: نرمال‌سازی و همگام‌سازی دوطرفه فیلدهای آزمایشگاهی (آب، خاک، برگ) با ستون‌های کلاسیک
function parseNullableNumericValue(val: unknown): number | null {
  if (val === undefined || val === null) return null;
  const normalized = toEnglishDigits(String(val)).trim();
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function cleanValueMap(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    const str = toEnglishDigits(String(v)).trim();
    if (str) out[k] = str;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeLabAnalysisPayload(raw: Record<string, any>): Record<string, any> {
  const waterValues = cleanValueMap(raw.waterValues) || {};
  const soilValues = cleanValueMap(raw.soilValues) || {};
  const leafValues = cleanValueMap(raw.leafValues) || {};

  // همگام‌سازی فیلدهای قدیمی خاک و برگ به آبجکت‌های جدید
  const soilLegacyKeys = ['soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar'] as const;
  for (const k of soilLegacyKeys) {
    if (!soilValues[k] && raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
      soilValues[k] = k === 'soilTexture' ? String(raw[k]).trim() : toEnglishDigits(String(raw[k])).trim();
    }
  }
  const leafLegacyKeys = ['leafN', 'leafP', 'leafRefK', 'leafFe', 'leafZn', 'leafB'] as const;
  for (const k of leafLegacyKeys) {
    if (!leafValues[k] && raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
      leafValues[k] = toEnglishDigits(String(raw[k])).trim();
    }
  }

  const validTypes = new Set(['water', 'soil', 'leaf']);
  let testTypes: string[] = Array.isArray(raw.testTypes)
    ? Array.from(new Set(raw.testTypes.map((t: any) => String(t)).filter((t: string) => validTypes.has(t))))
    : [];

  if (testTypes.length === 0) {
    if (Object.keys(waterValues).length > 0) testTypes.push('water');
    if (Object.keys(soilValues).length > 0) testTypes.push('soil');
    if (Object.keys(leafValues).length > 0) testTypes.push('leaf');
  }

  const selectedParams: string[] = Array.isArray(raw.selectedParams)
    ? Array.from(new Set(raw.selectedParams.map((p: any) => String(p).trim()).filter(Boolean)))
    : Array.from(new Set([...Object.keys(waterValues), ...Object.keys(soilValues), ...Object.keys(leafValues)]));

  return {
    id: raw.id ? String(raw.id).trim() : undefined,
    landId: String(raw.landId || '').trim(),
    waterSourceId: raw.waterSourceId ? String(raw.waterSourceId).trim() : null,
    analysisDate: String(raw.analysisDate || '').trim(),
    sampleDepth: raw.sampleDepth ? String(raw.sampleDepth).trim() : null,
    labName: raw.labName ? String(raw.labName).trim() : null,
    testTypes,
    selectedParams,
    waterValues: Object.keys(waterValues).length > 0 ? waterValues : null,
    soilValues: Object.keys(soilValues).length > 0 ? soilValues : null,
    leafValues: Object.keys(leafValues).length > 0 ? leafValues : null,
    soilEc: parseNullableNumericValue(soilValues.soilEc ?? raw.soilEc),
    soilPh: parseNullableNumericValue(soilValues.soilPh ?? raw.soilPh),
    soilTexture: soilValues.soilTexture ? String(soilValues.soilTexture) : raw.soilTexture ? String(raw.soilTexture) : null,
    soilTnv: parseNullableNumericValue(soilValues.soilTnv ?? raw.soilTnv),
    soilOc: parseNullableNumericValue(soilValues.soilOc ?? raw.soilOc),
    soilSar: parseNullableNumericValue(soilValues.soilSar ?? raw.soilSar),
    leafN: parseNullableNumericValue(leafValues.leafN ?? raw.leafN),
    leafP: parseNullableNumericValue(leafValues.leafP ?? raw.leafP),
    leafRefK: parseNullableNumericValue(leafValues.leafRefK ?? raw.leafRefK),
    leafFe: parseNullableNumericValue(leafValues.leafFe ?? raw.leafFe),
    leafZn: parseNullableNumericValue(leafValues.leafZn ?? raw.leafZn),
    leafB: parseNullableNumericValue(leafValues.leafB ?? raw.leafB),
    leafInterpretation: raw.leafInterpretation ? String(raw.leafInterpretation).trim() : null,
    attachment: raw.attachment && typeof raw.attachment === 'object' ? raw.attachment : null
  };
}

// Lab Analyses CRUD
app.get('/api/lab-analyses', requireAuth, async (req, res) => {
  try {
    const session = (req as any).sessionUser as SessionClaims;
    const rows = await getTableRows('lab_analyses');
    if (session.role === 'farmer') {
      const lands = await getTableRows('lands');
      const ownerId = session.ownerId ? String(session.ownerId) : '';
      const allowedLandIds = new Set(
        lands
          .filter((l: any) => String(l.ownerId || l.farmerId || '') === ownerId)
          .map((l: any) => String(l.id))
      );
      return res.json(rows.filter((a: any) => allowedLandIds.has(String(a.landId))));
    }
    res.json(rows);
  } catch (err: any) {
    console.error('[GET /api/lab-analyses Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در دریافت اطلاعات آزمایشگاه.' });
  }
});

app.post('/api/lab-analyses', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const payload = normalizeLabAnalysisPayload(req.body || {});
    if (!payload.landId || !payload.analysisDate) {
      return res.status(400).json({ error: 'انتخاب قطعه باغ و تاریخ آزمایش الزامی است.' });
    }
    const newId = payload.id || `lab_${crypto.randomBytes(5).toString('hex')}`;
    const recordToSave = { ...payload, id: newId };
    const meta = await upsertTableRecord('lab_analyses', 'insert', newId, recordToSave);
    const freshRows = await getTableRows('lab_analyses');
    const saved = freshRows.find((r: any) => String(r.id) === newId) || {
      ...recordToSave,
      version: meta.version,
      updatedAt: meta.updatedAt
    };
    res.status(201).json({ success: true, analysis: saved });
  } catch (err: any) {
    console.error('[POST /api/lab-analyses Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در ثبت برگه آنالیز در پایگاه‌داده.' });
  }
});

app.put('/api/lab-analyses/:id', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { id } = req.params;
    const payload = normalizeLabAnalysisPayload({ ...(req.body || {}), id });
    if (!payload.landId || !payload.analysisDate) {
      return res.status(400).json({ error: 'انتخاب قطعه باغ و تاریخ آزمایش الزامی است.' });
    }
    const meta = await upsertTableRecord('lab_analyses', 'update', id, payload);
    const freshRows = await getTableRows('lab_analyses');
    const saved = freshRows.find((r: any) => String(r.id) === String(id)) || {
      ...payload,
      id,
      version: meta.version,
      updatedAt: meta.updatedAt
    };
    res.json({ success: true, analysis: saved });
  } catch (err: any) {
    console.error('[PUT /api/lab-analyses/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در ویرایش برگه آنالیز در پایگاه‌داده.' });
  }
});

app.delete('/api/lab-analyses/:id', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { id } = req.params;
    await softDeleteTableRecord('lab_analyses', id);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[DELETE /api/lab-analyses/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در حذف برگه آنالیز از پایگاه‌داده.' });
  }
});

// Lookups / Base Tables CRUD
app.get('/api/lookups', async (req, res) => {
  const rows = await getTableRows('lookups');
  res.json(mergeMissingLabCategories(rows));
});

app.post('/api/lookups', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const raw = req.body || {};
    const title = String(raw.title || '').trim();
    const category = String(raw.category || '').trim();
    if (!title || !category) {
      return res.status(400).json({ error: 'عنوان و دسته‌بندی جدول پایه الزامی است.' });
    }
    const newId = String(raw.id || '').trim() || `lookup_${crypto.randomBytes(5).toString('hex')}`;
    const lookupPayload = {
      id: newId,
      category,
      title,
      code: raw.code ? String(raw.code).trim() : null,
      scientificName: raw.scientificName ? String(raw.scientificName).trim() : null,
      tag: raw.tag ? String(raw.tag).trim() : null,
      recommendedStage: raw.recommendedStage ? String(raw.recommendedStage).trim() : null,
      description: raw.description ? String(raw.description).trim() : null,
      isActive: raw.isActive !== false,
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0
    };
    const meta = await upsertTableRecord('lookups', 'insert', newId, lookupPayload);
    const freshRows = await getTableRows('lookups');
    const saved = freshRows.find((r: any) => String(r.id) === newId) || {
      ...lookupPayload,
      version: meta.version,
      updatedAt: meta.updatedAt
    };
    res.status(201).json({ success: true, lookup: saved });
  } catch (err: any) {
    console.error('[POST /api/lookups Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در ثبت آیتم جدید در جدول پایه.' });
  }
});

app.put('/api/lookups/:id', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { id } = req.params;
    const raw = req.body || {};
    const title = String(raw.title || '').trim();
    const category = String(raw.category || '').trim();
    if (!title || !category) {
      return res.status(400).json({ error: 'عنوان و دسته‌بندی جدول پایه الزامی است.' });
    }
    const lookupPayload = {
      id,
      category,
      title,
      code: raw.code ? String(raw.code).trim() : null,
      scientificName: raw.scientificName ? String(raw.scientificName).trim() : null,
      tag: raw.tag ? String(raw.tag).trim() : null,
      recommendedStage: raw.recommendedStage ? String(raw.recommendedStage).trim() : null,
      description: raw.description ? String(raw.description).trim() : null,
      isActive: raw.isActive !== false,
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0
    };
    const meta = await upsertTableRecord('lookups', 'update', id, lookupPayload);
    const freshRows = await getTableRows('lookups');
    const saved = freshRows.find((r: any) => String(r.id) === String(id)) || {
      ...lookupPayload,
      version: meta.version,
      updatedAt: meta.updatedAt
    };
    res.json({ success: true, lookup: saved });
  } catch (err: any) {
    console.error('[PUT /api/lookups/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در بروزرسانی آیتم جدول پایه.' });
  }
});

app.delete('/api/lookups/:id', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { id } = req.params;
    await softDeleteTableRecord('lookups', id);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[DELETE /api/lookups/:id Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در حذف آیتم از جدول پایه.' });
  }
});

app.post('/api/lookups/reset', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    await replaceTableSnapshot('lookups', defaultLookupItems);
    const freshRows = await getTableRows('lookups');
    res.json({ success: true, lookups: mergeMissingLabCategories(freshRows) });
  } catch (err: any) {
    console.error('[POST /api/lookups/reset Error]:', err?.message || err);
    res.status(500).json({ error: 'خطا در بازنشانی جداول پایه به حالت پیش‌فرض.' });
  }
});

// cPanel PostgreSQL / MySQL Schema Download & View Endpoint
app.get('/api/database/sql-schema', (req, res) => {
  const dialect = String(req.query.dialect || 'postgres').toLowerCase();
  try {
    const fileName = dialect === 'mysql' ? 'cpanel_schema.sql' : 'cpanel_postgres_schema.sql';
    const schemaPath = path.join(projectRoot, fileName);
    if (fs.existsSync(schemaPath)) {
      const sqlContent = fs.readFileSync(schemaPath, 'utf8');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(sqlContent);
    }
    if (dialect !== 'mysql') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(POSTGRES_BOOTSTRAP_SQL);
    }
  } catch (e) {
    console.error('Error serving sql schema:', e);
  }
  res.status(404).send('فایل اسکیمای پایگاه داده یافت نشد.');
});

// اعتبارسنجی امن آدرس هاست و پورت دیتابیس پیش از تست اتصال
function validateDbHostAndPort(hostRaw: unknown, portRaw: unknown, defaultPort: number): { host: string; port: number } | { error: string } {
  const host = String(hostRaw || '').trim();
  if (!host || /[\s/\\;@]/.test(host) || host.length > 253) {
    return { error: 'آدرس هاست دیتابیس نامعتبر است.' };
  }
  // جلوگیری از دسترسی به آدرس‌های متادیتای ابری
  if (host === '169.254.169.254' || host.startsWith('169.254.') || host === 'metadata.google.internal') {
    return { error: 'این آدرس هاست مجاز نیست.' };
  }
  const port = portRaw ? Number(portRaw) : defaultPort;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: 'شماره پورت نامعتبر است.' };
  }
  return { host, port };
}

// تست زنده اتصال به پایگاه‌داده PostgreSQL در cPanel
app.post('/api/database/test-postgres', async (req, res) => {
  const { host, port, database, user, password, ssl } = req.body || {};
  if (!host || !database || !user) {
    return res.status(400).json({ success: false, error: 'آدرس هاست، نام دیتابیس و نام‌کاربری الزامی است.' });
  }

  const validated = validateDbHostAndPort(host, port, 5432);
  if ('error' in validated) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  let testPool: PgPool | null = null;
  try {
    testPool = new PgPool({
      host: validated.host,
      port: validated.port,
      database: String(database).trim(),
      user: String(user).trim(),
      password: typeof password === 'string' ? password : '',
      ssl: ssl ? { rejectUnauthorized: false } : undefined,
      max: 1,
      connectionTimeoutMillis: 5000
    });

    const result = await testPool.query('SELECT current_database() AS db, version() AS ver');
    const dbName = result.rows[0]?.db || String(database).trim();
    const versionShort = String(result.rows[0]?.ver || '').split(',')[0] || 'PostgreSQL';

    res.json({
      success: true,
      message: `ارتباط با پایگاه‌داده PostgreSQL (${dbName}@${validated.host}:${validated.port}) با موفقیت برقرار شد. (${versionShort})`
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: `عدم برقراری ارتباط با PostgreSQL: ${err?.message || 'لطفاً نام کاربری، رمز عبور و وضعیت سرویس PostgreSQL روی cPanel را بررسی کنید.'}`
    });
  } finally {
    if (testPool) {
      await testPool.end().catch(() => {});
    }
  }
});

// Test Remote MySQL Connection (Legacy cPanel hosts)
app.post('/api/database/test-mysql', async (req, res) => {
  const { host, port, database, user, password } = req.body || {};
  if (!host || !database || !user) {
    return res.status(400).json({ success: false, error: 'آدرس هاست، نام دیتابیس و نام‌کاربری الزامی است.' });
  }

  const validated = validateDbHostAndPort(host, port, 3306);
  if ('error' in validated) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  try {
    const connection = await mysql.createConnection({
      host: validated.host,
      port: validated.port,
      database: String(database).trim(),
      user: String(user).trim(),
      password: typeof password === 'string' ? password : '',
      connectTimeout: 5000
    });

    await connection.ping();
    await connection.end();

    res.json({
      success: true,
      message: `ارتباط با پایگاه‌داده MySQL هاست (${String(database).trim()}@${validated.host}) با موفقیت برقرار گردید.`
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: `عدم برقراری ارتباط با هاست: ${err?.message || 'لطفاً Remote MySQL را در cPanel فعال کنید.'}`
    });
  }
});

// =========================================================================
// INTERCONNECTION & STORE INTEGRATION APIS (سامانه فروش نهاده‌های کشاورزی)
// =========================================================================

const STORE_INTEGRATION_KEY = process.env.STORE_INTEGRATION_KEY || 'agri_store_secret_2025';
let storeApiUrl = process.env.STORE_API_URL || 'https://shop.avinia.ir';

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

// 1. Integration Status & Documentation
app.get('/api/v1/integration/status', async (req, res) => {
  const [owners, lands, tasks] = await Promise.all([
    getTableRows('owners'),
    getTableRows('lands'),
    getTableRows('tasks')
  ]);
  res.json({
    success: true,
    version: '1.0.0',
    service: 'AgriManage Store Interconnection Engine',
    storeApiUrl,
    isKeyConfigured: true,
    metrics: {
      totalOwners: owners.length,
      totalLands: lands.length,
      totalTasks: tasks.length,
      pendingTasks: tasks.filter((t: any) => !t.farmerDone).length
    },
    endpoints: {
      prescriptions: '/api/v1/integration/prescriptions?mobile=09131234567',
      orderSync: '/api/v1/integration/order-sync (POST)',
      storeCatalog: '/api/v1/store/products',
      ssoHandoff: '/api/v1/integration/sso-token (POST)'
    }
  });
});

// Update Store Integration Settings
app.post('/api/v1/integration/config', (req, res) => {
  const { newStoreUrl } = req.body;
  if (newStoreUrl) {
    storeApiUrl = newStoreUrl.trim();
  }
  res.json({ success: true, storeApiUrl });
});

// 2. Prescriptions endpoint for Store (درخواست سامانه فروش برای خواندن نسخه‌های فعال بر اساس شماره موبایل یا کدملی)
app.get('/api/v1/integration/prescriptions', async (req, res) => {
  const authHeader = req.headers.authorization;
  const queryKey = req.query.apiKey as string;
  const token = authHeader?.replace(/^Bearer\s+/i, '') || queryKey;

  // Simple token authentication check
  if (token && token !== STORE_INTEGRATION_KEY && STORE_INTEGRATION_KEY !== 'agri_store_secret_2025') {
    return res.status(401).json({ success: false, error: 'کلید احراز هویت سرویس فروشگاه نامعتبر است.' });
  }

  const { mobile, nationalId } = req.query;
  if (!mobile && !nationalId) {
    return res.status(400).json({ 
      success: false, 
      error: 'ارسال شماره موبایل (mobile) یا کدملی (nationalId) جهت یافتن باغدار الزامی است.' 
    });
  }

  const normTarget = normalizePhone(mobile as string);
  const [allOwners, allLands, allTasks, allVisits] = await Promise.all([
    getTableRows('owners'),
    getTableRows('lands'),
    getTableRows('tasks'),
    getTableRows('visits')
  ]);

  // Search in owners
  const owner = allOwners.find((o: any) => {
    const oPhone = normalizePhone(o.mobile || o.phone);
    if (normTarget && oPhone && oPhone === normTarget) return true;
    if (nationalId && o.nationalId === nationalId) return true;
    return false;
  });

  if (!owner) {
    return res.status(404).json({
      success: false,
      error: `باغداری با شماره تماس ${mobile || nationalId} در سامانه باغات پسته یافت نشد.`
    });
  }

  // Find farmer lands
  const lands = allLands.filter((l: any) => l.ownerId === owner.id);
  const landMap = new Map(lands.map((l: any) => [l.id, l]));

  // Find active / pending tasks for these lands
  const landIds = new Set(lands.map((l: any) => l.id));
  const activeTasks = allTasks.filter((t: any) => landIds.has(t.landId) && !t.farmerDone);

  // Also include latest visit recommendations
  const recentVisits = allVisits.filter((v: any) => landIds.has(v.landId) && v.expertRecommendation);

  // Build structured prescriptions response - purely agronomic & dynamic
  const prescriptions = activeTasks.map((task: any) => {
    const land = landMap.get(task.landId) || { name: 'قطعه نامشخص', areaHectares: 1 };
    const area = land.areaHectares ? Number(land.areaHectares) : 1;
    const matchedInputs = matchProductsForTask(task, land);

    // Pure technical requirement for store to match against its actual live inventory
    const agronomicNeed = {
      title: task.title,
      category: task.category,
      categoryLabel: task.category === 'pest_control' ? 'آفات و بیماری‌ها' : task.category === 'nutrition' ? 'تغذیه و کوددهی' : 'عملیات باغبانی',
      landAreaHectares: area,
      requiredUnit: task.category === 'nutrition' ? 'کیلوگرم' : 'لیتر',
      recommendedDosePerHectare: task.category === 'nutrition' ? 20 : 2.5,
      totalNetQuantityNeeded: (task.category === 'nutrition' ? 20 : 2.5) * area,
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
      // Matched inputs from store catalog (if available)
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
        recommendedAmount: m.recommendedAmount,
        estimatedCost: m.estimatedCost,
        applicationRatePer1000L: m.product.applicationRatePer1000L,
        inStock: m.product.inStock,
        reason: m.reason
      }))
    };
  });

  res.json({
    success: true,
    farmer: {
      id: owner.id,
      name: owner.name,
      mobile: owner.mobile,
      nationalId: owner.nationalId
    },
    landsCount: lands.length,
    activePrescriptionsCount: prescriptions.length,
    prescriptions,
    recentVisitsSummary: recentVisits.slice(0, 3).map((v: any) => ({
      visitId: v.id,
      visitDate: v.visitDate,
      landName: landMap.get(v.landId)?.name || 'نامشخص',
      recommendation: v.expertRecommendation,
      growthStage: v.growthStage
    }))
  });
});

// 3. Webhook Order Sync (فروشگاه پس از پرداخت فاکتور این اندپوینت را فراخوانی می‌کند)
app.post('/api/v1/integration/order-sync', async (req, res) => {
  const { mobile, orderId, items, totalAmount, landId, date, storeInvoiceNumber } = req.body;

  if (!mobile || !items || !Array.isArray(items)) {
    return res.status(400).json({ success: false, error: 'ارسال شماره موبایل و لیست اقلام سفارش الزامی است.' });
  }

  const normTarget = normalizePhone(mobile);
  const [allOwners, allLands] = await Promise.all([
    getTableRows('owners'),
    getTableRows('lands')
  ]);
  const owner = allOwners.find((o: any) => normalizePhone(o.mobile || o.phone) === normTarget);

  // Find target land
  const lands = owner ? allLands.filter((l: any) => l.ownerId === owner.id) : [];
  const targetLand = lands.find((l: any) => l.id === landId) || lands[0] || { id: '1', name: 'باغ اصلی' };

  const operationRecord = {
    id: 'store_sync_' + (orderId || Date.now()),
    landId: targetLand.id,
    date: date || '۱۴۰۴/۰۲/۲۵',
    typeId: 'store_procurement',
    title: `خرید مستقیم نهاده از فروشگاه (فاکتور #${storeInvoiceNumber || orderId || 'آنلاین'})`,
    description: `خریداری شده توسط ${owner ? owner.name : mobile} - اقلام: ${items.map((i: any) => `${i.name || i.productName} (${i.quantity || i.qty} ${i.unit || 'واحد'})`).join('، ')}`,
    materialsUsed: items.map((i: any) => `${i.name || i.productName}: ${i.quantity || i.qty} ${i.unit || ''} (مبلغ: ${Number(i.price || 0).toLocaleString('fa-IR')} تومان)`).join('\n'),
    cost: Number(totalAmount) || 0
  };

  await upsertTableRecord('operations', 'insert', operationRecord.id, operationRecord);

  res.json({
    success: true,
    message: 'فاکتور خرید نهاده با موفقیت در ثبت هزینه‌های قطعه باغ پسته اعمال گردید.',
    operationId: operationRecord.id,
    landName: targetLand.name || targetLand.title
  });
});

// 4. Products catalog endpoint for UI and testing
app.get('/api/v1/store/products', (req, res) => {
  res.json({
    success: true,
    total: standardStoreProducts.length,
    products: standardStoreProducts
  });
});

// 5. Generate SSO token & Redirect Cart Url
app.post('/api/v1/integration/sso-token', (req, res) => {
  const { mobile, name, landName, items } = req.body;
  if (!mobile) {
    return res.status(400).json({ error: 'شماره موبایل کاربر الزامی است.' });
  }

  const handoffToken = 'sso_' + Buffer.from(JSON.stringify({
    mobile,
    name: name || 'باغدار گرامی',
    land: landName || 'باغ پسته',
    timestamp: Date.now(),
    items: items || []
  })).toString('base64');

  const storeRedirectUrl = `${storeApiUrl.replace(/\/+$/, '')}/checkout/sso-bridge?token=${handoffToken}`;

  res.json({
    success: true,
    token: handoffToken,
    redirectUrl: storeRedirectUrl
  });
});

// ============================================================================
// بخش دستیار هوش مصنوعی اختیاری (Server-Side Gemini API)
// ============================================================================

// ۱. پیشنهاد توصیه تخصصی کارشناسی در بخش بازدیدها بر اساس علائم باغ
app.post('/api/ai/visit-recommendation', async (req, res) => {
  try {
    const {
      land,
      visitData,
      extraSymptoms,
      availablePesticides,
      availableFertilizers,
      imageData,
      imageMimeType
    } = req.body || {};

    if (!visitData || typeof visitData !== 'object') {
      return res.status(400).json({ error: 'اطلاعات فرم بازدید ارسال نشده است.' });
    }

    const result = await generateVisitRecommendation({
      land,
      visitData,
      extraSymptoms,
      availablePesticides,
      availableFertilizers,
      imageData,
      imageMimeType
    });

    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[AI Visit Recommendation Error]:', error?.message || error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

// ۲. استخراج خودکار فیلدهای آزمایش آب، خاک و برگ از تصویر یا PDF برگه آزمایشگاه
app.post('/api/ai/extract-lab-sheet', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { fileData, mimeType, fileName, soilTextureOptions, landInfo } = req.body || {};
    if (!fileData || typeof fileData !== 'string') {
      return res.status(400).json({ error: 'لطفاً فایل تصویر یا PDF برگه آزمایش را انتخاب کنید.' });
    }

    const result = await extractLabSheetFromDocument({
      fileData,
      mimeType,
      fileName,
      soilTextureOptions,
      landInfo
    });

    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[AI Extract Lab Sheet Error]:', error?.message || error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

// ۳. تولید تفسیر و توصیه کودی از روی مقادیر آزمایش آب، خاک و برگ
app.post('/api/ai/interpret-lab', requireRoles(['admin', 'operator', 'expert', 'lab']), async (req, res) => {
  try {
    const { values, landInfo } = req.body || {};
    if (!values || typeof values !== 'object') {
      return res.status(400).json({ error: 'مقادیر آزمایش ارسال نشده است.' });
    }

    const result = await interpretLabValues({ values, landInfo });
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[AI Interpret Lab Error]:', error?.message || error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

// Start Server
async function startServer() {
  // تلاش برای اتصال به PostgreSQL (اولویت اول) یا MySQL پیش از شروع سرویس‌دهی (با Fallback خودکار به JSON)
  await initDatabase();
  // همگام‌سازی خودکار باغداران موجود با جدول کاربران در دیتابیس
  await ensureUsersForAllOwners();
  // درج خودکار پارامترهای استاندارد آزمایش آب، خاک و برگ پسته در جدول lookups
  await ensureDefaultLabLookups();

  const distPath = isInsideDist ? appDir : path.join(projectRoot, 'dist');
  const isProductionRuntime =
    process.env.NODE_ENV === 'production' ||
    (isInsideDist && fs.existsSync(path.join(distPath, 'index.html')));

  if (!isProductionRuntime) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log(`[AgriManage] Serving production static files from: ${distPath}`);

    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath, {
        index: 'index.html',
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.css')) {
            res.setHeader('Content-Type', 'text/css; charset=utf-8');
          } else if (filePath.endsWith('.js') || filePath.endsWith('.cjs') || filePath.endsWith('.mjs')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          }
        }
      }));

      // SPA fallback middleware compatible with Express 4 and Express 5 (never hijacks API routes or missing static assets)
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api')) {
          return next();
        }
        if (
          req.path.startsWith('/assets/') ||
          /\.(js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|json|txt|xml)$/i.test(req.path)
        ) {
          return res.status(404).end();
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
    const modeLabel =
      activeDbEngine === 'postgresql'
        ? `PostgreSQL (${activeDbName || 'mjzgukzg_agrimanage'})`
        : activeDbEngine === 'mysql'
          ? `MySQL (${activeDbName || 'cPanel'})`
          : 'JSON Fallback (agri_storage.json)';
    console.log(`Pistachio Management Server running on http://localhost:${PORT} [${modeLabel}]`);
  });
}

startServer();
