// Open-Meteo Weather API Integration & Pistachio Agro-Climatic Decision Engine
import {
  gregorianToJalali,
  formatJalali,
  parseJalaliString,
  jalaliToISODate,
  toPersianNumbers,
  toEnglishNumbers
} from './jalaliDate';
import {
  PistachioOperationType,
  CalendarOperationFilter,
  AgroClimateThresholds,
  DEFAULT_AGRO_THRESHOLDS,
  Task
} from './types';

export type OperationSuitabilityStatus = 'optimal' | 'moderate' | 'unfavorable' | 'prohibited';

export interface OperationWeatherAssessment {
  operation: PistachioOperationType;
  status: OperationSuitabilityStatus;
  label: string;
  reason: string;
  bestWindow?: string;
}

export interface AgriWeatherAlert {
  id: string;
  type: 'frost' | 'heat' | 'fungal' | 'psyllid' | 'pollination' | 'harvest_aflatoxin' | 'wind' | 'chilling';
  severity: 'critical' | 'warning' | 'info' | 'favorable';
  title: string;
  description: string;
}

export interface DailyWeatherForecast {
  date: string; // YYYY-MM-DD
  jalaliDateStr: string; // ۱۴۰۴/۰۵/۲۵
  jalaliMonth: number; // 1..12
  isPast?: boolean;
  weatherCode: number;
  weatherDescription: string;
  weatherIconType: 'sun' | 'cloud-sun' | 'cloud' | 'cloud-rain' | 'cloud-lightning' | 'snowflake' | 'wind' | 'fog';
  tempMax: number;
  tempMin: number;
  humidityMax: number;
  humidityMin: number;
  dewPointMin?: number;
  precipitationSum: number; // mm
  precipitationProbability: number; // %
  windSpeedMax: number; // km/h
  uvIndexMax?: number;
  evapotranspiration?: number; // mm (ET0 FAO)
  chillingHours: number; // ساعت <= chillingMaxTemp
  effectiveChillingHours: number; // ساعت بین 0 تا chillingMaxTemp
  bestSprayWindow?: string;
  hourlyTemps?: number[];
  sprayingCondition: {
    status: OperationSuitabilityStatus;
    label: string;
    reason: string;
  };
  operations: Record<Exclude<PistachioOperationType, 'general'>, OperationWeatherAssessment>;
  dailyAlerts: AgriWeatherAlert[];
  frostRisk: boolean;
  heatStressRisk: boolean;
}

export interface ChillingHoursSummary {
  past14DaysHours: number;
  past14DaysEffectiveHours: number;
  forecast16DaysHours: number;
  combined30DayHours: number;
  targetHours: number;
  maxTempThreshold: number;
  cultivarPreset: string;
  progressPercent: number;
  statusLabel: string;
}

export interface CurrentWeatherInfo {
  temperature: number;
  apparentTemperature: number;
  relativeHumidity: number;
  windSpeed: number; // km/h
  windDirection: number;
  weatherCode: number;
  weatherDescription: string;
  weatherIconType: 'sun' | 'cloud-sun' | 'cloud' | 'cloud-rain' | 'cloud-lightning' | 'snowflake' | 'wind' | 'fog';
  isDay: boolean;
  elevation?: number;
  locationName: string;
  latitude: number;
  longitude: number;
  lastUpdated: string;
}

export interface WeatherData {
  current: CurrentWeatherInfo;
  daily: DailyWeatherForecast[]; // امروز و ۱۶ روز پیش‌بینی پیش‌رو
  pastDaily: DailyWeatherForecast[]; // ۱۴ روز اخیر برای پایش نیاز سرمایی و روند دما
  chillingSummary: ChillingHoursSummary;
  locationName: string;
  latitude: number;
  longitude: number;
  loading: boolean;
  error?: string;
}

export interface TaskWeatherEvaluation {
  inForecastWindow: boolean;
  operationType: PistachioOperationType;
  forecast?: DailyWeatherForecast;
  assessment?: OperationWeatherAssessment;
  hasConflict: boolean;
  isCaution: boolean;
  summaryText: string;
  criticalAlerts: AgriWeatherAlert[];
}

export const PISTACHIO_CULTIVAR_PRESETS: Array<{
  id: string;
  label: string;
  targetHours: number;
  note: string;
}> = [
  { id: 'ahmad_aghaei', label: 'احمدآقایی (نیاز سرمایی پایین)', targetHours: 650, note: 'حدود ۶۰۰ تا ۷۰۰ ساعت' },
  { id: 'ohadi', label: 'اوحدی / فندقی (استاندارد)', targetHours: 800, note: 'حدود ۷۵۰ تا ۸۵۰ ساعت' },
  { id: 'kalleh_ghouchi', label: 'کله‌قوچی (نیاز متوسط به بالا)', targetHours: 850, note: 'حدود ۸۰۰ تا ۹۰۰ ساعت' },
  { id: 'akbari', label: 'اکبری (نیاز سرمایی بالا)', targetHours: 1000, note: 'حدود ۹۵۰ تا ۱۱۰۰ ساعت' },
  { id: 'custom', label: 'آستانه سفارشی منطقه', targetHours: 800, note: 'تنظیم دستی کارشناس' }
];

export const OPERATION_TYPE_LABELS: Record<PistachioOperationType, string> = {
  spraying: 'محلول‌پاشی و سم‌پاشی',
  irrigation: 'آبیاری و مدیریت آب',
  nutrition: 'تغذیه و کوددهی خاکی',
  pruning_winter: 'هرس، روغن‌پاشی و عملیات زمستانه',
  general: 'سایر عملیات باغبانی'
};

export const CALENDAR_FILTER_OPTIONS: Array<{
  id: CalendarOperationFilter;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'همه عملیات', shortLabel: 'همه' },
  { id: 'spraying', label: 'محلول‌پاشی و سم‌پاشی', shortLabel: 'محلول‌پاشی' },
  { id: 'irrigation', label: 'آبیاری', shortLabel: 'آبیاری' },
  { id: 'nutrition', label: 'تغذیه خاکی', shortLabel: 'تغذیه خاکی' },
  { id: 'pruning_winter', label: 'هرس و زمستانه', shortLabel: 'هرس/زمستانه' },
  { id: 'climate_risk', label: 'ریسک اقلیمی و آفات', shortLabel: 'هشدارها' }
];

export const PRESET_PISTACHIO_REGIONS = [
  { name: 'رفسنجان (پایتخت پسته ایران)', lat: 30.4067, lng: 55.9939, province: 'کرمان' },
  { name: 'کاشمر و بردسکن (خراسان رضوی)', lat: 35.2138, lng: 58.4656, province: 'خراسان رضوی' },
  { name: 'سیرجان (کرمان)', lat: 29.4520, lng: 55.6812, province: 'کرمان' },
  { name: 'زرند (کرمان)', lat: 30.8127, lng: 56.5639, province: 'کرمان' },
  { name: 'شهربابک و انار (کرمان)', lat: 30.8931, lng: 55.2711, province: 'کرمان' },
  { name: 'دامغان (سمنان)', lat: 36.1683, lng: 54.3486, province: 'سمنان' },
  { name: 'مهریز و خاتم (یزد)', lat: 31.5833, lng: 54.4333, province: 'یزد' },
  { name: 'بوئین‌زهرا (قزوین)', lat: 35.7672, lng: 50.0577, province: 'قزوین' },
  { name: 'فیض‌آباد مه ولات (خراسان رضوی)', lat: 35.0150, lng: 58.7800, province: 'خراسان رضوی' },
  { name: 'سبزوار و جوین', lat: 36.2126, lng: 57.6819, province: 'خراسان رضوی' },
];

