import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

const ALLOWED_LAB_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf'
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif'
]);

// حداکثر اندازه مجاز فایل ارسالی (حدود ۱۲ مگابایت باینری ≈ ۱۶ مگابایت Base64)
const MAX_BASE64_LENGTH = 16 * 1024 * 1024;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('کلید دسترسی سرویس هوش مصنوعی (GEMINI_API_KEY) روی سرور تنظیم نشده است.');
    (err as any).statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function stripDataUrlPrefix(input: string): { base64: string; detectedMime?: string } {
  const trimmed = (input || '').trim();
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { detectedMime: match[1].toLowerCase(), base64: match[2].trim() };
  }
  return { base64: trimmed };
}

function formatGeminiError(error: any): { status: number; message: string } {
  if (error?.statusCode && typeof error.statusCode === 'number') {
    return { status: error.statusCode, message: error.message || 'خطا در سرویس هوش مصنوعی' };
  }
  const rawMessage = String(error?.message || error || '');
  const status = Number(error?.status || error?.code || 500);

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'کلید هوش مصنوعی معتبر نیست یا دسترسی آن محدود است. لطفاً تنظیمات GEMINI_API_KEY را بررسی کنید.'
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'سقف استفاده موقت از سرویس هوش مصنوعی تکمیل شده است. لطفاً چند لحظه بعد دوباره تلاش کنید.'
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: 'ارتباط با سرویس هوش مصنوعی با خطا مواجه شد. لطفاً مجدداً تلاش کنید.'
  };
}

export interface VisitAiInput {
  land?: {
    name?: string;
    areaHectares?: number;
    pistachioRootstock?: string;
    plantingYear?: number;
    irrigationSystem?: string;
    irrigationPeriod?: string;
    priorHistory?: Record<string, any>;
  };
  visitData: Record<string, any>;
  extraSymptoms?: string;
  availablePesticides?: string[];
  availableFertilizers?: string[];
  imageData?: string;
  imageMimeType?: string;
}

export interface VisitAiRecommendationResult {
  diagnosisSummary: string;
  recommendationText: string;
  suggestedCategory: 'pest_control' | 'nutrition' | 'agronomy';
  suggestedNextVisitDays: number;
  warnings: string[];
}

/**
 * تولید توصیه کارشناسی پایش باغ پسته بر اساس علائم ثبت‌شده در فرم و (اختیاری) تصویر برگ/درخت
 */
