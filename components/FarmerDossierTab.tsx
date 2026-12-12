import React, { useMemo, useState } from 'react';
import {
  ActiveTab,
  LabAnalysis,
  Land,
  Message,
  Owner,
  Task,
  User,
  Visit,
  WaterSource,
  hasActiveSubscription
} from '../types';
import {
  Activity,
  AlertTriangle,
  Bug,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Droplets,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  FolderSearch,
  Layers,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Thermometer,
  Trees,
  User as UserIcon,
  Users,
  Wind,
  X
} from 'lucide-react';
import {
  getTodayJalali,
  parseJalaliString,
  toEnglishNumbers,
  toPersianNumbers
} from '../jalaliDate';
import { JalaliDatePicker } from './JalaliDatePicker';
import { StorePrescriptionModal } from './StorePrescriptionModal';
import { defaultLookupItems } from '../defaultLookups';

const DOSSIER_LAB_PARAM_META = new Map(
  defaultLookupItems
    .filter(
      item =>
        (item.category === 'water_analysis_params' ||
          item.category === 'soil_analysis_params' ||
          item.category === 'leaf_analysis_params') &&
        item.code
    )
    .map(item => [item.code!, item])
);

function formatLabUnit(tag?: string): string {
  if (!tag) return '';
  const unit = tag.split('|')[0].replace(/^واحد:\s*/i, '').trim();
  return unit === '-' ? '' : unit;
}

function hydrateDossierAnalysis(a: LabAnalysis) {
  const water: Record<string, string | number> = { ...(a.waterValues || {}) };
  const soil: Record<string, string | number> = { ...(a.soilValues || {}) };
  if (a.soilEc !== undefined && a.soilEc !== '' && soil.soilEc === undefined) soil.soilEc = a.soilEc;
  if (a.soilPh !== undefined && a.soilPh !== '' && soil.soilPh === undefined) soil.soilPh = a.soilPh;
  if (a.soilTexture && !soil.soilTexture) soil.soilTexture = a.soilTexture;
  if (a.soilTnv !== undefined && a.soilTnv !== '' && soil.soilTnv === undefined) soil.soilTnv = a.soilTnv;
  if (a.soilOc !== undefined && a.soilOc !== '' && soil.soilOc === undefined) soil.soilOc = a.soilOc;
  if (a.soilSar !== undefined && a.soilSar !== '' && soil.soilSar === undefined) soil.soilSar = a.soilSar;

  const leaf: Record<string, string | number> = { ...(a.leafValues || {}) };
  if (a.leafN !== undefined && a.leafN !== '' && leaf.leafN === undefined) leaf.leafN = a.leafN;
  if (a.leafP !== undefined && a.leafP !== '' && leaf.leafP === undefined) leaf.leafP = a.leafP;
  if (a.leafRefK !== undefined && a.leafRefK !== '' && leaf.leafRefK === undefined) leaf.leafRefK = a.leafRefK;
  if (a.leafFe !== undefined && a.leafFe !== '' && leaf.leafFe === undefined) leaf.leafFe = a.leafFe;
  if (a.leafZn !== undefined && a.leafZn !== '' && leaf.leafZn === undefined) leaf.leafZn = a.leafZn;
  if (a.leafB !== undefined && a.leafB !== '' && leaf.leafB === undefined) leaf.leafB = a.leafB;

  const types: string[] = Array.isArray(a.testTypes) && a.testTypes.length > 0 ? [...a.testTypes] : [];
  if (Object.keys(water).length > 0 && !types.includes('water')) types.push('water');
  if (Object.keys(soil).length > 0 && !types.includes('soil')) types.push('soil');
  if (Object.keys(leaf).length > 0 && !types.includes('leaf')) types.push('leaf');

  return { water, soil, leaf, types };
}

export type DossierInternalTab = 'lands' | 'visits' | 'analyses' | 'tasks' | 'chat';

export interface DossierQuickActionPayload {
  target: 'arazi' | 'visits' | 'analyses' | 'tasks';
  ownerId?: string;
  landId?: string;
}

interface FarmerDossierTabProps {
  user: User | null;
  owners: Owner[];
  lands: Land[];
  waterSources: WaterSource[];
  visits: Visit[];
  setVisits?: (data: Visit[] | ((prev: Visit[]) => Visit[])) => void;
  labAnalyses: LabAnalysis[];
  tasks: Task[];
  setTasks: (data: Task[] | ((prev: Task[]) => Task[])) => void;
  messages: Message[];
  setMessages: (data: Message[] | ((prev: Message[]) => Message[])) => void;
  onNavigate?: (tab: ActiveTab, ownerId?: string) => void;
  onQuickAction?: (payload: DossierQuickActionPayload) => void;
  selectedOwnerId?: string;
  onSelectedOwnerChange?: (ownerId: string) => void;
}

const normalizeSearchText = (val?: string | number | null): string => {
  if (val === undefined || val === null) return '';
  return toEnglishNumbers(String(val)).trim().toLowerCase();
};

const isCriticalValue = (val?: string) => {
  if (!val) return false;
  return (
    val.includes('شدید') ||
    val.includes('بحرانی') ||
    val.includes('طغیان') ||
    val.includes('زیاد') ||
    val.includes('آفلاتوکسین')
  );
};

const isHealthyOrEmpty = (val?: string) => {
  if (!val) return true;
  const trimmed = val.trim();
  return (
    trimmed === '' ||
    trimmed.includes('بدون آلودگی') ||
    trimmed.includes('بدون علائم') ||
    trimmed.includes('سالم') ||
    trimmed.includes('صفر') ||
    trimmed.includes('بدون مشکل') ||
    trimmed.includes('نرمال')
  );
};

const sortByJalaliDesc = (a?: string, b?: string): number => {
  const pa = parseJalaliString(a);
  const pb = parseJalaliString(b);
  if (pa && pb) {
    const numA = pa.year * 10000 + pa.month * 100 + pa.day;
    const numB = pb.year * 10000 + pb.month * 100 + pb.day;
    return numB - numA;
  }
  if (pb) return 1;
  if (pa) return -1;
  return (b || '').localeCompare(a || '');
};

