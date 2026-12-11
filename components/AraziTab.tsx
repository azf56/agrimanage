import React, { useState, useEffect } from 'react';
import { Owner, Land, WaterSource, User, LookupItem, LandPriorHistory } from '../types';
import { Trees, Droplets, Users, Plus, Search, Edit2, Trash2, MapPin, Check, X, Phone, UserCheck, Shield, Sparkles, ArrowLeft, ExternalLink, FileText, History, ChevronDown, ChevronUp } from 'lucide-react';
import OSMMapPicker from './OSMMapPicker';
import { getTodayJalali, toPersianNumbers } from '../jalaliDate';

const CHRONIC_ISSUE_OPTIONS = [
  'طغیان پسیل پسته',
  'گموز (پوسیدگی طوقه و ریشه)',
  'پژمردگی ورتیسیلیومی',
  'سرشاخه‌خشکیدگی',
  'سن‌های پسته',
  'کنه برگ‌خوار / گالی',
  'آفات چوب‌خوار / کرم خراط',
  'شوری خاک و آب',
  'سرمازدگی بهاره',
  'کمبود کلسیم و روی',
  'پوکی و زودخندانی'
];

interface AraziTabProps {
  owners: Owner[];
  setOwners: (data: Owner[] | ((prev: Owner[]) => Owner[])) => void;
  onSaveOwner?: (
    ownerData: Partial<Owner>,
    editingOwnerId?: string
  ) => Promise<{ success: boolean; owner?: Owner; error?: string }>;
  onDeleteOwner?: (ownerId: string) => Promise<{ success: boolean; error?: string }>;
  lands: Land[];
  setLands: (data: Land[] | ((prev: Land[]) => Land[])) => void;
  waterSources: WaterSource[];
  setWaterSources: (data: WaterSource[] | ((prev: WaterSource[]) => WaterSource[])) => void;
  user: User | null;
  lookups?: LookupItem[];
  activeSubTab?: 'lands' | 'owners' | 'water';
  onSubTabChange?: (tab: 'lands' | 'owners' | 'water') => void;
  onOpenDossier?: (land: Land) => void;
  externalEditLand?: Land | null;
  onClearExternalEditLand?: () => void;
  defaultOwnerId?: string;
  onSelectDefaultOwner?: (ownerId: string) => void;
}