export async function generateVisitRecommendation(
  input: VisitAiInput
): Promise<VisitAiRecommendationResult> {
  const ai = getGeminiClient();

  const { land, visitData, extraSymptoms, availablePesticides, availableFertilizers, imageData, imageMimeType } = input;

  // استخراج علائم غیرعادی و کلیدی برای تمرکز دقیق‌تر مدل
  const activeObservations: string[] = [];
  const symptomLabels: Record<string, string> = {
    psyllid: 'پسیل معمولی پسته',
    psyllaDensity: 'تراکم پوره پسیل',
    stinkbugStatus: 'سن‌های پسته',
    twigBorerStatus: 'سرشاخه‌خوار پسته',
    seedWaspStatus: 'زنبور مغزخوار پسته',
    trunkBorerStatus: 'تنه‌خوار',
    leopardMothStatus: 'کرم خراط',
    carobMothStatus: 'کرم گلوگاه / پروانه میوه',
    scaleInsectStatus: 'شپشک‌های سپردار',
    gallAphidStatus: 'شته‌های گال‌ساز',
    otherPests: 'سایر آفات',
    spiderMiteStatus: 'کنه تارعنکبوتی',
    otherFolivorousMitesStatus: 'سایر کنه‌های برگ‌خوار',
    verticilliumStatus: 'پژمردگی ورتیسیلیومی',
    gummosis: 'پوسیدگی ریشه و طوقه (گموز)',
    dieback: 'سرشاخه‌خشکیدگی / بوتریوسفاریا',
    alternariaStatus: 'لکه برگی آلترناریایی',
    aspergillusStatus: 'آلودگی آسپرژیلوسی (آفلاتوکسین)',
    septoriaStatus: 'لکه برگی سپتوریایی',
    armillariaStatus: 'پوسیدگی آرمیلاریایی ریشه',
    powderyMildewStatus: 'سفیدک سطحی',
    bacterialBlightStatus: 'سوختگی باکتریایی',
    crownGallStatus: 'سرطان طوقه',
    witchesBroomStatus: 'جاروک پسته',
    rootKnotNematodeStatus: 'نماتد ریشه‌گره',
    salinityInjury: 'شوری خاک و آب',
    springFrostStatus: 'سرمازدگی بهاره',
    blankingAndNonSplittingStatus: 'پوکی و خندانی نشدن',
    zincBoronDeficiencyStatus: 'کمبود روی (روزت) و بور',
    nutrientDeficiency: 'یادداشت کمبودهای تغذیه‌ای'
  };

  for (const [key, label] of Object.entries(symptomLabels)) {
    const val = visitData?.[key];
    if (
      typeof val === 'string' &&
      val.trim() &&
      !val.includes('بدون آلودگی') &&
      !val.includes('بدون علائم') &&
      !val.includes('بدون پوره و تخم')
    ) {
      activeObservations.push(`- ${label}: ${val.trim()}`);
    }
  }

  const promptLines = [
    'اطلاعات قطعه باغ پسته:',
    `- نام باغ: ${land?.name || 'نامشخص'}`,
    `- رقم و پایه: ${land?.pistachioRootstock || 'نامشخص'}`,
    `- مساحت: ${land?.areaHectares ?? 'نامشخص'} هکتار`,
    `- سیستم و مدار آبیاری: ${land?.irrigationSystem || 'نامشخص'} (${land?.irrigationPeriod || 'نامشخص'})`,
    land?.priorHistory?.chronicIssues?.length
      ? `- تنش‌ها و آفات مزمن سابقه قبلی باغ: ${land.priorHistory.chronicIssues.join('، ')}`
      : '',
    '',
    'اطلاعات پایش میدانی فعلی:',
    `- تاریخ بازدید: ${visitData?.visitDate || 'نامشخص'}`,
    `- وضعیت سال بار: ${visitData?.cropYearStatus || 'نامشخص'}`,
    `- مرحله رشدی / فنولوژی: ${visitData?.growthStage || 'نامشخص'}`,
    `- شادابی درختان: ${visitData?.treeVigor || 'نامشخص'} | بار محصول: ${visitData?.fruitLoad || 'نامشخص'}`,
    `- شرایط جوی زمان بازدید: ${visitData?.weatherCondition || 'نامشخص'}، دما ${visitData?.temperature ?? '---'} درجه، رطوبت ${visitData?.humidity ?? '---'}%، باد ${visitData?.windSpeed ?? '---'} km/h`,
    '',
    'علائم و مشاهدات ثبت‌شده در فرم:',
    activeObservations.length > 0 ? activeObservations.join('\n') : '- در فرم همه آفات و بیماری‌ها سالم/بدون علائم ثبت شده‌اند.',
    extraSymptoms?.trim() ? `\nعلائم تکمیلی مشاهده‌شده توسط کارشناس در باغ:\n${extraSymptoms.trim()}` : '',
    availablePesticides?.length ? `\nسموم و ترکیبات موجود در فهرست پایه سامانه: ${availablePesticides.slice(0, 20).join('، ')}` : '',
    availableFertilizers?.length ? `کودهای موجود در فهرست پایه سامانه: ${availableFertilizers.slice(0, 20).join('، ')}` : '',
    '',
    'لطفاً یک توصیه تخصصی، اجرایی، ایمن و متناسب با اصول مدیریت تلفیقی آفات (IPM) و تغذیه باغات پسته ایران به زبان فارسی روان و ساختاریافته ارائه بده.'
  ].filter(Boolean);

  const parts: any[] = [];

  if (imageData && imageData.trim()) {
    const { base64, detectedMime } = stripDataUrlPrefix(imageData);
    const mime = (imageMimeType || detectedMime || 'image/jpeg').toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      const err = new Error('فرمت تصویر ارسالی پشتیبانی نمی‌شود. لطفاً JPG، PNG یا WebP انتخاب کنید.');
      (err as any).statusCode = 400;
      throw err;
    }
    if (base64.length > MAX_BASE64_LENGTH) {
      const err = new Error('حجم تصویر ارسالی بیش از حد مجاز است (حداکثر ۱۲ مگابایت).');
      (err as any).statusCode = 400;
      throw err;
    }
    parts.push({
      inlineData: {
        mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
        data: base64
      }
    });
  }

  parts.push({ text: promptLines.join('\n') });

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: { parts },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      systemInstruction:
        'تو یک کارشناس ارشد گیاه‌پزشکی و باغبانی پسته در ایران هستی که به مهندسان مشاور کمک می‌کنی بر اساس علائم میدانی، مرحله فنولوژی و شرایط آب‌وهوایی، پیش‌نویس توصیه فنی IPM و تغذیه تهیه کنند. ' +
        'اصول الزامی: ۱) اگر هیچ آفتی بالای آستانه زیان نیست، سم‌پاشی غیرضروری تجویز نکن و اقدامات پیشگیرانه/تغذیه‌ای متناسب با فاز رشدی پیشنهاد بده. ' +
        '۲) در صورت بالا بودن سرعت باد (>۱۵ km/h) یا دمای بالا (>۳۵°C)، حتماً هشدار زمان مناسب محلول‌پاشی (اوایل صبح یا خنکی عصر) را ذکر کن. ' +
        '۳) دوزها را به شکل استاندارد باغبانی (مثلاً در هزار لیتر آب یا کیلوگرم در هکتار) و با رعایت تناوب گروه سموم (جلوگیری از مقاومت پسیل) بیان کن. ' +
        '۴) متن recommendationText باید مستقیماً آماده درج در پرونده و ابلاغ به باغدار باشد (مختصر، شماره‌گذاری‌شده، کاربردی، حدود ۴ تا ۸ خط).',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          diagnosisSummary: {
            type: Type.STRING,
            description: 'خلاصه تشخیص وضعیت باغ و علائم کلیدی در ۱ تا ۲ جمله فارسی'
          },
          recommendationText: {
            type: Type.STRING,
            description: 'متن کامل توصیه کارشناسی و نسخه اجرایی آماده ثبت در کادر توصیه بازدید'
          },
          suggestedCategory: {
            type: Type.STRING,
            description: 'یکی از مقادیر: pest_control یا nutrition یا agronomy'
          },
          suggestedNextVisitDays: {
            type: Type.INTEGER,
            description: 'فاصله پیشنهادی بازدید بعدی به روز (بین ۵ تا ۳۰)'
          },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'لیست هشدارهای کوتاه مهم (شرایط جوی، عدم اختلاط، دوره کارنس یا نیاز به آزمایشگاه)'
          }
        },
        required: ['diagnosisSummary', 'recommendationText', 'suggestedCategory', 'suggestedNextVisitDays', 'warnings']
      }
    }
  });

  const rawText = (response.text || '').trim();
  const parsed = JSON.parse(rawText);

  const validCategory =
    parsed.suggestedCategory === 'nutrition' || parsed.suggestedCategory === 'agronomy'
      ? parsed.suggestedCategory
      : 'pest_control';

  return {
    diagnosisSummary: String(parsed.diagnosisSummary || ''),
    recommendationText: String(parsed.recommendationText || ''),
    suggestedCategory: validCategory,
    suggestedNextVisitDays: Math.min(45, Math.max(3, Number(parsed.suggestedNextVisitDays) || 14)),
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String).filter(Boolean) : []
  };
}

