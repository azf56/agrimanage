export type UserRole = 'admin' | 'operator' | 'expert' | 'farmer' | 'lab';

export type SubscriptionStatus = 'active' | 'expired' | 'trial' | 'none';

export interface SubscriptionPlanOption {
  id: string;
  label: string;
  durationDays: number;
  priceToman: number;
  description: string;
  badge?: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  {
    id: 'monthly',
    label: 'اشتراک یک‌ماهه',
    durationDays: 30,
    priceToman: 490000,
    description: 'دسترسی کامل به پایش باغات، دستورالعمل‌های IPM و گفتگو'
  },
  {
    id: 'quarterly',
    label: 'اشتراک سه‌ماهه (فصلی)',
    durationDays: 90,
    priceToman: 1290000,
    description: 'مناسب برای پوشش یک فصل کامل رشد و مبارزه با آفات پسته'
  },
  {
    id: 'semiannual',
    label: 'اشتراک شش‌ماهه',
    durationDays: 180,
    priceToman: 2390000,
    description: 'مدیریت مستمر باغات، آزمایشات خاک و برگ و نسخه نهاده‌ها'
  },
  {
    id: 'annual',
    label: 'اشتراک یک‌ساله',
    durationDays: 365,
    priceToman: 4200000,
    description: 'صرفه‌جویی اقتصادی ویژه به همراه پشتیبانی کامل سال زراعی',
    badge: 'پیشنهاد ویژه'
  }
];

export interface User {
  id: string;
  username: string;
  password?: string;
  name: string;
  role: UserRole;
  ownerId?: string; // Links user account to specific Owner/Farmer record
  farmerId?: string; // Backward compatibility
  isFirstLogin?: boolean;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionPlan?: string | null;
  subscriptionStartsAt?: string | null;
  subscriptionEndsAt?: string | null;
}

export function parseSubscriptionDate(value?: string | null): Date | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
    ? trimmed.replace(' ', 'T')
    : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function hasActiveSubscription(user: User | null | undefined, now: Date = new Date()): boolean {
  if (!user) return false;
  const status = user.subscriptionStatus ?? 'none';
  if (status !== 'active' && status !== 'trial') {
    return false;
  }
  if (!user.subscriptionEndsAt) {
    return true;
  }
  const endDate = parseSubscriptionDate(user.subscriptionEndsAt);
  if (!endDate) {
    return false;
  }
  return endDate.getTime() > now.getTime();
}

export function getEffectiveSubscriptionStatus(user: User | null | undefined, now: Date = new Date()): SubscriptionStatus {
  if (!user) return 'none';
  const status = user.subscriptionStatus ?? 'none';
  if (status === 'expired' || status === 'none') {
    return status;
  }
  if (user.subscriptionEndsAt) {
    const endDate = parseSubscriptionDate(user.subscriptionEndsAt);
    if (!endDate || endDate.getTime() <= now.getTime()) {
      return 'expired';
    }
  }
  return status;
}

export function getSubscriptionPlanLabel(plan?: string | null): string {
  if (!plan) return 'تعیین نشده';
  const found = SUBSCRIPTION_PLANS.find(p => p.id === plan);
  if (found) return found.label;
  if (plan === 'trial') return 'دوره آزمایشی';
  return plan;
}

export interface Owner {
  id: string;
  name: string;
  nationalId: string;
  mobile: string;
  phone?: string;
  userId?: string;
  createdAt?: string;
}

// Backward compatibility alias
export type Farmer = Owner;

export interface WaterSource {
  id: string;
  name: string;
  wellDepth?: number;
  flowRate?: string; // دبی (لیتر بر ثانیه یا اینچ)
  waterEc?: string; // هدایت الکتریکی آب
  waterPh?: string; // پی‌اچ آب
  waterSar?: string; // نسبت جذب سدیم
  latitude?: string | number;
  longitude?: string | number;
  osmUrl?: string;
  wellMapUrl?: string;
}

