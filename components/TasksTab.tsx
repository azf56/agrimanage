import React, { useState, useEffect } from 'react';
import {
  Task,
  Land,
  Owner,
  User,
  TaskCategory,
  Visit,
  PistachioOperationType,
  AgroClimateThresholds,
  DEFAULT_AGRO_THRESHOLDS
} from '../types';
import { 
  ClipboardCheck, Plus, Search, CheckCircle2, Clock, AlertTriangle, ShieldAlert, 
  Sprout, Activity, Check, X, Filter, UserCheck, Calendar, Sparkles, FileText, 
  ArrowRight, CheckCheck, Eye, Layers, Trees, ShieldCheck, Sun, Thermometer, Droplets, Wind, ExternalLink,
  ShoppingBag, Globe, CloudSun
} from 'lucide-react';
import { JalaliDatePicker } from './JalaliDatePicker';
import { getTodayJalali, toPersianNumbers } from '../jalaliDate';
import {
  fetchAgriWeather,
  WeatherData,
  evaluateTaskWeather,
  inferTaskOperationType,
  OPERATION_TYPE_LABELS
} from '../weatherService';
import { StorePrescriptionModal } from './StorePrescriptionModal';
import { StoreIntegrationHubModal } from './StoreIntegrationHubModal';

interface TasksTabProps {
  tasks: Task[];
  setTasks: (data: Task[] | ((prev: Task[]) => Task[])) => void;
  visits?: Visit[];
  setVisits?: (data: Visit[] | ((prev: Visit[]) => Visit[])) => void;
  lands: Land[];
  owners: Owner[];
  user: User | null;
  defaultOwnerId?: string;
  thresholds?: AgroClimateThresholds;
  onNavigateToVisits?: () => void;
}