export interface LabExtractionInput {
  fileData: string;
  mimeType?: string;
  fileName?: string;
  soilTextureOptions?: string[];
  landInfo?: {
    name?: string;
    pistachioRootstock?: string;
    irrigationSystem?: string;
  };
}

export interface LabExtractionResult {
  analysisDate?: string;
  soilEc?: string;
  soilPh?: string;
  soilTexture?: string;
  soilTnv?: string;
  soilOc?: string;
  soilSar?: string;
  leafN?: string;
  leafP?: string;
  leafRefK?: string;
  leafFe?: string;
  leafZn?: string;
  leafB?: string;
  leafInterpretation?: string;
  confidenceNotes?: string;
  extractedFieldsCount: number;
}

/**
 * استخراج خودکار پارامترهای آزمایش خاک و برگ از تصویر یا PDF برگه آزمایشگاه
 */
export async function extractLabSheetFromDocument(
  input: LabExtractionInput
): Promise<LabExtractionResult> {
  const ai = getGeminiClient();

  if (!input.fileData || !input.fileData.trim()) {
    const err = new Error('فایل برگه آزمایش ارسال نشده است.');
    (err as any).statusCode = 400;
    throw err;
  }

  const { base64, detectedMime } = stripDataUrlPrefix(input.fileData);
  const mime = (input.mimeType || detectedMime || '').toLowerCase();

  if (!ALLOWED_LAB_MIMES.has(mime)) {
    const err = new Error('فرمت فایل پشتیبانی نمی‌شود. لطفاً تصویر (JPG، PNG، WebP) یا PDF برگه آزمایش را بارگذاری کنید.');
    (err as any).statusCode = 400;
    throw err;
  }

  if (base64.length > MAX_BASE64_LENGTH) {
    const err = new Error('حجم فایل برگه آزمایش بیش از حد مجاز است (حداکثر ۱۲ مگابایت).');
    (err as any).statusCode = 400;
    throw err;
  }

  const textureHint =
    input.soilTextureOptions && input.soilTextureOptions.length > 0
      ? `در صورت وجود بافت خاک در برگه، اگر با یکی از گزینه‌های زیر مطابقت دارد دقیقاً همان عنوان را برگردان: ${input.soilTextureOptions.join(' | ')}`
      : 'بافت خاک را به فارسی و در صورت امکان با معادل انگلیسی آن (مثل: شنی لومی (Sandy Loam)) برگردان.';

  const prompt = [
    'این فایل یک برگه نتایج آزمایشگاه خاک و/یا برگ برای باغ پسته است (ممکن است فارسی یا انگلیسی باشد).',
    'لطفاً مقادیر عددی موجود در برگه را با دقت بالا استخراج کن و فقط برای فیلدهایی که واقعاً در برگه وجود دارند مقدار قرار بده. اگر فیلدی در برگه نبود یا خوانا نبود، رشته خالی "" برگردان و هرگز عدد حدسی نساز.',
    'برای اعداد فقط مقدار عددی خالص (با ارقام انگلیسی استاندارد مثل 3.4 یا 7.8 و بدون واحد) برگردان.',
    'اگر چند عمق خاک وجود داشت (مثلاً 0-30 و 30-60 سانتی‌متر)، مقدار عمق سطحی/اصلی ریشه (0-30 یا میانگین لایه ریشه) را در فیلد قرار بده و در confidenceNotes توضیح بده.',
    textureHint,
    input.landInfo?.pistachioRootstock ? `رقم و پایه باغ: ${input.landInfo.pistachioRootstock}` : '',
    'در فیلد leafInterpretation یک تفسیر تخصصی و کاربردی به زبان فارسی درباره وضعیت شوری، pH، آهک و عناصر استخراج‌شده برای درخت پسته و پیشنهاد اصلاحی/کودی ارائه بده.'
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
            data: base64
          }
        },
        { text: prompt }
      ]
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'تو یک متخصص آزمایشگاه آب، خاک و گیاه (تغذیه پسته) هستی. وظیفه‌ات خواندن دقیق جداول آزمایشگاهی فارسی/انگلیسی و تبدیل آن به فیلدهای ساختاری بدون خطا و بدون جعل داده است.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          analysisDate: { type: Type.STRING, description: 'تاریخ آزمایش به شمسی مثل ۱۴۰۴/۰۳/۱۵ در صورت وجود، وگرنه رشته خالی' },
          soilEc: { type: Type.STRING, description: 'شوری خاک EC به dS/m (فقط عدد)' },
          soilPh: { type: Type.STRING, description: 'اسیدیته خاک pH (فقط عدد)' },
          soilTexture: { type: Type.STRING, description: 'بافت خاک (Soil Texture)' },
          soilTnv: { type: Type.STRING, description: 'درصد آهک کل TNV یا CaCO3 (فقط عدد)' },
          soilOc: { type: Type.STRING, description: 'درصد کربن آلی OC یا Organic Carbon (فقط عدد)' },
          soilSar: { type: Type.STRING, description: 'نسبت جذب سدیم SAR (فقط عدد)' },
          leafN: { type: Type.STRING, description: 'درصد ازت برگ N (فقط عدد)' },
          leafP: { type: Type.STRING, description: 'درصد فسفر برگ P (فقط عدد)' },
          leafRefK: { type: Type.STRING, description: 'درصد پتاسیم برگ K (فقط عدد)' },
          leafFe: { type: Type.STRING, description: 'آهن برگ Fe به ppm یا mg/kg (فقط عدد)' },
          leafZn: { type: Type.STRING, description: 'روی برگ Zn به ppm یا mg/kg (فقط عدد)' },
          leafB: { type: Type.STRING, description: 'بور برگ B به ppm یا mg/kg (فقط عدد)' },
          leafInterpretation: { type: Type.STRING, description: 'تفسیر جامع تغذیه‌ای و توصیه کودی پسته به فارسی بر اساس مقادیر استخراج‌شده' },
          confidenceNotes: { type: Type.STRING, description: 'یادداشت کوتاه درباره دقت خوانش، عمق خاک یا مواردی که باید توسط کارشناس بازبینی شود' }
        },
        required: [
          'analysisDate',
          'soilEc',
          'soilPh',
          'soilTexture',
          'soilTnv',
          'soilOc',
          'soilSar',
          'leafN',
          'leafP',
          'leafRefK',
          'leafFe',
          'leafZn',
          'leafB',
          'leafInterpretation',
          'confidenceNotes'
        ]
      }
    }
  });

  const rawText = (response.text || '').trim();
  const parsed = JSON.parse(rawText);

  const clean = (v: unknown) => {
    const s = String(v ?? '').trim();
    if (!s || s === 'null' || s === 'undefined' || s === '---' || s === '-') return '';
    return s;
  };

  const result: LabExtractionResult = {
    analysisDate: clean(parsed.analysisDate),
    soilEc: clean(parsed.soilEc),
    soilPh: clean(parsed.soilPh),
    soilTexture: clean(parsed.soilTexture),
    soilTnv: clean(parsed.soilTnv),
    soilOc: clean(parsed.soilOc),
    soilSar: clean(parsed.soilSar),
    leafN: clean(parsed.leafN),
    leafP: clean(parsed.leafP),
    leafRefK: clean(parsed.leafRefK),
    leafFe: clean(parsed.leafFe),
    leafZn: clean(parsed.leafZn),
    leafB: clean(parsed.leafB),
    leafInterpretation: clean(parsed.leafInterpretation),
    confidenceNotes: clean(parsed.confidenceNotes),
    extractedFieldsCount: 0
  };

  const trackedKeys: (keyof LabExtractionResult)[] = [
    'soilEc',
    'soilPh',
    'soilTexture',
    'soilTnv',
    'soilOc',
    'soilSar',
    'leafN',
    'leafP',
    'leafRefK',
    'leafFe',
    'leafZn',
    'leafB'
  ];

  result.extractedFieldsCount = trackedKeys.filter(k => Boolean(result[k])).length;
  return result;
}