// In-memory cache to prevent duplicate concurrent/frequent calls
const weatherMemoryCache = new Map<string, { timestamp: number; data: WeatherData }>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Fetch agro-climate thresholds from backend database (/api/weather/thresholds)
 */
export async function fetchWeatherThresholds(authToken?: string | null): Promise<AgroClimateThresholds> {
  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-cache' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch('/api/weather/thresholds', {
      method: 'GET',
      credentials: 'include',
      headers
    });
    if (!res.ok) return { ...DEFAULT_AGRO_THRESHOLDS };
    const data = await res.json();
    if (data?.thresholds && typeof data.thresholds === 'object') {
      return { ...DEFAULT_AGRO_THRESHOLDS, ...data.thresholds };
    }
  } catch {
    // fallback to defaults when offline
  }
  return { ...DEFAULT_AGRO_THRESHOLDS };
}

/**
 * Persist agro-climate thresholds in backend database (/api/weather/thresholds)
 */
export async function saveWeatherThresholds(
  thresholds: AgroClimateThresholds,
  authToken?: string | null
): Promise<{ success: boolean; thresholds?: AgroClimateThresholds; error?: string }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch('/api/weather/thresholds', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ thresholds })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data?.error || 'خطا در ذخیره آستانه‌های اقلیمی در سرور.' };
    }
    return {
      success: true,
      thresholds: { ...DEFAULT_AGRO_THRESHOLDS, ...(data?.thresholds || thresholds) }
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'عدم دسترسی به سرور برای ذخیره تنظیمات.' };
  }
}

/**
 * Maps WMO weather code to Persian label and icon
 */
export function interpretWeatherCode(code: number): {
  description: string;
  iconType: 'sun' | 'cloud-sun' | 'cloud' | 'cloud-rain' | 'cloud-lightning' | 'snowflake' | 'wind' | 'fog';
} {
  switch (code) {
    case 0:
      return { description: 'آسمان صاف و آفتابی', iconType: 'sun' };
    case 1:
      return { description: 'غالباً صاف', iconType: 'sun' };
    case 2:
      return { description: 'کمی تا قسمتی ابری', iconType: 'cloud-sun' };
    case 3:
      return { description: 'نیمه‌ابری تا تمام‌ابری', iconType: 'cloud' };
    case 45:
    case 48:
      return { description: 'مه‌آلود و کاهش دید', iconType: 'fog' };
    case 51:
    case 53:
    case 55:
      return { description: 'نم‌نم باران پراکنده', iconType: 'cloud-rain' };
    case 61:
    case 63:
      return { description: 'بارش باران ملایم تا متوسط', iconType: 'cloud-rain' };
    case 65:
      return { description: 'بارش شدید باران', iconType: 'cloud-rain' };
    case 71:
    case 73:
    case 75:
      return { description: 'بارش برف', iconType: 'snowflake' };
    case 77:
      return { description: 'دانه‌های برف ریز', iconType: 'snowflake' };
    case 80:
    case 81:
    case 82:
      return { description: 'رگبار باران', iconType: 'cloud-rain' };
    case 85:
    case 86:
      return { description: 'رگبار برف', iconType: 'snowflake' };
    case 95:
      return { description: 'رعد و برق و تندر', iconType: 'cloud-lightning' };
    case 96:
    case 99:
      return { description: 'رعد و برق همراه با تگرگ', iconType: 'cloud-lightning' };
    default:
      return { description: 'آب و هوای فصلی', iconType: 'cloud-sun' };
  }
}

/**
 * Calculates spraying safety condition based on wind, rain, humidity, and temperature
 */
export function calculateSprayingCondition(
  windSpeedMax: number,
  precipSum: number,
  precipProb: number,
  tempMax: number,
  tempMin: number,
  humidityMin = 30,
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS,
  bestWindow?: string
): { status: OperationSuitabilityStatus; label: string; reason: string } {
  if (precipSum > 1 || precipProb > 50) {
    return {
      status: 'prohibited',
      label: 'ممنوع (بارندگی و آبشویی)',
      reason: 'احتمال شسته‌شدن سم/محلول و کاهش کارایی تیمار'
    };
  }

  if (windSpeedMax > thresholds.sprayMaxWind + 4) {
    return {
      status: 'prohibited',
      label: 'نامناسب (باد شدید)',
      reason: `باد تا ${toPersianNumbers(Math.round(windSpeedMax))} km/h؛ بادبردگی شدید و اتلاف محلول`
    };
  }

  if (tempMax >= thresholds.heatStressTemp || tempMax > thresholds.sprayMaxTemp + 4) {
    return {
      status: 'unfavorable',
      label: 'خطر گیاه‌سوزی گرمایی',
      reason: `دمای بالای ${toPersianNumbers(Math.round(tempMax))}°C (خطر سوختگی صابون/گوگرد؛ فقط خنکی سحر یا عصر${bestWindow ? ` - پیشنهاد: ${bestWindow}` : ''})`
    };
  }

  if (humidityMin < thresholds.sprayMinHumidity && tempMax >= 28) {
    return {
      status: 'unfavorable',
      label: 'تبخیر سریع قطرات (رطوبت پایین)',
      reason: `حداقل رطوبت ${toPersianNumbers(Math.round(humidityMin))}%؛ افت جذب برگی در میانه روز (پیشنهاد: ساعات خنک صبح)`
    };
  }

  if (tempMax < 10) {
    return {
      status: 'unfavorable',
      label: 'سرمای هوا (کاهش جذب برگی)',
      reason: `حداکثر دما ${toPersianNumbers(Math.round(tempMax))}°C؛ جذب تغذیه برگی و اثرگذاری سموم کاهش می‌یابد`
    };
  }

  if (windSpeedMax > thresholds.sprayMaxWind - 4 || tempMax > thresholds.sprayMaxTemp) {
    return {
      status: 'moderate',
      label: 'مشروط در ساعات آرام',
      reason: `باد تا ${toPersianNumbers(Math.round(windSpeedMax))} km/h / دمای ${toPersianNumbers(Math.round(tempMax))}°C${bestWindow ? ` | بهترین بازه: ${bestWindow}` : ''}`
    };
  }

  return {
    status: 'optimal',
    label: 'مساعد برای محلول‌پاشی',
    reason: bestWindow ? `باد آرام و دمای متعادل | بهترین بازه: ${bestWindow}` : 'سرعت باد مناسب و عدم احتمال بارش'
  };
}

/**
 * Evaluate all key pistachio orchard operations for a given day
 */