export const AraziTab: React.FC<AraziTabProps> = ({
  owners,
  setOwners,
  onSaveOwner,
  onDeleteOwner,
  lands,
  setLands,
  waterSources,
  setWaterSources,
  user,
  lookups = [],
  activeSubTab,
  onSubTabChange,
  onOpenDossier,
  externalEditLand,
  onClearExternalEditLand,
  defaultOwnerId = '',
  onSelectDefaultOwner
}) => {
  const isFarmer = user?.role === 'farmer';
  const [subTab, setSubTabState] = useState<'lands' | 'owners' | 'water'>(
    isFarmer && activeSubTab === 'owners' ? 'lands' : (activeSubTab || 'lands')
  );
  const [searchTerm, setSearchTerm] = useState('');

  const setSubTab = (tab: 'lands' | 'owners' | 'water') => {
    const targetTab = isFarmer && tab === 'owners' ? 'lands' : tab;
    setSubTabState(targetTab);
    if (onSubTabChange) onSubTabChange(targetTab);
  };

  useEffect(() => {
    if (activeSubTab) {
      setSubTabState(isFarmer && activeSubTab === 'owners' ? 'lands' : activeSubTab);
    }
  }, [activeSubTab, isFarmer]);

  // Lookup subsets
  const rootstockItems = lookups.filter(l => l.category === 'rootstocks_varieties' && l.isActive);
  const irrigationItems = lookups.filter(l => l.category === 'irrigation_systems' && l.isActive);

  // Modals state
  const [showLandModal, setShowLandModal] = useState(false);
  const [editingLand, setEditingLand] = useState<Land | null>(null);
  const [showPriorHistorySection, setShowPriorHistorySection] = useState(false);

  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState<Owner | null>(null);
  const [isSavingOwner, setIsSavingOwner] = useState(false);
  const [ownerFormError, setOwnerFormError] = useState('');
  const [confirmDeleteOwnerId, setConfirmDeleteOwnerId] = useState<string | null>(null);

  const [showWaterModal, setShowWaterModal] = useState(false);
  const [editingWater, setEditingWater] = useState<WaterSource | null>(null);

  const emptyPriorHistory: LandPriorHistory = {
    lastYearCropStatus: '',
    averageDryYieldKgPerHa: '',
    chronicIssues: [],
    nutritionHistory: '',
    sprayingHistory: '',
    agronomyHistory: '',
    generalNotes: ''
  };

  // Land Form
  const [landForm, setLandForm] = useState<Partial<Land>>({
    name: '',
    areaHectares: 1.0,
    ownerId: '',
    waterSourceId: '',
    pistachioRootstock: 'پیوند اکبری روی پایه بادامی',
    plantingYear: 1390,
    irrigationSystem: 'قطره‌ای تحت فشار',
    irrigationPeriod: '۲۴ روزه',
    latitude: 35.118,
    longitude: 57.184,
    priorHistory: { ...emptyPriorHistory }
  });

  // باز کردن مستقیم فرم ویرایش باغ و سابقه هنگام درخواست از داخل شناسنامه باغ
  useEffect(() => {
    if (externalEditLand && !isFarmer) {
      setEditingLand(externalEditLand);
      setLandForm({
        ...externalEditLand,
        priorHistory: { ...emptyPriorHistory, ...(externalEditLand.priorHistory || {}) }
      });
      setShowPriorHistorySection(true);
      setShowLandModal(true);
      if (onClearExternalEditLand) onClearExternalEditLand();
    }
  }, [externalEditLand, isFarmer]);

  // Owner Form
  const [ownerForm, setOwnerForm] = useState<Partial<Owner>>({
    name: '',
    nationalId: '',
    mobile: '',
    phone: ''
  });

  // Water Form
  const [waterForm, setWaterForm] = useState<Partial<WaterSource>>({
    name: '',
    wellDepth: 100,
    flowRate: '۳۰ لیتر بر ثانیه',
    waterEc: '۲.۵',
    waterPh: '۷.۶',
    waterSar: '۳.۰',
    latitude: 35.116,
    longitude: 57.181
  });

  const updatePriorHistoryField = <K extends keyof LandPriorHistory>(field: K, value: LandPriorHistory[K]) => {
    setLandForm(prev => ({
      ...prev,
      priorHistory: {
        ...emptyPriorHistory,
        ...(prev.priorHistory || {}),
        [field]: value
      }
    }));
  };

  const toggleChronicIssue = (issue: string) => {
    const current = landForm.priorHistory?.chronicIssues || [];
    const next = current.includes(issue) ? current.filter(i => i !== issue) : [...current, issue];
    updatePriorHistoryField('chronicIssues', next);
  };

  // Handle Land Submit
  const handleSaveLand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!landForm.name || !landForm.ownerId) {
      alert('نام باغ و انتخاب مالک الزامی است. در صورتی که مالک ثبت نشده، از دکمه «ثبت مالک جدید» استفاده فرمایید.');
      return;
    }

    const ph = landForm.priorHistory;
    const hasAnyPrior = Boolean(
      ph &&
        (ph.lastYearCropStatus ||
          ph.averageDryYieldKgPerHa?.trim() ||
          (ph.chronicIssues && ph.chronicIssues.length > 0) ||
          ph.nutritionHistory?.trim() ||
          ph.sprayingHistory?.trim() ||
          ph.agronomyHistory?.trim() ||
          ph.generalNotes?.trim())
    );

    const preparedLand: Partial<Land> = {
      ...landForm,
      priorHistory: hasAnyPrior
        ? {
            ...ph,
            recordedAt: ph?.recordedAt || getTodayJalali().formatted
          }
        : undefined
    };

    if (editingLand) {
      setLands(prev => prev.map(l => l.id === editingLand.id ? { ...l, ...preparedLand as Land } : l));
    } else {
      const newLand: Land = {
        id: Math.random().toString(36).substr(2, 9),
        ...(preparedLand as Land)
      };
      setLands(prev => [...prev, newLand]);
    }
    setShowLandModal(false);
    setEditingLand(null);
    setShowPriorHistorySection(false);
  };

  // Handle Owner Submit (persisted in DB + linked farmer user account)
  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerFormError('');
    if (!ownerForm.name?.trim() || !ownerForm.nationalId?.trim() || !ownerForm.mobile?.trim()) {
      setOwnerFormError('نام و نام خانوادگی، کد ملی و شماره همراه الزامی است.');
      return;
    }

    if (onSaveOwner) {
      setIsSavingOwner(true);
      try {
        const result = await onSaveOwner(ownerForm, editingOwner?.id);
        if (!result.success) {
          setOwnerFormError(result.error || 'خطا در ذخیره اطلاعات باغدار.');
          return;
        }
        if (!editingOwner && result.owner) {
          setLandForm(prev => ({ ...prev, ownerId: result.owner!.id, farmerId: result.owner!.id }));
        }
        setShowOwnerModal(false);
        setEditingOwner(null);
      } finally {
        setIsSavingOwner(false);
      }
      return;
    }

    const newOwnerId = editingOwner ? editingOwner.id : Math.random().toString(36).substr(2, 9);
    const updatedOwner: Owner = {
      id: newOwnerId,
      ...(ownerForm as Owner)
    };

    if (editingOwner) {
      setOwners(prev => prev.map(o => o.id === editingOwner.id ? updatedOwner : o));
    } else {
      setOwners(prev => [...prev, updatedOwner]);
      setLandForm(prev => ({ ...prev, ownerId: newOwnerId, farmerId: newOwnerId }));
    }
    setShowOwnerModal(false);
    setEditingOwner(null);
  };

  // Handle Water Source Submit
  const handleSaveWater = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waterForm.name) {
      alert('نام منبع آب الزامی است.');
      return;
    }

    if (editingWater) {
      setWaterSources(prev => prev.map(w => w.id === editingWater.id ? { ...w, ...waterForm as WaterSource } : w));
    } else {
      const newWater: WaterSource = {
        id: Math.random().toString(36).substr(2, 9),
        ...(waterForm as WaterSource)
      };
      setWaterSources(prev => [...prev, newWater]);
    }
    setShowWaterModal(false);
    setEditingWater(null);
  };

  const getOwnerName = (id: string) => owners.find(o => o.id === id)?.name || 'نامشخص';
  const getWaterName = (id?: string) => waterSources.find(w => w.id === id)?.name || 'تعریف نشده';

  const filteredLands = lands.filter(l => (l.name || l.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || getOwnerName(l.ownerId).toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredOwners = owners.filter(o => o.name.toLowerCase().includes(searchTerm.toLowerCase()) || o.mobile.includes(searchTerm) || o.nationalId.includes(searchTerm));
  const filteredWater = waterSources.filter(w => w.name.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-6">
      {/* Subtabs & Search header */}
      <div className="bg-white p-3.5 md:p-4 rounded-3xl border border-gray-100 shadow-sm space-y-3">
        {/* ردیف تب‌ها با عرض یکسان */}
        <div
          className={`grid gap-1.5 bg-gray-100 p-1.5 rounded-2xl w-full ${
            isFarmer ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {!isFarmer && (
            <button
              onClick={() => setSubTab('owners')}
              className={`w-full min-h-[44px] px-2 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight ${
                subTab === 'owners' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">مالکان ({owners.length})</span>
              <span className="hidden sm:inline">۱. مالکان و باغداران ({owners.length})</span>
            </button>
          )}
          <button
            onClick={() => setSubTab('lands')}
            className={`w-full min-h-[44px] px-2 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight ${
              subTab === 'lands' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Trees className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">{isFarmer ? `باغات من (${lands.length})` : `باغات (${lands.length})`}</span>
            <span className="hidden sm:inline">{isFarmer ? `باغات پسته من (${lands.length})` : `۲. باغات پسته (${lands.length})`}</span>
          </button>
          <button
            onClick={() => setSubTab('water')}
            className={`w-full min-h-[44px] px-2 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight ${
              subTab === 'water' ? 'bg-teal-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Droplets className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">منابع آب ({waterSources.length})</span>
            <span className="hidden sm:inline">{isFarmer ? `منابع آب (${waterSources.length})` : `۳. منابع آب و چاه‌ها (${waterSources.length})`}</span>
          </button>
        </div>

        {/* ردیف جداگانه جستجو و دکمه افزودن */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                subTab === 'owners'
                  ? 'جستجوی نام مالک، کد ملی، شماره تماس...'
                  : subTab === 'lands'
                    ? 'جستجوی نام باغ یا مالک...'
                    : 'جستجوی نام چاه یا منبع آب...'
              }
              className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-10 pl-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>

          {!isFarmer && subTab === 'lands' && (
            <button
              onClick={() => {
                setEditingLand(null);
                setLandForm({
                  name: '', areaHectares: 1.0, ownerId: defaultOwnerId || '',
                  farmerId: defaultOwnerId || '',
                  waterSourceId: waterSources[0]?.id || '',
                  pistachioRootstock: 'پیوند اکبری روی پایه بادامی',
                  plantingYear: 1390, irrigationSystem: 'قطره‌ای تحت فشار',
                  irrigationPeriod: '۲۴ روزه', latitude: 35.118, longitude: 57.184,
                  priorHistory: { ...emptyPriorHistory }
                });
                setShowPriorHistorySection(false);
                setShowLandModal(true);
              }}
              className="w-full sm:w-auto justify-center bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> افزودن باغ جدید
            </button>
          )}

          {!isFarmer && subTab === 'owners' && (
            <button
              onClick={() => {
                setEditingOwner(null);
                setOwnerForm({ name: '', nationalId: '', mobile: '', phone: '' });
                setShowOwnerModal(true);
              }}
              className="w-full sm:w-auto justify-center bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> ثبت باغدار / مالک جدید
            </button>
          )}

          {!isFarmer && subTab === 'water' && (
            <button
              onClick={() => {
                setEditingWater(null);
                setWaterForm({
                  name: '',
                  wellDepth: 100,
                  flowRate: '۳۰ لیتر بر ثانیه',
                  waterEc: '۲.۵',
                  waterPh: '۷.۶',
                  waterSar: '۳.۰',
                  latitude: 35.116,
                  longitude: 57.181,
                  osmUrl: '',
                  wellMapUrl: ''
                });
                setShowWaterModal(true);
              }}
              className="w-full sm:w-auto justify-center bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> افزودن چاه موتور
            </button>
          )}
        </div>
      </div>

      {/* Lands List */}
      {subTab === 'lands' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredLands.map(land => (
            <div key={land.id} className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm hover:border-emerald-200 transition group flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl">
                    <Trees className="w-5 h-5" />
                  </div>
                  {!isFarmer && (
                    <div className="flex items-center gap-1.5 opacity-80 group-hover:opacity-100">
                      <button 
                        onClick={() => {
                          setEditingLand(land);
                          setLandForm({
                            ...land,
                            priorHistory: { ...emptyPriorHistory, ...(land.priorHistory || {}) }
                          });
                          setShowPriorHistorySection(Boolean(land.priorHistory));
                          setShowLandModal(true);
                        }}
                        className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
                        title="ویرایش"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          if (confirm(`آیا از حذف باغ ${land.name || land.title} اطمینان دارید؟`)) {
                            setLands(prev => prev.filter(l => l.id !== land.id));
                          }
                        }}
                        className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="font-black text-gray-800 text-base mb-1">{land.name || land.title}</h3>
                <p className="text-xs text-emerald-700 font-bold mb-3">مالک: {getOwnerName(land.ownerId)}</p>

                <div className="space-y-1.5 text-xs text-gray-600 bg-gray-50/70 p-3 rounded-2xl border border-gray-100">
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">مساحت:</span>
                    <span className="font-black text-gray-800">{land.areaHectares || land.area} هکتار</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">رقم / پایه:</span>
                    <span className="font-bold text-gray-700 truncate max-w-[170px]">{land.pistachioRootstock || 'نامشخص'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">سیستم و دور:</span>
                    <span className="font-bold text-gray-700">{land.irrigationSystem} ({land.irrigationPeriod})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-medium">منبع آب:</span>
                    <span className="font-bold text-blue-700">{getWaterName(land.waterSourceId)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 space-y-2.5">
                {land.latitude && land.longitude && (
                  <div className="flex items-center justify-between text-[11px] text-gray-500">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" /> {Number(land.latitude).toFixed(3)}, {Number(land.longitude).toFixed(3)}
                    </span>
                    {land.priorHistory ? (
                      <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-black flex items-center gap-1 text-[10px]">
                        <History className="w-3 h-3" /> دارای سابقه اولیه
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-bold">ثبت شده روی نقشه</span>
                    )}
                  </div>
                )}

                {onOpenDossier && (
                  <button
                    type="button"
                    onClick={() => onOpenDossier(land)}
                    className="w-full py-2.5 px-3 bg-emerald-50 hover:bg-emerald-700 text-emerald-800 hover:text-white border border-emerald-200 hover:border-emerald-700 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    <span>شناسنامه و پرونده قابل چاپ باغ</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          {filteredLands.length === 0 && (
            <div className="col-span-full py-16 text-center text-gray-400 border-2 border-dashed rounded-3xl">
              هیچ قطعه باغ پسته‌ای یافت نشد.
            </div>
          )}
        </div>
      )}

      {/* Owners List */}
      {subTab === 'owners' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-blue-50/60 p-3.5 rounded-2xl border border-blue-100">
            <div className="flex items-center gap-2 text-xs font-black text-blue-900">
              <Users className="w-4 h-4 text-blue-700" />
              <span>فهرست کل مالکان و بهره‌برداران باغات ({owners.length} نفر)</span>
            </div>
            <span className="text-[11px] text-gray-500 font-bold">
              برای تخصیص باغ، مالک باید در این بخش ثبت شده باشد
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredOwners.map(owner => {
              const ownerLands = lands.filter(l => l.ownerId === owner.id || (l as any).farmerId === owner.id);
              const totalArea = ownerLands.reduce((acc, l) => acc + (Number(l.areaHectares) || Number(l.area) || 0), 0);
              const isDefaultOwner = Boolean(defaultOwnerId && owner.id === defaultOwnerId);

              return (
                <div
                  key={owner.id}
                  className={`bg-white rounded-3xl border p-5 shadow-sm transition flex flex-col justify-between group ${
                    isDefaultOwner
                      ? 'border-emerald-400 ring-1 ring-emerald-200'
                      : 'border-gray-100 hover:border-blue-200'
                  }`}
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className={`p-3 rounded-2xl group-hover:scale-105 transition ${isDefaultOwner ? 'bg-emerald-700 text-white' : 'bg-blue-50 text-blue-800'}`}>
                        {isDefaultOwner ? <UserCheck className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onSelectDefaultOwner && (
                          <button
                            type="button"
                            onClick={() => onSelectDefaultOwner(isDefaultOwner ? '' : owner.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition flex items-center gap-1 whitespace-nowrap ${
                              isDefaultOwner
                                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                            }`}
                            title={isDefaultOwner ? 'حذف از حالت باغدار پیش‌فرض' : 'تنظیم به‌عنوان باغدار پیش‌فرض در همه فرم‌ها'}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{isDefaultOwner ? 'پیش‌فرض فعال' : 'انتخاب پیش‌فرض'}</span>
                          </button>
                        )}
                        <button 
                          onClick={() => {
                            setEditingOwner(owner);
                            setOwnerForm(owner);
                            setOwnerFormError('');
                            setShowOwnerModal(true);
                          }}
                          className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
                          title="ویرایش مشخصات"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {confirmDeleteOwnerId === owner.id ? (
                          <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={async () => {
                                if (onDeleteOwner) {
                                  await onDeleteOwner(owner.id);
                                } else {
                                  setOwners(prev => prev.filter(o => o.id !== owner.id));
                                }
                                setConfirmDeleteOwnerId(null);
                              }}
                              className="px-2 py-0.5 bg-red-600 text-white rounded text-[10px] font-black hover:bg-red-700"
                            >
                              تایید حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOwnerId(null)}
                              className="px-1.5 py-0.5 text-gray-600 text-[10px] font-bold hover:text-gray-900"
                            >
                              لغو
                            </button>
                          </div>
                        ) : (
                          <button 
                            type="button"
                            onClick={() => setConfirmDeleteOwnerId(owner.id)}
                            className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="font-black text-gray-800 text-base mb-1">{owner.name}</h3>
                    
                    <div className="space-y-1.5 text-xs text-gray-600 bg-gray-50/70 p-3 rounded-2xl border border-gray-100 mt-3">
                      <div className="flex justify-between">
                        <span className="text-gray-400">کد ملی:</span>
                        <span className="font-mono font-bold text-gray-800">{toPersianNumbers(owner.nationalId)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">شماره همراه:</span>
                        <span className="font-mono font-bold text-emerald-700">{toPersianNumbers(owner.mobile)}</span>
                      </div>
                      {owner.phone && (
                        <div className="flex justify-between">
                          <span className="text-gray-400">تلفن ثابت:</span>
                          <span className="font-mono text-gray-700">{toPersianNumbers(owner.phone)}</span>
                        </div>
                      )}
                    </div>

                    {/* Connected Gardens summary */}
                    <div className="mt-3 pt-3 border-t border-gray-100 flex flex-col gap-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-500 font-bold flex items-center gap-1">
                          <Trees className="w-3.5 h-3.5 text-emerald-600" /> باغات متصل:
                        </span>
                        <span className="font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
                          {toPersianNumbers(ownerLands.length)} قطعه ({toPersianNumbers(totalArea.toFixed(1))} هکتار)
                        </span>
                      </div>

                      {ownerLands.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {ownerLands.map(l => (
                            <button
                              type="button"
                              key={l.id}
                              onClick={() => onOpenDossier && onOpenDossier(l)}
                              className="text-[10px] bg-gray-100 hover:bg-emerald-100 text-gray-700 hover:text-emerald-900 px-2 py-1 rounded-lg font-bold truncate max-w-[170px] inline-flex items-center gap-1 transition border border-gray-200/80"
                              title="مشاهده شناسنامه و پرونده این باغ"
                            >
                              <FileText className="w-3 h-3 text-emerald-700 shrink-0" />
                              <span className="truncate">{l.name || l.title}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm(owner.name);
                            setSubTab('lands');
                          }}
                          className="flex-1 text-[11px] font-black text-emerald-800 bg-emerald-50 hover:bg-emerald-100 py-1.5 rounded-xl text-center transition border border-emerald-200"
                        >
                          مشاهده باغات این مالک
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLand(null);
                            setLandForm({
                              name: '', areaHectares: 1.0, ownerId: owner.id, farmerId: owner.id,
                              waterSourceId: waterSources[0]?.id || '',
                              pistachioRootstock: 'پیوند اکبری روی پایه بادامی',
                              plantingYear: 1390, irrigationSystem: 'قطره‌ای تحت فشار',
                              irrigationPeriod: '۲۴ روزه', latitude: 35.118, longitude: 57.184,
                              priorHistory: { ...emptyPriorHistory }
                            });
                            setShowPriorHistorySection(false);
                            setShowLandModal(true);
                          }}
                          className="text-[11px] font-black text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition border border-blue-200"
                          title="افزودن باغ جدید برای این مالک"
                        >
                          + باغ جدید
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredOwners.length === 0 && (
              <div className="col-span-full py-16 text-center text-gray-500 bg-white rounded-3xl border-2 border-dashed border-gray-200 p-8 space-y-3">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                  <Users className="w-6 h-6" />
                </div>
                <h4 className="font-black text-gray-800 text-base">هیچ مالک یا باغداری یافت نشد</h4>
                <p className="text-xs text-gray-500 max-w-md mx-auto font-bold">
                  مشخصات فردی، کد ملی و شماره همراه مالکان باغات پسته را ثبت نمایید تا بتوانید قطعات باغ را به آن‌ها تخصیص دهید.
                </p>
                <button
                  onClick={() => {
                    setEditingOwner(null);
                    setOwnerForm({ name: '', nationalId: '', mobile: '', phone: '' });
                    setShowOwnerModal(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-2xl text-xs font-black inline-flex items-center gap-2 shadow-md transition"
                >
                  <Plus className="w-4 h-4" /> ثبت اولین باغدار / مالک
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Water Sources List */}
      {subTab === 'water' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredWater.map(water => {
            const connectedLands = lands.filter(l => l.waterSourceId === water.id);
            const hasCoords = Boolean(Number(water.latitude) && Number(water.longitude));
            return (
            <div key={water.id} className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm hover:border-blue-200 transition flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="p-3 bg-blue-50 text-blue-800 rounded-2xl">
                    <Droplets className="w-5 h-5" />
                  </div>
                  {!isFarmer && (
                    <div className="flex items-center gap-1.5">
                      <button 
                        onClick={() => {
                          setEditingWater(water);
                          setWaterForm({
                            ...water,
                            latitude: water.latitude ?? 35.116,
                            longitude: water.longitude ?? 57.181
                          });
                          setShowWaterModal(true);
                        }}
                        className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
                        title="ویرایش منبع آب و موقعیت"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          if (confirm(`آیا از حذف منبع آب ${water.name} مطمئن هستید؟`)) {
                            setWaterSources(prev => prev.filter(w => w.id !== water.id));
                          }
                        }}
                        className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="font-black text-gray-800 text-base mb-1">{water.name}</h3>
                <div className="space-y-1.5 text-xs text-gray-600 bg-gray-50/70 p-3 rounded-2xl border border-gray-100 mt-3">
                  <div className="flex justify-between">
                    <span className="text-gray-400">عمق چاه:</span>
                    <span className="font-bold text-gray-800 tabular-nums">{water.wellDepth || '---'} متر</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">دبی خروجی:</span>
                    <span className="font-bold text-gray-800">{water.flowRate || '---'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">شوری (EC) و pH:</span>
                    <span className="font-bold text-blue-700 tabular-nums">EC: {water.waterEc || '---'} · pH: {water.waterPh || '---'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">باغات متصل:</span>
                    <span className="font-bold text-emerald-700 tabular-nums">{toPersianNumbers(connectedLands.length)} قطعه</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                {hasCoords ? (
                  <>
                    <span className="flex items-center gap-1 font-mono tabular-nums">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      {Number(water.latitude).toFixed(4)}, {Number(water.longitude).toFixed(4)}
                    </span>
                    <span className="text-blue-700 font-bold">ثبت شده روی نقشه</span>
                  </>
                ) : (
                  <span className="text-amber-700 font-bold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> موقعیت جغرافیایی ثبت نشده
                  </span>
                )}
              </div>
            </div>
            );
          })}
          {filteredWater.length === 0 && (
            <div className="col-span-full py-16 text-center text-gray-400 border-2 border-dashed rounded-3xl">
              هیچ منبع آبی ثبت نشده است.
            </div>
          )}
        </div>
      )}

      {/* Modal: Land */}
      {showLandModal && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-2xl w-full h-[92dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-gray-100 shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-black text-gray-800">
                {editingLand ? 'ویرایش قطعه باغ پسته' : 'ثبت قطعه باغ پسته جدید'}
              </h3>
              <button onClick={() => setShowLandModal(false)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form id="land-entry-form" onSubmit={handleSaveLand} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">نام یا عنوان باغ *</label>
                  <input
                    required
                    type="text"
                    placeholder="مثال: قطعه شماره ۱ اکبری"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.name || landForm.title || ''}
                    onChange={e => setLandForm({ ...landForm, name: e.target.value, title: e.target.value })}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-black text-gray-700 block">مالک / باغدار *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOwner(null);
                        setOwnerForm({ name: '', nationalId: '', mobile: '', phone: '' });
                        setShowOwnerModal(true);
                      }}
                      className="text-[11px] text-blue-700 hover:text-blue-800 font-black flex items-center gap-1 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-lg border border-blue-200 transition"
                      title="ثبت باغدار جدید در سامانه"
                    >
                      <Plus className="w-3 h-3" /> ثبت مالک جدید
                    </button>
                  </div>
                  <select
                    required
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.ownerId || ''}
                    onChange={e => setLandForm({ ...landForm, ownerId: e.target.value, farmerId: e.target.value })}
                  >
                    <option value="">-- انتخاب مالک یا باغدار --</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.mobile} | کد ملی: {o.nationalId})
                      </option>
                    ))}
                  </select>
                  {owners.length === 0 && (
                    <p className="text-[11px] text-red-600 font-bold mt-1">
                      ⚠️ هنوز هیچ مالکی ثبت نشده است. لطفاً ابتدا از دکمه بالا «ثبت مالک جدید» را بزنید.
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">مساحت (هکتار) *</label>
                  <input
                    required
                    type="number"
                    step="0.1"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.areaHectares || 1.0}
                    onChange={e => setLandForm({ ...landForm, areaHectares: parseFloat(e.target.value) || 1.0, area: parseFloat(e.target.value) || 1.0 })}
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">منبع آب و چاه موتور</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.waterSourceId || ''}
                    onChange={e => setLandForm({ ...landForm, waterSourceId: e.target.value })}
                  >
                    <option value="">انتخاب منبع آب...</option>
                    {waterSources.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-black text-gray-700">رقم و پایه پسته *</label>
                    <span className="text-[10px] text-emerald-700 font-bold">از جدول پایه یا دستی</span>
                  </div>
                  {rootstockItems.length > 0 ? (
                    <div className="space-y-1.5">
                      <select
                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        value={landForm.pistachioRootstock || ''}
                        onChange={e => setLandForm({ ...landForm, pistachioRootstock: e.target.value })}
                      >
                        <option value="">-- انتخاب رقم و پایه استاندارد پسته --</option>
                        {rootstockItems.map(item => (
                          <option key={item.id} value={item.title}>
                            {item.title} {item.tag ? `(${item.tag})` : ''}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="یا وارد کردن دستی رقم و پایه..."
                        className="w-full p-2 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        value={landForm.pistachioRootstock || ''}
                        onChange={e => setLandForm({ ...landForm, pistachioRootstock: e.target.value })}
                      />
                    </div>
                  ) : (
                    <input
                      required
                      type="text"
                      placeholder="مثال: اکبری، کله‌قوچی، احمدآقایی، UCB1"
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      value={landForm.pistachioRootstock || ''}
                      onChange={e => setLandForm({ ...landForm, pistachioRootstock: e.target.value })}
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">سال احداث / پیوند</label>
                  <input
                    type="number"
                    placeholder="مثال: 1385"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.plantingYear || ''}
                    onChange={e => setLandForm({ ...landForm, plantingYear: parseInt(e.target.value) || undefined })}
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">سیستم آبیاری *</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.irrigationSystem || 'قطره‌ای تحت فشار (بابلر / قطره‌چکان)'}
                    onChange={e => setLandForm({ ...landForm, irrigationSystem: e.target.value })}
                  >
                    {irrigationItems.length > 0 ? (
                      irrigationItems.map(irr => (
                        <option key={irr.id} value={irr.title}>
                          {irr.title}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="قطره‌ای تحت فشار (بابلر / قطره‌چکان)">قطره‌ای تحت فشار (بابلر / قطره‌چکان)</option>
                        <option value="قطره‌ای نواری (تیپ سطحی)">قطره‌ای نواری (تیپ سطحی)</option>
                        <option value="آبیاری زیرسطحی متخلخل (Subsurface Drip)">آبیاری زیرسطحی متخلخل</option>
                        <option value="غرقابی سنتی جوی و پشته‌ای">غرقابی سنتی جوی و پشته‌ای</option>
                        <option value="غرقابی نواری و کرتی">غرقابی نواری و کرتی</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">مدار آبیاری *</label>
                  <input
                    required
                    type="text"
                    placeholder="مثال: ۲۴ روزه یا ۱۸ روزه"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={landForm.irrigationPeriod || ''}
                    onChange={e => setLandForm({ ...landForm, irrigationPeriod: e.target.value })}
                  />
                </div>
              </div>

              {/* بخش قابل باز و بسته شدن: سابقه قبلی باغ در بدو ثبت‌نام */}
              <div className="rounded-2xl border border-amber-200/90 bg-amber-50/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPriorHistorySection(prev => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-right hover:bg-amber-50 transition"
                >
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-amber-700 shrink-0" />
                    <div>
                      <span className="text-xs font-black text-amber-950 block">
                        سابقه قبلی باغ (در بدو ثبت‌نام و پیش از ورود به سامانه)
                      </span>
                      <span className="text-[10px] text-amber-800/80 font-bold">
                        ثبت سال‌آوری قبلی، آفات مزمن، آخرین چالکود/سمپاشی و یادداشت باغدار برای نمایش در شناسنامه چاپی
                      </span>
                    </div>
                  </div>
                  {showPriorHistorySection ? (
                    <ChevronUp className="w-4 h-4 text-amber-800 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-800 shrink-0" />
                  )}
                </button>

                {showPriorHistorySection && (
                  <div className="p-4 pt-2 border-t border-amber-200/70 space-y-3.5 bg-white/80">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-black text-gray-700 mb-1 block">وضعیت باردهی سال قبل</label>
                        <select
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                          value={landForm.priorHistory?.lastYearCropStatus || ''}
                          onChange={e => updatePriorHistoryField('lastYearCropStatus', e.target.value)}
                        >
                          <option value="">-- انتخاب وضعیت سال گذشته --</option>
                          <option value="سال بار (ON)">سال بار (ON)</option>
                          <option value="سال استراحت (OFF)">سال استراحت (OFF)</option>
                          <option value="متوسط / متعادل">متوسط / متعادل</option>
                          <option value="نامشخص">نامشخص</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-black text-gray-700 mb-1 block">
                          میانگین عملکرد پسته خشک سال‌های قبل (کیلوگرم/هکتار)
                        </label>
                        <input
                          type="text"
                          placeholder="مثال: ۱۸۰۰ کیلوگرم"
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                          value={landForm.priorHistory?.averageDryYieldKgPerHa || ''}
                          onChange={e => updatePriorHistoryField('averageDryYieldKgPerHa', e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-black text-gray-700 mb-1.5 block">
                        سابقه آفات، بیماری‌ها و تنش‌های مزمن باغ (انتخاب چندگزینه‌ای)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {CHRONIC_ISSUE_OPTIONS.map(issue => {
                          const selected = (landForm.priorHistory?.chronicIssues || []).includes(issue);
                          return (
                            <button
                              type="button"
                              key={issue}
                              onClick={() => toggleChronicIssue(issue)}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border transition ${
                                selected
                                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-amber-50'
                              }`}
                            >
                              {selected ? '✓ ' : '+ '}
                              {issue}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-black text-gray-700 mb-1 block">
                          سابقه کوددهی و چالکود قبلی
                        </label>
                        <textarea
                          rows={2}
                          placeholder="مثال: چالکود زمستانه با کود دامی و گوگرد در دی‌ماه سال قبل..."
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                          value={landForm.priorHistory?.nutritionHistory || ''}
                          onChange={e => updatePriorHistoryField('nutritionHistory', e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-black text-gray-700 mb-1 block">
                          سابقه سمپاشی و مبارزه قبلی
                        </label>
                        <textarea
                          rows={2}
                          placeholder="مثال: سموم مصرفی سال گذشته علیه پسیل یا کنه (جهت مدیریت مقاومت)..."
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                          value={landForm.priorHistory?.sprayingHistory || ''}
                          onChange={e => updatePriorHistoryField('sprayingHistory', e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-black text-gray-700 mb-1 block">
                        سابقه هرس، پیوند، شخم و تنش‌های آبی گذشته
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: آخرین هرس سنگین در بهمن ۱۴۰۳؛ سابقه کم‌آبی تابستان..."
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={landForm.priorHistory?.agronomyHistory || ''}
                        onChange={e => updatePriorHistoryField('agronomyHistory', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-black text-gray-700 mb-1 block">
                        توضیحات و تاریخچه تکمیلی باغدار در بدو ثبت‌نام
                      </label>
                      <textarea
                        rows={2}
                        placeholder="سایر نکات مهم درباره خاک، شوری، عملکرد یا وضعیت درختان در سال‌های گذشته..."
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={landForm.priorHistory?.generalNotes || ''}
                        onChange={e => updatePriorHistoryField('generalNotes', e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Map Location Picker */}
              <div className="pt-2">
                <OSMMapPicker
                  inline={true}
                  title="انتخاب موقعیت قطعه باغ روی نقشه OpenStreetMap"
                  initialLat={Number(landForm.latitude) || 35.118}
                  initialLng={Number(landForm.longitude) || 57.184}
                  onLocationChange={(lat, lng, url) => setLandForm(prev => ({ ...prev, latitude: lat, longitude: lng, osmUrl: url }))}
                  onSelect={({ lat, lng, url }) => setLandForm(prev => ({ ...prev, latitude: lat, longitude: lng, osmUrl: url }))}
                />
              </div>

            </form>

            <div className="flex gap-3 px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50/90 shrink-0">
              <button
                type="submit"
                form="land-entry-form"
                className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-3 rounded-2xl shadow-md transition text-xs"
              >
                {editingLand ? 'ذخیره تغییرات باغ' : 'ثبت قطعه باغ'}
              </button>
              <button
                type="button"
                onClick={() => setShowLandModal(false)}
                className="px-6 bg-white border border-gray-200 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-100 transition text-xs"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Owner */}
      {showOwnerModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 my-auto">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
              <h3 className="text-lg font-black text-gray-800">
                {editingOwner ? 'ویرایش مشخصات باغدار' : 'ثبت باغدار جدید'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowOwnerModal(false);
                  setOwnerFormError('');
                }}
                className="p-2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOwner} className="space-y-4">
              {ownerFormError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                  {ownerFormError}
                </div>
              )}

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">نام و نام خانوادگی *</label>
                <input
                  required
                  type="text"
                  placeholder="مثال: حاج علی رضایی"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={ownerForm.name || ''}
                  onChange={e => setOwnerForm({ ...ownerForm, name: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">کد ملی (۱۰ رقم) *</label>
                <input
                  required
                  type="text"
                  maxLength={10}
                  placeholder="0921234567"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={ownerForm.nationalId || ''}
                  onChange={e => setOwnerForm({ ...ownerForm, nationalId: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">شماره تلفن همراه (نام کاربری سامانه) *</label>
                <input
                  required
                  type="text"
                  maxLength={11}
                  placeholder="09131234567"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={ownerForm.mobile || ''}
                  onChange={e => setOwnerForm({ ...ownerForm, mobile: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">تلفن ثابت (اختیاری)</label>
                <input
                  type="text"
                  placeholder="03433221100"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={ownerForm.phone || ''}
                  onChange={e => setOwnerForm({ ...ownerForm, phone: e.target.value })}
                />
              </div>

              <div className="bg-emerald-50/80 border border-emerald-200/70 rounded-xl p-3 text-[11px] font-bold text-emerald-900">
                با ثبت باغدار، حساب کاربری ایشان با نام کاربری (شماره همراه) و رمز عبور اولیه (کد ملی) به‌صورت خودکار در لیست کاربران ایجاد و در پایگاه‌داده ذخیره می‌شود.
              </div>

              <div className="flex gap-3 pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={isSavingOwner}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black py-3 rounded-2xl shadow-lg transition text-xs"
                >
                  {isSavingOwner ? 'در حال ذخیره در پایگاه‌داده...' : 'ذخیره اطلاعات باغدار'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowOwnerModal(false);
                    setOwnerFormError('');
                  }}
                  className="px-6 bg-gray-100 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-200 transition text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Water Source */}
      {showWaterModal && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-2xl w-full h-[92dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-gray-100 shrink-0 bg-white">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-800">
                  {editingWater ? 'ویرایش مشخصات منبع آب و موقعیت چاه' : 'ثبت چاه موتور / منبع آب جدید'}
                </h3>
                <p className="text-[11px] text-gray-500 font-bold mt-0.5">
                  ثبت مشخصات فنی، کیفیت آب و موقعیت مکانی دقیق چاه روی نقشه
                </p>
              </div>
              <button onClick={() => setShowWaterModal(false)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form id="water-entry-form" onSubmit={handleSaveWater} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">نام یا شماره چاه موتور *</label>
                <input
                  required
                  type="text"
                  placeholder="مثال: چاه موتور شماره ۱ دشت سبز"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-teal-500"
                  value={waterForm.name || ''}
                  onChange={e => setWaterForm({ ...waterForm, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">عمق چاه (متر)</label>
                  <input
                    type="number"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-teal-500"
                    value={waterForm.wellDepth || ''}
                    onChange={e => setWaterForm({ ...waterForm, wellDepth: parseFloat(e.target.value) || undefined })}
                  />
                </div>
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">دبی (لیتر/ثانیه)</label>
                  <input
                    type="text"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-teal-500"
                    value={waterForm.flowRate || ''}
                    onChange={e => setWaterForm({ ...waterForm, flowRate: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-black text-gray-700 mb-1 block">شوری EC (dS/m)</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-teal-500"
                    value={waterForm.waterEc || ''}
                    onChange={e => setWaterForm({ ...waterForm, waterEc: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-gray-700 mb-1 block">اسیدیته pH</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-teal-500"
                    value={waterForm.waterPh || ''}
                    onChange={e => setWaterForm({ ...waterForm, waterPh: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-gray-700 mb-1 block">SAR</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-teal-500"
                    value={waterForm.waterSar || ''}
                    onChange={e => setWaterForm({ ...waterForm, waterSar: e.target.value })}
                  />
                </div>
              </div>

              {/* Map Location Picker for Water Source (identical workflow to Land modal) */}
              <div className="pt-2">
                <OSMMapPicker
                  inline={true}
                  title="انتخاب موقعیت چاه موتور / منبع آب روی نقشه OpenStreetMap"
                  initialLat={Number(waterForm.latitude) || 35.116}
                  initialLng={Number(waterForm.longitude) || 57.181}
                  onLocationChange={(lat, lng, url) =>
                    setWaterForm(prev => ({ ...prev, latitude: lat, longitude: lng, osmUrl: url, wellMapUrl: url }))
                  }
                  onSelect={({ lat, lng, url }) =>
                    setWaterForm(prev => ({ ...prev, latitude: lat, longitude: lng, osmUrl: url, wellMapUrl: url }))
                  }
                />
              </div>
            </form>

            <div className="flex gap-3 px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50/90 shrink-0">
              <button
                type="submit"
                form="water-entry-form"
                className="flex-1 bg-teal-700 hover:bg-teal-800 text-white font-black py-3 rounded-2xl shadow-md transition text-xs"
              >
                {editingWater ? 'ذخیره تغییرات منبع آب' : 'ثبت منبع آب و موقعیت چاه'}
              </button>
              <button
                type="button"
                onClick={() => setShowWaterModal(false)}
                className="px-6 bg-white border border-gray-200 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-100 transition text-xs"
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
export default AraziTab;
