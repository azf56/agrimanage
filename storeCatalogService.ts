import { Task, Land, StoreProduct, MatchedStoreInput } from './types';

// کاتالوگ استاندارد نهاده‌های تخصصی باغات پسته (تطبیق داده شده با بازار نهاده کشاورزی ایران)
// نکته: این لیست صرفاً به عنوان Fallback حالت آفلاین استفاده می‌شود و دارای علامت isStale: true خواهد بود.
export const standardStoreProducts: StoreProduct[] = [
  {
    id: 'prod_polygan_soap',
    name: 'صابون محلول‌پاشی ارگانیک پالیگان (گالن ۲۰ لیتری)',
    brand: 'کیمیا شیمی / Polygan',
    category: 'pesticide',
    categoryLabel: 'شوینده و آفت‌کش ارگانیک',
    activeIngredient: 'Potassium Salts of Fatty Acids (صابون پتاسیمی)',
    packSize: 'گالن ۲۰ لیتری',
    packSizeValue: 20, // مقدار عددی بسته
    pricePerUnit: 1850000,
    unit: 'لیتر',
    applicationRatePer1000L: '۲ الی ۲.۵ لیتر در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 2.5, // لیتر در هکتار
    inStock: true,
    stockCount: 45,
    description: 'شستشوی مؤثر عسلک پسیل و از بین بردن پوره‌های سنین اولیه بدون ایجاد مقاومت دارویی و بدون دوره کارنس.',
    matchingKeywords: ['صابون', 'پالیگان', 'پسیل', 'شیره', 'عسلک', 'شستشو', 'شوینده']
  },
  {
    id: 'prod_cal_bor',
    name: 'کلات کلسیم-بور مایع غلیظ (Cal-Bor)',
    brand: 'اگروسولوشن / AgroSolution',
    category: 'nutrition',
    categoryLabel: 'کود تقویتی و ضد لکه',
    activeIngredient: 'Calcium 12% + Boron 2% (کلسیم و بور کمپلکس شده)',
    packSize: 'بطری ۵ لیتری',
    packSizeValue: 5,
    pricePerUnit: 1450000,
    unit: 'لیتر',
    applicationRatePer1000L: '۲ لیتر در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 2.0, // لیتر در هکتار
    inStock: true,
    stockCount: 60,
    description: 'استحکام دیواره سلولی پوست استخوانی، جلوگیری از لکه پوست استخوانی و سقط جنین و سرسیاهی دانه پسته.',
    matchingKeywords: ['کلسیم', 'بور', 'پوست استخوانی', 'سرسیاهی', 'لکه', 'calcium', 'boron']
  },
  {
    id: 'prod_k2so4_soluble',
    name: 'سولفات پتاسیم محلول در آب (سولپات ۵۰٪ K2O)',
    brand: 'تسکو / Tessenderlo بلژیک',
    category: 'nutrition',
    categoryLabel: 'کود پرکننده مغز',
    activeIngredient: 'Potassium Sulfate (K2O 50% + S 18%)',
    packSize: 'کیسه ۲۵ کیلوگرمی',
    packSizeValue: 25,
    pricePerUnit: 2950000,
    unit: 'کیلوگرم',
    applicationRatePer1000L: '۵ کیلوگرم در ۱۰۰۰ لیتر محلول‌پاشی یا ۲۵ کیلوگرم در هکتار همراه آب آبیاری',
    standardRatePerHectare: 15, // کیلوگرم در هکتار
    inStock: true,
    stockCount: 120,
    description: 'تسریع و بهبود پر شدن مغز پسته، افزایش وزن صد دانه و کاهش درصد پوکی و دهان‌بستگی.',
    matchingKeywords: ['پتاسیم', 'سولفات پتاسیم', 'سولپات', 'پر شدن مغز', 'خندانی', 'پتاس']
  },
  {
    id: 'prod_zn_chelate',
    name: 'کود کلات روی ۱۴٪ EDTA ویژه پسته',
    brand: 'پلنت فید / PlantFeed',
    category: 'nutrition',
    categoryLabel: 'کود ریزمغذی برگی',
    activeIngredient: 'Zinc EDTA 14%',
    packSize: 'بسته ۱ کیلوگرمی',
    packSizeValue: 1,
    pricePerUnit: 420000,
    unit: 'کیلوگرم',
    applicationRatePer1000L: '۱ تا ۱.۵ کیلوگرم در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 1.2,
    inStock: true,
    stockCount: 85,
    description: 'رفع عارضه جارویی شدن (روست)، بهبود اندازه برگچه‌ها و تحریک تمایز جوانه‌های زایشی سال بعد.',
    matchingKeywords: ['روی', 'زنک', 'zn', 'زینک', 'روزت', 'کلات روی', 'جارویی']
  },
  {
    id: 'prod_enidor_mite',
    name: 'کنه‌کش تخصصی انویدور (اسپیرودیکلوفن ۲۴۰ SC)',
    brand: 'بایر آلمان / Bayer',
    category: 'pesticide',
    categoryLabel: 'سموم دفع آفات',
    activeIngredient: 'Spirodiclofen 240 g/L',
    packSize: 'بطری ۱ لیتری',
    packSizeValue: 1,
    pricePerUnit: 2100000,
    unit: 'لیتر',
    applicationRatePer1000L: '۰.۴ الی ۰.۵ لیتر در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 0.5,
    inStock: true,
    stockCount: 30,
    description: 'کنترل قطعی انواع کنه‌های زنگار و تارتن پسته در تمامی مراحل رشدی تخم، پوره و حشره بالغ.',
    matchingKeywords: ['کنه', 'انویدور', 'اسپیرودیکلوفن', 'زنگار', 'تارتن', 'تار عنکبوتی']
  },
  {
    id: 'prod_seaweed_extract',
    name: 'عصاره خالص جلبک دریایی آسکوفیلوم (Ascophyllum)',
    brand: 'آلگارین / AlgaRin',
    category: 'nutrition',
    categoryLabel: 'محرک رشد و ضد تنش',
    activeIngredient: 'Ascophyllum Nodosum Extract 100% + Betaines',
    packSize: 'بطری ۱ لیتری',
    packSizeValue: 1,
    pricePerUnit: 890000,
    unit: 'لیتر',
    applicationRatePer1000L: '۱ الی ۱.۵ لیتر در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 1.2,
    inStock: true,
    stockCount: 50,
    description: 'افزایش مقاومت درخت به تنش‌های گرمایی تابستان و خشکی، تسریع جذب عناصر غذایی در کنار کلسیم و روی.',
    matchingKeywords: ['جلبک', 'دریایی', 'آسکوفیلوم', 'ضد تنش', 'محرک رشد', 'آمینو اسید', 'تنش گرمایی']
  },
  {
    id: 'prod_kaolin_powder',
    name: 'پودر کائولین میکرونیزه فرآوری‌شده (پوشش ضد گرمازدگی)',
    brand: 'سپید پوشش پارس / Kaolin WP',
    category: 'pesticide',
    categoryLabel: 'حفاظتی و دافع فیزیکی',
    activeIngredient: 'Processed Aluminum Silicate 95%',
    packSize: 'کیسه ۲۵ کیلوگرمی',
    packSizeValue: 25,
    pricePerUnit: 850000,
    unit: 'کیلوگرم',
    applicationRatePer1000L: '۴۰ تا ۵۰ کیلوگرم در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 40,
    inStock: true,
    stockCount: 70,
    description: 'ایجاد پوشش سفید بازتابنده روی تاج درخت، کاهش دمای برگ تا ۵ درجه و مهار تخم‌ریزی پسیل پسته.',
    matchingKeywords: ['کائولین', 'ضد آفتاب', 'آفتاب سوختگی', 'گرمازدگی', 'سفید کننده', 'دافع']
  },
  {
    id: 'prod_sulfur_liquid',
    name: 'گوگرد مایع حشره‌کش و قارچ‌کش پالایشگاهی',
    brand: 'گوگرد آریا / Liquid Sulfur',
    category: 'pesticide',
    categoryLabel: 'ترکیبات گوگردی',
    activeIngredient: 'Elemental Sulfur 80% micronized',
    packSize: 'گالن ۲۰ لیتری',
    packSizeValue: 20,
    pricePerUnit: 1650000,
    unit: 'لیتر',
    applicationRatePer1000L: '۳ لیتر در ۱۰۰۰ لیتر آب',
    standardRatePerHectare: 3.0,
    inStock: true,
    stockCount: 35,
    description: 'کنترل کنه و دورکننده حشرات مکنده، اصلاح سطحی خاک و ضدعفونی اندام‌های هوایی درخت.',
    matchingKeywords: ['گوگرد', 'سولفور', 'سولفوریک', 'قارچ', 'ضدعفونی']
  }
];