export function evaluateAllOperationsForDay(
  input: {
    jalaliMonth: number;
    tempMax: number;
    tempMin: number;
    humidityMax: number;
    humidityMin: number;
    precipitationSum: number;
    precipitationProbability: number;
    windSpeedMax: number;
    evapotranspiration?: number;
    bestSprayWindow?: string;
  },
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): Record<Exclude<PistachioOperationType, 'general'>, OperationWeatherAssessment> {
  const spray = calculateSprayingCondition(
    input.windSpeedMax,
    input.precipitationSum,
    input.precipitationProbability,
    input.tempMax,
    input.tempMin,
    input.humidityMin,
    thresholds,
    input.bestSprayWindow
  );

  const spraying: OperationWeatherAssessment = {
    operation: 'spraying',
    ...spray,
    bestWindow: input.bestSprayWindow
  };

  // --- Irrigation ---
  let irrigation: OperationWeatherAssessment;
  const et0 = input.evapotranspiration ?? 0;
  const isSpringFrostSeason = input.jalaliMonth === 12 || input.jalaliMonth <= 2;

  if (input.precipitationSum >= thresholds.effectiveRainMm || input.precipitationProbability >= 65) {
    irrigation = {
      operation: 'irrigation',
      status: 'unfavorable',
      label: 'تعویق آبیاری (بارش مؤثر)',
      reason: `بارش پیش‌بینی‌شده ${toPersianNumbers(input.precipitationSum)} mm؛ پرهیز از غرقاب و تشدید گموز طوقه`
    };
  } else if (isSpringFrostSeason && input.tempMin <= thresholds.frostWarningTemp) {
    irrigation = {
      operation: 'irrigation',
      status: 'optimal',
      label: 'توصیه به یخ‌آب/آبیاری ضدسرما',
      reason: `کاهش دما تا ${toPersianNumbers(input.tempMin)}°C؛ آبیاری سطحی پیش از شب باعث آزادسازی گرما و تعدیل یخبندان می‌شود`,
      bestWindow: 'عصر پیش از افت دما'
    };
  } else if (et0 >= thresholds.highEt0Threshold || input.tempMax >= thresholds.heatStressTemp) {
    irrigation = {
      operation: 'irrigation',
      status: 'moderate',
      label: 'تنش تبخیری بالا (آبیاری شبانه)',
      reason: `ET0 برابر ${toPersianNumbers(et0)} mm/day و دمای ${toPersianNumbers(input.tempMax)}°C؛ جهت پیشگیری از پوکی و دهان‌بستگی فقط شب/سحر آبیاری شود`,
      bestWindow: 'غروب تا پیش از طلوع آفتاب'
    };
  } else {
    irrigation = {
      operation: 'irrigation',
      status: 'optimal',
      label: 'شرایط متعادل آبیاری',
      reason: et0 > 0
        ? `تبخیر-تعرق مرجع ${toPersianNumbers(et0)} mm/day در محدوده نرمال برنامه‌ریزی دور آبیاری`
        : 'شرایط جوی مناسب برای اجرای برنامه آبیاری'
    };
  }

  // --- Soil Nutrition (کوددهی خاکی و چالکود) ---
  let nutrition: OperationWeatherAssessment;
  const isChalkoodSeason = input.jalaliMonth >= 8 && input.jalaliMonth <= 11;
  if (input.precipitationSum >= 12 || input.precipitationProbability >= 70) {
    nutrition = {
      operation: 'nutrition',
      status: 'prohibited',
      label: 'ممنوع (خطر آبشویی کود)',
      reason: 'بارندگی شدید باعث آبشویی نیترات و کودهای محلول از منطقه ریشه می‌شود'
    };
  } else if (input.tempMax >= thresholds.heatStressTemp) {
    nutrition = {
      operation: 'nutrition',
      status: 'unfavorable',
      label: 'نامناسب (تنش گرما و شوری EC)',
      reason: `دمای ${toPersianNumbers(input.tempMax)}°C؛ تزریق کودهای شیمیایی در اوج گرما ریسک ریشه‌سوزی و بالا رفتن EC خاک را افزایش می‌دهد`,
      bestWindow: 'همراه آبیاری شبانه با رقیق‌سازی بیشتر'
    };
  } else if (input.tempMin <= thresholds.frostCriticalTemp - 1) {
    nutrition = {
      operation: 'nutrition',
      status: 'moderate',
      label: 'احتیاط (یخبندان خاک در چالکود)',
      reason: `دمای حداقل ${toPersianNumbers(input.tempMin)}°C؛ در صورت یخ‌زدگی لایه سطحی خاک، حفر چالکود به تأخیر بیفتد`
    };
  } else {
    nutrition = {
      operation: 'nutrition',
      status: 'optimal',
      label: isChalkoodSeason ? 'مناسب چالکود و گوگرددهی' : 'مساعد برای کودآبیاری',
      reason: isChalkoodSeason
        ? 'دوره پاییز/زمستان بهترین زمان چالکود، گوگرد و اسید هیومیک در باغات پسته است'
        : 'شرایط اقلیمی مناسب برای تزریق کود همراه آب و جذب ریشه‌ای'
    };
  }

  // --- Pruning & Winter Operations (هرس، روغن‌پاشی زمستانه، پانسمان) ---
  let pruning_winter: OperationWeatherAssessment;
  const isDormantSeason = input.jalaliMonth >= 8 || input.jalaliMonth === 12 || input.jalaliMonth === 1;
  if (!isDormantSeason) {
    pruning_winter = {
      operation: 'pruning_winter',
      status: 'unfavorable',
      label: 'خارج از فصل هرس اصلی',
      reason: 'در فصل رشد فعال تنها حذف پاجوش و هرس سبز سبک مجاز است؛ هرس سنگین انجام نشود'
    };
  } else if (
    input.precipitationSum > 1 ||
    input.precipitationProbability >= 50 ||
    input.humidityMax >= Math.max(76, thresholds.fungalHumidityMin + 4)
  ) {
    pruning_winter = {
      operation: 'pruning_winter',
      status: 'prohibited',
      label: 'ممنوع (رطوبت و خطر قارچ شانکر)',
      reason: `بارش یا رطوبت بالا (${toPersianNumbers(input.humidityMax)}%) باعث نفوذ قارچ‌های سرخشکیدگی و شانکر در محل برش هرس می‌شود`
    };
  } else if (input.tempMin <= thresholds.frostCriticalTemp - 2) {
    pruning_winter = {
      operation: 'pruning_winter',
      status: 'prohibited',
      label: 'ممنوع (یخبندان شدید بافت هرس)',
      reason: `دمای حداقل ${toPersianNumbers(input.tempMin)}°C؛ هرس و روغن‌پاشی در یخبندان سبب خشک‌شدگی سرشاخه و روغن‌سوختگی می‌شود`
    };
  } else if (input.tempMin <= thresholds.frostWarningTemp || input.tempMax < 10) {
    pruning_winter = {
      operation: 'pruning_winter',
      status: 'moderate',
      label: 'مناسب هرس با احتیاط روغن‌پاشی',
      reason: 'برای هرس مناسب است، اما روغن‌پاشی زمستانه و بردوفیکس فقط در آفتاب میانی روز (بالای ۱۰°C) انجام شود',
      bestWindow: 'ساعات ۱۱ تا ۱۵ آفتابی'
    };
  } else {
    pruning_winter = {
      operation: 'pruning_winter',
      status: 'optimal',
      label: 'ایده‌آل برای هرس و روغن‌پاشی',
      reason: 'هوای خشک و بدون یخبندان؛ پس از هرس محل برش‌ها با چسب باغبانی و بردوفیکس پانسمان شود'
    };
  }

  return { spraying, irrigation, nutrition, pruning_winter };
}