export interface LandPriorHistory {
  lastYearCropStatus?: string; // سال بار (ON) | سال استراحت (OFF) | نامشخص
  averageDryYieldKgPerHa?: string; // میانگین عملکرد پسته خشک در هکتار (کیلوگرم)
  chronicIssues?: string[]; // سابقه آفات، بیماری‌ها و تنش‌های مزمن
  nutritionHistory?: string; // سابقه کوددهی و چالکود قبلی
  sprayingHistory?: string; // سابقه سمپاشی و مبارزه قبلی
  agronomyHistory?: string; // سابقه هرس، پیوند، شخم و تنش آبی
  generalNotes?: string; // توضیحات تکمیلی باغدار در بدو ثبت‌نام
  recordedAt?: string; // تاریخ ثبت سابقه اولیه
}

export interface Land {
  id: string;
  name: string; // or title
  title?: string;
  areaHectares: number;
  area?: number; // compat
  ownerId: string;
  farmerId?: string; // compat
  waterSourceId?: string;
  pistachioRootstock: string; // رقم یا پایه پسته: اکبری، کله‌قوچی، احمدآقایی، فندقی، بادامی، UCB1 و...
  plantingYear?: number; // سال احداث یا پیوند
  irrigationSystem: string; // قطره‌ای، غرقابی، بابلر، نواری و...
  irrigationPeriod: string; // مدار آبیاری (مثلاً ۲۴ روزه، ۳۰ روزه)
  latitude?: string | number;
  longitude?: string | number;
  osmUrl?: string;
  googleMapUrl?: string;
  location?: string;
  cropType?: string;
  priorHistory?: LandPriorHistory; // سابقه قبلی باغ در بدو ثبت‌نام
}

export interface Visit {
  id: string;
  landId: string;
  visitDate: string;
  cropYearStatus?: string; // سال بار / سال استراحت (ON / OFF)
  growthStage?: string; // مرحله رشدی: تورم جوانه، ارزنو، پر شدن مغز، خندانی، پس از برداشت و...

  // آفات حشره‌ای
  psyllid?: string; // پسیل معمولی پسته
  psyllaDensity?: string; // تراکم پسیل (تعداد پوره یا حشره کامل در برگ)
  stinkbugStatus?: string; // سن‌های پسته (سن سبز و...)
  twigBorerStatus?: string; // سرشاخه‌خوار پسته
  seedWaspStatus?: string; // زنبور مغزخوار پسته
  trunkBorerStatus?: string; // تنه‌خوار (سوسک چوب‌خوار)
  leopardMothStatus?: string; // کرم خراط
  carobMothStatus?: string; // کرم گلوگاه / پروانه میوه
  scaleInsectStatus?: string; // شپشک‌های سپردار
  gallAphidStatus?: string; // شته‌های گال‌ساز
  aphidStatus?: string; // سازگاری با نسخه‌های قبلی
  leafminerStatus?: string; // سازگاری با نسخه‌های قبلی
  otherPests?: string;

  // کنه‌ها
  spiderMiteStatus?: string; // کنه تارعنکبوتی
  otherFolivorousMitesStatus?: string; // سایر کنه‌های برگ‌خوار
  miteStatus?: string; // سازگاری با نسخه‌های قبلی

  // بیماری‌های قارچی
  verticilliumStatus?: string; // پژمردگی ورتیسیلیومی
  gummosis?: string; // پوسیدگی ریشه و طوقه (گموز)
  dieback?: string; // سرشاخه‌خشکیدگی / بوتریوسفاریا
  alternariaStatus?: string; // لکه برگی آلترناریایی (لکه سیاه)
  aspergillusStatus?: string; // آلودگی آسپرژیلوسی میوه (خطر آفلاتوکسین)
  septoriaStatus?: string; // لکه برگی سپتوریایی
  armillariaStatus?: string; // پوسیدگی آرمیلاریایی ریشه
  powderyMildewStatus?: string; // سفیدک سطحی
  botrytisStatus?: string; // سازگاری
  rootRotStatus?: string; // سازگاری