/**
 * بررسی هوشمند و تطبیق نهاده‌های فروشگاه بر اساس شرح وظیفه، توصیه کارشناس و مساحت قطعه باغ
 * بدون fallback پیش‌فرض: اگر تطبیقی نبود matchedInputs خالی برگردانده می‌شود.
 */
export function matchProductsForTask(task: Task, land?: Land, customCatalog?: StoreProduct[]): MatchedStoreInput[] {
  const content = `${task.title || ''} ${task.description || ''} ${task.sourceRecommendation || ''}`.toLowerCase();
  const area = land?.areaHectares ? Number(land.areaHectares) : 1;
  const catalog = (customCatalog && customCatalog.length > 0) ? customCatalog : standardStoreProducts;

  const matched: MatchedStoreInput[] = [];

  for (const product of catalog) {
    const isKeywordMatched = product.matchingKeywords.some(kw => content.includes(kw.toLowerCase()));
    const isCategoryMatched = 
      (task.category === 'pest_control' && product.category === 'pesticide') ||
      (task.category === 'nutrition' && product.category === 'nutrition') ||
      (task.category === 'agronomy' && (product.category === 'soil_conditioner' || product.category === 'equipment'));

    // تطبیق بر اساس کلیدواژه به همراه هماهنگی با دسته‌بندی عملیات
    if (isKeywordMatched && (isCategoryMatched || task.category === 'agronomy')) {
      // مقدار مصرف دقیق بر اساس استاندارد تعریف‌شده در خود محصول (standardRatePerHectare)
      const ratePerHa = product.standardRatePerHectare > 0 ? product.standardRatePerHectare : 1;
      const rawAmount = Math.max(0.1, Math.round(ratePerHa * area * 100) / 100);

      // محاسبه تعداد بسته‌ها بر اساس فیلد عددی packSizeValue
      const packVal = (product.packSizeValue && product.packSizeValue > 0) ? product.packSizeValue : 1;
      const packsCount = Math.ceil(rawAmount / packVal);
      const estimatedCost = packsCount * (product.pricePerUnit || 0);

      matched.push({
        product,
        recommendedAmount: rawAmount,
        unit: product.unit,
        estimatedCost,
        reason: `تطبیق فنی با "${task.title}" (مساحت ${area} هکتار)`
      });
    }
  }

  // طبق دستور: هیچ fallback محصول پیش‌فرضی اضافه نمی‌شود تا نسخه تحمیلی یا فرضی نشود.
  return matched;
}