/**
 * Generates pistachio-specific seasonal climate, pest & disease alerts
 */
export function generateDailyAgriAlerts(
  input: {
    jalaliMonth: number;
    tempMax: number;
    tempMin: number;
    humidityMax: number;
    humidityMin: number;
    dewPointMin?: number;
    precipitationSum: number;
    precipitationProbability: number;
    windSpeedMax: number;
  },
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): AgriWeatherAlert[] {
  const alerts: AgriWeatherAlert[] = [];
  const m = input.jalaliMonth;

  // ۱. هشدار سرمای بهاره / یخبندان
  if (input.tempMin <= thresholds.frostCriticalTemp) {
    alerts.push({
      id: 'frost-critical',
      type: 'frost',
      severity: 'critical',
      title: 'هشدار بحرانی یخبندان',
      description: `دمای حداقل تا ${toPersianNumbers(input.tempMin)}°C؛ خطر سوختگی جوانه‌ها و گل‌های پسته. اجرای آبیاری ضدسرما و عدم استفاده از روغن در باغ ضروری است.`
    });
  } else if (input.tempMin <= thresholds.frostWarningTemp && (m === 12 || m <= 2)) {
    alerts.push({
      id: 'frost-warning',
      type: 'frost',
      severity: 'warning',
      title: 'احتمال سرمای تشعشعی شبانه',
      description: `افت دما تا ${toPersianNumbers(input.tempMin)}°C در فصل حساس بیداری درخت؛ آمادگی برای یخ‌آب و پرهیز از علف‌تراشی قبل از موج سرما.`
    });
  }

  // ۲. هشدار تنش گرمایی و آفتاب‌سوختگی (خرداد تا شهریور)
  if (input.tempMax >= thresholds.heatStressTemp) {
    alerts.push({
      id: 'heat-stress',
      type: 'heat',
      severity: input.tempMax >= thresholds.heatStressTemp + 3 ? 'critical' : 'warning',
      title: 'تنش گرمایی و ریسک آفتاب‌سوختگی / پوکی',
      description: `حداکثر دما ${toPersianNumbers(input.tempMax)}°C؛ خطر افزایش پوکی، چروکیدگی مغز و طغیان کنه. محلول‌پاشی کائولین، سیلیکات پتاسیم و آبیاری شبانه توصیه می‌شود.`
    });
  }

  // ۳. هشدار بیماری‌های قارچی (آلترناریا / سپتوریا / پوسیدگی طوقه)
  const dewPointSpread = input.dewPointMin !== undefined ? input.tempMin - input.dewPointMin : 99;
  if (
    input.humidityMax >= thresholds.fungalHumidityMin &&
    (input.precipitationProbability >= 35 || input.precipitationSum >= 1 || dewPointSpread <= 2) &&
    input.tempMax >= 15
  ) {
    alerts.push({
      id: 'fungal-risk',
      type: 'fungal',
      severity: 'warning',
      title: 'ریسک بیماری‌های قارچی (آلترناریا / گموز)',
      description: `رطوبت حداکثر ${toPersianNumbers(input.humidityMax)}% و شبنم/بارندگی؛ شرایط مستعد برای لکه برگی آلترناریا، سفیدک و پوسیدگی طوقه در آبیاری‌های سنگین.`
    });
  }

  // ۴. هشدار طغیان پسیل پسته (بهار و تابستان: فروردین تا شهریور)
  if (m >= 1 && m <= 6 && input.tempMax >= 25 && input.tempMax <= 36 && input.windSpeedMax <= 15 && input.humidityMin <= 35 && input.precipitationProbability < 20) {
    alerts.push({
      id: 'psyllid-outbreak',
      type: 'psyllid',
      severity: 'info',
      title: 'شرایط مساعد طغیان پسیل پسته',
      description: `هوای گرم (${toPersianNumbers(input.tempMax)}°C)، آرام و خشک؛ شتاب تفریخ تخم و رشد پوره‌های پسیل پسته. پایش کارت زرد و حاشیه برگ‌ها انجام شود.`
    });
  }

  // ۵. ارزیابی اقلیم گرده‌افشانی (فروردین)
  if (m === 1) {
    if (input.precipitationSum > 0.5 || input.precipitationProbability >= 45 || input.humidityMax >= 75) {
      alerts.push({
        id: 'pollination-disrupt',
        type: 'pollination',
        severity: 'warning',
        title: 'اختلال احتمالی گرده‌افشانی پسته',
        description: 'بارندگی یا رطوبت بالا در فروردین مانع پراکنش گرده در هوا می‌شود؛ آمادگی برای گرده‌افشانی مصنوعی در صورت تداوم.'
      });
    } else if (input.windSpeedMax >= 8 && input.windSpeedMax <= 22 && input.tempMax >= 18) {
      alerts.push({
        id: 'pollination-favorable',
        type: 'pollination',
        severity: 'favorable',
        title: 'نسیم مناسب برای گرده‌افشانی طبیعی',
        description: `جریان ملایم هوا (${toPersianNumbers(input.windSpeedMax)} km/h) و هوای خشک به انتقال گرده از درختان نر کمک می‌کند.`
      });
    }
  }

  // ۶. هشدار بارندگی فصل برداشت و ریسک آفلاتوکسین (شهریور و مهر)
  if ((m === 6 || m === 7) && (input.precipitationSum >= 0.5 || input.precipitationProbability >= 35 || input.humidityMax >= 72)) {
    alerts.push({
      id: 'aflatoxin-harvest',
      type: 'harvest_aflatoxin',
      severity: 'critical',
      title: 'هشدار حیاتی آفلاتوکسین و بارش فصل برداشت',
      description: 'رطوبت یا بارندگی در زمان خندان‌شدن/برداشت خطر آلودگی قارچ آسپرژیلوس و آفلاتوکسین را بشدت بالا می‌برد؛ تسریع برداشت و فرآوری خشک ضروری است.'
    });
  }

  // ۷. هشدار باد شدید و آسیب مکانیکی
  if (input.windSpeedMax > thresholds.sprayMaxWind + 8) {
    alerts.push({
      id: 'strong-wind',
      type: 'wind',
      severity: 'warning',
      title: 'باد شدید و خطر ریزش یا گردوغبار',
      description: `سرعت باد تا ${toPersianNumbers(input.windSpeedMax)} km/h؛ احتمال آسیب به خوشه‌ها، شکستگی شاخه‌های پرمحصول یا افزایش کنه پس از گردوخاک.`
    });
  }

  return alerts;
}

/**
 * Computes chilling hours summary from past 14 days and forecast 16 days
 */