  // بیماری‌های باکتریایی
  bacterialBlightStatus?: string; // سوختگی باکتریایی
  crownGallStatus?: string; // سرطان طوقه (گال طوقه)
  cankerStatus?: string; // سازگاری

  // فیتوپلاسما و ویروس
  witchesBroomStatus?: string; // جاروک پسته (جارو جادویی / بوته‌ای شدن سرشاخه)

  // نماتدها
  rootKnotNematodeStatus?: string; // نماتد ریشه‌گره

  // ناهنجاری‌های غیرزنده
  salinityInjury?: string; // شوری خاک و آب
  springFrostStatus?: string; // سرمازدگی بهاره
  blankingAndNonSplittingStatus?: string; // پوکی و خندانی نشدن
  zincBoronDeficiencyStatus?: string; // کمبود روی (روزت) و بور
  sunburnStatus?: string; // آفتاب‌سوختگی
  windDamage?: string; // آسیب باد

  // وضعیت درخت
  treeVigor?: string; // شادابی و رشد رویشی
  fruitLoad?: string; // بار محصول (عالی، متوسط، کم)
  earlySplitting?: string; // زودخندانی
  blankingRate?: string; // پوکی میوه

  // تغذیه و آبیاری
  irrigationStatus?: string;
  soilMoisture?: string; // رطوبت خاک
  nutrientDeficiency?: string; // کمبودهای تغذیه‌ای
  weedStatus?: string; // علف هرز

  // اطلاعات هواشناسی در زمان بازدید
  temperature?: number | string; // دما (°C)
  humidity?: number | string; // رطوبت نسبی (%)
  windSpeed?: number | string; // سرعت باد (km/h)
  weatherCondition?: string; // وضعیت آب و هوا (آفتابی، نیمه ابری، ابری، بارانی و...)

  // اطلاعات تکمیلی
  visitDurationMin?: number;
  photosTaken?: number;
  ipmApplied?: string; // اقدامات IPM اجرا شده
  labSampleTaken?: boolean; // آیا نمونه‌برداری آزمایشگاهی شد؟
  nextVisitDate?: string; // تاریخ بازدید بعدی
  privateNote?: string; // یادداشت محرمانه کارشناس

  // توصیه و تایید
  expertRecommendation?: string; // توصیه تخصصی کارشناس
  isApproved: boolean; // تایید توسط مدیر / سرکارشناس
  convertedToTaskId?: string; // شناسه دستورالعمل صادر شده از این توصیه
  convertedAt?: string; // تاریخ تبدیل به دستورالعمل
}

export type LabTestType = 'water' | 'soil' | 'leaf';

export interface LabAnalysis {
  id: string;
  landId: string;
  waterSourceId?: string;
  analysisDate: string;
  sampleDepth?: string; // عمق نمونه‌برداری خاک (مثلاً 0-30 یا 30-60 سانتی‌متر)
  labName?: string; // نام آزمایشگاه مرجع
  testTypes?: LabTestType[]; // انواع آزمایش انجام شده: آب، خاک، برگ
  selectedParams?: string[]; // کلید پارامترهای انتخاب‌شده برای این آزمایش
  waterValues?: Record<string, string | number>; // مقادیر کامل آزمایش آب (15 پارامتر)
  soilValues?: Record<string, string | number>; // مقادیر کامل آزمایش خاک (21 پارامتر)
  leafValues?: Record<string, string | number>; // مقادیر کامل آزمایش برگ (13 پارامتر)
  
  // آنالیز خاک (فیلدهای اصلی برای سازگاری با نسخه‌های قبلی و گزارش‌ها)
  soilEc?: string | number;
  soilPh?: string | number;
  soilTexture?: string; // بافت خاک: شنی، لومی، رسی و...
  soilTnv?: string | number; // درصد کربنات کلسیم معادل (آهک کل)
  soilOc?: string | number; // درصد کربن آلی
  soilSar?: string | number; // نسبت جذب سدیم خاک