/**
 * ایجاد توکن و لینک انتقال سبد به سامانه فروش نهاده‌ها (SSO & Cart Link Generator)
 * ساخت توکن امن JWT با ۳ دقیقه اعتبار منحصراً در سرور انجام می‌شود.
 * کلاینت payload و قیمت در URL قرار نمی‌دهد و قیمت نهایی توسط خود فروشگاه محاسبه می‌شود.
 */
export async function generateStoreCartRedirectUrl(
  storeUrl: string,
  userMobile: string,
  userName: string,
  landName: string,
  items: Array<{ productId: string; quantity: number }>
): Promise<string> {
  const targetStore = storeUrl ? storeUrl.replace(/\/+$/, '') : 'https://shop.avinia.ir';

  try {
    const response = await fetch('/api/v1/integration/sso-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobile: userMobile,
        name: userName,
        landName,
        items: items.map(i => ({
          productId: i.productId,
          quantity: i.quantity
        }))
      })
    });

    const data = await response.json();
    if (data.success && data.redirectUrl) {
      return data.redirectUrl;
    }
  } catch (err) {
    console.error('Failed to get signed SSO URL from server:', err);
  }

  // در صورت بروز خطای شبکه، کاربر به صفحه اصلی فروشگاه هدایت می‌شود
  return `${targetStore}/checkout`;
}