export function computeChillingSummary(
  pastDaily: DailyWeatherForecast[],
  forecastDaily: DailyWeatherForecast[],
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): ChillingHoursSummary {
  const past14DaysHours = pastDaily.reduce((acc, d) => acc + (d.chillingHours || 0), 0);
  const past14DaysEffectiveHours = pastDaily.reduce((acc, d) => acc + (d.effectiveChillingHours || 0), 0);
  const forecast16DaysHours = forecastDaily.reduce((acc, d) => acc + (d.chillingHours || 0), 0);
  const combined30DayHours = past14DaysHours + forecast16DaysHours;
  const target = Math.max(1, thresholds.chillingTargetHours || 800);
  const progressPercent = Math.min(100, Math.round((combined30DayHours / target) * 100));

  let statusLabel = 'تجمع سرمایی جزئی (فصل گرم یا ابتدای پاییز)';
  if (combined30DayHours >= target * 0.45) {
    statusLabel = 'تجمع مناسب سرمایی در بازه ۳۰ روزه اخیر و پیش‌رو';
  } else if (past14DaysHours >= 40) {
    statusLabel = 'شروع مطلوب تأمین ساعات سرمایی پسته';
  }

  return {
    past14DaysHours,
    past14DaysEffectiveHours,
    forecast16DaysHours,
    combined30DayHours,
    targetHours: target,
    maxTempThreshold: thresholds.chillingMaxTemp,
    cultivarPreset: thresholds.cultivarPreset,
    progressPercent,
    statusLabel
  };
}

function estimateDailyChillingFromMinMax(
  tempMin: number,
  tempMax: number,
  maxThreshold: number
): { total: number; effective: number; syntheticHourly: number[] } {
  const hourly: number[] = [];
  const mid = (tempMax + tempMin) / 2;
  const amp = Math.max(0.5, (tempMax - tempMin) / 2);
  let total = 0;
  let effective = 0;

  for (let h = 0; h < 24; h++) {
    // Min around 5 AM, Max around 15 PM
    const phase = ((h - 5) / 24) * Math.PI * 2;
    const t = Number((mid - amp * Math.cos(phase)).toFixed(1));
    hourly.push(t);
    if (t <= maxThreshold) {
      total++;
      if (t > 0) effective++;
    }
  }
  return { total, effective, syntheticHourly: hourly };
}

function computeChillingFromHourly(
  hourlyTemps: number[] | undefined,
  tempMin: number,
  tempMax: number,
  maxThreshold: number
): { total: number; effective: number } {
  if (!hourlyTemps || hourlyTemps.length === 0) {
    const est = estimateDailyChillingFromMinMax(tempMin, tempMax, maxThreshold);
    return { total: est.total, effective: est.effective };
  }
  let total = 0;
  let effective = 0;
  for (const t of hourlyTemps) {
    if (t <= maxThreshold) {
      total++;
      if (t > 0) effective++;
    }
  }
  return { total, effective };
}

function computeBestSprayWindowFromHourly(
  hourlyTemps: number[],
  hourlyHum: number[],
  hourlyWind: number[],
  thresholds: AgroClimateThresholds
): string | undefined {
  if (!hourlyTemps.length) return undefined;
  const candidateHours: number[] = [];

  // Examine daylight/twilight orchard work hours (05:00 to 20:00)
  for (let h = 5; h <= 20; h++) {
    const t = hourlyTemps[h];
    const hum = hourlyHum[h] ?? 35;
    const wind = hourlyWind[h] ?? 8;
    if (
      t !== undefined &&
      t >= 10 &&
      t <= thresholds.sprayMaxTemp &&
      wind <= thresholds.sprayMaxWind &&
      hum >= thresholds.sprayMinHumidity
    ) {
      candidateHours.push(h);
    }
  }

  if (candidateHours.length === 0) return undefined;

  // Group into contiguous intervals and pick earliest/morning or coolest clear window
  const ranges: Array<{ start: number; end: number }> = [];
  let start = candidateHours[0];
  let prev = candidateHours[0];
  for (let i = 1; i < candidateHours.length; i++) {
    if (candidateHours[i] === prev + 1) {
      prev = candidateHours[i];
    } else {
      ranges.push({ start, end: prev });
      start = candidateHours[i];
      prev = candidateHours[i];
    }
  }
  ranges.push({ start, end: prev });

  const best = ranges.sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
  return `${toPersianNumbers(best.start)} تا ${toPersianNumbers(best.end + 1)}`;
}

/**
 * Recompute operations, spraying status, alerts & chilling hours when user switches cultivar/thresholds
 */
export function recomputeWeatherWithThresholds(
  data: WeatherData,
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): WeatherData {
  const recalcDay = (day: DailyWeatherForecast): DailyWeatherForecast => {
    const chill = computeChillingFromHourly(day.hourlyTemps, day.tempMin, day.tempMax, thresholds.chillingMaxTemp);
    const ops = evaluateAllOperationsForDay(
      {
        jalaliMonth: day.jalaliMonth,
        tempMax: day.tempMax,
        tempMin: day.tempMin,
        humidityMax: day.humidityMax,
        humidityMin: day.humidityMin,
        precipitationSum: day.precipitationSum,
        precipitationProbability: day.precipitationProbability,
        windSpeedMax: day.windSpeedMax,
        evapotranspiration: day.evapotranspiration,
        bestSprayWindow: day.bestSprayWindow
      },
      thresholds
    );
    const alerts = generateDailyAgriAlerts(
      {
        jalaliMonth: day.jalaliMonth,
        tempMax: day.tempMax,
        tempMin: day.tempMin,
        humidityMax: day.humidityMax,
        humidityMin: day.humidityMin,
        dewPointMin: day.dewPointMin,
        precipitationSum: day.precipitationSum,
        precipitationProbability: day.precipitationProbability,
        windSpeedMax: day.windSpeedMax
      },
      thresholds
    );

    return {
      ...day,
      chillingHours: chill.total,
      effectiveChillingHours: chill.effective,
      sprayingCondition: {
        status: ops.spraying.status,
        label: ops.spraying.label,
        reason: ops.spraying.reason
      },
      operations: ops,
      dailyAlerts: alerts,
      frostRisk: day.tempMin <= thresholds.frostWarningTemp,
      heatStressRisk: day.tempMax >= thresholds.heatStressTemp
    };
  };

  const newPast = (data.pastDaily || []).map(recalcDay);
  const newDaily = (data.daily || []).map(recalcDay);

  return {
    ...data,
    pastDaily: newPast,
    daily: newDaily,
    chillingSummary: computeChillingSummary(newPast, newDaily, thresholds)
  };
}

/**
 * Evaluate a specific operation type (or calendar filter) for a given day
 */