export const TasksTab: React.FC<TasksTabProps> = ({
  tasks,
  setTasks,
  visits = [],
  setVisits,
  lands,
  owners,
  user,
  defaultOwnerId = '',
  thresholds = DEFAULT_AGRO_THRESHOLDS,
  onNavigateToVisits
}) => {
  // Main Sub-tabs: 'tasks' (Approved Guidelines & Tasks) vs 'recommendations' (Field Visit Recommendations)
  const [activeSubTab, setActiveSubTab] = useState<'tasks' | 'recommendations'>('tasks');

  // Filtering states for Tasks Sub-tab
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'pending' | 'confirmed'>('all');
  const [showModal, setShowModal] = useState(false);
  const [selectedStoreTask, setSelectedStoreTask] = useState<Task | null>(null);
  const [showIntegrationHub, setShowIntegrationHub] = useState(false);

  // Filtering states for Recommendations Sub-tab
  const [recSearchTerm, setRecSearchTerm] = useState('');
  const [recStatusFilter, setRecStatusFilter] = useState<'all' | 'pending' | 'converted'>('all');
  const [recOwnerFilter, setRecOwnerFilter] = useState<string>('all');
  const [recLandFilter, setRecLandFilter] = useState<string>('all');

  // Cascading owner selector for manual task modal
  const [formOwnerId, setFormOwnerId] = useState<string>(defaultOwnerId || '');
  const getLandsByOwner = (ownerId: string) =>
    ownerId ? lands.filter(l => l.ownerId === ownerId || l.farmerId === ownerId) : [];
  const formOwnerLands = getLandsByOwner(formOwnerId);
  const recFilteredLands = recOwnerFilter === 'all' ? lands : getLandsByOwner(recOwnerFilter);

  // Convert recommendation modal
  const [convertingVisit, setConvertingVisit] = useState<Visit | null>(null);
  const [convertForm, setConvertForm] = useState<{
    title: string;
    category: TaskCategory;
    operationType: PistachioOperationType;
    landId: string;
    description: string;
    dueDate: string;
  }>({
    title: '',
    category: 'pest_control',
    operationType: 'spraying',
    landId: '',
    description: '',
    dueDate: getTodayJalali().formatted
  });

  // Full visit inspection preview modal
  const [viewingVisit, setViewingVisit] = useState<Visit | null>(null);

  // Farmer action modal
  const [farmerActionTask, setFarmerActionTask] = useState<Task | null>(null);
  const [farmerNoteInput, setFarmerNoteInput] = useState('');

  // Manual Task creation form
  const [form, setForm] = useState<Partial<Task>>({
    landId: '',
    category: 'pest_control',
    operationType: 'spraying',
    title: '',
    description: '',
    dueDate: getTodayJalali().formatted
  });

  // Weather forecast map per orchard coordinate key ("lat,lng")
  const [landWeatherMap, setLandWeatherMap] = useState<Record<string, WeatherData>>({});
  const [formError, setFormError] = useState<string>('');

  const getCoordKeyForLand = (landId?: string) => {
    const land = lands.find(l => l.id === landId);
    const lat = Number(land?.latitude) || 30.4067;
    const lng = Number(land?.longitude) || 55.9939;
    return { key: `${lat.toFixed(3)},${lng.toFixed(3)}`, lat, lng, name: land?.name || land?.title || 'باغ پسته' };
  };

  useEffect(() => {
    const targetLandIds = new Set<string>();
    tasks.forEach(t => {
      if (!t.farmerDone && t.dueDate && t.landId) targetLandIds.add(t.landId);
    });
    if (form.landId) targetLandIds.add(form.landId);
    if (convertForm.landId) targetLandIds.add(convertForm.landId);

    const uniqueCoords = new Map<string, { lat: number; lng: number; name: string }>();
    targetLandIds.forEach(lid => {
      const info = getCoordKeyForLand(lid);
      if (!landWeatherMap[info.key] && !uniqueCoords.has(info.key)) {
        uniqueCoords.set(info.key, info);
      }
    });

    if (uniqueCoords.size === 0) return;

    let cancelled = false;
    Promise.all(
      Array.from(uniqueCoords.entries()).map(async ([key, info]) => {
        const w = await fetchAgriWeather(info.lat, info.lng, info.name, thresholds);
        return [key, w] as const;
      })
    ).then(entries => {
      if (cancelled) return;
      setLandWeatherMap(prev => {
        const next = { ...prev };
        entries.forEach(([k, w]) => {
          next[k] = w;
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [tasks, lands, form.landId, convertForm.landId]);

  const openNewTaskModal = () => {
    const initialOwnerId = defaultOwnerId || '';
    const initialLands = getLandsByOwner(initialOwnerId);
    setFormError('');
    setFormOwnerId(initialOwnerId);
    setForm({
      landId: initialLands.length === 1 ? initialLands[0].id : '',
      category: 'pest_control',
      operationType: 'spraying',
      title: '',
      description: '',
      dueDate: getTodayJalali().formatted
    });
    setShowModal(true);
  };

  const getLandName = (id: string) => {
    const l = lands.find(item => item.id === id);
    return l ? (l.name || l.title) : 'نامشخص';
  };

  const getOwnerByLand = (landId: string) => {
    const l = lands.find(item => item.id === landId);
    if (!l) return '---';
    const o = owners.find(item => item.id === l.ownerId);
    return o ? o.name : '---';
  };

  // Recommendations extracted from visits that have an expert recommendation or IPM note
  const visitRecommendations = visits.filter(v => 
    (v.expertRecommendation && v.expertRecommendation.trim().length > 0) || 
    (v.ipmApplied && v.ipmApplied.trim().length > 0)
  );

  // Count pending recommendations that have not yet been converted into tasks
  const pendingRecommendationsCount = visitRecommendations.filter(v => 
    !v.convertedToTaskId && !tasks.some(t => t.visitId === v.id)
  ).length;

  const pendingTasksCount = tasks.filter(t => t.farmerDone && !t.isConfirmed).length;

  // Save manual task
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.landId) {
      setFormError('عنوان دستورالعمل و انتخاب باغ پسته الزامی است.');
      return;
    }
    setFormError('');

    const resolvedOpType =
      form.operationType ||
      inferTaskOperationType({
        category: form.category || 'pest_control',
        title: form.title,
        description: form.description
      });

    const newTask: Task = {
      id: Math.random().toString(36).substr(2, 9),
      landId: form.landId,
      category: form.category || 'pest_control',
      operationType: resolvedOpType,
      title: form.title,
      description: form.description,
      dueDate: form.dueDate,
      createdBy: user?.id || '1',
      createdByName: user?.name || 'کارشناس سامانه',
      createdAt: getTodayJalali().formatted,
      farmerDone: false,
      isConfirmed: false
    };

    setTasks(prev => [newTask, ...prev]);
    setShowModal(false);
    setFormOwnerId(defaultOwnerId || '');
    setForm({
      landId: '',
      category: 'pest_control',
      operationType: 'spraying',
      title: '',
      description: '',
      dueDate: getTodayJalali().formatted
    });
  };

  // Open convert modal for a specific visit recommendation
  const openConvertModal = (visit: Visit) => {
    setFormError('');
    setConvertingVisit(visit);

    let autoCategory: TaskCategory = 'pest_control';
    const text = (visit.expertRecommendation || '') + (visit.ipmApplied || '');
    if (text.includes('کود') || text.includes('تغذیه') || text.includes('پتاسیم') || text.includes('روی') || text.includes('ازت')) {
      autoCategory = 'nutrition';
    } else if (text.includes('آبیاری') || text.includes('هرس') || text.includes('شخم') || text.includes('پیوند')) {
      autoCategory = 'agronomy';
    }

    const land = lands.find(l => l.id === visit.landId);
    const landTitle = land ? (land.name || land.title) : 'باغ پسته';
    const autoOp = inferTaskOperationType({
      category: autoCategory,
      title: '',
      description: visit.expertRecommendation || visit.ipmApplied || '',
      sourceRecommendation: visit.expertRecommendation
    });

    setConvertForm({
      title: `دستورالعمل اجرایی بر اساس پایش مورخ ${visit.visitDate} (${landTitle})`,
      category: autoCategory,
      operationType: autoOp,
      landId: visit.landId,
      description: visit.expertRecommendation || visit.ipmApplied || '',
      dueDate: visit.nextVisitDate || getTodayJalali().formatted
    });
  };

  // Confirm conversion of recommendation to a new official instruction (Task)
  const handleConfirmConversion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingVisit || !convertForm.title || !convertForm.landId) {
      setFormError('عنوان دستورالعمل و انتخاب باغ الزامی است.');
      return;
    }
    setFormError('');

    const newTaskId = Math.random().toString(36).substr(2, 9);
    const newTask: Task = {
      id: newTaskId,
      landId: convertForm.landId,
      visitId: convertingVisit.id,
      sourceRecommendation: convertingVisit.expertRecommendation,
      visitDate: convertingVisit.visitDate,
      category: convertForm.category,
      operationType: convertForm.operationType,
      title: convertForm.title,
      description: convertForm.description,
      dueDate: convertForm.dueDate,
      createdBy: user?.id || '1',
      createdByName: user?.name || 'کارشناس باغبانی',
      createdAt: getTodayJalali().formatted,
      farmerDone: false,
      isConfirmed: true,
      confirmedBy: user?.id || '1',
      confirmedByName: user?.name || 'کارشناس ناظر',
      confirmedAt: getTodayJalali().formatted
    };

    setTasks(prev => [newTask, ...prev]);

    if (setVisits) {
      setVisits(prev => prev.map(v => v.id === convertingVisit.id ? {
        ...v,
        isApproved: true,
        convertedToTaskId: newTaskId,
        convertedAt: getTodayJalali().formatted
      } : v));
    }

    setConvertingVisit(null);
    setActiveSubTab('tasks');
  };

  // Quick 1-click conversion
  const handleQuickConvert = (visit: Visit) => {
    const newTaskId = Math.random().toString(36).substr(2, 9);

    let autoCategory: TaskCategory = 'pest_control';
    const text = (visit.expertRecommendation || '') + (visit.ipmApplied || '');
    if (text.includes('کود') || text.includes('تغذیه') || text.includes('پتاسیم') || text.includes('روی') || text.includes('ازت')) {
      autoCategory = 'nutrition';
    } else if (text.includes('آبیاری') || text.includes('هرس') || text.includes('شخم') || text.includes('پیوند')) {
      autoCategory = 'agronomy';
    }

    const autoOp = inferTaskOperationType({
      category: autoCategory,
      title: '',
      description: visit.expertRecommendation || visit.ipmApplied || '',
      sourceRecommendation: visit.expertRecommendation
    });

    const newTask: Task = {
      id: newTaskId,
      landId: visit.landId,
      visitId: visit.id,
      sourceRecommendation: visit.expertRecommendation,
      visitDate: visit.visitDate,
      category: autoCategory,
      operationType: autoOp,
      title: `دستورالعمل مبارزه و تغذیه بر اساس پایش ${visit.visitDate}`,
      description: visit.expertRecommendation || visit.ipmApplied || 'دستورالعمل ابلاغی کارشناس',
      dueDate: visit.nextVisitDate || getTodayJalali().formatted,
      createdBy: user?.id || '1',
      createdByName: user?.name || 'کارشناس باغبانی',
      createdAt: getTodayJalali().formatted,
      farmerDone: false,
      isConfirmed: true,
      confirmedBy: user?.id || '1',
      confirmedByName: user?.name || 'کارشناس ناظر',
      confirmedAt: getTodayJalali().formatted
    };

    setTasks(prev => [newTask, ...prev]);

    if (setVisits) {
      setVisits(prev => prev.map(v => v.id === visit.id ? {
        ...v,
        isApproved: true,
        convertedToTaskId: newTaskId,
        convertedAt: getTodayJalali().formatted
      } : v));
    }
  };

  // Farmer reports task done
  const handleFarmerDone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerActionTask) return;

    setTasks(prev => prev.map(t => t.id === farmerActionTask.id ? {
      ...t,
      farmerDone: true,
      farmerDoneAt: getTodayJalali().formatted,
      farmerNote: farmerNoteInput || 'انجام شد'
    } : t));

    setFarmerActionTask(null);
    setFarmerNoteInput('');
  };

  // Expert confirms task
  const handleConfirmTask = (taskId: string) => {
    setTasks(prev => prev.map(t => t.id === taskId ? {
      ...t,
      isConfirmed: true,
      confirmedBy: user?.id || '1',
      confirmedByName: user?.name || 'مدیر کل سامانه',
      confirmedAt: getTodayJalali().formatted
    } : t));
  };

  // Filter tasks
  const filteredTasks = tasks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      getLandName(t.landId).toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesCategory = categoryFilter === 'all' || t.category === categoryFilter;
    
    let matchesStatus = true;
    if (statusFilter === 'confirmed') matchesStatus = t.isConfirmed;
    else if (statusFilter === 'pending') matchesStatus = t.farmerDone && !t.isConfirmed;
    else if (statusFilter === 'open') matchesStatus = !t.farmerDone;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Filter recommendations
  const filteredRecommendations = visitRecommendations.filter(v => {
    const landName = getLandName(v.landId);
    const ownerName = getOwnerByLand(v.landId);
    const matchesSearch = (v.expertRecommendation || '').toLowerCase().includes(recSearchTerm.toLowerCase()) ||
      (v.ipmApplied || '').toLowerCase().includes(recSearchTerm.toLowerCase()) ||
      landName.toLowerCase().includes(recSearchTerm.toLowerCase()) ||
      ownerName.toLowerCase().includes(recSearchTerm.toLowerCase()) ||
      (v.visitDate || '').includes(recSearchTerm);

    const landObj = lands.find(l => l.id === v.landId);
    const matchesOwner =
      recOwnerFilter === 'all' ||
      landObj?.ownerId === recOwnerFilter ||
      landObj?.farmerId === recOwnerFilter;
    const matchesLand = recLandFilter === 'all' || v.landId === recLandFilter;

    const isConverted = !!v.convertedToTaskId || tasks.some(t => t.visitId === v.id);
    let matchesStatus = true;
    if (recStatusFilter === 'pending') matchesStatus = !isConverted;
    else if (recStatusFilter === 'converted') matchesStatus = isConverted;

    return matchesSearch && matchesOwner && matchesLand && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header controls & Main Sub-tab navigation */}
      <div className="bg-white p-3.5 md:p-5 rounded-3xl border border-gray-200/80 shadow-sm space-y-3.5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 md:p-3 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-100 shrink-0">
              <ClipboardCheck className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base md:text-lg font-black text-gray-800">سامانه دستورالعمل‌ها و توصیه‌های باغبانی (IPM)</h2>
              <p className="text-[11px] sm:text-xs text-gray-500 font-bold">
                پیوند یکپارچه بازدیدهای کارشناسی با دستورالعمل‌های رسمی و کنترل اجرای باغدار
              </p>
            </div>
          </div>

          <div
            className={`grid gap-2 w-full md:w-auto ${
              activeSubTab === 'tasks' && user?.role !== 'farmer' ? 'grid-cols-2 sm:flex' : 'grid-cols-1 sm:flex'
            }`}
          >
            <button
              onClick={() => setShowIntegrationHub(true)}
              className="w-full sm:w-auto justify-center bg-teal-700 hover:bg-teal-800 text-white px-3 sm:px-3.5 py-2.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1.5 shadow-md transition text-center"
              title="مرکز وب‌سرویس و اتصال به سامانه فروش نهاده‌ها"
            >
              <Globe className="w-4 h-4 text-teal-200 shrink-0" />
              <span className="sm:hidden">فروشگاه نهاده</span>
              <span className="hidden sm:inline">اتصال به سامانه فروش نهاده‌ها</span>
            </button>

            {activeSubTab === 'tasks' && user?.role !== 'farmer' && (
              <button
                onClick={openNewTaskModal}
                className="w-full sm:w-auto justify-center bg-emerald-700 hover:bg-emerald-800 text-white px-3 sm:px-4 py-2.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1.5 shadow-md transition text-center"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">دستورالعمل جدید</span>
                <span className="hidden sm:inline">دستورالعمل جدید دستی</span>
              </button>
            )}
          </div>
        </div>

        {/* ردیف تب‌های اصلی با عرض یکسان */}
        <div
          className={`grid gap-1.5 bg-gray-100 p-1.5 rounded-2xl w-full ${
            user?.role !== 'farmer' ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <button
            onClick={() => setActiveSubTab('tasks')}
            className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black transition text-center ${
              activeSubTab === 'tasks'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <CheckCheck className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">دستورالعمل‌ها</span>
            <span className="hidden sm:inline">دستورالعمل‌ها و وظایف مصوب</span>
            <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-mono font-bold shrink-0 ${
              activeSubTab === 'tasks' ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
            }`}>
              {tasks.length}
            </span>
          </button>

          {user?.role !== 'farmer' && (
            <button
              onClick={() => setActiveSubTab('recommendations')}
              className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black transition text-center ${
                activeSubTab === 'recommendations'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">توصیه‌های پایش</span>
              <span className="hidden sm:inline">توصیه‌ها و پیشنهادات پایش میدانی</span>
              {pendingRecommendationsCount > 0 ? (
                <span className="text-[10px] bg-amber-500 text-amber-950 px-1.5 sm:px-2 py-0.5 rounded-full font-mono font-bold shrink-0">
                  {pendingRecommendationsCount}
                </span>
              ) : (
                <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-mono font-bold shrink-0 ${
                  activeSubTab === 'recommendations' ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                }`}>
                  {visitRecommendations.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: APPROVED INSTRUCTIONS & IPM TASKS */}
      {/* ========================================================================= */}
      {activeSubTab === 'tasks' && (
        <div className="space-y-4">
          {/* Filter Tabs (uniform grids) & Dedicated Search Row */}
          <div className="bg-white p-3.5 md:p-4 rounded-3xl border border-gray-200/80 shadow-sm space-y-3 text-[11px] sm:text-xs font-black">
            {/* ردیف تب‌های دسته‌بندی با عرض یکسان (۲ ردیف روی موبایل، ۱ ردیف روی دسکتاپ) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 bg-gray-100 p-1.5 rounded-2xl">
              <button
                onClick={() => setCategoryFilter('all')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  categoryFilter === 'all' ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                همه دسته‌ها
              </button>
              <button
                onClick={() => setCategoryFilter('pest_control')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  categoryFilter === 'pest_control' ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>آفات و بیماری‌ها</span>
              </button>
              <button
                onClick={() => setCategoryFilter('nutrition')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  categoryFilter === 'nutrition' ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Sprout className="w-3.5 h-3.5 shrink-0" />
                <span>تغذیه و کوددهی</span>
              </button>
              <button
                onClick={() => setCategoryFilter('agronomy')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  categoryFilter === 'agronomy' ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>عملیات زراعی</span>
              </button>
            </div>

            {/* ردیف تب‌های وضعیت با عرض یکسان (۲ ردیف روی موبایل، ۱ ردیف روی دسکتاپ) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 bg-gray-100 p-1.5 rounded-2xl">
              <button
                onClick={() => setStatusFilter('all')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  statusFilter === 'all' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                همه وضعیت‌ها
              </button>
              <button
                onClick={() => setStatusFilter('open')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  statusFilter === 'open' ? 'bg-rose-700 text-white shadow-sm' : 'text-rose-700 bg-rose-50/80 hover:bg-rose-100/70'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>در انتظار انجام</span>
              </button>
              <button
                onClick={() => setStatusFilter('pending')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  statusFilter === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'text-amber-800 bg-amber-50/80 hover:bg-amber-100/70'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>در انتظار تایید</span>
              </button>
              <button
                onClick={() => setStatusFilter('confirmed')}
                className={`w-full min-h-[38px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  statusFilter === 'confirmed' ? 'bg-emerald-700 text-white shadow-sm' : 'text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100/70'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>تایید شده</span>
              </button>
            </div>

            {/* ردیف جداگانه جستجو */}
            <div className="relative w-full">
              <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="جستجو در عنوان دستورالعمل، شرح کار یا نام باغ..."
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-10 pl-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* Task Cards List */}
          <div className="space-y-4">
            {filteredTasks.map(task => {
              const landName = getLandName(task.landId);
              const ownerName = getOwnerByLand(task.landId);
              const matchedVisit = visits.find(v => v.id === task.visitId);
              const opType = inferTaskOperationType(task);
              const coordInfo = getCoordKeyForLand(task.landId);
              const landWeather = landWeatherMap[coordInfo.key];
              const weatherEval =
                !task.farmerDone && landWeather?.daily
                  ? evaluateTaskWeather(task, landWeather.daily, thresholds)
                  : null;

              return (
                <div key={task.id} className={`bg-white rounded-3xl border p-5 shadow-sm transition flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
                  weatherEval?.hasConflict
                    ? 'border-rose-300 bg-rose-50/15'
                    : 'border-gray-200/80 hover:border-emerald-300'
                }`}>
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-700 border border-gray-200 flex items-center gap-1">
                        {task.category === 'pest_control' && <ShieldAlert className="w-3 h-3 text-gray-500" />}
                        {task.category === 'nutrition' && <Sprout className="w-3 h-3 text-emerald-600" />}
                        {task.category === 'agronomy' && <Activity className="w-3 h-3 text-gray-500" />}
                        {task.category === 'pest_control' ? 'مدیریت آفات و بیماری‌ها' : task.category === 'nutrition' ? 'برنامه تغذیه و کوددهی' : 'عملیات زراعی و باغی'}
                      </span>

                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 flex items-center gap-1">
                        <CloudSun className="w-3 h-3 text-sky-600" />
                        {OPERATION_TYPE_LABELS[opType]}
                      </span>

                      <span className="text-xs font-bold text-gray-700">باغ: {landName}</span>
                      <span className="text-xs text-gray-400">({ownerName})</span>
                      
                      {task.dueDate && (
                        <span className="text-xs font-mono text-gray-500 bg-gray-50 px-2 py-0.5 rounded-md flex items-center gap-1 border border-gray-100">
                          <Calendar className="w-3 h-3 text-gray-400" /> مهلت: {task.dueDate}
                        </span>
                      )}

                      {/* Origin Visit Link Badge */}
                      {task.visitId && (
                        <button
                          type="button"
                          onClick={() => {
                            if (matchedVisit) setViewingVisit(matchedVisit);
                            else if (onNavigateToVisits) onNavigateToVisits();
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition flex items-center gap-1"
                          title="مشاهده گزارش بازدید مبدا"
                        >
                          <Sparkles className="w-2.5 h-2.5 text-emerald-600" />
                          صادر شده از پایش میدانی {task.visitDate ? `(${task.visitDate})` : ''}
                        </button>
                      )}
                    </div>

                    <h3 className="text-base font-black text-gray-800">{task.title}</h3>
                    {task.description && (
                      <p className="text-xs text-gray-600 leading-relaxed font-medium whitespace-pre-line bg-gray-50/60 p-2.5 rounded-xl border border-gray-100">
                        {task.description}
                      </p>
                    )}

                    {/* Weather Conflict / Caution Alert on Open Tasks */}
                    {weatherEval && weatherEval.inForecastWindow && (weatherEval.hasConflict || weatherEval.isCaution) && (
                      <div className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                        weatherEval.hasConflict
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}>
                        <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${weatherEval.hasConflict ? 'text-rose-600' : 'text-amber-600'}`} />
                        <div>
                          <div className="font-black text-[11px]">
                            {weatherEval.hasConflict ? 'هشدار مغایرت آب‌وهوا با زمان اجرا' : 'هشدار احتیاط اقلیمی'}
                          </div>
                          <div className="text-[11px] font-bold mt-0.5">{weatherEval.summaryText}</div>
                        </div>
                      </div>
                    )}

                    {task.farmerNote && (
                      <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 text-xs text-gray-800 mt-2">
                        <span className="font-black text-gray-900">گزارش باغدار:</span> {task.farmerNote}
                        {task.farmerDoneAt && <span className="font-mono text-gray-500 text-[10px] mr-2">({task.farmerDoneAt})</span>}
                      </div>
                    )}
                  </div>

                  {/* Status & Actions */}
                  <div className="flex flex-col md:items-end gap-2 w-full md:w-auto shrink-0">
                    <span className={`text-xs font-black px-3 py-1.5 rounded-xl flex items-center gap-1.5 border ${
                      task.isConfirmed ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                      task.farmerDone ? 'bg-amber-50 text-amber-800 border-amber-200' :
                      'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {task.isConfirmed ? <CheckCircle2 className="w-4 h-4 text-emerald-700" /> : task.farmerDone ? <Clock className="w-4 h-4 text-amber-700" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
                      {task.isConfirmed ? 'تایید نهایی کارشناس' : task.farmerDone ? 'انجام شد (منتظر تایید کارشناس)' : 'در انتظار اجرا توسط باغدار'}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedStoreTask(task)}
                        className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-black px-3 py-1.5 rounded-xl shadow-xs transition flex items-center gap-1.5"
                        title="مشاهده و خرید اقلام این نسخه از سامانه نهاده‌ها"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
                        <span>خرید نهاده‌های این نسخه</span>
                      </button>

                      {!task.farmerDone && (
                        <button
                          onClick={() => {
                            setFarmerActionTask(task);
                            setFarmerNoteInput('');
                          }}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow-sm transition flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> اعلام انجام کار
                        </button>
                      )}

                      {task.farmerDone && !task.isConfirmed && (user?.role === 'admin' || user?.role === 'expert' || user?.role === 'operator') && (
                        <button
                          onClick={() => handleConfirmTask(task.id)}
                          className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow-sm transition flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> تایید کارشناسی
                        </button>
                      )}

                      {user?.role !== 'farmer' && (
                        <button
                          onClick={() => {
                            if (confirm('آیا از حذف این دستورالعمل مطمئن هستید؟')) {
                              setTasks(prev => prev.filter(t => t.id !== task.id));
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="حذف وظیفه"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredTasks.length === 0 && (
              <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center text-gray-400 space-y-3">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300" />
                <p className="font-bold text-xs">هیچ دستورالعمل یا وظیفه‌ای با فیلترهای انتخابی یافت نشد.</p>
                {user?.role !== 'farmer' && (
                  <button
                    onClick={openNewTaskModal}
                    className="inline-flex items-center gap-1.5 bg-emerald-700 text-white text-xs font-black px-4 py-2 rounded-xl"
                  >
                    <Plus className="w-4 h-4" /> تعریف دستورالعمل جدید
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: FIELD VISIT RECOMMENDATIONS & ACTIONS */}
      {/* ========================================================================= */}
      {activeSubTab === 'recommendations' && (
        <div className="space-y-4">
          {/* Guide Banner */}
          <div className="bg-white border border-gray-200/80 p-4 md:p-5 rounded-3xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-2xl shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-gray-900">
                  کارتابل تبدیل توصیه‌های کارشناسی به دستورالعمل‌های رسمی باغبانی
                </h4>
                <p className="text-[11px] md:text-xs text-gray-600 font-bold mt-0.5">
                  کلیه توصیه‌های ثبت‌شده در پایش میدانی در این تب گردآوری شده‌اند. با کلیک بر روی <strong className="text-emerald-700">«تایید و صدور دستورالعمل»</strong>، توصیه کارشناسی به یک دستورالعمل رسمی قابل ابلاغ و ردیابی برای باغدار تبدیل می‌گردد.
                </p>
              </div>
            </div>
          </div>

          {/* Filters & Search for Recommendations */}
          <div className="bg-white p-3.5 md:p-4 rounded-3xl border border-gray-200/80 shadow-sm space-y-3 text-[11px] sm:text-xs font-black">
            {/* ردیف تب‌های وضعیت توصیه‌ها با عرض یکسان */}
            <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1.5 rounded-2xl w-full">
              <button
                onClick={() => setRecStatusFilter('all')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  recStatusFilter === 'all' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <span>همه ({visitRecommendations.length})</span>
              </button>
              <button
                onClick={() => setRecStatusFilter('pending')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  recStatusFilter === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'text-amber-800 bg-amber-50/80 hover:bg-amber-100/70'
                }`}
              >
                <span>در انتظار ({pendingRecommendationsCount})</span>
              </button>
              <button
                onClick={() => setRecStatusFilter('converted')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1 text-center ${
                  recStatusFilter === 'converted' ? 'bg-emerald-700 text-white shadow-sm' : 'text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100/70'
                }`}
              >
                <span>صادر شده ({visitRecommendations.length - pendingRecommendationsCount})</span>
              </button>
            </div>

            {/* ردیف جداگانه جستجو و انتخاب آبشاری مالک ← باغ */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 w-full">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="جستجو در توصیه‌ها، آفات، نام باغ یا مالک..."
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-10 pl-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={recSearchTerm}
                  onChange={e => setRecSearchTerm(e.target.value)}
                />
              </div>

              <select
                value={recOwnerFilter}
                onChange={e => {
                  setRecOwnerFilter(e.target.value);
                  setRecLandFilter('all');
                }}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">همه مالکان (باغداران)</option>
                {owners.map(o => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>

              <select
                value={recLandFilter}
                onChange={e => setRecLandFilter(e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">
                  {recOwnerFilter === 'all' ? 'همه باغات پسته' : `همه باغات مالک (${toPersianNumbers(recFilteredLands.length)})`}
                </option>
                {recFilteredLands.map(l => (
                  <option key={l.id} value={l.id}>{l.name || l.title}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Recommendations Cards List */}
          <div className="space-y-4">
            {filteredRecommendations.map(visit => {
              const landName = getLandName(visit.landId);
              const ownerName = getOwnerByLand(visit.landId);
              const matchedTask = tasks.find(t => t.visitId === visit.id);
              const isConverted = !!visit.convertedToTaskId || !!matchedTask;

              return (
                <div 
                  key={visit.id} 
                  className={`bg-white rounded-3xl border p-5 shadow-sm transition space-y-3.5 ${
                    isConverted ? 'border-emerald-200/90' : 'border-amber-200/90 hover:border-emerald-300'
                  }`}
                >
                  {/* Top metadata row */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-gray-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-gray-900 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl flex items-center gap-1.5">
                        <Trees className="w-3.5 h-3.5 text-emerald-700" />
                        باغ: {landName}
                      </span>
                      <span className="text-xs font-bold text-gray-500">مالک: {ownerName}</span>
                      <span className="text-xs font-mono text-gray-500 bg-gray-50 px-2.5 py-0.5 rounded-lg border border-gray-200 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-gray-400" /> تاریخ پایش: {visit.visitDate}
                      </span>
                      {visit.growthStage && (
                        <span className="text-xs font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-lg">
                          فاز: {visit.growthStage}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {isConverted ? (
                        <span className="text-xs font-black px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          تبدیل شده به دستورالعمل رسمی
                        </span>
                      ) : (
                        <span className="text-xs font-black px-3 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          پیش‌نویس توصیه - آماده صدور دستورالعمل
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Pest/Disease Context Badges */}
                  <div className="flex flex-wrap gap-2 text-[11px] font-bold text-gray-600">
                    {visit.psyllid && (
                      <span className="bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-md">
                        پسیل: <strong className="text-gray-800">{visit.psyllid}</strong> {visit.psyllaDensity ? `(${visit.psyllaDensity})` : ''}
                      </span>
                    )}
                    {visit.nutrientDeficiency && (
                      <span className="bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-md">
                        کمبود تغذیه: <strong className="text-gray-800">{visit.nutrientDeficiency}</strong>
                      </span>
                    )}
                    {visit.ipmApplied && (
                      <span className="bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-md">
                        اقدامات IPM اجرا شده: <strong className="text-gray-800">{visit.ipmApplied}</strong>
                      </span>
                    )}
                  </div>

                  {/* Recommendation Content Box */}
                  <div className="bg-emerald-50/40 border border-emerald-200/80 p-4 rounded-2xl space-y-1.5">
                    <div className="flex items-center gap-1.5 text-emerald-900 font-black text-xs">
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      <span>توصیه تخصصی کارشناس و اقدامات باغبانی:</span>
                    </div>
                    <p className="text-xs text-gray-800 font-bold leading-relaxed whitespace-pre-line">
                      {visit.expertRecommendation || visit.ipmApplied || 'بدون توصیه متنی'}
                    </p>
                  </div>

                  {/* Action Buttons Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingVisit(visit)}
                        className="text-xs font-bold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-xl transition flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> مشاهده گزارش کامل پایش
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isConverted ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleQuickConvert(visit)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-black px-3.5 py-2 rounded-xl transition flex items-center gap-1.5"
                            title="صدور فوری با تنظیمات استاندارد"
                          >
                            <Check className="w-3.5 h-3.5" /> صدور فوری
                          </button>

                          <button
                            type="button"
                            onClick={() => openConvertModal(visit)}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black px-4 py-2 rounded-xl shadow-md transition flex items-center gap-1.5"
                          >
                            <ArrowRight className="w-3.5 h-3.5" /> تایید و تبدیل به دستورالعمل جدید
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSubTab('tasks');
                            if (matchedTask) {
                              setSearchTerm(matchedTask.title);
                            }
                          }}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black px-4 py-2 rounded-xl shadow-sm transition flex items-center gap-1.5"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> مشاهده در لیست دستورالعمل‌ها
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredRecommendations.length === 0 && (
              <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center text-gray-400 space-y-3">
                <Sparkles className="w-10 h-10 mx-auto text-gray-300" />
                <p className="font-bold text-xs">توصیه کارشناسی با فیلترهای مشخص‌شده یافت نشد.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CONVERT RECOMMENDATION TO OFFICIAL INSTRUCTION (TASK) */}
      {/* ========================================================================= */}
      {convertingVisit && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 md:p-8 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-6">
              <div>
                <h3 className="text-base font-black text-gray-800 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-700" />
                  تبدیل توصیه کارشناسی به دستورالعمل رسمی
                </h3>
                <span className="text-xs font-bold text-gray-500">
                  باغ: {getLandName(convertingVisit.landId)} ({convertingVisit.visitDate})
                </span>
              </div>
              <button onClick={() => setConvertingVisit(null)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmConversion} className="space-y-4">
              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">عنوان رسمی دستورالعمل *</label>
                <input
                  required
                  type="text"
                  placeholder="مثال: دستورالعمل محلول‌پاشی صابون و سیلیکات پتاسیم"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={convertForm.title}
                  onChange={e => setConvertForm({ ...convertForm, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">دسته‌بندی عملیات *</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={convertForm.category}
                    onChange={e => setConvertForm({ ...convertForm, category: e.target.value as TaskCategory })}
                  >
                    <option value="pest_control">آفات و بیماری‌ها (سم‌پاشی و مبارزه)</option>
                    <option value="nutrition">تغذیه و کوددهی (محلول‌پاشی و خاکی)</option>
                    <option value="agronomy">عملیات زراعی (آبیاری، هرس، شخم)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">نوع عملیات جهت پایش اقلیم *</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={convertForm.operationType}
                    onChange={e => setConvertForm({ ...convertForm, operationType: e.target.value as PistachioOperationType })}
                  >
                    <option value="spraying">محلول‌پاشی و سم‌پاشی</option>
                    <option value="irrigation">آبیاری و مدیریت آب</option>
                    <option value="nutrition">تغذیه و کوددهی خاکی</option>
                    <option value="pruning_winter">هرس، روغن‌پاشی و زمستانه</option>
                    <option value="general">سایر عملیات باغبانی</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">باغ پسته هدف *</label>
                  <select
                    disabled
                    className="w-full p-3 bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 outline-none cursor-not-allowed"
                    value={convertForm.landId}
                  >
                    {lands.map(l => (
                      <option key={l.id} value={l.id}>{l.name || l.title}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                {(() => {
                  const selLand = lands.find(l => l.id === convertForm.landId);
                  return (
                    <JalaliDatePicker
                      label="مهلت اجرای دستورالعمل توسط باغدار *"
                      placeholder="۱۴۰۴/۰۲/۳۰"
                      value={convertForm.dueDate}
                      latitude={Number(selLand?.latitude) || 30.4067}
                      longitude={Number(selLand?.longitude) || 55.9939}
                      locationName={selLand?.name ? `باغ: ${selLand.name}` : undefined}
                      operationType={convertForm.operationType}
                      thresholds={thresholds}
                      onChange={val => setConvertForm(prev => ({ ...prev, dueDate: val }))}
                    />
                  );
                })()}
              </div>

              {(() => {
                const coord = getCoordKeyForLand(convertForm.landId);
                const wData = landWeatherMap[coord.key];
                if (!wData?.daily) return null;
                const liveEval = evaluateTaskWeather(
                  {
                    operationType: convertForm.operationType,
                    category: convertForm.category,
                    title: convertForm.title,
                    description: convertForm.description,
                    dueDate: convertForm.dueDate
                  },
                  wData.daily,
                  thresholds
                );
                if (!liveEval.inForecastWindow || (!liveEval.hasConflict && !liveEval.isCaution)) return null;
                return (
                  <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    liveEval.hasConflict
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}>
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-black">
                        {liveEval.hasConflict ? 'هشدار مغایرت آب‌وهوا در تاریخ انتخابی' : 'هشدار احتیاط اقلیمی'}
                      </div>
                      <div className="font-bold text-[11px] mt-0.5">{liveEval.summaryText}</div>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">شرح تفصیلی دستورالعمل و دوز مصرفی *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="شرح دقیق اقدامات، سموم، کودها، دوز در هزار و نکات ایمنی..."
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={convertForm.description}
                  onChange={e => setConvertForm({ ...convertForm, description: e.target.value })}
                />
              </div>

              {formError && (
                <div className="bg-rose-50 p-3 rounded-xl border border-rose-200 text-xs font-bold text-rose-800">
                  {formError}
                </div>
              )}

              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>با تایید این فرم، دستورالعمل در کارتابل باغدار قرار گرفته و وضعیت توصیه به «تایید شده» تغییر می‌یابد.</span>
              </div>

              <div className="flex gap-3 pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-3 rounded-xl shadow-lg transition text-xs flex items-center justify-center gap-1.5"
                >
                  <CheckCheck className="w-4 h-4" /> تایید نهایی و صدور دستورالعمل
                </button>
                <button
                  type="button"
                  onClick={() => setConvertingVisit(null)}
                  className="px-6 bg-gray-100 text-gray-600 font-bold py-3 rounded-xl hover:bg-gray-200 transition text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: MANUAL TASK CREATION (Cascading Owner -> Land) */}
      {/* ========================================================================= */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-xl w-full h-[90dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-gray-100 shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-black text-gray-800">تعریف دستورالعمل / وظیفه باغبانی</h3>
              <button onClick={() => setShowModal(false)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="manual-task-form"
              onSubmit={handleSave}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* ۱. انتخاب مالک (باغدار) */}
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">۱. انتخاب مالک (باغدار) *</label>
                  <select
                    required
                    className="w-full min-h-[42px] p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formOwnerId}
                    onChange={e => {
                      const nextOwnerId = e.target.value;
                      setFormOwnerId(nextOwnerId);
                      const nextLands = getLandsByOwner(nextOwnerId);
                      setForm(prev => ({
                        ...prev,
                        landId: nextLands.length === 1 ? nextLands[0].id : ''
                      }));
                    }}
                  >
                    <option value="">-- ابتدا مالک را انتخاب کنید --</option>
                    {owners.map(o => {
                      const count = getLandsByOwner(o.id).length;
                      return (
                        <option key={o.id} value={o.id}>
                          {o.name} ({toPersianNumbers(count)} باغ)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* ۲. انتخاب باغ پسته هدف (فیلترشده بر اساس مالک) */}
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">۲. باغ پسته هدف *</label>
                  <select
                    required
                    disabled={!formOwnerId || formOwnerLands.length === 0}
                    className="w-full min-h-[42px] p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                    value={form.landId || ''}
                    onChange={e => setForm({ ...form, landId: e.target.value })}
                  >
                    {!formOwnerId ? (
                      <option value="">ابتدا مالک را انتخاب کنید...</option>
                    ) : formOwnerLands.length === 0 ? (
                      <option value="">باغی برای این مالک ثبت نشده است</option>
                    ) : (
                      <>
                        <option value="">-- انتخاب قطعه باغ ({toPersianNumbers(formOwnerLands.length)} مورد) --</option>
                        {formOwnerLands.map(l => (
                          <option key={l.id} value={l.id}>
                            {l.name || l.title} ({toPersianNumbers(l.areaHectares || l.area || 0)} هکتار)
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">دسته‌بندی عملیات</label>
                  <select
                    className="w-full min-h-[42px] p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.category}
                    onChange={e => {
                      const nextCat = e.target.value as TaskCategory;
                      const suggestedOp: PistachioOperationType =
                        nextCat === 'pest_control' ? 'spraying' : nextCat === 'nutrition' ? 'nutrition' : 'irrigation';
                      setForm({ ...form, category: nextCat, operationType: form.operationType || suggestedOp });
                    }}
                  >
                    <option value="pest_control">آفات و بیماری‌ها</option>
                    <option value="nutrition">تغذیه و کوددهی</option>
                    <option value="agronomy">عملیات زراعی</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">نوع عملیات جهت پایش اقلیم</label>
                  <select
                    className="w-full min-h-[42px] p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.operationType || 'spraying'}
                    onChange={e => setForm({ ...form, operationType: e.target.value as PistachioOperationType })}
                  >
                    <option value="spraying">محلول‌پاشی و سم‌پاشی</option>
                    <option value="irrigation">آبیاری و مدیریت آب</option>
                    <option value="nutrition">تغذیه و کوددهی خاکی</option>
                    <option value="pruning_winter">هرس، روغن‌پاشی و زمستانه</option>
                    <option value="general">سایر عملیات باغبانی</option>
                  </select>
                </div>
              </div>

              <div>
                {(() => {
                  const selLand = lands.find(l => l.id === form.landId);
                  return (
                    <JalaliDatePicker
                      label="مهلت انجام (تاریخ سررسید)"
                      placeholder="۱۴۰۴/۰۲/۲۰"
                      value={form.dueDate || ''}
                      latitude={Number(selLand?.latitude) || 30.4067}
                      longitude={Number(selLand?.longitude) || 55.9939}
                      locationName={selLand?.name ? `باغ: ${selLand.name}` : undefined}
                      operationType={form.operationType || 'spraying'}
                      thresholds={thresholds}
                      onChange={val => setForm(prev => ({ ...prev, dueDate: val }))}
                    />
                  );
                })()}
              </div>

              {form.landId && (() => {
                const coord = getCoordKeyForLand(form.landId);
                const wData = landWeatherMap[coord.key];
                if (!wData?.daily) return null;
                const liveEval = evaluateTaskWeather(
                  {
                    operationType: form.operationType || 'spraying',
                    category: form.category || 'pest_control',
                    title: form.title || '',
                    description: form.description,
                    dueDate: form.dueDate
                  },
                  wData.daily,
                  thresholds
                );
                if (!liveEval.inForecastWindow || (!liveEval.hasConflict && !liveEval.isCaution)) return null;
                return (
                  <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    liveEval.hasConflict
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}>
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-black">
                        {liveEval.hasConflict ? 'هشدار مغایرت آب‌وهوا با تاریخ انتخابی' : 'هشدار احتیاط اقلیمی'}
                      </div>
                      <div className="font-bold text-[11px] mt-0.5">{liveEval.summaryText}</div>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">عنوان دستورالعمل *</label>
                <input
                  required
                  type="text"
                  placeholder="مثال: سم‌پاشی صابون کشاورزی پالیگان"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.title || ''}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">توضیحات و دستورالعمل اجرایی</label>
                <textarea
                  rows={3}
                  placeholder="شرح کامل نحوه انجام، میزان مصرف در هزار لیتر، نکات ایمنی..."
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.description || ''}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                />
              </div>

              {formError && (
                <div className="bg-rose-50 p-3 rounded-xl border border-rose-200 text-xs font-bold text-rose-800">
                  {formError}
                </div>
              )}
            </form>

            <div className="flex gap-3 px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50/95 shrink-0">
              <button
                type="submit"
                form="manual-task-form"
                className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-3 rounded-xl shadow-md transition text-xs"
              >
                ثبت دستورالعمل
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-6 bg-white border border-gray-200 text-gray-600 font-bold py-3 rounded-xl hover:bg-gray-100 transition text-xs"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: FARMER COMPLETION REPORT */}
      {/* ========================================================================= */}
      {farmerActionTask && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 md:p-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-4">
              <h3 className="text-base font-black text-gray-800">گزارش انجام دستورالعمل توسط باغدار</h3>
              <button onClick={() => setFarmerActionTask(null)} className="p-2 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFarmerDone} className="space-y-4">
              <div className="bg-emerald-50 p-3 rounded-xl text-xs text-emerald-900 border border-emerald-200 font-bold">
                عنوان: {farmerActionTask.title}
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">توضیحات و نحوه اجرای عملیات</label>
                <textarea
                  rows={3}
                  placeholder="مثال: عملیات سمپاشی در ساعات خنک صبح با موفقیت انجام شد..."
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={farmerNoteInput}
                  onChange={e => setFarmerNoteInput(e.target.value)}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-2.5 rounded-xl shadow transition text-xs"
                >
                  تایید و ارسال گزارش انجام
                </button>
                <button
                  type="button"
                  onClick={() => setFarmerActionTask(null)}
                  className="px-4 bg-gray-100 text-gray-600 font-bold py-2.5 rounded-xl text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: VIEW FULL VISIT REPORT */}
      {/* ========================================================================= */}
      {viewingVisit && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 md:p-8 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-6">
              <div>
                <h3 className="text-lg font-black text-gray-800">
                  جزئیات کامل گزارش پایش {getLandName(viewingVisit.landId)}
                </h3>
                <span className="text-xs font-mono font-bold text-gray-500">تاریخ ثبت: {viewingVisit.visitDate}</span>
              </div>
              <button onClick={() => setViewingVisit(null)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Weather Data */}
              {(viewingVisit.weatherCondition || viewingVisit.temperature !== undefined) && (
                <div className="bg-gray-50 border border-gray-200 p-4 rounded-2xl space-y-2.5">
                  <div className="flex justify-between items-center">
                    <h4 className="font-black text-gray-900 flex items-center gap-1.5 text-xs">
                      <Sun className="w-4 h-4 text-amber-500" /> شرایط اقلیمی در زمان پایش
                    </h4>
                    <span className="bg-white text-gray-800 border border-gray-200 px-2.5 py-0.5 rounded-lg font-black text-[11px]">
                      {viewingVisit.weatherCondition || 'آفتابی'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="bg-white p-2 rounded-xl border border-gray-200">
                      <span className="text-[10px] text-gray-500 block mb-0.5 flex items-center justify-center gap-1">
                        <Thermometer className="w-3 h-3 text-amber-600" /> دما
                      </span>
                      <span className="font-black text-gray-800 font-mono text-xs">
                        {viewingVisit.temperature !== undefined ? `${toPersianNumbers(Number(viewingVisit.temperature))} °C` : '---'}
                      </span>
                    </div>

                    <div className="bg-white p-2 rounded-xl border border-gray-200">
                      <span className="text-[10px] text-gray-500 block mb-0.5 flex items-center justify-center gap-1">
                        <Droplets className="w-3 h-3 text-sky-600" /> رطوبت
                      </span>
                      <span className="font-black text-gray-800 font-mono text-xs">
                        {viewingVisit.humidity !== undefined ? `${toPersianNumbers(Number(viewingVisit.humidity))} %` : '---'}
                      </span>
                    </div>

                    <div className="bg-white p-2 rounded-xl border border-gray-200">
                      <span className="text-[10px] text-gray-500 block mb-0.5 flex items-center justify-center gap-1">
                        <Wind className="w-3 h-3 text-teal-600" /> باد
                      </span>
                      <span className="font-black text-gray-800 font-mono text-xs">
                        {viewingVisit.windSpeed !== undefined ? `${toPersianNumbers(Number(viewingVisit.windSpeed))} km/h` : '---'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-200">
                <div><span className="text-gray-400">مالک:</span> <span className="font-bold text-gray-800">{getOwnerByLand(viewingVisit.landId)}</span></div>
                <div><span className="text-gray-400">مرحله رشدی:</span> <span className="font-bold text-gray-800">{viewingVisit.growthStage || '---'}</span></div>
                <div><span className="text-gray-400">پسیل پسته:</span> <span className="font-bold text-gray-800">{viewingVisit.psyllid || 'بدون آلودگی'}</span></div>
                <div><span className="text-gray-400">تراکم پسیل:</span> <span className="font-bold text-gray-800">{viewingVisit.psyllaDensity || '---'}</span></div>
                <div><span className="text-gray-400">شادابی:</span> <span className="font-bold text-gray-800">{viewingVisit.treeVigor || '---'}</span></div>
                <div><span className="text-gray-400">بار محصول:</span> <span className="font-bold text-gray-800">{viewingVisit.fruitLoad || '---'}</span></div>
              </div>

              {viewingVisit.expertRecommendation && (
                <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200">
                  <h4 className="font-black text-emerald-900 mb-1 flex items-center gap-1">
                    <Sparkles className="w-4 h-4 text-emerald-700" /> توصیه تخصصی کارشناس:
                  </h4>
                  <p className="text-gray-800 leading-relaxed font-bold whitespace-pre-line">{viewingVisit.expertRecommendation}</p>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-gray-100 mt-6 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  setViewingVisit(null);
                  openConvertModal(viewingVisit);
                }}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black px-5 py-2 rounded-xl text-xs flex items-center gap-1"
              >
                <ArrowRight className="w-3.5 h-3.5" /> تبدیل به دستورالعمل
              </button>

              <button
                onClick={() => setViewingVisit(null)}
                className="bg-gray-100 text-gray-700 font-bold px-6 py-2 rounded-xl text-xs hover:bg-gray-200"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Store Prescription Modal */}
      {selectedStoreTask && (
        <StorePrescriptionModal
          isOpen={!!selectedStoreTask}
          onClose={() => setSelectedStoreTask(null)}
          task={selectedStoreTask}
          land={lands.find(l => l.id === selectedStoreTask.landId)}
          owner={owners.find(o => o.id === lands.find(l => l.id === selectedStoreTask.landId)?.ownerId)}
          currentUser={user}
        />
      )}

      {/* Store Integration Hub Modal */}
      <StoreIntegrationHubModal
        isOpen={showIntegrationHub}
        onClose={() => setShowIntegrationHub(false)}
      />
    </div>
  );
};


export default TasksTab;