/**
 * تفسیر تخصصی مقادیر خاک و برگ واردشده به‌صورت دستی (اختیاری)
 */
export async function interpretLabValues(input: {
  values: Record<string, any>;
  landInfo?: { name?: string; pistachioRootstock?: string; irrigationSystem?: string };
}): Promise<{ interpretation: string }> {
  const ai = getGeminiClient();
  const v = input.values || {};

  const prompt = [
    'بر اساس مقادیر زیر از آزمایش خاک و برگ باغ پسته، یک تفسیر تخصصی، مختصر و کاربردی به زبان فارسی (شامل تشخیص کمبودها/محدودیت‌های شوری و آهک و برنامه کودی پیشنهادی) بنویس:',
    input.landInfo?.name ? `باغ: ${input.landInfo.name}` : '',
    input.landInfo?.pistachioRootstock ? `رقم/پایه: ${input.landInfo.pistachioRootstock}` : '',
    input.landInfo?.irrigationSystem ? `سیستم آبیاری: ${input.landInfo.irrigationSystem}` : '',
    `خاک -> EC: ${v.soilEc || 'ثبت نشده'} dS/m | pH: ${v.soilPh || 'ثبت نشده'} | بافت: ${v.soilTexture || 'ثبت نشده'} | آهک TNV: ${v.soilTnv || 'ثبت نشده'}% | کربن آلی OC: ${v.soilOc || 'ثبت نشده'}% | SAR: ${v.soilSar || 'ثبت نشده'}`,
    `برگ -> N: ${v.leafN || 'ثبت نشده'}% | P: ${v.leafP || 'ثبت نشده'}% | K: ${v.leafRefK || 'ثبت نشده'}% | Fe: ${v.leafFe || 'ثبت نشده'} ppm | Zn: ${v.leafZn || 'ثبت نشده'} ppm | B: ${v.leafB || 'ثبت نشده'} ppm`
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'تو متخصص تغذیه باغات پسته در ایران هستی. پاسخ را در ۳ تا ۶ خط دقیق، علمی و آماده درج در پرونده آزمایشگاه باغدار به زبان فارسی بنویس و بدون علامت‌های مارک‌داون اضافی ارائه کن.'
    }
  });

  return { interpretation: (response.text || '').trim() };
}

export { formatGeminiError };