export function getDayStatusForFilter(
  day: DailyWeatherForecast,
  filter: CalendarOperationFilter
): {
  status: OperationSuitabilityStatus;
  label: string;
  reason: string;
} {
  if (filter === 'spraying') {
    return day.operations.spraying;
  }
  if (filter === 'irrigation') {
    return day.operations.irrigation;
  }
  if (filter === 'nutrition') {
    return day.operations.nutrition;
  }
  if (filter === 'pruning_winter') {
    return day.operations.pruning_winter;
  }
  if (filter === 'climate_risk') {
    const hasCritical = day.dailyAlerts.some(a => a.severity === 'critical');
    const hasWarning = day.dailyAlerts.some(a => a.severity === 'warning');
    const hasInfo = day.dailyAlerts.some(a => a.severity === 'info');
    if (hasCritical) {
      const top = day.dailyAlerts.find(a => a.severity === 'critical')!;
      return { status: 'prohibited', label: top.title, reason: top.description };
    }
    if (hasWarning) {
      const top = day.dailyAlerts.find(a => a.severity === 'warning')!;
      return { status: 'unfavorable', label: top.title, reason: top.description };
    }
    if (hasInfo) {
      const top = day.dailyAlerts.find(a => a.severity === 'info')!;
      return { status: 'moderate', label: top.title, reason: top.description };
    }
    return {
      status: 'optimal',
      label: 'بدون ریسک حاد اقلیمی/آفات',
      reason: 'شرایط اقلیمی در محدوده امن باغات پسته قرار دارد'
    };
  }

  // Filter === 'all': summarize combined risk across operations + critical alerts
  const hasCritical = day.dailyAlerts.some(a => a.severity === 'critical');
  const opList = [
    day.operations.spraying,
    day.operations.irrigation,
    day.operations.nutrition
  ];
  const anyProhibited = opList.some(o => o.status === 'prohibited');
  const anyUnfavorable = opList.some(o => o.status === 'unfavorable');
  const anyModerate = opList.some(o => o.status === 'moderate');

  if (hasCritical) {
    const top = day.dailyAlerts.find(a => a.severity === 'critical')!;
    return { status: 'prohibited', label: top.title, reason: top.description };
  }
  if (anyProhibited || anyUnfavorable) {
    return {
      status: day.operations.spraying.status === 'optimal' ? 'moderate' : day.operations.spraying.status,
      label: `محدودیت در برخی عملیات (${day.operations.spraying.label})`,
      reason: day.operations.spraying.reason
    };
  }
  if (anyModerate) {
    return {
      status: 'moderate',
      label: 'شرایط قابل قبول با احتیاط زمانی',
      reason: day.operations.spraying.reason
    };
  }
  return {
    status: 'optimal',
    label: 'مساعد برای عملیات باغبانی',
    reason: 'شرایط متعادل برای سمپاشی، آبیاری و تغذیه'
  };
}

/**
 * Smartly infer operationType from Task metadata or Persian agricultural text
 */
export function inferTaskOperationType(
  task: Pick<Task, 'operationType' | 'category' | 'title' | 'description' | 'sourceRecommendation'>
): PistachioOperationType {
  if (task.operationType && ['spraying', 'irrigation', 'nutrition', 'pruning_winter', 'general'].includes(task.operationType)) {
    return task.operationType;
  }

  const text = `${task.title || ''} ${task.description || ''} ${task.sourceRecommendation || ''}`;

  if (/(هرس|روغن|پانسمان|بردوفیکس|سرخشکیدگی|شانکر|شخم|زمستانه|پاجوش)/.test(text)) {
    return 'pruning_winter';
  }
  if (/(آبیاری|مدار|یخ.?آب|تیپ|قطره|بابلر|شستشوی خطوط|نازل|رطوبت خاک)/.test(text)) {
    return 'irrigation';
  }
  if (/(محلول.?پاشی|سم.?پاشی|سم|پسیل|کنه|سن|مغزخوار|صابون|کائولین|قارچ.?کش|کنه.?کش|برگی|گوگرد پاشی)/.test(text)) {
    return 'spraying';
  }
  if (/(چالکود|کوددهی|کود|کودآبیاری|سولفات|پتاسیم|ازت|هیومیک|فسفر|خاکی|گوگرد گرانوله)/.test(text)) {
    return 'nutrition';
  }

  if (task.category === 'pest_control') return 'spraying';
  if (task.category === 'nutrition') return 'nutrition';
  return 'general';
}

/**
 * Compare a Task's dueDate + operationType against 16-day forecast
 */
export function evaluateTaskWeather(
  task: Pick<Task, 'operationType' | 'category' | 'title' | 'description' | 'sourceRecommendation' | 'dueDate'>,
  dailyForecasts: DailyWeatherForecast[],
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): TaskWeatherEvaluation {
  const opType = inferTaskOperationType(task);
  const dueStr = (task.dueDate || '').trim();
  if (!dueStr || !dailyForecasts || dailyForecasts.length === 0) {
    return {
      inForecastWindow: false,
      operationType: opType,
      hasConflict: false,
      isCaution: false,
      summaryText: '',
      criticalAlerts: []
    };
  }

  let targetIso = '';
  const latin = toEnglishNumbers(dueStr);
  if (/^\d{4}-\d{2}-\d{2}$/.test(latin)) {
    targetIso = latin;
  } else {
    const parsed = parseJalaliString(dueStr);
    if (parsed) {
      targetIso = jalaliToISODate(parsed);
    }
  }

  if (!targetIso) {
    return {
      inForecastWindow: false,
      operationType: opType,
      hasConflict: false,
      isCaution: false,
      summaryText: '',
      criticalAlerts: []
    };
  }

  const forecast = dailyForecasts.find(f => f.date === targetIso);
  if (!forecast) {
    return {
      inForecastWindow: false,
      operationType: opType,
      hasConflict: false,
      isCaution: false,
      summaryText: '',
      criticalAlerts: []
    };
  }

  // Recompute against passed thresholds to guarantee consistency
  const dayOps = evaluateAllOperationsForDay(
    {
      jalaliMonth: forecast.jalaliMonth,
      tempMax: forecast.tempMax,
      tempMin: forecast.tempMin,
      humidityMax: forecast.humidityMax,
      humidityMin: forecast.humidityMin,
      precipitationSum: forecast.precipitationSum,
      precipitationProbability: forecast.precipitationProbability,
      windSpeedMax: forecast.windSpeedMax,
      evapotranspiration: forecast.evapotranspiration,
      bestSprayWindow: forecast.bestSprayWindow
    },
    thresholds
  );

  const criticalAlerts = forecast.dailyAlerts.filter(a => a.severity === 'critical' || a.severity === 'warning');

  if (opType === 'general') {
    const hasCritical = forecast.dailyAlerts.some(a => a.severity === 'critical');
    return {
      inForecastWindow: true,
      operationType: opType,
      forecast,
      hasConflict: hasCritical,
      isCaution: criticalAlerts.length > 0 && !hasCritical,
      summaryText: hasCritical
        ? criticalAlerts[0].title
        : criticalAlerts.length > 0
        ? criticalAlerts[0].title
        : 'شرایط جوی در روز سررسید متعادل است.',
      criticalAlerts
    };
  }

  const assessment = dayOps[opType];
  const hasConflict = assessment.status === 'prohibited' || assessment.status === 'unfavorable';
  const isCaution = assessment.status === 'moderate';

  return {
    inForecastWindow: true,
    operationType: opType,
    forecast,
    assessment,
    hasConflict,
    isCaution,
    summaryText: `${assessment.label} — ${assessment.reason}`,
    criticalAlerts
  };
}