  // آنالیز برگ (فیلدهای اصلی برای سازگاری با نسخه‌های قبلی و گزارش‌ها)
  leafN?: string | number; // ازت برگ %
  leafP?: string | number; // فسفر %
  leafRefK?: string | number; // پتاسیم %
  leafFe?: string | number; // آهن ppm
  leafZn?: string | number; // روی ppm
  leafB?: string | number; // بور ppm
  
  leafInterpretation?: string; // تفسیر نتایج آزمایش
  attachment?: TestAttachment;
}

// Backward compatibility interfaces
export interface TestAttachment {
  name: string;
  data: string; // base64
  type: string; // mime type
}

export type SoilTest = LabAnalysis;
export type WaterTest = WaterSource;
export type PlantTest = LabAnalysis;

export type TaskCategory = 'pest_control' | 'nutrition' | 'agronomy';

export type PistachioOperationType =
  | 'spraying'
  | 'irrigation'
  | 'nutrition'
  | 'pruning_winter'
  | 'general';

export type CalendarOperationFilter =
  | 'all'
  | 'spraying'
  | 'irrigation'
  | 'nutrition'
  | 'pruning_winter'
  | 'climate_risk';

export interface AgroClimateThresholds {
  cultivarPreset: string;
  sprayMaxWind: number;       // km/h (default 18)
  sprayMaxTemp: number;       // °C (default 34)
  sprayMinHumidity: number;   // % (default 25)
  frostWarningTemp: number;   // °C (default 2)
  frostCriticalTemp: number;  // °C (default -1)
  heatStressTemp: number;     // °C (default 39)
  fungalHumidityMin: number;  // % (default 72)
  effectiveRainMm: number;    // mm (default 4)
  highEt0Threshold: number;   // mm/day (default 5.5)
  chillingMaxTemp: number;    // °C (default 7.2)
  chillingTargetHours: number; // hours (default 800)
}

