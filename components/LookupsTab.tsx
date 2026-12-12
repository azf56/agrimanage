import React, { useState } from 'react';
import { LookupItem, LookupCategory, User } from '../types';
import { defaultLookupItems } from '../defaultLookups';
import {
  Settings,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Download,
  Upload,
  Bug,
  AlertTriangle,
  FlaskConical,
  Sprout,
  Trees,
  Sparkles,
  Droplets,
  Layers,
  X,
  Check,
  Info,
  Tag,
  BookOpen,
  Loader2
} from 'lucide-react';

interface LookupsTabProps {
  lookups: LookupItem[];
  setLookups: (data: LookupItem[] | ((prev: LookupItem[]) => LookupItem[])) => void;
  user: User | null;
  onSaveLookup?: (
    item: Partial<LookupItem>,
    editingId?: string
  ) => Promise<{ success: boolean; lookup?: LookupItem; error?: string }>;
  onDeleteLookup?: (id: string) => Promise<{ success: boolean; error?: string }>;
  onResetLookups?: () => Promise<{ success: boolean; error?: string }>;
}

interface CategoryMeta {
  key: LookupCategory;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  badgeBg: string;
  fieldLabel: string;
  placeholderTitle: string;
  exampleTag: string;
}

const LAB_PARAM_CATEGORIES = new Set<LookupCategory>([
  'water_analysis_params',
  'soil_analysis_params',
  'leaf_analysis_params'
]);

const CATEGORIES: CategoryMeta[] = [
  {
    key: 'water_analysis_params',
    title: 'پارامترهای آزمایش آب پسته',
    subtitle: 'ECw، pH، TDS، SAR، RSC، کلسیم، منیزیم، سدیم، کلرور، بی‌کربنات، بور و نیترات',
    icon: Droplets,
    badgeBg: 'bg-sky-50 border-sky-200 text-sky-800',
    fieldLabel: 'عنوان پارامتر آزمایش آب',
    placeholderTitle: 'مثلاً: هدایت الکتریکی آب (ECw)',
    exampleTag: 'واحد: dS/m | شوری'
  },
  {
    key: 'soil_analysis_params',
    title: 'پارامترهای آزمایش خاک پسته',
    subtitle: 'ECe، pH، بافت، SP، آهک TNV، کربن آلی، SAR، ESP، NPK، ریزمغذی‌ها و یون‌های عصاره',
    icon: Layers,
    badgeBg: 'bg-amber-50 border-amber-200 text-amber-800',
    fieldLabel: 'عنوان پارامتر آزمایش خاک',
    placeholderTitle: 'مثلاً: پتاسیم قابل جذب خاک (K)',
    exampleTag: 'واحد: ppm | ماکرو'
  },
  {
    key: 'leaf_analysis_params',
    title: 'پارامترهای آزمایش برگ پسته',
    subtitle: 'ازت N، فسفر P، پتاسیم K، کلسیم، منیزیم، گوگرد، آهن، روی، بور، منگنز، مس، کلر و سدیم',
    icon: Sprout,
    badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    fieldLabel: 'عنوان پارامتر آزمایش برگ',
    placeholderTitle: 'مثلاً: روی برگ (Zn)',
    exampleTag: 'واحد: ppm | ریزمغذی'
  },
  {
    key: 'pests',
    title: 'آفات پسته',
    subtitle: 'پسیل، سن‌های سبز و قرمز، پروانه چوبخوار، کنه‌ها و سوسک‌ها',
    icon: Bug,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام آفت',
    placeholderTitle: 'مثلاً: سنک تخم‌پسته، پسیل معمولی',
    exampleTag: 'آفت مکنده / چوبخوار'
  },
  {
    key: 'diseases',
    title: 'بیماری‌ها و عوارض',
    subtitle: 'گموز طوقه، سرخشکیدگی، آلترناریا، آفتاب‌سوختگی و شوری',
    icon: AlertTriangle,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام بیماری یا عارضه',
    placeholderTitle: 'مثلاً: پوسیدگی آرمیلاریایی، سوختگی باکتریایی',
    exampleTag: 'قارچی / فیزیولوژیک'
  },
  {
    key: 'pesticides',
    title: 'سموم، شوینده‌ها و آفت‌کش‌ها',
    subtitle: 'صابون‌های محلول‌پاشی، کائولین، حشره‌کش‌ها، کنه‌کش‌ها و قارچ‌کش‌ها',
    icon: FlaskConical,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام ترکیب / سم تجاری',
    placeholderTitle: 'مثلاً: دیفلوبنزورون (دیمیلین)، کائولین سسپند',
    exampleTag: 'ارگانیک / سیستمیک'
  },
  {
    key: 'growth_stages',
    title: 'مراحل رشدی و فنولوژی',
    subtitle: 'خواب زمستانه، تورم جوانه، ارزنو، پوست استخوانی، پر شدن مغز و خندانی',
    icon: Sprout,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'مرحله فنولوژیکی',
    placeholderTitle: 'مثلاً: آغاز گرده‌افشانی، تشکیل پوست نرم',
    exampleTag: 'فاز بهاره / تابستانه'
  },
  {
    key: 'rootstocks_varieties',
    title: 'ارقام و پایه‌های پسته',
    subtitle: 'اکبری، کله‌قوچی، احمدآقایی، فندقی، بادامی، UCB1 و بنه',
    icon: Trees,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام رقم و پایه پیوند',
    placeholderTitle: 'مثلاً: رقم ممتاز دامغان روی پایه زرندی',
    exampleTag: 'رقم تجاری / پایه کلونال'
  },
  {
    key: 'fertilizers',
    title: 'کودها و ترکیبات تغذیه‌ای',
    subtitle: 'فروت‌ست، سیلیکات پتاسیم، سولوپتاس، کلات آهن، کلسیم و هیومیک',
    icon: Sparkles,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام کود یا ترکیب',
    placeholderTitle: 'مثلاً: کلات روی مایع EDTA، فسفیت کلسیم',
    exampleTag: 'محلول‌پاشی / مصرف خاکی'
  },
  {
    key: 'irrigation_systems',
    title: 'سیستم‌ها و روش‌های آبیاری',
    subtitle: 'قطره‌ای تحت فشار، بابلر، نواری (تیپ)، زیرسطحی و غرقابی',
    icon: Droplets,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'روش آبیاری',
    placeholderTitle: 'مثلاً: قطره‌ای پالسی هوشمند',
    exampleTag: 'تحت فشار / سنتی'
  },
  {
    key: 'soil_textures',
    title: 'بافت‌های خاک',
    subtitle: 'شنی لومی، لومی، لومی رسی، لوم شنی و رسی',
    icon: Layers,
    badgeBg: 'bg-gray-100 border-gray-200 text-gray-800',
    fieldLabel: 'نام بافت خاک',
    placeholderTitle: 'مثلاً: شنی سنگریزه‌دار (Gravelly Sand)',
    exampleTag: 'بافت سبک / سنگین'
  }
];