export const FarmerDossierTab: React.FC<FarmerDossierTabProps> = ({
  user,
  owners,
  lands,
  waterSources,
  visits,
  setVisits,
  labAnalyses,
  tasks,
  setTasks,
  messages,
  setMessages,
  onNavigate,
  onQuickAction,
  selectedOwnerId: controlledOwnerId,
  onSelectedOwnerChange
}) => {
  // Search & Farmer Selection
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [internalSelectedOwnerId, setInternalSelectedOwnerId] = useState<string>(owners[0]?.id || '');
  const selectedOwnerId = controlledOwnerId !== undefined && controlledOwnerId !== '' ? controlledOwnerId : internalSelectedOwnerId;
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);

  // Internal Tabs
  const [activeInternalTab, setActiveInternalTab] = useState<DossierInternalTab>('lands');

  // Sub-filters inside internal tabs
  const [selectedLandFilter, setSelectedLandFilter] = useState<string>('all');
  const [visitDateFilter, setVisitDateFilter] = useState<string>('');
  const [visitStatusFilter, setVisitStatusFilter] = useState<'all' | 'approved' | 'pending' | 'alerts'>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | 'open' | 'pending_confirm' | 'confirmed'>('all');

  // Detail Modals
  const [viewingLand, setViewingLand] = useState<Land | null>(null);
  const [viewingVisit, setViewingVisit] = useState<Visit | null>(null);
  const [viewingAnalysis, setViewingAnalysis] = useState<LabAnalysis | null>(null);
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [storeModalTask, setStoreModalTask] = useState<Task | null>(null);

  // Chat input
  const [chatInput, setChatInput] = useState<string>('');

  // Filter matching owners by name, mobile, phone, nationalId, or id
  const matchingOwners = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return owners;
    return owners.filter(o => {
      const haystack = [
        o.name,
        o.mobile,
        o.phone,
        o.nationalId,
        o.id
      ]
        .map(normalizeSearchText)
        .join(' ');
      return haystack.includes(q);
    });
  }, [owners, searchQuery]);

  const selectedOwner = useMemo(() => {
    return owners.find(o => o.id === selectedOwnerId) || matchingOwners[0] || null;
  }, [owners, selectedOwnerId, matchingOwners]);

  const handleSelectOwner = (owner: Owner) => {
    setInternalSelectedOwnerId(owner.id);
    onSelectedOwnerChange?.(owner.id);
    setSelectedLandFilter('all');
    setVisitDateFilter('');
    setVisitStatusFilter('all');
    setTaskStatusFilter('all');
    setIsSearchFocused(false);
  };

  // Farmer-scoped records
  const farmerLands = useMemo(() => {
    if (!selectedOwner) return [];
    return lands.filter(
      l => l.ownerId === selectedOwner.id || l.farmerId === selectedOwner.id
    );
  }, [lands, selectedOwner]);

  const farmerLandIds = useMemo(() => new Set(farmerLands.map(l => l.id)), [farmerLands]);

  const farmerWaterSources = useMemo(() => {
    const wsIds = new Set(farmerLands.map(l => l.waterSourceId).filter(Boolean));
    return waterSources.filter(w => wsIds.has(w.id));
  }, [farmerLands, waterSources]);

  const farmerVisits = useMemo(() => {
    return visits
      .filter(v => farmerLandIds.has(v.landId))
      .sort((a, b) => sortByJalaliDesc(a.visitDate, b.visitDate));
  }, [visits, farmerLandIds]);

  const farmerAnalyses = useMemo(() => {
    return labAnalyses
      .filter(a => farmerLandIds.has(a.landId))
      .sort((a, b) => sortByJalaliDesc(a.analysisDate, b.analysisDate));
  }, [labAnalyses, farmerLandIds]);

  const farmerTasks = useMemo(() => {
    return tasks
      .filter(t => farmerLandIds.has(t.landId))
      .sort((a, b) => {
        if (a.farmerDone !== b.farmerDone) return a.farmerDone ? 1 : -1;
        return sortByJalaliDesc(a.createdAt, b.createdAt);
      });
  }, [tasks, farmerLandIds]);

  const farmerMessages = useMemo(() => {
    if (!selectedOwner) return [];
    return messages.filter(m => m.ownerId === selectedOwner.id);
  }, [messages, selectedOwner]);

  // Quick helpers
  const getLandById = (id?: string) => farmerLands.find(l => l.id === id);
  const getLandName = (id?: string) => {
    const l = getLandById(id);
    return l ? l.name || l.title || 'باغ پسته' : 'قطعه نامشخص';
  };
  const getWaterSourceById = (id?: string) => waterSources.find(w => w.id === id);

  // Quick stats
  const totalHectares = useMemo(
    () => farmerLands.reduce((acc, l) => acc + (Number(l.areaHectares) || Number(l.area) || 0), 0),
    [farmerLands]
  );
  const openTasksCount = useMemo(
    () => farmerTasks.filter(t => !t.farmerDone).length,
    [farmerTasks]
  );
  const pendingConfirmCount = useMemo(
    () => farmerTasks.filter(t => t.farmerDone && !t.isConfirmed).length,
    [farmerTasks]
  );
  const criticalVisitsCount = useMemo(
    () =>
      farmerVisits.filter(
        v =>
          isCriticalValue(v.psyllid) ||
          isCriticalValue(v.psyllaDensity) ||
          isCriticalValue(v.salinityInjury) ||
          isCriticalValue(v.gummosis) ||
          isCriticalValue(v.dieback)
      ).length,
    [farmerVisits]
  );

  // Sub-filtered lists
  const filteredVisits = useMemo(() => {
    const normDate = toEnglishNumbers(visitDateFilter).replace(/[^\d/]/g, '');
    return farmerVisits.filter(v => {
      if (selectedLandFilter !== 'all' && v.landId !== selectedLandFilter) return false;
      if (normDate) {
        const vDateNorm = toEnglishNumbers(v.visitDate || '');
        if (!vDateNorm.includes(normDate)) return false;
      }
      if (visitStatusFilter === 'approved' && !v.isApproved) return false;
      if (visitStatusFilter === 'pending' && v.isApproved) return false;
      if (visitStatusFilter === 'alerts') {
        const hasAlert =
          isCriticalValue(v.psyllid) ||
          isCriticalValue(v.psyllaDensity) ||
          isCriticalValue(v.salinityInjury) ||
          isCriticalValue(v.gummosis) ||
          isCriticalValue(v.dieback);
        if (!hasAlert) return false;
      }
      return true;
    });
  }, [farmerVisits, selectedLandFilter, visitDateFilter, visitStatusFilter]);

  const filteredAnalyses = useMemo(() => {
    return farmerAnalyses.filter(a => {
      if (selectedLandFilter !== 'all' && a.landId !== selectedLandFilter) return false;
      return true;
    });
  }, [farmerAnalyses, selectedLandFilter]);

  const filteredWaterSources = useMemo(() => {
    if (selectedLandFilter === 'all') return farmerWaterSources;
    const l = getLandById(selectedLandFilter);
    if (!l?.waterSourceId) return [];
    return farmerWaterSources.filter(w => w.id === l.waterSourceId);
  }, [farmerWaterSources, selectedLandFilter, farmerLands]);

  const filteredTasks = useMemo(() => {
    return farmerTasks.filter(t => {
      if (selectedLandFilter !== 'all' && t.landId !== selectedLandFilter) return false;
      if (taskStatusFilter === 'open' && t.farmerDone) return false;
      if (taskStatusFilter === 'pending_confirm' && (!t.farmerDone || t.isConfirmed)) return false;
      if (taskStatusFilter === 'confirmed' && !t.isConfirmed) return false;
      return true;
    });
  }, [farmerTasks, selectedLandFilter, taskStatusFilter]);

  const isSubscriptionActive = hasActiveSubscription(user);

  // Staff actions
  const handleConfirmTask = (task: Task) => {
    if (!isSubscriptionActive) return;
    const today = getTodayJalali().formatted;
    setTasks(prev =>
      prev.map(t =>
        t.id === task.id
          ? {
              ...t,
              farmerDone: true,
              farmerDoneAt: t.farmerDoneAt || today,
              isConfirmed: true,
              confirmedBy: user?.id || '1',
              confirmedByName: user?.name || 'کارشناس ناظر',
              confirmedAt: today
            }
          : t
      )
    );
    if (viewingTask?.id === task.id) {
      setViewingTask({
        ...task,
        farmerDone: true,
        farmerDoneAt: task.farmerDoneAt || today,
        isConfirmed: true,
        confirmedBy: user?.id || '1',
        confirmedByName: user?.name || 'کارشناس ناظر',
        confirmedAt: today
      });
    }
  };

  const handleApproveVisit = (visit: Visit) => {
    if (!setVisits || !isSubscriptionActive) return;
    setVisits(prev => prev.map(v => (v.id === visit.id ? { ...v, isApproved: true } : v)));
    if (viewingVisit?.id === visit.id) {
      setViewingVisit({ ...visit, isApproved: true });
    }
  };

  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSubscriptionActive || !chatInput.trim() || !selectedOwner) return;

    const nowTime = new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const newMsg: Message = {
      id: 'msg_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
      ownerId: selectedOwner.id,
      senderRole: user?.role || 'expert',
      senderId: user?.id || '1',
      senderName: user?.name || 'کارشناس سامانه',
      text: chatInput.trim(),
      createdAt: `${getTodayJalali().formatted} ${nowTime}`,
      isRead: true
    };

    setMessages(prev => [...prev, newMsg]);
    setChatInput('');
  };

  const getCategoryMeta = (cat: Task['category']) => {
    switch (cat) {
      case 'pest_control':
        return {
          label: 'مبارزه با آفات و بیماری',
          badgeClass: 'bg-red-50 text-red-700 border-red-200',
          Icon: ShieldAlert
        };
      case 'nutrition':
        return {
          label: 'تغذیه و کوددهی',
          badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          Icon: Sprout
        };
      default:
        return {
          label: 'عملیات باغبانی و آبیاری',
          badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
          Icon: Activity
        };
    }
  };

  const getVisitFindings = (v: Visit) => {
    const items: Array<{ label: string; value: string; critical: boolean }> = [];
    const pairs: Array<[string, string | undefined]> = [
      ['پسیل معمولی پسته', v.psyllid],
      ['تراکم پوره پسیل', v.psyllaDensity],
      ['سن‌های پسته', v.stinkbugStatus],
      ['سرشاخه‌خوار', v.twigBorerStatus],
      ['زنبور مغزخوار', v.seedWaspStatus],
      ['کرم گلوگاه', v.carobMothStatus],
      ['کنه تارعنکبوتی', v.spiderMiteStatus || v.miteStatus],
      ['پوسیدگی طوقه (گموز)', v.gummosis],
      ['سرشاخه‌خشکیدگی', v.dieback],
      ['لکه برگی آلترناریا', v.alternariaStatus],
      ['آلودگی آسپرژیلوس', v.aspergillusStatus],
      ['شوری خاک و آب', v.salinityInjury],
      ['سرمازدگی بهاره', v.springFrostStatus],
      ['کمبود روی و بور', v.zincBoronDeficiencyStatus],
      ['سایر آفات', v.otherPests]
    ];
    pairs.forEach(([label, val]) => {
      if (val && !isHealthyOrEmpty(val)) {
        items.push({ label, value: val, critical: isCriticalValue(val) });
      }
    });
    return items;
  };

  const internalTabs: Array<{
    id: DossierInternalTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    count: number;
    badgeAccent?: boolean;
  }> = [
    { id: 'lands', label: 'باغات', icon: Trees, count: farmerLands.length },
    { id: 'visits', label: 'بازدیدها', icon: ClipboardCheck, count: farmerVisits.length },
    { id: 'analyses', label: 'آزمایشات', icon: FlaskConical, count: farmerAnalyses.length },
    {
      id: 'tasks',
      label: 'دستورالعمل‌ها',
      icon: CheckSquare,
      count: farmerTasks.length,
      badgeAccent: openTasksCount > 0 || pendingConfirmCount > 0
    },
    { id: 'chat', label: 'گفتگوها', icon: MessageSquare, count: farmerMessages.length }
  ];

  const preferredLandId =
    selectedLandFilter !== 'all' && farmerLandIds.has(selectedLandFilter)
      ? selectedLandFilter
      : farmerLands[0]?.id;

  const primaryAction: {
    label: string;
    Icon: React.FC<{ className?: string }>;
    onClick: () => void;
  } | null = useMemo(() => {
    if (!selectedOwner || user?.role === 'farmer') return null;

    switch (activeInternalTab) {
      case 'lands':
        if (!onQuickAction) return null;
        return {
          label: 'ثبت باغ جدید',
          Icon: Trees,
          onClick: () =>
            onQuickAction({
              target: 'arazi',
              ownerId: selectedOwner.id
            })
        };
      case 'visits':
        if (!onQuickAction && !onNavigate) return null;
        return {
          label: 'ثبت بازدید جدید',
          Icon: ClipboardCheck,
          onClick: () =>
            onQuickAction
              ? onQuickAction({
                  target: 'visits',
                  ownerId: selectedOwner.id,
                  landId: preferredLandId
                })
              : onNavigate?.('visits')
        };
      case 'analyses':
        if (!onQuickAction && !onNavigate) return null;
        return {
          label: 'ثبت آزمایش جدید',
          Icon: FlaskConical,
          onClick: () =>
            onQuickAction
              ? onQuickAction({
                  target: 'analyses',
                  ownerId: selectedOwner.id,
                  landId: preferredLandId
                })
              : onNavigate?.('analyses')
        };
      case 'tasks':
        if (!onQuickAction && !onNavigate) return null;
        return {
          label: 'ثبت توصیه جدید',
          Icon: CheckSquare,
          onClick: () =>
            onQuickAction
              ? onQuickAction({
                  target: 'tasks',
                  ownerId: selectedOwner.id,
                  landId: preferredLandId
                })
              : onNavigate?.('tasks')
        };
      case 'chat':
      default:
        return null;
    }
  }, [activeInternalTab, selectedOwner, user?.role, onQuickAction, onNavigate, preferredLandId]);

  return (
    <div className="space-y-6 pb-10">
      {/* 1. Top Search & Farmer Selector Header */}
      <section className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-100 shrink-0">
              <FolderSearch className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-gray-900">
                پرونده جامع باغدار (نمای یکپارچه کارشناس و مدیریت)
              </h2>
              <p className="text-xs font-bold text-gray-500">
                جستجوی سریع باغدار با نام، شماره موبایل، کد ملی یا شناسه برای مشاهده باغات، پایش‌ها، آزمایشات و گفتگوها
              </p>
            </div>
          </div>

          <span className="self-start md:self-auto text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-xl">
            کل باغداران سامانه: {toPersianNumbers(owners.length)} نفر
          </span>
        </div>

        {/* Search Box + Results Dropdown */}
        <div className="relative">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-emerald-700 absolute right-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onChange={e => {
                setSearchQuery(e.target.value);
                setIsSearchFocused(true);
              }}
              placeholder="جستجوی باغدار بر اساس نام، شماره موبایل (مثلاً 0913...)، کد ملی یا شناسه..."
              className="w-full bg-gray-50 border border-gray-200 focus:border-emerald-500 focus:bg-white rounded-2xl pr-12 pl-12 py-3.5 text-xs sm:text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500/20 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchFocused(true);
                }}
                className="absolute left-3 p-1.5 rounded-xl bg-gray-200/70 hover:bg-gray-300 text-gray-600 transition"
                title="پاک کردن جستجو"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {isSearchFocused && (
            <div className="mt-2 bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden z-30">
              <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 flex items-center justify-between text-[11px] font-bold text-gray-500">
                <span>
                  نتایج جستجو ({toPersianNumbers(matchingOwners.length)} باغدار)
                </span>
                <button
                  type="button"
                  onClick={() => setIsSearchFocused(false)}
                  className="text-emerald-700 font-black hover:underline"
                >
                  بستن فهرست
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                {matchingOwners.length === 0 ? (
                  <div className="p-6 text-center text-xs font-bold text-gray-400">
                    باغداری با مشخصات «{searchQuery}» یافت نشد.
                  </div>
                ) : (
                  matchingOwners.map(o => {
                    const oLandsCount = lands.filter(
                      l => l.ownerId === o.id || l.farmerId === o.id
                    ).length;
                    const isSelected = selectedOwner?.id === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => handleSelectOwner(o)}
                        className={`w-full text-right px-4 py-3 flex items-center justify-between gap-3 transition ${
                          isSelected ? 'bg-emerald-50' : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                              isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {o.name.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-gray-900 truncate">
                              {o.name}
                            </div>
                            <div className="text-[11px] font-bold text-gray-500 flex flex-wrap items-center gap-x-3">
                              <span className="font-mono">{toPersianNumbers(o.mobile || '---')}</span>
                              {o.nationalId && (
                                <span className="font-mono">
                                  کدملی: {toPersianNumbers(o.nationalId)}
                                </span>
                              )}
                              <span className="font-mono text-gray-400">شناسه: {o.id}</span>
                            </div>
                          </div>
                        </div>

                        <span className="text-[11px] font-black bg-gray-100 text-gray-700 px-2.5 py-1 rounded-xl shrink-0">
                          {toPersianNumbers(oLandsCount)} باغ
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Quick Select Farmer Pills (when dropdown closed) */}
        {owners.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-black text-gray-400 shrink-0 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              انتخاب سریع:
            </span>
            {matchingOwners.slice(0, 8).map(o => {
              const active = selectedOwner?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => handleSelectOwner(o)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-emerald-300'
                  }`}
                >
                  {o.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* No Farmer Selected / Empty Owners */}
      {!selectedOwner ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-sm font-black text-gray-600">
            باغداری انتخاب نشده یا هیچ مالک باغات در سامانه ثبت نشده است.
          </p>
        </div>
      ) : (
        <>
          {/* 2. Identity Summary Card + Quick Stats */}
          <section className="bg-gradient-to-bl from-[#164e26] via-[#1a5c2a] to-emerald-800 text-white rounded-2xl p-5 sm:p-6 shadow-lg border border-emerald-700/60 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-4">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <UserIcon className="w-7 h-7 text-emerald-100" />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black bg-emerald-400 text-emerald-950 px-2.5 py-0.5 rounded-lg">
                      پرونده فعال باغدار
                    </span>
                    <span className="text-[11px] font-mono font-bold bg-white/15 text-emerald-100 px-2.5 py-0.5 rounded-lg">
                      ID: {selectedOwner.id}
                    </span>
                    {criticalVisitsCount > 0 && (
                      <span className="text-[10px] font-black bg-red-500 text-white px-2.5 py-0.5 rounded-lg flex items-center gap-1 animate-pulse">
                        <AlertTriangle className="w-3 h-3" />
                        {toPersianNumbers(criticalVisitsCount)} پایش بحرانی
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg sm:text-2xl font-black tracking-tight truncate">
                    {selectedOwner.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold text-emerald-100/90">
                    <span className="flex items-center gap-1.5 font-mono" dir="ltr">
                      <Phone className="w-3.5 h-3.5 text-emerald-300" />
                      {toPersianNumbers(selectedOwner.mobile || '---')}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-300" />
                      کد ملی:{' '}
                      <span className="font-mono">
                        {selectedOwner.nationalId ? toPersianNumbers(selectedOwner.nationalId) : 'ثبت نشده'}
                      </span>
                    </span>
                    {selectedOwner.phone && (
                      <span className="flex items-center gap-1 font-mono" dir="ltr">
                        تلفن ثابت: {toPersianNumbers(selectedOwner.phone)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(primaryAction || onNavigate) && (
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  {primaryAction && (
                    <button
                      type="button"
                      onClick={primaryAction.onClick}
                      className="flex-1 sm:flex-initial justify-center bg-white/15 hover:bg-white/25 border border-white/20 text-white px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5"
                    >
                      <primaryAction.Icon className="w-4 h-4 shrink-0" />
                      <span>{primaryAction.label}</span>
                    </button>
                  )}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('map', selectedOwner.id)}
                      className="flex-1 sm:flex-initial justify-center bg-white text-emerald-900 hover:bg-emerald-50 px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-xs"
                    >
                      <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>نقشه باغات</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Quick Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/15">
              <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
                <div className="text-[11px] text-emerald-200 font-bold">باغات و مساحت</div>
                <div className="text-base sm:text-lg font-black font-mono mt-0.5">
                  {toPersianNumbers(farmerLands.length)} باغ • {toPersianNumbers(totalHectares.toFixed(1))} هکتار
                </div>
              </div>

              <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
                <div className="text-[11px] text-emerald-200 font-bold">بازدیدهای میدانی</div>
                <div className="text-base sm:text-lg font-black font-mono mt-0.5">
                  {toPersianNumbers(farmerVisits.length)} مورد
                </div>
                <div className="text-[10px] text-emerald-200/80 font-bold truncate">
                  آخرین: {farmerVisits[0] ? toPersianNumbers(farmerVisits[0].visitDate) : '---'}
                </div>
              </div>

              <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
                <div className="text-[11px] text-emerald-200 font-bold">آزمایشات و منابع آب</div>
                <div className="text-base sm:text-lg font-black font-mono mt-0.5">
                  {toPersianNumbers(farmerAnalyses.length)} آزمایش / {toPersianNumbers(farmerWaterSources.length)} چاه
                </div>
              </div>

              <div className="bg-white/10 border border-white/15 rounded-2xl p-3">
                <div className="text-[11px] text-emerald-200 font-bold">دستورالعمل‌ها</div>
                <div className="text-base sm:text-lg font-black font-mono mt-0.5">
                  {toPersianNumbers(openTasksCount)} باز • {toPersianNumbers(pendingConfirmCount)} منتظر تایید
                </div>
              </div>
            </div>
          </section>

          {/* 3. Internal Tabs Bar */}
          <nav
            aria-label="تب‌های پرونده باغدار"
            className="bg-white rounded-2xl border border-gray-200/80 p-2 shadow-xs flex items-center gap-2 overflow-x-auto"
          >
            {internalTabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeInternalTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveInternalTab(tab.id)}
                  className={`flex-1 min-w-[120px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition ${
                    isActive
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-200' : 'text-emerald-700'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-lg font-mono font-black ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : tab.badgeAccent
                        ? 'bg-amber-500 text-amber-950'
                        : 'bg-gray-200/80 text-gray-700'
                    }`}
                  >
                    {toPersianNumbers(tab.count)}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* 4. Internal Tab Panels */}

          {/* TAB 1: LANDS */}
          {activeInternalTab === 'lands' && (
            <div className="space-y-4">
              {farmerLands.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs font-bold text-gray-400">
                  باغی برای «{selectedOwner.name}» ثبت نشده است.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {farmerLands.map(land => {
                    const ws = getWaterSourceById(land.waterSourceId);
                    const landVisitsCount = farmerVisits.filter(v => v.landId === land.id).length;
                    const landOpenTasks = farmerTasks.filter(t => t.landId === land.id && !t.farmerDone).length;

                    return (
                      <div
                        key={land.id}
                        className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs hover:border-emerald-300 transition flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-100">
                                <Trees className="w-5 h-5" />
                              </div>
                              <div>
                                <h4 className="text-sm font-black text-gray-900">
                                  {land.name || land.title}
                                </h4>
                                <span className="text-xs font-bold text-emerald-700">
                                  {land.pistachioRootstock}
                                </span>
                              </div>
                            </div>
                            <span className="text-xs font-black font-mono bg-emerald-100 text-emerald-900 px-3 py-1 rounded-xl shrink-0">
                              {toPersianNumbers(land.areaHectares || land.area || 0)} هکتار
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            <div className="bg-gray-50 rounded-xl p-2.5">
                              <span className="text-[10px] text-gray-400 font-bold block">سیستم آبیاری</span>
                              <span className="font-black text-gray-800">{land.irrigationSystem || '---'}</span>
                            </div>
                            <div className="bg-gray-50 rounded-xl p-2.5">
                              <span className="text-[10px] text-gray-400 font-bold block">دور آبیاری / سال کاشت</span>
                              <span className="font-black text-gray-800">
                                {land.irrigationPeriod || '---'}
                                {land.plantingYear ? ` • ${toPersianNumbers(land.plantingYear)}` : ''}
                              </span>
                            </div>
                          </div>

                          {ws && (
                            <div className="bg-sky-50/70 border border-sky-100 rounded-xl p-3 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <Droplets className="w-4 h-4 text-sky-600 shrink-0" />
                                <span className="font-bold text-sky-950 truncate">{ws.name}</span>
                              </div>
                              {ws.waterEc && (
                                <span className="font-mono font-black text-sky-800 text-[11px] shrink-0">
                                  EC: {toPersianNumbers(ws.waterEc)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                          <div className="flex items-center gap-2 text-[11px] font-bold text-gray-500">
                            <span>{toPersianNumbers(landVisitsCount)} بازدید</span>
                            <span>•</span>
                            <span className={landOpenTasks > 0 ? 'text-amber-700 font-black' : ''}>
                              {toPersianNumbers(landOpenTasks)} تسک باز
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLandFilter(land.id);
                                setActiveInternalTab('visits');
                              }}
                              className="text-xs font-black bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-xl transition"
                            >
                              مشاهده بازدیدها
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewingLand(land)}
                              className="text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-xl transition flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              جزئیات
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VISITS */}
          {activeInternalTab === 'visits' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-200/80 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-xs">
                <select
                  value={selectedLandFilter}
                  onChange={e => setSelectedLandFilter(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">همه باغات ({toPersianNumbers(farmerLands.length)})</option>
                  {farmerLands.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name || l.title}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <div className="flex-1">
                    <JalaliDatePicker
                      value={visitDateFilter}
                      onChange={val => setVisitDateFilter(val)}
                      placeholder="فیلتر بر اساس تاریخ..."
                    />
                  </div>
                  {visitDateFilter && (
                    <button
                      type="button"
                      onClick={() => setVisitDateFilter('')}
                      className="p-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl"
                      title="پاک کردن تاریخ"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <select
                  value={visitStatusFilter}
                  onChange={e =>
                    setVisitStatusFilter(e.target.value as 'all' | 'approved' | 'pending' | 'alerts')
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">همه وضعیت‌های بازدید</option>
                  <option value="approved">تایید شده توسط مدیر/سرکارشناس</option>
                  <option value="pending">در انتظار تایید</option>
                  <option value="alerts">فقط پایش‌های دارای هشدار شدید</option>
                </select>
              </div>

              {filteredVisits.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs font-bold text-gray-400">
                  بازدیدی مطابق فیلتر انتخاب‌شده یافت نشد.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredVisits.map(visit => {
                    const findings = getVisitFindings(visit);
                    const hasCritical = findings.some(f => f.critical);

                    return (
                      <div
                        key={visit.id}
                        className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs transition space-y-3 ${
                          hasCritical ? 'border-red-200' : 'border-gray-200/80 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-mono font-black bg-emerald-50 text-emerald-900 border border-emerald-200 px-2.5 py-1 rounded-xl">
                              📅 {toPersianNumbers(visit.visitDate)}
                            </span>
                            <span className="text-sm font-black text-gray-900">
                              {getLandName(visit.landId)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {hasCritical && (
                              <span className="text-[10px] font-black bg-red-100 text-red-700 px-2.5 py-1 rounded-xl">
                                هشدار آفت/تنش
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-black px-2.5 py-1 rounded-xl ${
                                visit.isApproved
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {visit.isApproved ? 'تاییدشده' : 'در انتظار تایید'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px] font-bold text-gray-600">
                          {visit.growthStage && (
                            <span className="bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-100">
                              مرحله رشدی: {visit.growthStage}
                            </span>
                          )}
                          {visit.cropYearStatus && (
                            <span className="bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-100">
                              {visit.cropYearStatus}
                            </span>
                          )}
                          {visit.temperature !== undefined && (
                            <span className="bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-100 font-mono">
                              🌡 {toPersianNumbers(visit.temperature)}°C
                            </span>
                          )}
                        </div>

                        {findings.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {findings.slice(0, 4).map((f, idx) => (
                              <span
                                key={idx}
                                className={`text-[10px] font-bold px-2.5 py-1 rounded-lg ${
                                  f.critical
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {f.label}: {f.value}
                              </span>
                            ))}
                          </div>
                        )}

                        {visit.expertRecommendation && (
                          <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-3 text-xs font-bold text-emerald-950 line-clamp-2">
                            توصیه کارشناس: {visit.expertRecommendation}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                          <div className="flex items-center gap-2">
                            {!visit.isApproved && setVisits && (
                              <button
                                type="button"
                                onClick={() => handleApproveVisit(visit)}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                تایید گزارش بازدید
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setViewingVisit(visit)}
                            className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            جزئیات کامل بازدید
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ANALYSES */}
          {activeInternalTab === 'analyses' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-gray-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-purple-700" />
                  نتایج آزمایشات خاک، برگ و آب باغات
                </h3>
                <select
                  value={selectedLandFilter}
                  onChange={e => setSelectedLandFilter(e.target.value)}
                  className="w-full sm:w-64 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">همه باغات ({toPersianNumbers(farmerLands.length)})</option>
                  {farmerLands.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name || l.title}
                    </option>
                  ))}
                </select>
              </div>

              {filteredAnalyses.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs font-bold text-gray-400">
                  برگه آنالیز آزمایشگاهی برای این باغدار یافت نشد.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredAnalyses.map(analysis => {
                    const h = hydrateDossierAnalysis(analysis);
                    return (
                    <div
                      key={analysis.id}
                      onClick={() => setViewingAnalysis(analysis)}
                      className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs cursor-pointer hover:border-purple-300 transition space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-sm font-black text-gray-900 truncate">
                            {getLandName(analysis.landId)}
                          </span>
                          {h.types.map(t => (
                            <span
                              key={t}
                              className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                                t === 'water'
                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                  : t === 'soil'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {t === 'water' ? 'آب' : t === 'soil' ? 'خاک' : 'برگ'}
                            </span>
                          ))}
                        </div>
                        <span className="text-xs font-mono font-bold bg-purple-50 text-purple-800 border border-purple-200 px-2.5 py-1 rounded-xl shrink-0">
                          {toPersianNumbers(analysis.analysisDate)}
                        </span>
                      </div>

                      {Object.keys(h.water).length > 0 && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="bg-sky-50/70 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">EC آب</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.water.waterEc ?? '---'}
                            </div>
                          </div>
                          <div className="bg-sky-50/70 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">SAR آب</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.water.waterSar ?? '---'}
                            </div>
                          </div>
                          <div className="bg-sky-50/70 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">بور آب (B)</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.water.waterB ?? '---'}
                            </div>
                          </div>
                        </div>
                      )}

                      {Object.keys(h.soil).length > 0 && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="bg-amber-50/70 rounded-xl p-2 border border-amber-100">
                            <div className="text-[10px] text-amber-800 font-bold">EC خاک</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.soil.soilEc ?? '---'}
                            </div>
                          </div>
                          <div className="bg-amber-50/70 rounded-xl p-2 border border-amber-100">
                            <div className="text-[10px] text-amber-800 font-bold">pH خاک</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.soil.soilPh ?? '---'}
                            </div>
                          </div>
                          <div className="bg-amber-50/70 rounded-xl p-2 border border-amber-100">
                            <div className="text-[10px] text-amber-800 font-bold">SAR خاک</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.soil.soilSar ?? '---'}
                            </div>
                          </div>
                        </div>
                      )}

                      {Object.keys(h.leaf).length > 0 && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="bg-emerald-50/70 rounded-xl p-2 border border-emerald-100">
                            <div className="text-[10px] text-emerald-800 font-bold">ازت (N%)</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.leaf.leafN ?? '---'}
                            </div>
                          </div>
                          <div className="bg-emerald-50/70 rounded-xl p-2 border border-emerald-100">
                            <div className="text-[10px] text-emerald-800 font-bold">پتاسیم (K%)</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.leaf.leafRefK ?? '---'}
                            </div>
                          </div>
                          <div className="bg-emerald-50/70 rounded-xl p-2 border border-emerald-100">
                            <div className="text-[10px] text-emerald-800 font-bold">روی (Zn)</div>
                            <div className="font-black font-mono text-gray-900">
                              {h.leaf.leafZn ?? '---'}
                            </div>
                          </div>
                        </div>
                      )}

                      {analysis.leafInterpretation && (
                        <p className="text-xs font-bold text-gray-700 bg-gray-50 rounded-xl p-2.5 line-clamp-2">
                          {analysis.leafInterpretation}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px] font-black text-purple-700 pt-1">
                        <span>{analysis.attachment ? 'دارای فایل پیوست' : 'مشاهده کامل عناصر'}</span>
                        <span className="flex items-center gap-0.5">
                          جزئیات <ChevronLeft className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  )})}
                </div>
              )}

              {/* Linked Water Sources Quality */}
              {filteredWaterSources.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-black text-gray-500 px-1">
                    کیفیت منابع آب متصل به باغات ({toPersianNumbers(filteredWaterSources.length)})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredWaterSources.map(ws => (
                      <div
                        key={ws.id}
                        className="bg-white rounded-2xl border border-sky-200/80 p-4 shadow-xs space-y-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="p-2.5 rounded-xl bg-sky-50 text-sky-700">
                            <Droplets className="w-5 h-5" />
                          </span>
                          <div>
                            <h5 className="text-sm font-black text-gray-900">{ws.name}</h5>
                            <p className="text-[11px] font-bold text-gray-500">
                              دبی: {ws.flowRate || '---'}
                              {ws.wellDepth ? ` • عمق چاه: ${toPersianNumbers(ws.wellDepth)} متر` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="bg-sky-50 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">EC آب</div>
                            <div className="font-black font-mono text-gray-900">{ws.waterEc || '---'}</div>
                          </div>
                          <div className="bg-sky-50 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">pH آب</div>
                            <div className="font-black font-mono text-gray-900">{ws.waterPh || '---'}</div>
                          </div>
                          <div className="bg-sky-50 rounded-xl p-2 border border-sky-100">
                            <div className="text-[10px] text-sky-800 font-bold">SAR آب</div>
                            <div className="font-black font-mono text-gray-900">{ws.waterSar || '---'}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TASKS */}
          {activeInternalTab === 'tasks' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-200/80 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 shadow-xs">
                <div className="flex bg-gray-100 p-1 rounded-xl gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'همه' },
                      { id: 'open', label: 'باز (در انتظار باغدار)' },
                      { id: 'pending_confirm', label: 'منتظر تایید کارشناس' },
                      { id: 'confirmed', label: 'تاییدشده' }
                    ] as const
                  ).map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTaskStatusFilter(item.id)}
                      className={`shrink-0 px-3 py-2 rounded-lg text-[11px] font-black transition ${
                        taskStatusFilter === item.id
                          ? 'bg-white text-emerald-800 shadow-xs'
                          : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <select
                  value={selectedLandFilter}
                  onChange={e => setSelectedLandFilter(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">همه باغات ({toPersianNumbers(farmerLands.length)})</option>
                  {farmerLands.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name || l.title}
                    </option>
                  ))}
                </select>
              </div>

              {filteredTasks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs font-bold text-gray-400">
                  دستورالعمل یا توصیه‌ای مطابق فیلتر انتخاب‌شده یافت نشد.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTasks.map(task => {
                    const meta = getCategoryMeta(task.category);
                    const CatIcon = meta.Icon;

                    return (
                      <div
                        key={task.id}
                        className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 ${
                          task.isConfirmed
                            ? 'border-emerald-200 bg-emerald-50/20'
                            : task.farmerDone
                            ? 'border-amber-200'
                            : 'border-gray-200/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-xl border flex items-center gap-1 ${meta.badgeClass}`}
                          >
                            <CatIcon className="w-3.5 h-3.5" />
                            {meta.label}
                          </span>

                          {task.isConfirmed ? (
                            <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-xl flex items-center gap-1">
                              <CheckCheck className="w-3.5 h-3.5" />
                              تایید نهایی کارشناس
                            </span>
                          ) : task.farmerDone ? (
                            <span className="text-[10px] font-black bg-amber-100 text-amber-800 px-2.5 py-1 rounded-xl flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              انجام توسط باغدار (منتظر تایید)
                            </span>
                          ) : (
                            <span className="text-[10px] font-black bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 rounded-xl">
                              در انتظار اجرای باغدار
                            </span>
                          )}
                        </div>

                        <div onClick={() => setViewingTask(task)} className="cursor-pointer space-y-1.5">
                          <h4 className="text-sm font-black text-gray-900">{task.title}</h4>
                          <div className="text-xs font-bold text-emerald-700 flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1">
                              <Trees className="w-3.5 h-3.5" />
                              {getLandName(task.landId)}
                            </span>
                            {task.dueDate && (
                              <span className="text-gray-400 font-mono">
                                • سررسید: {toPersianNumbers(task.dueDate)}
                              </span>
                            )}
                          </div>
                          {task.description && (
                            <p className="text-xs font-medium text-gray-600 line-clamp-2 leading-relaxed">
                              {task.description}
                            </p>
                          )}
                        </div>

                        {task.farmerNote && (
                          <div className="bg-gray-50 rounded-xl p-2.5 text-[11px] font-bold text-gray-700 border border-gray-100">
                            گزارش باغدار: {task.farmerNote}{' '}
                            {task.farmerDoneAt && (
                              <span className="font-mono text-gray-400">
                                ({toPersianNumbers(task.farmerDoneAt)})
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                          {!task.isConfirmed && (
                            <button
                              type="button"
                              onClick={() => handleConfirmTask(task)}
                              className="bg-emerald-700 hover:bg-emerald-800 text-white py-2 px-3.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              تایید نهایی دستورالعمل
                            </button>
                          )}

                          {(task.category === 'pest_control' || task.category === 'nutrition') && (
                            <button
                              type="button"
                              onClick={() => setStoreModalTask(task)}
                              className="bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 py-2 px-3.5 rounded-xl text-xs font-black transition flex items-center gap-1.5"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              تطبیق نهاده فروشگاه
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setViewingTask(task)}
                            className="bg-gray-100 hover:bg-gray-200 text-gray-700 py-2 px-3.5 rounded-xl text-xs font-black transition flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            جزئیات کامل
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: CHAT */}
          {activeInternalTab === 'chat' && (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden flex flex-col min-h-[460px] max-h-[65vh]">
              <div className="p-4 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
                    <MessageSquare className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-black text-gray-900">
                      گفتگو و مشاوره‌های ثبت‌شده با {selectedOwner.name}
                    </h3>
                    <p className="text-[11px] font-bold text-gray-500 font-mono">
                      {toPersianNumbers(selectedOwner.mobile || '---')}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl">
                  {toPersianNumbers(farmerMessages.length)} پیام
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8faf9]">
                {farmerMessages.length === 0 ? (
                  <div className="py-16 text-center text-xs font-bold text-gray-400">
                    پیامی در پرونده این باغدار ثبت نشده است. اولین توصیه یا پیام را ارسال کنید.
                  </div>
                ) : (
                  farmerMessages.map(msg => {
                    const isStaffMsg = msg.senderRole !== 'farmer';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isStaffMsg ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 text-xs shadow-2xs ${
                            isStaffMsg
                              ? 'bg-emerald-800 text-white rounded-tr-sm'
                              : 'bg-white text-gray-800 border border-gray-200 rounded-tl-sm'
                          }`}
                        >
                          <div
                            className={`text-[10px] font-black mb-1 ${
                              isStaffMsg ? 'text-emerald-200' : 'text-emerald-700'
                            }`}
                          >
                            {msg.senderName || (isStaffMsg ? 'کارشناس سامانه' : selectedOwner.name)}
                          </div>
                          {msg.imagePath && (
                            <img
                              src={msg.imagePath}
                              alt="پیوست پیام"
                              className="rounded-xl max-h-48 w-auto mb-2 border border-white/20"
                            />
                          )}
                          {msg.text && <p className="leading-relaxed font-medium">{msg.text}</p>}
                          <div
                            className={`text-[9px] mt-1.5 font-mono flex items-center justify-end gap-1 ${
                              isStaffMsg ? 'text-emerald-100/80' : 'text-gray-400'
                            }`}
                          >
                            <span>{toPersianNumbers(msg.createdAt)}</span>
                            {isStaffMsg && <CheckCheck className="w-3 h-3" />}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendChatMessage}
                className="p-3 bg-white border-t border-gray-100 flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder={`ارسال پیام یا راهنمایی تخصصی برای ${selectedOwner.name}...`}
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-5 py-3 rounded-2xl text-xs font-black transition flex items-center gap-1.5 shrink-0 shadow-xs"
                >
                  <Send className="w-4 h-4" />
                  ارسال
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* DETAIL MODALS */}
      {/* =================================================================== */}

      {/* Land Detail Modal */}
      {viewingLand && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between z-10">
              <h3 className="text-sm sm:text-base font-black text-gray-900 flex items-center gap-2">
                <Trees className="w-5 h-5 text-emerald-700" />
                {viewingLand.name || viewingLand.title}
              </h3>
              <button
                onClick={() => setViewingLand(null)}
                className="p-2 bg-gray-100 rounded-xl text-gray-500 hover:text-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-gray-400 font-bold block mb-0.5">مساحت قطعه</span>
                  <span className="font-black text-gray-900 font-mono">
                    {toPersianNumbers(viewingLand.areaHectares || viewingLand.area || 0)} هکتار
                  </span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-gray-400 font-bold block mb-0.5">رقم و پایه پسته</span>
                  <span className="font-black text-gray-900">{viewingLand.pistachioRootstock}</span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-gray-400 font-bold block mb-0.5">روش آبیاری</span>
                  <span className="font-black text-gray-900">{viewingLand.irrigationSystem}</span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-gray-400 font-bold block mb-0.5">دور آبیاری</span>
                  <span className="font-black text-gray-900">{viewingLand.irrigationPeriod}</span>
                </div>
                {viewingLand.plantingYear && (
                  <div className="bg-gray-50 p-3 rounded-2xl">
                    <span className="text-gray-400 font-bold block mb-0.5">سال احداث / پیوند</span>
                    <span className="font-black text-gray-900 font-mono">
                      {toPersianNumbers(viewingLand.plantingYear)}
                    </span>
                  </div>
                )}
                {viewingLand.location && (
                  <div className="bg-gray-50 p-3 rounded-2xl">
                    <span className="text-gray-400 font-bold block mb-0.5">منطقه / آدرس</span>
                    <span className="font-black text-gray-900">{viewingLand.location}</span>
                  </div>
                )}
              </div>

              {(() => {
                const ws = getWaterSourceById(viewingLand.waterSourceId);
                if (!ws) return null;
                return (
                  <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-2">
                    <div className="font-black text-sky-900 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-sky-600" />
                      منبع آب متصل: {ws.name}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-white rounded-xl p-2">
                        <div className="text-[10px] text-gray-400">EC آب</div>
                        <div className="font-black font-mono">{ws.waterEc || '---'}</div>
                      </div>
                      <div className="bg-white rounded-xl p-2">
                        <div className="text-[10px] text-gray-400">pH آب</div>
                        <div className="font-black font-mono">{ws.waterPh || '---'}</div>
                      </div>
                      <div className="bg-white rounded-xl p-2">
                        <div className="text-[10px] text-gray-400">SAR آب</div>
                        <div className="font-black font-mono">{ws.waterSar || '---'}</div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {viewingLand.latitude && viewingLand.longitude && (
                <a
                  href={
                    viewingLand.googleMapUrl ||
                    `https://maps.google.com/?q=${viewingLand.latitude},${viewingLand.longitude}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="w-full bg-emerald-50 border border-emerald-200 text-emerald-800 py-2.5 px-3 rounded-xl font-black text-center flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  مشاهده موقعیت روی نقشه
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Visit Detail Modal (Includes expert privateNote for staff) */}
      {viewingVisit && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="text-sm sm:text-base font-black text-gray-900">
                  جزئیات بازدید {getLandName(viewingVisit.landId)}
                </h3>
                <span className="text-xs font-mono font-bold text-emerald-700">
                  تاریخ: {toPersianNumbers(viewingVisit.visitDate)}
                </span>
              </div>
              <button
                onClick={() => setViewingVisit(null)}
                className="p-2 bg-gray-100 rounded-xl text-gray-500 hover:text-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-[10px] text-gray-400 font-bold block">مرحله رشدی</span>
                  <span className="font-black text-gray-900">{viewingVisit.growthStage || '---'}</span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-[10px] text-gray-400 font-bold block">وضعیت سال بار</span>
                  <span className="font-black text-gray-900">{viewingVisit.cropYearStatus || '---'}</span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-[10px] text-gray-400 font-bold block">شادابی و باردهی</span>
                  <span className="font-black text-gray-900">
                    {viewingVisit.treeVigor || '---'} / {viewingVisit.fruitLoad || '---'}
                  </span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl">
                  <span className="text-[10px] text-gray-400 font-bold block">وضعیت آبیاری</span>
                  <span className="font-black text-gray-900">
                    {viewingVisit.irrigationStatus || '---'} ({viewingVisit.soilMoisture || '---'})
                  </span>
                </div>
                <div className="bg-gray-50 p-3 rounded-2xl col-span-2">
                  <span className="text-[10px] text-gray-400 font-bold block">هواشناسی زمان بازدید</span>
                  <span className="font-black text-gray-900 flex flex-wrap gap-3 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-amber-600" />
                      دما: {viewingVisit.temperature ?? '---'}°C
                    </span>
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-sky-600" />
                      رطوبت: {viewingVisit.humidity ?? '---'}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-gray-500" />
                      باد: {viewingVisit.windSpeed ?? '---'} km/h
                    </span>
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-black text-gray-800 flex items-center gap-1.5">
                  <Bug className="w-4 h-4 text-amber-600" />
                  پایش آفات، بیماری‌ها و تنش‌ها
                </h4>
                {(() => {
                  const findings = getVisitFindings(viewingVisit);
                  if (findings.length === 0) {
                    return (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-emerald-900 font-bold">
                        آلودگی یا عارضه قابل توجهی در این بازدید ثبت نشده است.
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {findings.map((f, idx) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border ${
                            f.critical
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : 'bg-amber-50 border-amber-200 text-amber-950'
                          }`}
                        >
                          <span className="text-[10px] font-bold opacity-75 block">{f.label}</span>
                          <span className="font-black">{f.value}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {viewingVisit.nutrientDeficiency && (
                <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold text-gray-400 block mb-1">کمبودهای تغذیه‌ای</span>
                  <span className="font-bold text-gray-800">{viewingVisit.nutrientDeficiency}</span>
                </div>
              )}

              {viewingVisit.ipmApplied && (
                <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5">
                  <span className="text-[10px] font-bold text-sky-700 block mb-1">اقدامات IPM</span>
                  <span className="font-bold text-sky-950">{viewingVisit.ipmApplied}</span>
                </div>
              )}

              {viewingVisit.expertRecommendation && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-1">
                  <span className="text-[11px] font-black text-emerald-800 block">توصیه تخصصی کارشناس</span>
                  <p className="font-bold text-emerald-950 leading-relaxed">
                    {viewingVisit.expertRecommendation}
                  </p>
                </div>
              )}

              {viewingVisit.privateNote && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1">
                  <span className="text-[11px] font-black text-amber-900 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    یادداشت محرمانه کارشناس (مخصوص کادر فنی)
                  </span>
                  <p className="font-bold text-gray-800 leading-relaxed">{viewingVisit.privateNote}</p>
                </div>
              )}

              {!viewingVisit.isApproved && setVisits && (
                <button
                  type="button"
                  onClick={() => handleApproveVisit(viewingVisit)}
                  className="w-full bg-emerald-700 hover:bg-emerald-800 text-white py-3 rounded-2xl font-black transition flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  تایید نهایی گزارش بازدید
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lab Analysis Detail Modal */}
      {viewingAnalysis && (() => {
        const h = hydrateDossierAnalysis(viewingAnalysis);
        const waterEntries = Object.entries(h.water);
        const soilEntries = Object.entries(h.soil);
        const leafEntries = Object.entries(h.leaf);
        const renderEntries = (
          entries: Array<[string, string | number]>,
          boxClass: string,
          labelClass: string
        ) => (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {entries.map(([code, val]) => {
              const meta = DOSSIER_LAB_PARAM_META.get(code);
              const unit = formatLabUnit(meta?.tag);
              return (
                <div key={code} className={`${boxClass} p-3 rounded-2xl`}>
                  <span className={`text-[10px] font-bold block ${labelClass}`}>
                    {meta?.title || code}
                  </span>
                  <span className="font-black font-mono text-gray-900" dir="ltr">
                    {String(val)} {unit}
                  </span>
                </div>
              );
            })}
          </div>
        );

        return (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between z-10">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900">
                    برگه آنالیز {getLandName(viewingAnalysis.landId)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-500 mt-0.5">
                    <span className="font-mono text-purple-700">
                      تاریخ آزمایش: {toPersianNumbers(viewingAnalysis.analysisDate)}
                    </span>
                    {viewingAnalysis.sampleDepth && <span>· عمق: {viewingAnalysis.sampleDepth}</span>}
                    {viewingAnalysis.labName && <span>· آزمایشگاه: {viewingAnalysis.labName}</span>}
                  </div>
                </div>
                <button
                  onClick={() => setViewingAnalysis(null)}
                  className="p-2 bg-gray-100 rounded-xl text-gray-500 hover:text-gray-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {waterEntries.length > 0 && (
                  <div>
                    <h4 className="font-black text-sky-800 mb-2 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4" />
                      نتایج آنالیز آب آبیاری ({toPersianNumbers(waterEntries.length)} شاخص)
                    </h4>
                    {renderEntries(waterEntries, 'bg-sky-50/70 border border-sky-100', 'text-sky-800')}
                  </div>
                )}

                {soilEntries.length > 0 && (
                  <div>
                    <h4 className="font-black text-amber-800 mb-2 flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      نتایج آنالیز خاک ({toPersianNumbers(soilEntries.length)} شاخص)
                    </h4>
                    {renderEntries(soilEntries, 'bg-amber-50/70 border border-amber-100', 'text-amber-800')}
                  </div>
                )}

                {leafEntries.length > 0 && (
                  <div>
                    <h4 className="font-black text-emerald-800 mb-2 flex items-center gap-1.5">
                      <Sprout className="w-4 h-4" />
                      نتایج آنالیز برگ ({toPersianNumbers(leafEntries.length)} شاخص)
                    </h4>
                    {renderEntries(leafEntries, 'bg-emerald-50/70 border border-emerald-100', 'text-emerald-800')}
                  </div>
                )}

                {viewingAnalysis.leafInterpretation && (
                  <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4 space-y-1">
                    <span className="font-black text-purple-900 block">تفسیر تغذیه‌ای آزمایشگاه</span>
                    <p className="font-bold text-gray-800 leading-relaxed whitespace-pre-line">
                      {viewingAnalysis.leafInterpretation}
                    </p>
                  </div>
                )}

                {viewingAnalysis.attachment?.data && (
                  <a
                    href={viewingAnalysis.attachment.data}
                    download={viewingAnalysis.attachment.name || 'lab-analysis'}
                    className="w-full bg-gray-100 hover:bg-gray-200 text-gray-800 py-3 px-4 rounded-2xl font-black flex items-center justify-center gap-2 transition"
                  >
                    <FileText className="w-4 h-4 text-purple-700" />
                    دانلود فایل پیوست ({viewingAnalysis.attachment.name})
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Task Detail Modal */}
      {viewingTask && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="text-sm sm:text-base font-black text-gray-900">جزئیات دستورالعمل اجرایی</h3>
                <span className="text-xs font-bold text-emerald-700">
                  {getLandName(viewingTask.landId)}
                </span>
              </div>
              <button
                onClick={() => setViewingTask(null)}
                className="p-2 bg-gray-100 rounded-xl text-gray-500 hover:text-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1">
                <h4 className="text-base font-black text-gray-900">{viewingTask.title}</h4>
                <div className="flex flex-wrap gap-3 text-gray-500 font-bold">
                  <span>ثبت‌کننده: {viewingTask.createdByName || 'کارشناس'}</span>
                  {viewingTask.createdAt && (
                    <span className="font-mono">تاریخ ثبت: {toPersianNumbers(viewingTask.createdAt)}</span>
                  )}
                  {viewingTask.dueDate && (
                    <span className="font-mono text-amber-700">
                      مهلت: {toPersianNumbers(viewingTask.dueDate)}
                    </span>
                  )}
                </div>
              </div>

              {viewingTask.description && (
                <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4">
                  <span className="text-[10px] font-bold text-gray-400 block mb-1">شرح دستورالعمل</span>
                  <p className="font-bold text-gray-800 leading-relaxed">{viewingTask.description}</p>
                </div>
              )}

              {viewingTask.sourceRecommendation && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                  <span className="text-[10px] font-bold text-emerald-700 block mb-1">
                    توصیه بازدید مبدا ({viewingTask.visitDate ? toPersianNumbers(viewingTask.visitDate) : 'بازدید'})
                  </span>
                  <p className="font-bold text-emerald-950 leading-relaxed">
                    {viewingTask.sourceRecommendation}
                  </p>
                </div>
              )}

              {viewingTask.farmerDone && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1">
                  <span className="font-black text-amber-900 block">
                    گزارش اجرای باغدار ({viewingTask.farmerDoneAt ? toPersianNumbers(viewingTask.farmerDoneAt) : 'ثبت‌شده'})
                  </span>
                  <p className="font-bold text-gray-800">{viewingTask.farmerNote || 'انجام شد'}</p>
                </div>
              )}

              {viewingTask.isConfirmed && (
                <div className="bg-emerald-100/70 border border-emerald-200 rounded-2xl p-3 font-black text-emerald-900">
                  تایید نهایی شده توسط {viewingTask.confirmedByName || 'کارشناس ناظر'}{' '}
                  {viewingTask.confirmedAt && `(${toPersianNumbers(viewingTask.confirmedAt)})`}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {!viewingTask.isConfirmed && (
                  <button
                    type="button"
                    onClick={() => handleConfirmTask(viewingTask)}
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white py-3 px-4 rounded-2xl font-black transition flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    تایید نهایی کارشناس
                  </button>
                )}
                {(viewingTask.category === 'pest_control' || viewingTask.category === 'nutrition') && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = viewingTask;
                      setViewingTask(null);
                      setStoreModalTask(t);
                    }}
                    className="bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 py-3 px-4 rounded-2xl font-black flex items-center gap-1.5"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    تطبیق نهاده فروشگاه
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Store Prescription Modal */}
      {storeModalTask && selectedOwner && (
        <StorePrescriptionModal
          isOpen={!!storeModalTask}
          onClose={() => setStoreModalTask(null)}
          task={storeModalTask}
          land={getLandById(storeModalTask.landId)}
          owner={selectedOwner}
          currentUser={user}
        />
      )}
    </div>
  );
};

export default FarmerDossierTab;