/**
 * Generates realistic regional agro-climatic fallback (14 past days + 16 forecast days) when offline/503
 */
function buildRegionalFallbackWeather(
  latitude: number,
  longitude: number,
  locationName: string,
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): WeatherData {
  const now = new Date();
  const month = now.getMonth() + 1;
  const seasonalMaxBase =
    month >= 6 && month <= 8 ? 36 :
    month === 5 || month === 9 ? 30 :
    month === 4 || month === 10 ? 24 :
    month === 3 || month === 11 ? 18 : 11;

  const latOffset = Math.round((33 - latitude) * 0.8);
  const baseMax = seasonalMaxBase + latOffset;
  const baseMin = baseMax - 13;

  const allDays: DailyWeatherForecast[] = [];

  for (let offset = -14; offset < 16; offset++) {
    const d = new Date(now);
    d.setDate(now.getDate() + offset);
    const gy = d.getFullYear();
    const gm = d.getMonth() + 1;
    const gd = d.getDate();
    const dateStr = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;

    let jalaliStr = dateStr;
    let jalaliMonth = 1;
    try {
      const j = gregorianToJalali(gy, gm, gd);
      jalaliStr = formatJalali(j);
      jalaliMonth = j.month;
    } catch {
      jalaliStr = dateStr;
    }

    const idx = offset + 14;
    const seed = Math.sin(idx * 1.7 + latitude + longitude);
    const tMax = Math.round(baseMax + seed * 3);
    const tMin = Math.round(baseMin + seed * 2.5);
    const wSpeed = Math.round(9 + Math.abs(Math.cos(idx * 1.3)) * 11);
    const pProb = idx % 7 === 4 ? 40 : idx % 5 === 2 ? 15 : 0;
    const pSum = pProb > 30 ? 1.8 : 0;
    const humMax = Math.min(88, Math.max(30, Math.round(45 + pProb * 0.6)));
    const humMin = Math.max(15, humMax - 24);
    const wCode = pProb > 30 ? 61 : idx % 4 === 0 ? 1 : 0;
    const { description, iconType } = interpretWeatherCode(wCode);

    const chill = estimateDailyChillingFromMinMax(tMin, tMax, thresholds.chillingMaxTemp);
    const bestWindow = tMax <= thresholds.sprayMaxTemp && wSpeed <= thresholds.sprayMaxWind ? '۶ تا ۱۱ صبح' : '۶ تا ۹ صبح';
    const et0 = Number((4.2 + seed * 0.8).toFixed(1));

    const ops = evaluateAllOperationsForDay(
      {
        jalaliMonth,
        tempMax: tMax,
        tempMin: tMin,
        humidityMax: humMax,
        humidityMin: humMin,
        precipitationSum: pSum,
        precipitationProbability: pProb,
        windSpeedMax: wSpeed,
        evapotranspiration: et0,
        bestSprayWindow: bestWindow
      },
      thresholds
    );

    const alerts = generateDailyAgriAlerts(
      {
        jalaliMonth,
        tempMax: tMax,
        tempMin: tMin,
        humidityMax: humMax,
        humidityMin: humMin,
        precipitationSum: pSum,
        precipitationProbability: pProb,
        windSpeedMax: wSpeed
      },
      thresholds
    );

    allDays.push({
      date: dateStr,
      jalaliDateStr: jalaliStr,
      jalaliMonth,
      isPast: offset < 0,
      weatherCode: wCode,
      weatherDescription: description,
      weatherIconType: iconType,
      tempMax: tMax,
      tempMin: tMin,
      humidityMax: humMax,
      humidityMin: humMin,
      precipitationSum: pSum,
      precipitationProbability: pProb,
      windSpeedMax: wSpeed,
      uvIndexMax: 7,
      evapotranspiration: et0,
      chillingHours: chill.total,
      effectiveChillingHours: chill.effective,
      bestSprayWindow: bestWindow,
      hourlyTemps: chill.syntheticHourly,
      sprayingCondition: {
        status: ops.spraying.status,
        label: ops.spraying.label,
        reason: ops.spraying.reason
      },
      operations: ops,
      dailyAlerts: alerts,
      frostRisk: tMin <= thresholds.frostWarningTemp,
      heatStressRisk: tMax >= thresholds.heatStressTemp
    });
  }

  const pastDaily = allDays.filter(d => d.isPast);
  const dailyForecasts = allDays.filter(d => !d.isPast);
  const todayForecast = dailyForecasts[0];

  return {
    current: {
      temperature: todayForecast ? todayForecast.tempMax - 2 : 26,
      apparentTemperature: todayForecast ? todayForecast.tempMax - 3 : 25,
      relativeHumidity: todayForecast ? todayForecast.humidityMin + 8 : 28,
      windSpeed: todayForecast ? Math.max(6, todayForecast.windSpeedMax - 3) : 10,
      windDirection: 145,
      weatherCode: todayForecast?.weatherCode ?? 0,
      weatherDescription: todayForecast?.weatherDescription || 'آسمان صاف و آفتابی',
      weatherIconType: todayForecast?.weatherIconType || 'sun',
      isDay: true,
      elevation: 1520,
      locationName,
      latitude,
      longitude,
      lastUpdated: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    },
    daily: dailyForecasts,
    pastDaily,
    chillingSummary: computeChillingSummary(pastDaily, dailyForecasts, thresholds),
    locationName,
    latitude,
    longitude,
    loading: false
  };
}

/**
 * Fetches real weather data from Open-Meteo API (past 14 days + 16 forecast days + hourly temps/humidity/wind)
 */
