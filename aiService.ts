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
    waterSourceName?: string;
  };
}

export interface LabExtractionResult {
  analysisDate?: string;
  sampleDepth?: string;
  labName?: string;
  detectedTestTypes: ('water' | 'soil' | 'leaf')[];
  waterValues: Record<string, string>;
  soilValues: Record<string, string>;
  leafValues: Record<string, string>;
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

const WATER_KEYS = [
  'waterEc', 'waterPh', 'waterTds', 'waterSar', 'waterRsc',
  'waterCa', 'waterMg', 'waterNa', 'waterCl', 'waterHco3',
  'waterCo3', 'waterSo4', 'waterB', 'waterNo3', 'waterHardness'
] as const;

const SOIL_KEYS = [
  'soilEc', 'soilPh', 'soilTexture', 'soilSp', 'soilTnv',
  'soilOc', 'soilSar', 'soilEsp', 'soilN', 'soilP',
  'soilK', 'soilFe', 'soilZn', 'soilMn', 'soilCu',
  'soilB', 'soilCa', 'soilMg', 'soilNa', 'soilCl', 'soilHco3'
] as const;

const LEAF_KEYS = [
  'leafN', 'leafP', 'leafRefK', 'leafCa', 'leafMg',
  'leafS', 'leafFe', 'leafZn', 'leafB', 'leafMn',
  'leafCu', 'leafCl', 'leafNa'
] as const;

/**
 * استخراج خودکار پارامترهای آزمایش آب، خاک و برگ از تصویر یا PDF برگه آزمایشگاه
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
    'این فایل یک برگه نتایج آزمایشگاه آب آبیاری، خاک و/یا برگ برای باغ پسته است (ممکن است فارسی یا انگلیسی باشد).',
    'ابتدا تشخیص بده برگه شامل کدام نوع آزمایش است (آب در waterValues، خاک در soilValues، برگ در leafValues). اگر یکی از این سه نوع آزمایش در برگه نبود، تمام کلیدهای آن بخش را رشته خالی "" برگردان.',
    'فقط برای پارامترهایی که واقعاً در برگه وجود دارند مقدار قرار بده و هرگز عدد حدسی نساز.',
    'برای مقادیر عددی فقط عدد خالص با ارقام انگلیسی استاندارد (مثل 3.4 یا 7.8 و بدون واحد) برگردان.',
    'اگر چند عمق خاک وجود داشت (مثلاً 0-30 و 30-60 سانتی‌متر)، عمق سطحی/اصلی ریشه (0-30) را استخراج کن، نام عمق را در sampleDepth بنویس و در confidenceNotes توضیح بده.',
    textureHint,
    input.landInfo?.pistachioRootstock ? `رقم و پایه باغ: ${input.landInfo.pistachioRootstock}` : '',
    input.landInfo?.waterSourceName ? `منبع آب: ${input.landInfo.waterSourceName}` : '',
    'در فیلد leafInterpretation یک تفسیر تخصصی و کاربردی به زبان فارسی درباره وضعیت شوری آب/خاک، سمیت یون‌های سدیم/کلر/بور، pH، آهک و کمبود عناصر برگ و برنامه اصلاحی/کودی پسته ارائه بده.'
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
        'تو یک متخصص آزمایشگاه آب، خاک و گیاه (تغذیه پسته) هستی. وظیفه‌ات خواندن دقیق جداول آزمایشگاهی فارسی/انگلیسی و تبدیل آن به فیلدهای ساختاری waterValues، soilValues و leafValues بدون خطا و بدون جعل داده است.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          analysisDate: { type: Type.STRING, description: 'تاریخ آزمایش به شمسی مثل ۱۴۰۴/۰۳/۱۵ در صورت وجود، وگرنه رشته خالی' },
          sampleDepth: { type: Type.STRING, description: 'عمق نمونه‌برداری خاک مثل 0-30 cm یا رشته خالی' },
          labName: { type: Type.STRING, description: 'نام آزمایشگاه در صورت وجود یا رشته خالی' },
          waterValues: {
            type: Type.OBJECT,
            properties: {
              waterEc: { type: Type.STRING, description: 'شوری آب ECw (dS/m یا µS/cm تبدیل‌شده به dS/m؛ اگر µS/cm بود به 1000 تقسیم کن و در confidenceNotes بنویس)' },
              waterPh: { type: Type.STRING, description: 'اسیدیته آب pH' },
              waterTds: { type: Type.STRING, description: 'کل املاح محلول TDS (ppm یا mg/L)' },
              waterSar: { type: Type.STRING, description: 'نسبت جذب سدیم آب SAR' },
              waterRsc: { type: Type.STRING, description: 'کربنات سدیم باقیمانده RSC (meq/L)' },
              waterCa: { type: Type.STRING, description: 'کلسیم محلول آب Ca2+ (meq/L)' },
              waterMg: { type: Type.STRING, description: 'منیزیم محلول آب Mg2+ (meq/L)' },
              waterNa: { type: Type.STRING, description: 'سدیم محلول آب Na+ (meq/L)' },
              waterCl: { type: Type.STRING, description: 'کلرور آب Cl- (meq/L)' },
              waterHco3: { type: Type.STRING, description: 'بی‌کربنات آب HCO3- (meq/L)' },
              waterCo3: { type: Type.STRING, description: 'کربنات آب CO3^2- (meq/L)' },
              waterSo4: { type: Type.STRING, description: 'سولفات آب SO4^2- (meq/L)' },
              waterB: { type: Type.STRING, description: 'بور آب B (ppm یا mg/L)' },
              waterNo3: { type: Type.STRING, description: 'نیترات آب NO3- (ppm یا mg/L)' },
              waterHardness: { type: Type.STRING, description: 'سختی کل آب Total Hardness (ppm CaCO3)' }
            },
            required: [...WATER_KEYS]
          },
          soilValues: {
            type: Type.OBJECT,
            properties: {
              soilEc: { type: Type.STRING, description: 'شوری عصاره اشباع خاک ECe (dS/m)' },
              soilPh: { type: Type.STRING, description: 'اسیدیته گِل اشباع pH' },
              soilTexture: { type: Type.STRING, description: 'بافت خاک (Soil Texture)' },
              soilSp: { type: Type.STRING, description: 'درصد رطوبت اشباع SP (%)' },
              soilTnv: { type: Type.STRING, description: 'آهک کل خاک TNV / CaCO3 (%)' },
              soilOc: { type: Type.STRING, description: 'کربن آلی OC (%)' },
              soilSar: { type: Type.STRING, description: 'نسبت جذب سدیم خاک SAR' },
              soilEsp: { type: Type.STRING, description: 'درصد سدیم تبادلی ESP (%)' },
              soilN: { type: Type.STRING, description: 'ازت کل خاک Total N (%)' },
              soilP: { type: Type.STRING, description: 'فسفر قابل جذب Olsen-P (ppm)' },
              soilK: { type: Type.STRING, description: 'پتاسیم قابل جذب K (ppm)' },
              soilFe: { type: Type.STRING, description: 'آهن قابل جذب DTPA-Fe (ppm)' },
              soilZn: { type: Type.STRING, description: 'روی قابل جذب DTPA-Zn (ppm)' },
              soilMn: { type: Type.STRING, description: 'منگنز قابل جذب DTPA-Mn (ppm)' },
              soilCu: { type: Type.STRING, description: 'مس قابل جذب DTPA-Cu (ppm)' },
              soilB: { type: Type.STRING, description: 'بور قابل جذب خاک B (ppm)' },
              soilCa: { type: Type.STRING, description: 'کلسیم عصاره اشباع Ca2+ (meq/L)' },
              soilMg: { type: Type.STRING, description: 'منیزیم عصاره اشباع Mg2+ (meq/L)' },
              soilNa: { type: Type.STRING, description: 'سدیم عصاره اشباع Na+ (meq/L)' },
              soilCl: { type: Type.STRING, description: 'کلرور عصاره اشباع Cl- (meq/L)' },
              soilHco3: { type: Type.STRING, description: 'بی‌کربنات عصاره اشباع HCO3- (meq/L)' }
            },
            required: [...SOIL_KEYS]
          },
          leafValues: {
            type: Type.OBJECT,
            properties: {
              leafN: { type: Type.STRING, description: 'نیتروژن/ازت برگ N (%)' },
              leafP: { type: Type.STRING, description: 'فسفر برگ P (%)' },
              leafRefK: { type: Type.STRING, description: 'پتاسیم برگ K (%)' },
              leafCa: { type: Type.STRING, description: 'کلسیم برگ Ca (%)' },
              leafMg: { type: Type.STRING, description: 'منیزیم برگ Mg (%)' },
              leafS: { type: Type.STRING, description: 'گوگرد برگ S (%)' },
              leafFe: { type: Type.STRING, description: 'آهن برگ Fe (ppm)' },
              leafZn: { type: Type.STRING, description: 'روی برگ Zn (ppm)' },
              leafB: { type: Type.STRING, description: 'بور برگ B (ppm)' },
              leafMn: { type: Type.STRING, description: 'منگنز برگ Mn (ppm)' },
              leafCu: { type: Type.STRING, description: 'مس برگ Cu (ppm)' },
              leafCl: { type: Type.STRING, description: 'کلر برگ Cl (%)' },
              leafNa: { type: Type.STRING, description: 'سدیم برگ Na (%)' }
            },
            required: [...LEAF_KEYS]
          },
          leafInterpretation: { type: Type.STRING, description: 'تفسیر جامع تغذیه‌ای، شوری و اصلاحی پسته به فارسی بر اساس مقادیر استخراج‌شده' },
          confidenceNotes: { type: Type.STRING, description: 'یادداشت کوتاه درباره دقت خوانش، واحدها، عمق خاک یا مواردی که باید بازبینی شود' }
        },
        required: [
          'analysisDate',
          'sampleDepth',
          'labName',
          'waterValues',
          'soilValues',
          'leafValues',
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

  const pickBucket = (src: Record<string, any> | undefined, keys: readonly string[]): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const k of keys) {
      const val = clean(src?.[k]);
      if (val) out[k] = val;
    }
    return out;
  };

  const waterValues = pickBucket(parsed.waterValues, WATER_KEYS);
  const soilValues = pickBucket(parsed.soilValues, SOIL_KEYS);
  const leafValues = pickBucket(parsed.leafValues, LEAF_KEYS);

  const detectedTestTypes: ('water' | 'soil' | 'leaf')[] = [];
  if (Object.keys(waterValues).length > 0) detectedTestTypes.push('water');
  if (Object.keys(soilValues).length > 0) detectedTestTypes.push('soil');
  if (Object.keys(leafValues).length > 0) detectedTestTypes.push('leaf');

  const extractedFieldsCount =
    Object.keys(waterValues).length +
    Object.keys(soilValues).length +
    Object.keys(leafValues).length;

  return {
    analysisDate: clean(parsed.analysisDate),
    sampleDepth: clean(parsed.sampleDepth),
    labName: clean(parsed.labName),
    detectedTestTypes,
    waterValues,
    soilValues,
    leafValues,
    soilEc: soilValues.soilEc || '',
    soilPh: soilValues.soilPh || '',
    soilTexture: soilValues.soilTexture || '',
    soilTnv: soilValues.soilTnv || '',
    soilOc: soilValues.soilOc || '',
    soilSar: soilValues.soilSar || '',
    leafN: leafValues.leafN || '',
    leafP: leafValues.leafP || '',
    leafRefK: leafValues.leafRefK || '',
    leafFe: leafValues.leafFe || '',
    leafZn: leafValues.leafZn || '',
    leafB: leafValues.leafB || '',
    leafInterpretation: clean(parsed.leafInterpretation),
    confidenceNotes: clean(parsed.confidenceNotes),
    extractedFieldsCount
  };
}

/**
 * تفسیر تخصصی مقادیر آب، خاک و برگ واردشده به‌صورت دستی (اختیاری)
 */
export async function interpretLabValues(input: {
  values: Record<string, any>;
  landInfo?: { name?: string; pistachioRootstock?: string; irrigationSystem?: string; waterSourceName?: string };
}): Promise<{ interpretation: string }> {
  const ai = getGeminiClient();
  const v = input.values || {};

  const formatBucket = (bucket: Record<string, any> | undefined, fallbacks?: Record<string, any>) => {
    const merged: Record<string, any> = { ...(fallbacks || {}), ...(bucket || {}) };
    return Object.entries(merged)
      .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
      .map(([k, val]) => `${k}: ${val}`)
      .join(' | ');
  };

  const waterLine = formatBucket(v.waterValues);
  const soilLine = formatBucket(v.soilValues, {
    soilEc: v.soilEc,
    soilPh: v.soilPh,
    soilTexture: v.soilTexture,
    soilTnv: v.soilTnv,
    soilOc: v.soilOc,
    soilSar: v.soilSar
  });
  const leafLine = formatBucket(v.leafValues, {
    leafN: v.leafN,
    leafP: v.leafP,
    leafRefK: v.leafRefK,
    leafFe: v.leafFe,
    leafZn: v.leafZn,
    leafB: v.leafB
  });

  const prompt = [
    'بر اساس مقادیر زیر از آزمایش‌های آب، خاک و/یا برگ باغ پسته، یک تفسیر تخصصی، علمی و کاربردی به زبان فارسی (شامل تشخیص شوری/سدیمی‌بودن آب و خاک، خطر رسوب‌گذاری، سمیت یون‌های کلر/سدیم/بور، کمبود عناصر پرمصرف و ریزمغذی و برنامه اصلاحی و کودی پیشنهادی) بنویس:',
    input.landInfo?.name ? `باغ: ${input.landInfo.name}` : '',
    input.landInfo?.pistachioRootstock ? `رقم/پایه: ${input.landInfo.pistachioRootstock}` : '',
    input.landInfo?.irrigationSystem ? `سیستم آبیاری: ${input.landInfo.irrigationSystem}` : '',
    input.landInfo?.waterSourceName ? `منبع آب: ${input.landInfo.waterSourceName}` : '',
    v.sampleDepth ? `عمق نمونه‌برداری: ${v.sampleDepth}` : '',
    v.labName ? `آزمایشگاه: ${v.labName}` : '',
    waterLine ? `آزمایش آب -> ${waterLine}` : '',
    soilLine ? `آزمایش خاک -> ${soilLine}` : '',
    leafLine ? `آزمایش برگ -> ${leafLine}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'تو متخصص آب، خاک و تغذیه باغات پسته در ایران هستی. پاسخ را در ۴ تا ۷ خط دقیق، علمی و آماده درج در پرونده آزمایشگاه باغدار به زبان فارسی بنویس و بدون علامت‌های مارک‌داون اضافی ارائه کن.'
    }
  });

  return { interpretation: (response.text || '').trim() };
}

export { formatGeminiError };