export const LookupsTab: React.FC<LookupsTabProps> = ({
  lookups,
  setLookups,
  onSaveLookup,
  onDeleteLookup,
  onResetLookups
}) => {
  const [activeCategory, setActiveCategory] = useState<LookupCategory>('water_analysis_params');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modals & Inline feedback
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<LookupItem | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<LookupItem | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [form, setForm] = useState<Partial<LookupItem>>({
    category: 'water_analysis_params',
    title: '',
    code: '',
    scientificName: '',
    tag: '',
    recommendedStage: '',
    description: '',
    isActive: true
  });

  const currentCatMeta = CATEGORIES.find(c => c.key === activeCategory) || CATEGORIES[0];
  const isLabParamCategory = LAB_PARAM_CATEGORIES.has(activeCategory);

  const categoryItems = lookups.filter(item => item.category === activeCategory);

  const filteredItems = categoryItems.filter(item => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      item.title.toLowerCase().includes(term) ||
      (item.code || '').toLowerCase().includes(term) ||
      (item.scientificName || '').toLowerCase().includes(term) ||
      (item.tag || '').toLowerCase().includes(term) ||
      (item.description || '').toLowerCase().includes(term) ||
      (item.recommendedStage || '').toLowerCase().includes(term);

    if (statusFilter === 'active') return matchesSearch && item.isActive;
    if (statusFilter === 'inactive') return matchesSearch && !item.isActive;
    return matchesSearch;
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setModalError(null);
    setForm({
      category: activeCategory,
      title: '',
      code: '',
      scientificName: '',
      tag: '',
      recommendedStage: '',
      description: '',
      isActive: true,
      order: categoryItems.length + 1
    });
    setShowModal(true);
  };

  const handleOpenEdit = (item: LookupItem) => {
    setEditingItem(item);
    setModalError(null);
    setForm(item);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title?.trim()) {
      setModalError('عنوان گزینه الزامی است.');
      return;
    }

    setIsSubmitting(true);
    setModalError(null);
    const payload: Partial<LookupItem> = {
      category: form.category || activeCategory,
      title: form.title.trim(),
      code: form.code?.trim() || undefined,
      scientificName: form.scientificName?.trim() || undefined,
      tag: form.tag?.trim() || undefined,
      recommendedStage: form.recommendedStage?.trim() || undefined,
      description: form.description?.trim() || undefined,
      isActive: form.isActive !== undefined ? form.isActive : true,
      order: editingItem ? editingItem.order ?? form.order ?? 0 : categoryItems.length + 1
    };

    try {
      if (onSaveLookup) {
        const res = await onSaveLookup(payload, editingItem?.id);
        if (!res.success) {
          setModalError(res.error || 'خطا در ذخیره‌سازی آیتم در پایگاه‌داده.');
          return;
        }
      } else if (editingItem) {
        setLookups(prev =>
          prev.map(item => (item.id === editingItem.id ? { ...item, ...payload } : item))
        );
      } else {
        const newItem: LookupItem = {
          id: `lookup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          category: payload.category || activeCategory,
          title: payload.title || '',
          code: payload.code,
          scientificName: payload.scientificName,
          tag: payload.tag,
          recommendedStage: payload.recommendedStage,
          description: payload.description,
          isActive: payload.isActive !== false,
          order: payload.order || categoryItems.length + 1
        };
        setLookups(prev => [...prev, newItem]);
      }

      setFeedback({
        type: 'success',
        text: editingItem
          ? `گزینه «${payload.title}» با موفقیت ویرایش و در پایگاه‌داده ذخیره شد.`
          : `گزینه «${payload.title}» با موفقیت به جدول پایه اضافه و در پایگاه‌داده ثبت شد.`
      });
      setShowModal(false);
      setEditingItem(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (item: LookupItem) => {
    const nextItem: LookupItem = { ...item, isActive: !item.isActive };
    if (onSaveLookup) {
      const res = await onSaveLookup(nextItem, item.id);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'خطا در تغییر وضعیت گزینه.' });
        return;
      }
    } else {
      setLookups(prev => prev.map(row => (row.id === item.id ? nextItem : row)));
    }
    setFeedback({
      type: 'success',
      text: `وضعیت «${item.title}» به ${nextItem.isActive ? 'فعال' : 'غیرفعال'} تغییر یافت.`
    });
  };

  const confirmDeleteItem = async () => {
    if (!pendingDeleteItem) return;
    setIsSubmitting(true);
    try {
      if (onDeleteLookup) {
        const res = await onDeleteLookup(pendingDeleteItem.id);
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error || 'خطا در حذف گزینه از پایگاه‌داده.' });
          return;
        }
      } else {
        setLookups(prev => prev.filter(i => i.id !== pendingDeleteItem.id));
      }
      setFeedback({
        type: 'success',
        text: `گزینه «${pendingDeleteItem.title}» با موفقیت حذف شد.`
      });
      setPendingDeleteItem(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmResetDefaults = async () => {
    setIsSubmitting(true);
    try {
      if (onResetLookups) {
        const res = await onResetLookups();
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error || 'خطا در بازنشانی جداول پایه.' });
          return;
        }
      } else {
        setLookups(defaultLookupItems);
      }
      setFeedback({
        type: 'success',
        text: 'تمام جداول پایه با موفقیت به استاندارد پسته (شامل ۴۹ پارامتر آب، خاک و برگ) بازنشانی و در پایگاه‌داده ذخیره شدند.'
      });
      setConfirmResetOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(lookups, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `pistachio_base_lookups_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          setLookups(parsed);
          setFeedback({
            type: 'success',
            text: `تعداد ${parsed.length} واژه و رکورد پایه با موفقیت وارد سامانه و ذخیره شد.`
          });
        } else {
          setFeedback({ type: 'error', text: 'فرمت فایل JSON نامعتبر است.' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'خطا در خواندن فایل JSON.' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-3xl border border-gray-200/80 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3.5 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200/70">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black text-gray-900">تنظیمات جداول پایه و واژگان تخصصی</h2>
              <span className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-lg font-bold">
                مخصوص کارشناسان و مدیران
              </span>
            </div>
            <p className="text-xs text-gray-500 font-bold mt-0.5">
              مدیریت کامل پارامترهای آزمایش آب، خاک و برگ پسته، آفات، سموم، مراحل رشدی، ارقام و بافت خاک
            </p>
          </div>
        </div>

        {/* Global actions: Reset, Export, Import */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={handleExportJSON}
            className="bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            title="دانلود فایل پشتیبان واژگان (JSON)"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            خروجی JSON
          </button>

          <label className="bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-blue-700" />
            ورود داده
            <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            title="بازنشانی تمام دسته‌ها به مقادیر پیش‌فرض باغبانی"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            بازنشانی پیش‌فرض
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Grid: Category Selection & Items Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Category Sidebar */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-white p-3 rounded-3xl border border-gray-200/80 shadow-xs space-y-1.5">
            <div className="px-3 py-2 text-xs font-black text-gray-500 flex items-center justify-between">
              <span>دسته‌بندی‌های پایه</span>
              <span className="text-[11px] font-mono tabular-nums text-emerald-700 font-bold">
                {lookups.length} مورد
              </span>
            </div>

            {CATEGORIES.map(cat => {
              const Icon = cat.icon;
              const isSelected = activeCategory === cat.key;
              const count = lookups.filter(i => i.category === cat.key).length;
              const activeCount = lookups.filter(i => i.category === cat.key && i.isActive).length;

              return (
                <button
                  type="button"
                  key={cat.key}
                  onClick={() => {
                    setActiveCategory(cat.key);
                    setSearchTerm('');
                  }}
                  className={`w-full text-right p-3 rounded-2xl transition flex items-start gap-3 border ${
                    isSelected
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm'
                      : 'bg-gray-50/70 hover:bg-gray-100/80 text-gray-700 border-gray-200/60'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl mt-0.5 ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-emerald-800 border border-gray-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center gap-2">
                      <span
                        className={`text-xs font-black truncate ${
                          isSelected ? 'text-white' : 'text-gray-800'
                        }`}
                      >
                        {cat.title}
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {activeCount}/{count}
                      </span>
                    </div>
                    <p
                      className={`text-[10px] mt-0.5 line-clamp-1 ${
                        isSelected ? 'text-emerald-100' : 'text-gray-500'
                      }`}
                    >
                      {cat.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-emerald-50/70 p-4 rounded-3xl border border-emerald-200/70 text-xs text-emerald-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-black">
              <Info className="w-4 h-4 text-emerald-700" />
              <span>همگام‌سازی لحظه‌ای با پایگاه‌داده</span>
            </div>
            <p className="text-[11px] leading-relaxed text-emerald-800 font-medium">
              پارامترهای آزمایشگاهی فعال در دسته‌های «آب، خاک و برگ» مستقیماً در صفحه ثبت آزمایشگاه جهت انتخاب تست‌های در حال انجام و نمایش بازه مطلوب پسته بارگذاری می‌شوند.
            </p>
          </div>
        </div>

        {/* Right Content Area */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white p-4 rounded-3xl border border-gray-200/80 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`p-1.5 rounded-xl border ${currentCatMeta.badgeBg}`}>
                  <currentCatMeta.icon className="w-4 h-4" />
                </span>
                <h3 className="text-base font-black text-gray-900">{currentCatMeta.title}</h3>
                <span className="text-xs font-mono tabular-nums font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-lg">
                  {filteredItems.length} مورد
                </span>
              </div>
              <p className="text-xs text-gray-500 font-bold mt-1">{currentCatMeta.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="w-full sm:w-auto bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
            >
              <Plus className="w-4 h-4" />
              افزودن گزینه جدید
            </button>
          </div>

          {/* Search & Filter */}
          <div className="bg-white p-3 rounded-2xl border border-gray-200/80 shadow-xs flex flex-col sm:flex-row gap-2.5 items-center">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-gray-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder={`جستجو در ${currentCatMeta.title}... (عنوان، کد فیلد، واحد، نام لاتین)`}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-9 pl-4 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-black w-full sm:w-auto justify-center">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  statusFilter === 'all' ? 'bg-white shadow-xs text-gray-900' : 'text-gray-500'
                }`}
              >
                همه ({categoryItems.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  statusFilter === 'active' ? 'bg-emerald-700 text-white shadow-xs' : 'text-gray-500'
                }`}
              >
                فعال ({categoryItems.filter(i => i.isActive).length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('inactive')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  statusFilter === 'inactive' ? 'bg-gray-700 text-white shadow-xs' : 'text-gray-500'
                }`}
              >
                غیرفعال ({categoryItems.filter(i => !i.isActive).length})
              </button>
            </div>
          </div>

          {/* Items List */}
          <div className="space-y-3">
            {filteredItems.map(item => (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border p-4 shadow-xs transition hover:border-emerald-300 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 ${
                  item.isActive ? 'border-gray-200/80' : 'border-gray-200 bg-gray-50/70 opacity-75'
                }`}
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xs font-black text-gray-900">{item.title}</h4>

                    {item.code && (
                      <span
                        dir="ltr"
                        className="text-[10px] font-mono font-bold bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md border border-gray-200"
                      >
                        {item.code}
                      </span>
                    )}

                    {item.tag && (
                      <span className="text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                        <Tag className="w-2.5 h-2.5 text-gray-500" />
                        {item.tag}
                      </span>
                    )}

                    {!item.isActive && (
                      <span className="text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md">
                        غیرفعال در فرم‌ها
                      </span>
                    )}
                  </div>

                  {item.scientificName && (
                    <p dir="ltr" className="text-[11px] font-mono text-gray-500 font-bold text-right">
                      {item.scientificName}
                    </p>
                  )}

                  {item.description && (
                    <p className="text-xs text-gray-600 font-medium leading-relaxed">{item.description}</p>
                  )}

                  {item.recommendedStage && (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-800 font-bold">
                      <Sprout className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        {LAB_PARAM_CATEGORIES.has(item.category) ? 'بازه مرجع در پسته: ' : 'زمان / فاز مصرف: '}
                        {item.recommendedStage}
                      </span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 self-end md:self-center pt-2 md:pt-0 border-t md:border-t-0 border-gray-100 w-full md:w-auto justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(item)}
                    className={`p-2 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                      item.isActive
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                    }`}
                    title={item.isActive ? 'غیرفعال کردن در فرم‌ها' : 'فعال کردن در فرم‌ها'}
                  >
                    {item.isActive ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-500" />
                    )}
                    <span className="hidden sm:inline">{item.isActive ? 'فعال' : 'غیرفعال'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="p-2 bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 rounded-xl border border-gray-200 transition"
                    title="ویرایش مشخصات"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setPendingDeleteItem(item)}
                    className="p-2 bg-gray-50 hover:bg-rose-50 text-gray-600 hover:text-rose-600 rounded-xl border border-gray-200 transition"
                    title="حذف از جدول پایه"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {filteredItems.length === 0 && (
              <div className="bg-white py-16 text-center text-gray-400 border border-dashed border-gray-300 rounded-3xl p-6">
                <BookOpen className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                <p className="font-bold text-xs">هیچ گزینه‌ای در این دسته‌بندی با مشخصات واردشده یافت نشد.</p>
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="mt-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-4 py-2 rounded-xl text-xs font-black transition inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> افزودن اولین مورد به {currentCatMeta.title}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Add/Edit Lookup Item */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 md:p-7 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
              <div>
                <h3 className="text-base md:text-lg font-black text-gray-900 flex items-center gap-2">
                  <currentCatMeta.icon className="w-5 h-5 text-emerald-700" />
                  {editingItem ? `ویرایش ${currentCatMeta.fieldLabel}` : `افزودن ${currentCatMeta.fieldLabel} جدید`}
                </h3>
                <p className="text-xs text-gray-500 font-bold mt-0.5">دسته‌بندی: {currentCatMeta.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">
                  {currentCatMeta.fieldLabel} *
                </label>
                <input
                  required
                  type="text"
                  placeholder={currentCatMeta.placeholderTitle}
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.title || ''}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    {isLabParamCategory ? 'کلید سیستمی فیلد (Code)' : 'کد شناسه / استاندارد (اختیاری)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder={isLabParamCategory ? 'مثال: waterEc یا soilZn' : 'مثال: PSY-02 یا AKB-01'}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.code || ''}
                    onChange={e => setForm({ ...form, code: e.target.value })}
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    {isLabParamCategory ? 'واحد اندازه‌گیری و گروه' : 'برچسب / نوع (اختیاری)'}
                  </label>
                  <input
                    type="text"
                    placeholder={`مثال: ${currentCatMeta.exampleTag}`}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.tag || ''}
                    onChange={e => setForm({ ...form, tag: e.target.value })}
                  />
                </div>
              </div>

              {(isLabParamCategory ||
                activeCategory === 'pests' ||
                activeCategory === 'diseases' ||
                activeCategory === 'rootstocks_varieties') && (
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    {isLabParamCategory
                      ? 'نام علمی یا استاندارد انگلیسی پارامتر'
                      : 'نام علمی لاتین / گونه (Scientific Name)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder={
                      isLabParamCategory
                        ? 'مثال: Electrical Conductivity (ECw)'
                        : 'مثلاً: Kermania pistaciella'
                    }
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.scientificName || ''}
                    onChange={e => setForm({ ...form, scientificName: e.target.value })}
                  />
                </div>
              )}

              {(isLabParamCategory ||
                activeCategory === 'pests' ||
                activeCategory === 'pesticides' ||
                activeCategory === 'fertilizers' ||
                activeCategory === 'diseases') && (
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    {isLabParamCategory
                      ? 'حد مطلوب و بحرانی در باغات پسته'
                      : 'زمان / مرحله فنولوژی توصیه شده'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      isLabParamCategory
                        ? 'مثلاً: مطلوب: ۲ تا ۶ dS/m | بحرانی: بالای ۸ dS/m'
                        : 'مثلاً: ارزنو تا پر شدن مغز / اسفند ماه'
                    }
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.recommendedStage || ''}
                    onChange={e => setForm({ ...form, recommendedStage: e.target.value })}
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">
                  {isLabParamCategory
                    ? 'توضیحات کارشناسی و تاثیر بر درخت پسته'
                    : 'توضیحات تکمیلی، نحوه مصرف، دوز یا علائم خسارت'}
                </label>
                <textarea
                  rows={3}
                  placeholder="دستورالعمل جامع، نکات تفسیری آزمایش یا جزئیات فنی..."
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.description || ''}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isActiveCheck"
                    className="w-4 h-4 rounded accent-emerald-700"
                    checked={form.isActive !== false}
                    onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <label htmlFor="isActiveCheck" className="text-xs font-black text-gray-800 cursor-pointer">
                    فعال در منوها و فرم‌های ثبت اطلاعات سامانه
                  </label>
                </div>
                <span className="text-[11px] text-gray-500 font-bold">
                  {form.isActive !== false ? 'نمایش داده می‌شود' : 'مخفی'}
                </span>
              </div>

              <div className="flex gap-3 pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black py-3 rounded-2xl shadow-sm transition text-xs flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {editingItem ? 'ذخیره تغییرات در دیتابیس' : 'ثبت در جدول پایه'}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowModal(false)}
                  className="px-6 bg-gray-100 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-200 transition text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Delete Confirmation Modal */}
      {pendingDeleteItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl border border-rose-200">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-gray-900">تایید حذف گزینه جدول پایه</h4>
                <p className="text-xs text-gray-500 font-bold mt-0.5">
                  آیا از حذف «{pendingDeleteItem.title}» اطمینان دارید؟
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={confirmDeleteItem}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-black py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                بله، حذف شود
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingDeleteItem(null)}
                className="px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl text-xs transition"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl border border-amber-200">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-gray-900">بازنشانی جداول پایه به حالت استاندارد</h4>
                <p className="text-xs text-gray-600 font-bold mt-1 leading-relaxed">
                  تمام واژگان پایه و ۴۹ پارامتر استاندارد آزمایش آب، خاک و برگ پسته به مقادیر پیش‌فرض بازنشانی شده و در پایگاه‌داده ذخیره می‌شوند.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={confirmResetDefaults}
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-black py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                بازنشانی پیش‌فرض
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmResetOpen(false)}
                className="px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl text-xs transition"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LookupsTab;