export async function fetchAgriWeather(
  latitude = 35.118,
  longitude = 57.184,
  locationName = 'باغات پسته منطقه',
  thresholds: AgroClimateThresholds = DEFAULT_AGRO_THRESHOLDS
): Promise<WeatherData> {
  const cacheKey = `${Number(latitude).toFixed(3)},${Number(longitude).toFixed(3)}`;
  const cached = weatherMemoryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return recomputeWeatherWithThresholds({ ...cached.data, locationName }, thresholds);
  }

  const storageKey = `agri_weather_cache_v2_p14_f16_${cacheKey}`;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,et0_fao_evapotranspiration,relative_humidity_2m_max,relative_humidity_2m_min,dew_point_2m_min` +
      `&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m` +
      `&past_days=14&forecast_days=16&timezone=auto`;

    let response: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7500);
        response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (response.ok) break;
      } catch {
        // Wait briefly before retry
      }
      if (attempt === 0) {
        await new Promise(r => setTimeout(r, 450));
      }
    }

    if (!response || !response.ok) {
      try {
        const savedRaw = localStorage.getItem(storageKey);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw) as WeatherData;
          if (saved && saved.current && Array.isArray(saved.daily) && saved.daily.length > 0) {
            const recomputed = recomputeWeatherWithThresholds({ ...saved, locationName }, thresholds);
            weatherMemoryCache.set(cacheKey, { timestamp: Date.now(), data: recomputed });
            return recomputed;
          }
        }
      } catch {
        // Ignore storage errors
      }

      const fallbackData = buildRegionalFallbackWeather(latitude, longitude, locationName, thresholds);
      weatherMemoryCache.set(cacheKey, { timestamp: Date.now(), data: fallbackData });
      return fallbackData;
    }

    const data = await response.json();
    const current = data.current || {};
    const daily = data.daily || {};
    const hourly = data.hourly || {};

    const { description: currDesc, iconType: currIcon } = interpretWeatherCode(current.weather_code || 0);

    const currentInfo: CurrentWeatherInfo = {
      temperature: Math.round(current.temperature_2m ?? 24),
      apparentTemperature: Math.round(current.apparent_temperature ?? 23),
      relativeHumidity: Math.round(current.relative_humidity_2m ?? 35),
      windSpeed: Math.round(current.wind_speed_10m ?? 8),
      windDirection: current.wind_direction_10m ?? 0,
      weatherCode: current.weather_code ?? 0,
      weatherDescription: currDesc,
      weatherIconType: currIcon,
      isDay: current.is_day === 1,
      elevation: data.elevation,
      locationName,
      latitude,
      longitude,
      lastUpdated: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    };

    // Group hourly arrays by YYYY-MM-DD date string
    const hourlyTime: string[] = hourly.time || [];
    const hourlyTempArr: number[] = hourly.temperature_2m || [];
    const hourlyHumArr: number[] = hourly.relative_humidity_2m || [];
    const hourlyWindArr: number[] = hourly.wind_speed_10m || [];
    const hourlyByDate = new Map<string, { temps: number[]; hums: number[]; winds: number[] }>();

    for (let h = 0; h < hourlyTime.length; h++) {
      const datePart = String(hourlyTime[h] || '').slice(0, 10);
      if (!datePart) continue;
      if (!hourlyByDate.has(datePart)) {
        hourlyByDate.set(datePart, { temps: [], hums: [], winds: [] });
      }
      const bucket = hourlyByDate.get(datePart)!;
      bucket.temps.push(Number(hourlyTempArr[h] ?? 20));
      bucket.hums.push(Number(hourlyHumArr[h] ?? 35));
      bucket.winds.push(Number(hourlyWindArr[h] ?? 8));
    }

    // Today's local YYYY-MM-DD from current time or local clock
    const nowDate = new Date();
    const todayIsoLocal = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
    const todayIso = String(current.time || '').slice(0, 10) || todayIsoLocal;

    const allDays: DailyWeatherForecast[] = [];
    const timeArray: string[] = daily.time || [];

    for (let i = 0; i < timeArray.length; i++) {
      const dateStr = timeArray[i];
      const [gy, gm, gd] = dateStr.split('-').map(Number);

      let jalaliStr = dateStr;
      let jalaliMonth = 1;
      try {
        const j = gregorianToJalali(gy, gm, gd);
        jalaliStr = formatJalali(j);
        jalaliMonth = j.month;
      } catch {
        jalaliStr = dateStr;
      }

      const wCode = daily.weather_code?.[i] ?? 0;
      const { description, iconType } = interpretWeatherCode(wCode);
      const tMax = Math.round(daily.temperature_2m_max?.[i] ?? 30);
      const tMin = Math.round(daily.temperature_2m_min?.[i] ?? 18);
      const pSum = Number((daily.precipitation_sum?.[i] ?? 0).toFixed(1));
      const pProb = Math.round(daily.precipitation_probability_max?.[i] ?? 0);
      const wSpeed = Math.round(daily.wind_speed_10m_max?.[i] ?? 10);
      const uv = daily.uv_index_max?.[i];
      const et0Raw = daily.et0_fao_evapotranspiration?.[i];
      const et0 = et0Raw !== undefined && et0Raw !== null ? Number(Number(et0Raw).toFixed(1)) : undefined;

      const dayHourly = hourlyByDate.get(dateStr);
      const humMax = Math.round(
        daily.relative_humidity_2m_max?.[i] ??
        (dayHourly?.hums.length ? Math.max(...dayHourly.hums) : 45)
      );
      const humMin = Math.round(
        daily.relative_humidity_2m_min?.[i] ??
        (dayHourly?.hums.length ? Math.min(...dayHourly.hums) : 25)
      );
      const dewPointMin = daily.dew_point_2m_min?.[i] !== undefined
        ? Math.round(daily.dew_point_2m_min[i])
        : undefined;

      const chill = computeChillingFromHourly(dayHourly?.temps, tMin, tMax, thresholds.chillingMaxTemp);
      const bestWindow = dayHourly
        ? computeBestSprayWindowFromHourly(dayHourly.temps, dayHourly.hums, dayHourly.winds, thresholds)
        : undefined;

      const ops = evaluateAllOperationsForDay(
        {
          jalaliMonth,
          tempMax: tMax,
          tempMin: tMin,
          humidityMax: humMax,
          humidityMin: humMin,
          precipitationSum: pSum,
          precipitationProbability: pProb,
          windSpeedMax: wSpeed,
          evapotranspiration: et0,
          bestSprayWindow: bestWindow
        },
        thresholds
      );

      const alerts = generateDailyAgriAlerts(
        {
          jalaliMonth,
          tempMax: tMax,
          tempMin: tMin,
          humidityMax: humMax,
          humidityMin: humMin,
          dewPointMin,
          precipitationSum: pSum,
          precipitationProbability: pProb,
          windSpeedMax: wSpeed
        },
        thresholds
      );

      allDays.push({
        date: dateStr,
        jalaliDateStr: jalaliStr,
        jalaliMonth,
        isPast: dateStr < todayIso,
        weatherCode: wCode,
        weatherDescription: description,
        weatherIconType: iconType,
        tempMax: tMax,
        tempMin: tMin,
        humidityMax: humMax,
        humidityMin: humMin,
        dewPointMin,
        precipitationSum: pSum,
        precipitationProbability: pProb,
        windSpeedMax: wSpeed,
        uvIndexMax: uv,
        evapotranspiration: et0,
        chillingHours: chill.total,
        effectiveChillingHours: chill.effective,
        bestSprayWindow: bestWindow,
        hourlyTemps: dayHourly?.temps,
        sprayingCondition: {
          status: ops.spraying.status,
          label: ops.spraying.label,
          reason: ops.spraying.reason
        },
        operations: ops,
        dailyAlerts: alerts,
        frostRisk: tMin <= thresholds.frostWarningTemp,
        heatStressRisk: tMax >= thresholds.heatStressTemp
      });
    }

    const pastDaily = allDays.filter(d => d.isPast);
    const dailyForecasts = allDays.filter(d => !d.isPast);

    const result: WeatherData = {
      current: currentInfo,
      daily: dailyForecasts,
      pastDaily,
      chillingSummary: computeChillingSummary(pastDaily, dailyForecasts, thresholds),
      locationName,
      latitude,
      longitude,
      loading: false
    };

    weatherMemoryCache.set(cacheKey, { timestamp: Date.now(), data: result });
    try {
      localStorage.setItem(storageKey, JSON.stringify(result));
    } catch {
      // Ignore storage quota errors
    }

    return result;
  } catch {
    const fallbackData = buildRegionalFallbackWeather(latitude, longitude, locationName, thresholds);
    weatherMemoryCache.set(cacheKey, { timestamp: Date.now(), data: fallbackData });
    return fallbackData;
  }
}