export const DEFAULT_AGRO_THRESHOLDS: AgroClimateThresholds = {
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

export interface Task {
  id: string;
  landId: string;
  visitId?: string;
  sourceRecommendation?: string; // متن توصیه کارشناسی اصلی
  visitDate?: string; // تاریخ بازدید مبدا
  category: TaskCategory; // pest_control | nutrition | agronomy
  operationType?: PistachioOperationType; // نوع عملیات برای تطبیق هوشمند آب‌وهوا
  title: string;
  description?: string;
  dueDate?: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;

  // وضعیت انجام توسط کشاورز
  farmerDone: boolean;
  farmerDoneAt?: string;
  farmerNote?: string;

  // تایید کارشناس/مدیر
  isConfirmed: boolean;
  confirmedBy?: string;
  confirmedByName?: string;
  confirmedAt?: string;
}

export interface Message {
  id: string;
  ownerId: string;
  senderRole: UserRole;
  senderId: string;
  senderName?: string;
  text?: string;
  imagePath?: string;
  createdAt: string;
  isRead: boolean;
}

export interface AISettings {
  enabled: boolean;
  labExtractionEnabled: boolean;
  provider: 'local_smart' | 'gemini';
  customApiKey?: string;
  clinicAdvisorEnabled: boolean;
}

export interface OpType {
  id: string;
  label: string;
  category: 'material-based' | 'labor-based';
  iconName: string;
}

export interface Operation {
  id: string;
  landId: string;
  date: string;
  typeId: string;
  title: string;
  description: string;
  materialsUsed?: string;
  cost?: number;
}

export interface MarketProduct {
  id: string;
  name: string;
  typeId: string;
  brand: string;
  description: string;
  usageGuide: string;
  source: 'manual' | 'ai';
}

export interface Consultation {
  id: string;
  farmerId: string;
  landId?: string;
  imageUrl: string;
  message: string;
  aiPreliminaryAnalysis?: string;
  expertResponse?: string;
  status: 'pending' | 'responded';
  timestamp: number;
}

export type ViewType = 
  | 'home'
  | 'farmer-dossier'
  | 'dashboard'
  | 'arazi'
  | 'visits'
  | 'analyses'
  | 'tasks'
  | 'map'
  | 'chat'
  | 'users'
  | 'lookups'
  | 'smart-clinic'
  | 'product-market';

export type ActiveTab =
  | 'home'
  | 'farmer-dossier'
  | 'calendar'
  | 'owners'
  | 'arazi'
  | 'visits'
  | 'analyses'
  | 'tasks'
  | 'map'
  | 'chat'
  | 'users'
  | 'lookups';

export type LookupCategory = 
  | 'pests'                 // آفات پسته
  | 'diseases'              // بیماری‌ها و عوارض
  | 'pesticides'            // سموم، شوینده‌ها و آفت‌کش‌ها
  | 'growth_stages'         // مراحل رشدی و فنولوژی
  | 'rootstocks_varieties'  // ارقام و پایه‌های پسته
  | 'fertilizers'           // کودها و ترکیبات تغذیه‌ای
  | 'irrigation_systems'    // سیستم‌ها و روش‌های آبیاری
  | 'soil_textures'         // بافت‌های خاک
  | 'water_analysis_params' // پارامترهای آزمایش آب پسته
  | 'soil_analysis_params'  // پارامترهای آزمایش خاک پسته
  | 'leaf_analysis_params'; // پارامترهای آزمایش برگ پسته

export interface LookupItem {
  id: string;
  category: LookupCategory;
  title: string;
  code?: string;
  scientificName?: string; // نام علمی یا استاندارد لاتین
  description?: string; // توضیحات، دستورالعمل یا دوز پیشنهادی
  recommendedStage?: string; // فاز رشدی پیشنهادی
  tag?: string; // برچسب اختیاری مثل ارگانیک، شیمیایی، سیستمیک، قارچ‌کش و...
  isActive: boolean;
  order?: number;
}

export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'error';

export interface OfflineQueueItem {
  id: string;
  table: string;
  action: 'insert' | 'update' | 'delete';
  recordId: string;
  data: any;
  timestamp: number;
  retries: number;
}

export interface SyncPushPayload {
  deviceId: string;
  clientTime: string;
  queue: OfflineQueueItem[];
}

export interface SyncPullResponse {
  serverTime: string;
  changes: {
    owners?: Owner[];
    lands?: Land[];
    water_sources?: WaterSource[];
    visits?: Visit[];
    lab_analyses?: LabAnalysis[];
    tasks?: Task[];
    lookups?: LookupItem[];
    messages?: Message[];
  };
}

export interface CpanelDbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password?: string;
  ssl?: boolean;
}

export interface StoreProduct {
  id: string;
  name: string;
  brand: string;
  category: 'nutrition' | 'pesticide' | 'soil_conditioner' | 'equipment';
  categoryLabel: string;
  activeIngredient: string;
  packSize: string;
  packSizeValue: number; // مقدار عددی بسته جهت محاسبه دقیق بسته‌ها (مثلاً ۲۰ برای گالن ۲۰ لیتری، ۲۵ برای کیسه ۲۵ کیلویی)
  pricePerUnit: number;
  unit: string;
  applicationRatePer1000L: string;
  standardRatePerHectare: number;
  inStock: boolean;
  stockCount?: number;
  description: string;
  matchingKeywords: string[];
  isStale?: boolean;
}

export interface MatchedStoreInput {
  product: StoreProduct;
  recommendedAmount: number;
  unit: string;
  estimatedCost: number;
  reason: string;
}

export interface StoreIntegrationSettings {
  storeApiUrl: string;
  apiKey: string;
  sharedSecret: string;
  autoSyncOrders: boolean;
  lastSyncAt?: string;
}

export interface StoreOrderItem {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taskId?: string;
}

export interface StoreOrderRecord {
  id: string;
  storeOrderId: string;
  invoiceNumber?: string;
  ownerId: string;
  landId?: string;
  totalAmount: number;
  currency: string;
  status: string;
  rawSignatureOk: boolean;
  receivedAt: string;
  items: StoreOrderItem[];
}


