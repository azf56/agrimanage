import React, { useState, useEffect, useMemo } from 'react';
import {
  LabAnalysis,
  LabTestType,
  Land,
  Owner,
  User,
  LookupItem,
  LookupCategory,
  WaterSource
} from '../types';
import { defaultLookupItems } from '../defaultLookups';
import {
  FlaskConical,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  X,
  Check,
  FileText,
  Layers,
  Sprout,
  Droplets,
  Sparkles,
  Upload,
  Loader2,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal
} from 'lucide-react';
import { JalaliDatePicker } from './JalaliDatePicker';
import { getTodayJalali, toPersianNumbers } from '../jalaliDate';

interface AnalysesTabProps {
  labAnalyses: LabAnalysis[];
  setLabAnalyses: (data: LabAnalysis[] | ((prev: LabAnalysis[]) => LabAnalysis[])) => void;
  lands: Land[];
  owners: Owner[];
  user: User | null;
  lookups?: LookupItem[];
  waterSources?: WaterSource[];
  authToken?: string | null;
  ownerFilter?: string;
  defaultOwnerId?: string;
  externalCreateTrigger?: { nonce: number; landId?: string } | null;
  onExternalCreateHandled?: () => void;
  onSaveAnalysis?: (
    analysisData: Partial<LabAnalysis>,
    editingId?: string
  ) => Promise<{ success: boolean; analysis?: LabAnalysis; error?: string }>;
  onDeleteAnalysis?: (id: string) => Promise<{ success: boolean; error?: string }>;
}

const KEY_PARAMS_BY_TYPE: Record<LabTestType, string[]> = {
  water: ['waterEc', 'waterPh', 'waterSar', 'waterNa', 'waterCl', 'waterHco3', 'waterB'],
  soil: ['soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar', 'soilP', 'soilK', 'soilFe', 'soilZn', 'soilB'],
  leaf: ['leafN', 'leafP', 'leafRefK', 'leafCa', 'leafFe', 'leafZn', 'leafB', 'leafCl']
};

const TEST_TYPE_META: Record<
  LabTestType,
  {
    label: string;
    shortLabel: string;
    category: LookupCategory;
    icon: React.ElementType;
    badgeClass: string;
    activeBtnClass: string;
    sectionBgClass: string;
  }
> = {
  water: {
    label: 'آزمایش آب آبیاری',
    shortLabel: 'آب',
    category: 'water_analysis_params',
    icon: Droplets,
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    activeBtnClass: 'bg-sky-700 text-white border-sky-700 shadow-xs',
    sectionBgClass: 'bg-sky-50/40 border-sky-200/80'
  },
  soil: {
    label: 'آزمایش خاک',
    shortLabel: 'خاک',
    category: 'soil_analysis_params',
    icon: Layers,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    activeBtnClass: 'bg-amber-700 text-white border-amber-700 shadow-xs',
    sectionBgClass: 'bg-amber-50/40 border-amber-200/80'
  },
  leaf: {
    label: 'آزمایش برگ پسته',
    shortLabel: 'برگ',
    category: 'leaf_analysis_params',
    icon: Sprout,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    activeBtnClass: 'bg-emerald-700 text-white border-emerald-700 shadow-xs',
    sectionBgClass: 'bg-emerald-50/40 border-emerald-200/80'
  }
};

const SOIL_LEGACY_KEYS = ['soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar'] as const;
const LEAF_LEGACY_KEYS = ['leafN', 'leafP', 'leafRefK', 'leafFe', 'leafZn', 'leafB'] as const;

function extractUnitLabel(tag?: string): string {
  if (!tag) return '';
  const cleaned = tag.split('|')[0].replace(/^واحد:\s*/i, '').trim();
  return cleaned === '-' ? '' : cleaned;
}

function toValueString(val: unknown): string {
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

function hasValue(val: unknown): boolean {
  return toValueString(val) !== '';
}

function hydrateAnalysisValues(analysis: Partial<LabAnalysis>): {
  waterValues: Record<string, string>;
  soilValues: Record<string, string>;
  leafValues: Record<string, string>;
  testTypes: LabTestType[];
  selectedParams: string[];
} {
  const waterValues: Record<string, string> = {};
  const soilValues: Record<string, string> = {};
  const leafValues: Record<string, string> = {};

  if (analysis.waterValues) {
    for (const [k, v] of Object.entries(analysis.waterValues)) {
      if (hasValue(v)) waterValues[k] = toValueString(v);
    }
  }
  if (analysis.soilValues) {
    for (const [k, v] of Object.entries(analysis.soilValues)) {
      if (hasValue(v)) soilValues[k] = toValueString(v);
    }
  }
  for (const k of SOIL_LEGACY_KEYS) {
    const legacyVal = (analysis as any)[k];
    if (!soilValues[k] && hasValue(legacyVal)) {
      soilValues[k] = toValueString(legacyVal);
    }
  }
  if (analysis.leafValues) {
    for (const [k, v] of Object.entries(analysis.leafValues)) {
      if (hasValue(v)) leafValues[k] = toValueString(v);
    }
  }
  for (const k of LEAF_LEGACY_KEYS) {
    const legacyVal = (analysis as any)[k];
    if (!leafValues[k] && hasValue(legacyVal)) {
      leafValues[k] = toValueString(legacyVal);
    }
  }

  const validTypes = new Set<LabTestType>(['water', 'soil', 'leaf']);
  const explicitTypes: LabTestType[] = Array.isArray(analysis.testTypes)
    ? Array.from(new Set(analysis.testTypes.filter((t): t is LabTestType => validTypes.has(t))))
    : [];

  const inferredTypes: LabTestType[] = [...explicitTypes];
  if (Object.keys(waterValues).length > 0 && !inferredTypes.includes('water')) inferredTypes.push('water');
  if (Object.keys(soilValues).length > 0 && !inferredTypes.includes('soil')) inferredTypes.push('soil');
  if (Object.keys(leafValues).length > 0 && !inferredTypes.includes('leaf')) inferredTypes.push('leaf');

  if (inferredTypes.length === 0) {
    inferredTypes.push('soil', 'leaf');
  }

  const paramSet = new Set<string>(Array.isArray(analysis.selectedParams) ? analysis.selectedParams : []);
  Object.keys(waterValues).forEach(k => paramSet.add(k));
  Object.keys(soilValues).forEach(k => paramSet.add(k));
  Object.keys(leafValues).forEach(k => paramSet.add(k));

  return {
    waterValues,
    soilValues,
    leafValues,
    testTypes: inferredTypes,
    selectedParams: Array.from(paramSet)
  };
}

function getValueFromMap(
  map: Record<string, string | number> | undefined,
  legacyVal: string | number | undefined,
  key: string
): string | number | undefined {
  if (map && map[key] !== undefined && map[key] !== null && String(map[key]).trim() !== '') {
    return map[key];
  }
  return legacyVal;
}

export const AnalysesTab: React.FC<AnalysesTabProps> = ({
  labAnalyses,
  setLabAnalyses,
  lands,
  owners,
  user,
  lookups = [],
  waterSources = [],
  authToken,
  ownerFilter,
  defaultOwnerId = '',
  externalCreateTrigger,
  onExternalCreateHandled,
  onSaveAnalysis,
  onDeleteAnalysis
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | LabTestType>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingAnalysis, setEditingAnalysis] = useState<LabAnalysis | null>(null);
  const [viewingAnalysis, setViewingAnalysis] = useState<LabAnalysis | null>(null);
  const [formOwnerId, setFormOwnerId] = useState<string>(ownerFilter || defaultOwnerId || '');

  // وضعیت‌های ذخیره و حذف در دیتابیس
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [listFeedback, setListFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const soilTextureItems = useMemo(
    () => lookups.filter(l => l.category === 'soil_textures' && l.isActive),
    [lookups]
  );

  // دریافت لیست فعال پارامترهای هر دسته از جداول پایه سامانه (با Fallback به مقادیر پیش‌فرض)
  const activeParamsByType = useMemo(() => {
    const resolveCategory = (category: LookupCategory) => {
      const hasInLookups = lookups.some(l => l.category === category);
      const source = hasInLookups ? lookups : defaultLookupItems;
      return source
        .filter(l => l.category === category && l.isActive && l.code)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    };

    return {
      water: resolveCategory('water_analysis_params'),
      soil: resolveCategory('soil_analysis_params'),
      leaf: resolveCategory('leaf_analysis_params')
    };
  }, [lookups]);

  // نگاشت تمام پارامترها (حتی غیرفعال‌ها برای نمایش صحیح سوابق قدیمی)
  const allParamMetaMap = useMemo(() => {
    const map = new Map<string, LookupItem>();
    for (const item of defaultLookupItems) {
      if (
        (item.category === 'water_analysis_params' ||
          item.category === 'soil_analysis_params' ||
          item.category === 'leaf_analysis_params') &&
        item.code
      ) {
        map.set(item.code, item);
      }
    }
    for (const item of lookups) {
      if (
        (item.category === 'water_analysis_params' ||
          item.category === 'soil_analysis_params' ||
          item.category === 'leaf_analysis_params') &&
        item.code
      ) {
        map.set(item.code, item);
      }
    }
    return map;
  }, [lookups]);

  const getLandsByOwner = (ownerId: string) =>
    ownerId ? lands.filter(l => l.ownerId === ownerId || l.farmerId === ownerId) : [];

  const formOwnerLands = useMemo(
    () => getLandsByOwner(formOwnerId),
    [lands, formOwnerId]
  );

  const scopedLands = useMemo(
    () =>
      ownerFilter
        ? lands.filter(l => l.ownerId === ownerFilter || l.farmerId === ownerFilter)
        : lands,
    [lands, ownerFilter]
  );

  const scopedLandIds = useMemo(
    () => new Set(scopedLands.map(l => l.id)),
    [scopedLands]
  );

  const scopedAnalyses = useMemo(
    () =>
      ownerFilter
        ? labAnalyses.filter(a => scopedLandIds.has(a.landId))
        : labAnalyses,
    [labAnalyses, ownerFilter, scopedLandIds]
  );

  const getDefaultSelectedForType = (type: LabTestType): string[] => {
    const activeCodes = activeParamsByType[type].map(p => p.code!).filter(Boolean);
    const activeSet = new Set(activeCodes);
    const keySelection = KEY_PARAMS_BY_TYPE[type].filter(code => activeSet.has(code));
    return keySelection.length > 0 ? keySelection : activeCodes;
  };

  const createEmptyAnalysisForm = (defaultLandId = ''): Partial<LabAnalysis> => {
    const targetLand = lands.find(l => l.id === defaultLandId);
    const defaultSoil = getDefaultSelectedForType('soil');
    const defaultLeaf = getDefaultSelectedForType('leaf');

    return {
      landId: defaultLandId,
      waterSourceId: targetLand?.waterSourceId || '',
      analysisDate: getTodayJalali().formatted,
      sampleDepth: '۰ تا ۳۰ و ۳۰ تا ۶۰ سانتی‌متر',
      labName: '',
      testTypes: ['soil', 'leaf'],
      selectedParams: [...defaultSoil, ...defaultLeaf],
      waterValues: {},
      soilValues: {},
      leafValues: {},
      soilEc: '',
      soilPh: '',
      soilTexture: '',
      soilTnv: '',
      soilOc: '',
      soilSar: '',
      leafN: '',
      leafP: '',
      leafRefK: '',
      leafFe: '',
      leafZn: '',
      leafB: '',
      leafInterpretation: ''
    };
  };

  const [form, setForm] = useState<Partial<LabAnalysis>>(() =>
    createEmptyAnalysisForm('')
  );

  // وضعیت‌های دستیار هوش مصنوعی اختیاری برای استخراج برگه آزمایش و تفسیر کودی
  const [showLabAiPanel, setShowLabAiPanel] = useState(false);
  const [uploadedSheet, setUploadedSheet] = useState<{ name: string; data: string; type: string } | null>(null);
  const [overwriteExistingFields, setOverwriteExistingFields] = useState(true);
  const [isExtractingSheet, setIsExtractingSheet] = useState(false);
  const [isGeneratingInterpretation, setIsGeneratingInterpretation] = useState(false);
  const [labAiError, setLabAiError] = useState<string | null>(null);
  const [labAiSuccess, setLabAiSuccess] = useState<{ count: number; notes?: string } | null>(null);

  const resetLabAiState = () => {
    setShowLabAiPanel(false);
    setUploadedSheet(null);
    setLabAiError(null);
    setLabAiSuccess(null);
  };

  const buildApiHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  };

  useEffect(() => {
    if (!externalCreateTrigger || user?.role === 'farmer') return;
    const triggerLand = externalCreateTrigger.landId
      ? lands.find(l => l.id === externalCreateTrigger.landId)
      : undefined;
    const nextOwnerId =
      triggerLand?.ownerId || triggerLand?.farmerId || ownerFilter || defaultOwnerId || '';
    const nextOwnerLands = getLandsByOwner(nextOwnerId);
    const validLandId =
      triggerLand && nextOwnerLands.some(l => l.id === triggerLand.id)
        ? triggerLand.id
        : nextOwnerLands.length === 1
        ? nextOwnerLands[0].id
        : '';
    setEditingAnalysis(null);
    setFormError(null);
    resetLabAiState();
    setFormOwnerId(nextOwnerId);
    setForm(createEmptyAnalysisForm(validLandId));
    setShowModal(true);
    onExternalCreateHandled?.();
  }, [externalCreateTrigger?.nonce]);

  const activeTestTypes: LabTestType[] = useMemo(() => {
    const valid = new Set<LabTestType>(['water', 'soil', 'leaf']);
    const list = (form.testTypes || []).filter((t): t is LabTestType => valid.has(t));
    return list;
  }, [form.testTypes]);

  const selectedParamSet = useMemo(() => new Set(form.selectedParams || []), [form.selectedParams]);

  const toggleTestType = (type: LabTestType) => {
    setForm(prev => {
      const currentTypes = Array.isArray(prev.testTypes) ? [...prev.testTypes] : [];
      const exists = currentTypes.includes(type);
      const nextTypes = exists
        ? currentTypes.filter(t => t !== type)
        : [...currentTypes, type];

      const currentParams = new Set(prev.selectedParams || []);
      if (!exists) {
        const typeCodes = activeParamsByType[type].map(p => p.code!).filter(Boolean);
        const alreadyHasAny = typeCodes.some(c => currentParams.has(c));
        if (!alreadyHasAny) {
          getDefaultSelectedForType(type).forEach(code => currentParams.add(code));
        }
      }

      return {
        ...prev,
        testTypes: nextTypes,
        selectedParams: Array.from(currentParams)
      };
    });
  };

  const toggleParam = (code: string) => {
    setForm(prev => {
      const set = new Set(prev.selectedParams || []);
      if (set.has(code)) {
        set.delete(code);
      } else {
        set.add(code);
      }
      return { ...prev, selectedParams: Array.from(set) };
    });
  };

  const applyParamPreset = (type: LabTestType, mode: 'key' | 'all' | 'clear') => {
    const typeCodes = activeParamsByType[type].map(p => p.code!).filter(Boolean);
    const typeCodeSet = new Set(typeCodes);
    setForm(prev => {
      const nextSet = new Set((prev.selectedParams || []).filter(c => !typeCodeSet.has(c)));
      if (mode === 'all') {
        typeCodes.forEach(c => nextSet.add(c));
      } else if (mode === 'key') {
        getDefaultSelectedForType(type).forEach(c => nextSet.add(c));
      }
      return { ...prev, selectedParams: Array.from(nextSet) };
    });
  };

  const setDynamicParamValue = (type: LabTestType, code: string, value: string) => {
    setForm(prev => {
      const mapKey =
        type === 'water' ? 'waterValues' : type === 'soil' ? 'soilValues' : 'leafValues';
      const currentMap = { ...((prev[mapKey] as Record<string, string | number>) || {}) };
      if (value === '') {
        delete currentMap[code];
      } else {
        currentMap[code] = value;
      }

      const next: Partial<LabAnalysis> = {
        ...prev,
        [mapKey]: currentMap
      };

      // همگام‌سازی فوری با فیلدهای کلاسیک جهت نمایش آنی و سازگاری کامل
      if (
        (SOIL_LEGACY_KEYS as readonly string[]).includes(code) ||
        (LEAF_LEGACY_KEYS as readonly string[]).includes(code)
      ) {
        (next as any)[code] = value;
      }

      return next;
    });
  };

  const getDynamicParamValue = (type: LabTestType, code: string): string => {
    const mapKey =
      type === 'water' ? 'waterValues' : type === 'soil' ? 'soilValues' : 'leafValues';
    const mapVal = (form[mapKey] as Record<string, string | number> | undefined)?.[code];
    if (mapVal !== undefined && mapVal !== null) return String(mapVal);
    const legacy = (form as any)[code];
    return legacy !== undefined && legacy !== null ? String(legacy) : '';
  };

  const handleLabSheetFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      setLabAiError('فرمت مجاز برای برگه آزمایش: تصویر (JPG، PNG، WebP) یا فایل PDF است.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setLabAiError('حجم فایل برگه آزمایش نباید بیشتر از ۱۲ مگابایت باشد.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const sheetObj = {
        name: file.name,
        data: String(reader.result || ''),
        type: file.type || (isPdf ? 'application/pdf' : 'image/jpeg')
      };
      setUploadedSheet(sheetObj);
      setForm(prev => ({ ...prev, attachment: sheetObj }));
      setLabAiError(null);
      setLabAiSuccess(null);
    };
    reader.readAsDataURL(file);
  };

  const handleExtractFromLabSheet = async () => {
    const targetFile = uploadedSheet || form.attachment;
    if (!targetFile?.data) {
      setLabAiError('لطفاً ابتدا تصویر یا PDF برگه آزمایش را بارگذاری کنید.');
      return;
    }

    setIsExtractingSheet(true);
    setLabAiError(null);
    setLabAiSuccess(null);

    try {
      const selLand = scopedLands.find(l => l.id === form.landId);
      const response = await fetch('/api/ai/extract-lab-sheet', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          fileData: targetFile.data,
          mimeType: targetFile.type,
          fileName: targetFile.name,
          soilTextureOptions: soilTextureItems.map(st => st.title),
          landInfo: selLand
            ? {
                name: selLand.name || selLand.title,
                pistachioRootstock: selLand.pistachioRootstock,
                irrigationSystem: selLand.irrigationSystem
              }
            : undefined
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setLabAiError(data?.error || 'خطا در استخراج اطلاعات از برگه آزمایش.');
        return;
      }

      const pickVal = (currentVal: any, extractedVal?: string) => {
        if (!extractedVal) return currentVal;
        if (overwriteExistingFields || !String(currentVal ?? '').trim()) {
          return extractedVal;
        }
        return currentVal;
      };

      setForm(prev => {
        const nextWater: Record<string, string | number> = { ...(prev.waterValues || {}) };
        const nextSoil: Record<string, string | number> = { ...(prev.soilValues || {}) };
        const nextLeaf: Record<string, string | number> = { ...(prev.leafValues || {}) };
        const nextSelected = new Set(prev.selectedParams || []);
        const nextTypes = new Set<LabTestType>(prev.testTypes || []);

        const mergeMap = (
          targetMap: Record<string, string | number>,
          extractedMap: Record<string, string> | undefined,
          type: LabTestType
        ) => {
          if (!extractedMap || typeof extractedMap !== 'object') return;
          let added = false;
          for (const [k, rawVal] of Object.entries(extractedMap)) {
            if (!rawVal || !String(rawVal).trim()) continue;
            added = true;
            nextSelected.add(k);
            if (overwriteExistingFields || !hasValue(targetMap[k])) {
              targetMap[k] = String(rawVal).trim();
            }
          }
          if (added) nextTypes.add(type);
        };

        mergeMap(nextWater, data.waterValues, 'water');
        mergeMap(nextSoil, data.soilValues, 'soil');
        mergeMap(nextLeaf, data.leafValues, 'leaf');

        // ادغام فیلدهای کلاسیک جهت اطمینان از همگام‌سازی کامل
        for (const k of SOIL_LEGACY_KEYS) {
          if (data[k]) {
            nextSelected.add(k);
            nextTypes.add('soil');
            if (overwriteExistingFields || !hasValue(nextSoil[k])) {
              nextSoil[k] = String(data[k]).trim();
            }
          }
        }
        for (const k of LEAF_LEGACY_KEYS) {
          if (data[k]) {
            nextSelected.add(k);
            nextTypes.add('leaf');
            if (overwriteExistingFields || !hasValue(nextLeaf[k])) {
              nextLeaf[k] = String(data[k]).trim();
            }
          }
        }

        if (Array.isArray(data.detectedTestTypes)) {
          for (const t of data.detectedTestTypes) {
            if (t === 'water' || t === 'soil' || t === 'leaf') nextTypes.add(t);
          }
        }

        return {
          ...prev,
          analysisDate:
            data.analysisDate && (overwriteExistingFields || !prev.analysisDate)
              ? data.analysisDate
              : prev.analysisDate,
          sampleDepth: pickVal(prev.sampleDepth, data.sampleDepth),
          labName: pickVal(prev.labName, data.labName),
          testTypes: Array.from(nextTypes),
          selectedParams: Array.from(nextSelected),
          waterValues: nextWater,
          soilValues: nextSoil,
          leafValues: nextLeaf,
          soilEc: nextSoil.soilEc ?? pickVal(prev.soilEc, data.soilEc),
          soilPh: nextSoil.soilPh ?? pickVal(prev.soilPh, data.soilPh),
          soilTexture: (nextSoil.soilTexture as string) ?? pickVal(prev.soilTexture, data.soilTexture),
          soilTnv: nextSoil.soilTnv ?? pickVal(prev.soilTnv, data.soilTnv),
          soilOc: nextSoil.soilOc ?? pickVal(prev.soilOc, data.soilOc),
          soilSar: nextSoil.soilSar ?? pickVal(prev.soilSar, data.soilSar),
          leafN: nextLeaf.leafN ?? pickVal(prev.leafN, data.leafN),
          leafP: nextLeaf.leafP ?? pickVal(prev.leafP, data.leafP),
          leafRefK: nextLeaf.leafRefK ?? pickVal(prev.leafRefK, data.leafRefK),
          leafFe: nextLeaf.leafFe ?? pickVal(prev.leafFe, data.leafFe),
          leafZn: nextLeaf.leafZn ?? pickVal(prev.leafZn, data.leafZn),
          leafB: nextLeaf.leafB ?? pickVal(prev.leafB, data.leafB),
          leafInterpretation: pickVal(prev.leafInterpretation, data.leafInterpretation),
          attachment: targetFile
        };
      });

      setLabAiSuccess({
        count: Number(data.extractedFieldsCount) || 0,
        notes: data.confidenceNotes || ''
      });
    } catch {
      setLabAiError('امکان برقراری ارتباط با سرور برای تحلیل برگه آزمایش وجود ندارد.');
    } finally {
      setIsExtractingSheet(false);
    }
  };

  const handleGenerateAiInterpretation = async () => {
    const waterMap = form.waterValues || {};
    const soilMap = form.soilValues || {};
    const leafMap = form.leafValues || {};

    const hasAnyValue = [
      ...Object.values(waterMap),
      ...Object.values(soilMap),
      ...Object.values(leafMap),
      form.soilEc,
      form.soilPh,
      form.soilTnv,
      form.soilOc,
      form.soilSar,
      form.leafN,
      form.leafP,
      form.leafRefK,
      form.leafFe,
      form.leafZn,
      form.leafB
    ].some(v => String(v ?? '').trim() !== '');

    if (!hasAnyValue) {
      setLabAiError('برای تولید تفسیر، حداقل چند مورد از مقادیر آزمایش آب، خاک یا برگ را وارد کنید.');
      return;
    }

    setIsGeneratingInterpretation(true);
    setLabAiError(null);
    try {
      const selLand = scopedLands.find(l => l.id === form.landId);
      const selWater = waterSources.find(w => w.id === form.waterSourceId);
      const response = await fetch('/api/ai/interpret-lab', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          values: {
            ...form,
            waterSourceName: selWater?.name
          },
          landInfo: selLand
            ? {
                name: selLand.name || selLand.title,
                pistachioRootstock: selLand.pistachioRootstock,
                irrigationSystem: selLand.irrigationSystem
              }
            : undefined
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setLabAiError(data?.error || 'خطا در تولید تفسیر هوش مصنوعی.');
        return;
      }
      if (data.interpretation) {
        setForm(prev => ({ ...prev, leafInterpretation: data.interpretation }));
      }
    } catch {
      setLabAiError('امکان برقراری ارتباط با سرور برای تولید تفسیر وجود ندارد.');
    } finally {
      setIsGeneratingInterpretation(false);
    }
  };

  const getLandName = (id: string) => {
    const l = lands.find(item => item.id === id);
    return l ? (l.name || l.title) : 'نامشخص';
  };

  const getOwnerByLand = (landId: string) => {
    const l = lands.find(item => item.id === landId);
    if (!l) return '---';
    const o = owners.find(item => item.id === l.ownerId || item.id === l.farmerId);
    return o ? o.name : '---';
  };

  const getWaterSourceName = (waterSourceId?: string) => {
    if (!waterSourceId) return '';
    const w = waterSources.find(item => item.id === waterSourceId);
    return w ? w.name : '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.landId) {
      setFormError('انتخاب قطعه باغ الزامی است.');
      return;
    }
    if (!form.analysisDate?.trim()) {
      setFormError('تعیین تاریخ نمونه‌برداری الزامی است.');
      return;
    }
    if (activeTestTypes.length === 0) {
      setFormError('حداقل یک نوع آزمایش (آب، خاک یا برگ) را انتخاب کنید.');
      return;
    }

    const hydrated = hydrateAnalysisValues(form);
    const payloadToSave: Partial<LabAnalysis> = {
      ...form,
      landId: form.landId,
      waterSourceId: form.waterSourceId || undefined,
      analysisDate: form.analysisDate.trim(),
      sampleDepth: form.sampleDepth?.trim() || undefined,
      labName: form.labName?.trim() || undefined,
      testTypes: activeTestTypes,
      selectedParams: Array.from(selectedParamSet),
      waterValues: hydrated.waterValues,
      soilValues: hydrated.soilValues,
      leafValues: hydrated.leafValues,
      soilEc: hydrated.soilValues.soilEc ?? form.soilEc ?? '',
      soilPh: hydrated.soilValues.soilPh ?? form.soilPh ?? '',
      soilTexture: hydrated.soilValues.soilTexture ?? form.soilTexture ?? '',
      soilTnv: hydrated.soilValues.soilTnv ?? form.soilTnv ?? '',
      soilOc: hydrated.soilValues.soilOc ?? form.soilOc ?? '',
      soilSar: hydrated.soilValues.soilSar ?? form.soilSar ?? '',
      leafN: hydrated.leafValues.leafN ?? form.leafN ?? '',
      leafP: hydrated.leafValues.leafP ?? form.leafP ?? '',
      leafRefK: hydrated.leafValues.leafRefK ?? form.leafRefK ?? '',
      leafFe: hydrated.leafValues.leafFe ?? form.leafFe ?? '',
      leafZn: hydrated.leafValues.leafZn ?? form.leafZn ?? '',
      leafB: hydrated.leafValues.leafB ?? form.leafB ?? '',
      leafInterpretation: form.leafInterpretation?.trim() || ''
    };

    if (onSaveAnalysis) {
      setIsSaving(true);
      try {
        const result = await onSaveAnalysis(payloadToSave, editingAnalysis?.id);
        if (!result.success) {
          setFormError(result.error || 'خطا در ذخیره‌سازی نتایج آزمایشگاه.');
          return;
        }
        setListFeedback({
          type: 'success',
          text: editingAnalysis
            ? 'تغییرات برگه آنالیز با موفقیت در پایگاه‌داده ذخیره شد.'
            : 'برگه آنالیز جدید با موفقیت در پایگاه‌داده ثبت شد.'
        });
      } finally {
        setIsSaving(false);
      }
    } else {
      if (editingAnalysis) {
        setLabAnalyses(prev =>
          prev.map(a => (a.id === editingAnalysis.id ? ({ ...a, ...payloadToSave } as LabAnalysis) : a))
        );
      } else {
        const newAnalysis: LabAnalysis = {
          id: 'lab_' + Math.random().toString(36).substring(2, 9),
          ...(payloadToSave as LabAnalysis)
        };
        setLabAnalyses(prev => [newAnalysis, ...prev]);
      }
    }

    setShowModal(false);
    setEditingAnalysis(null);
  };

  const handleDeleteRecord = async (analysisId: string) => {
    if (onDeleteAnalysis) {
      setDeletingId(analysisId);
      try {
        const res = await onDeleteAnalysis(analysisId);
        if (!res.success) {
          setListFeedback({
            type: 'error',
            text: res.error || 'خطا در حذف برگه آنالیز از پایگاه‌داده.'
          });
        } else {
          setListFeedback({
            type: 'success',
            text: 'برگه آنالیز مورد نظر از سامانه حذف شد.'
          });
        }
      } finally {
        setDeletingId(null);
        setConfirmDeleteId(null);
      }
    } else {
      setLabAnalyses(prev => prev.filter(a => a.id !== analysisId));
      setConfirmDeleteId(null);
    }
  };

  const filteredAnalyses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scopedAnalyses.filter(a => {
      const hydrated = hydrateAnalysisValues(a);
      if (typeFilter !== 'all' && !hydrated.testTypes.includes(typeFilter)) {
        return false;
      }
      if (!q) return true;
      const landTitle = getLandName(a.landId).toLowerCase();
      const ownerTitle = getOwnerByLand(a.landId).toLowerCase();
      return (
        landTitle.includes(q) ||
        ownerTitle.includes(q) ||
        (a.analysisDate || '').toLowerCase().includes(q) ||
        (a.labName || '').toLowerCase().includes(q) ||
        (a.leafInterpretation || '').toLowerCase().includes(q)
      );
    });
  }, [scopedAnalyses, searchTerm, typeFilter, lands, owners]);

  const ownerWaterSources = useMemo(() => {
    if (!formOwnerId) return waterSources;
    const linkedIds = new Set(formOwnerLands.map(l => l.waterSourceId).filter(Boolean));
    if (linkedIds.size === 0) return waterSources;
    return [
      ...waterSources.filter(w => linkedIds.has(w.id)),
      ...waterSources.filter(w => !linkedIds.has(w.id))
    ];
  }, [waterSources, formOwnerId, formOwnerLands]);

  const renderParamValueCell = (code: string, rawVal: unknown) => {
    const meta = allParamMetaMap.get(code);
    const unit = extractUnitLabel(meta?.tag);
    return (
      <div
        key={code}
        className="bg-white border border-gray-200/80 rounded-xl p-2.5 flex flex-col justify-between gap-1"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-black text-gray-800 leading-snug">
            {meta?.title || code}
          </span>
          <span className="text-[10px] font-mono text-gray-400 shrink-0">{code}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-gray-100">
          <span className="font-mono tabular-nums font-black text-sm text-gray-900" dir="ltr">
            {toValueString(rawVal)}
          </span>
          {unit && <span className="text-[10px] font-bold text-gray-500">{unit}</span>}
        </div>
        {meta?.recommendedStage && (
          <div className="text-[10px] text-emerald-800/85 font-bold leading-relaxed">
            حد استاندارد: {meta.recommendedStage}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-200/80 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200">
              <FlaskConical className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-gray-900">
                آزمایشگاه جامع آب، خاک و برگ پسته
              </h2>
              <p className="text-xs text-gray-500 font-bold mt-0.5">
                انتخاب ماژولار آزمایش‌های در حال انجام، پایش ۴۹ شاخص تخصصی پسته و تحلیل کودی
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-60">
              <Search className="w-4 h-4 text-gray-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="جستجو در باغ، آزمایشگاه، تفسیر..."
                className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-9 pl-4 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>

            {user?.role !== 'farmer' && (
              <button
                type="button"
                onClick={() => {
                  setEditingAnalysis(null);
                  setFormError(null);
                  resetLabAiState();
                  const initialOwnerId = ownerFilter || defaultOwnerId || '';
                  const initialOwnerLands = getLandsByOwner(initialOwnerId);
                  setFormOwnerId(initialOwnerId);
                  setForm(
                    createEmptyAnalysisForm(
                      initialOwnerLands.length === 1 ? initialOwnerLands[0].id : ''
                    )
                  );
                  setShowModal(true);
                }}
                className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4" /> ثبت برگه آنالیز جدید
              </button>
            )}
          </div>
        </div>

        {/* Test-Type Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all' as const, label: 'همه آزمایش‌ها', count: scopedAnalyses.length },
              {
                id: 'water' as const,
                label: 'آزمایش آب',
                count: scopedAnalyses.filter(a => hydrateAnalysisValues(a).testTypes.includes('water')).length
              },
              {
                id: 'soil' as const,
                label: 'آزمایش خاک',
                count: scopedAnalyses.filter(a => hydrateAnalysisValues(a).testTypes.includes('soil')).length
              },
              {
                id: 'leaf' as const,
                label: 'آزمایش برگ',
                count: scopedAnalyses.filter(a => hydrateAnalysisValues(a).testTypes.includes('leaf')).length
              }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center gap-1.5 ${
                  typeFilter === tab.id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md ${
                    typeFilter === tab.id ? 'bg-white/20 text-white' : 'bg-white text-gray-500 border border-gray-200'
                  }`}
                >
                  {toPersianNumbers(tab.count)}
                </span>
              </button>
            ))}
          </div>

          <span className="text-[11px] text-gray-500 font-bold">
            نمایش <b className="text-gray-900 font-mono tabular-nums">{toPersianNumbers(filteredAnalyses.length)}</b> برگه آنالیز
          </span>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {listFeedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            listFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {listFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            {listFeedback.text}
          </span>
          <button
            type="button"
            onClick={() => setListFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Analyses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredAnalyses.map(analysis => {
          const landName = getLandName(analysis.landId);
          const ownerName = getOwnerByLand(analysis.landId);
          const waterName = getWaterSourceName(analysis.waterSourceId);
          const hydrated = hydrateAnalysisValues(analysis);

          const hasWater = hydrated.testTypes.includes('water') && Object.keys(hydrated.waterValues).length > 0;
          const hasSoil = hydrated.testTypes.includes('soil') && Object.keys(hydrated.soilValues).length > 0;
          const hasLeaf = hydrated.testTypes.includes('leaf') && Object.keys(hydrated.leafValues).length > 0;
          const totalRecordedCount =
            Object.keys(hydrated.waterValues).length +
            Object.keys(hydrated.soilValues).length +
            Object.keys(hydrated.leafValues).length;

          return (
            <div
              key={analysis.id}
              className="bg-white rounded-3xl border border-gray-200/80 p-5 shadow-xs hover:border-emerald-300 transition flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono tabular-nums font-bold bg-gray-100 text-gray-800 px-2.5 py-1 rounded-xl border border-gray-200/70">
                      {toPersianNumbers(analysis.analysisDate)}
                    </span>
                    {hydrated.testTypes.map(t => {
                      const meta = TEST_TYPE_META[t];
                      const IconComp = meta.icon;
                      return (
                        <span
                          key={t}
                          className={`text-[10px] font-black px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${meta.badgeClass}`}
                        >
                          <IconComp className="w-3 h-3" />
                          {meta.shortLabel}
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingAnalysis(analysis)}
                      className="p-1.5 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100 transition"
                      title="مشاهده کامل برگه"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {user?.role !== 'farmer' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const h = hydrateAnalysisValues(analysis);
                            setEditingAnalysis(analysis);
                            setFormError(null);
                            resetLabAiState();
                            setUploadedSheet(analysis.attachment || null);
                            const targetLand = lands.find(l => l.id === analysis.landId);
                            setFormOwnerId(targetLand?.ownerId || targetLand?.farmerId || '');
                            setForm({
                              ...analysis,
                              waterSourceId: analysis.waterSourceId || targetLand?.waterSourceId || '',
                              testTypes: h.testTypes,
                              selectedParams: h.selectedParams,
                              waterValues: h.waterValues,
                              soilValues: h.soilValues,
                              leafValues: h.leafValues
                            });
                            setShowModal(true);
                          }}
                          className="p-1.5 bg-gray-50 text-gray-700 rounded-lg hover:bg-emerald-50 hover:text-emerald-700 transition"
                          title="ویرایش"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(prev => (prev === analysis.id ? null : analysis.id))
                          }
                          className="p-1.5 bg-gray-50 text-gray-600 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Delete Confirmation */}
                {confirmDeleteId === analysis.id && (
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-black text-rose-900">این برگه آنالیز حذف شود؟</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={deletingId === analysis.id}
                        onClick={() => handleDeleteRecord(analysis.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-black text-[11px] disabled:opacity-50"
                      >
                        {deletingId === analysis.id ? '...' : 'حذف'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-700 font-bold text-[11px]"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="font-black text-gray-900 text-base leading-snug">{landName}</h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold mt-1">
                    <span className="text-emerald-700">باغدار: {ownerName}</span>
                    {waterName && (
                      <>
                        <span className="text-gray-300">|</span>
                        <span className="text-sky-700">منبع آب: {waterName}</span>
                      </>
                    )}
                    {analysis.labName && (
                      <>
                        <span className="text-gray-300">|</span>
                        <span className="text-gray-500">{analysis.labName}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 text-xs bg-gray-50/80 p-3.5 rounded-2xl border border-gray-200/70">
                  {hasWater && (
                    <div>
                      <div className="font-black text-sky-900 border-b border-gray-200 pb-1 mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Droplets className="w-3.5 h-3.5 text-sky-600" />
                          آنالیز آب آبیاری:
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {toPersianNumbers(Object.keys(hydrated.waterValues).length)} شاخص
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div>
                          ECw:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {hydrated.waterValues.waterEc || '---'}
                          </span>
                        </div>
                        <div>
                          pH:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {hydrated.waterValues.waterPh || '---'}
                          </span>
                        </div>
                        <div>
                          SAR:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {hydrated.waterValues.waterSar || '---'}
                          </span>
                        </div>
                        {(hydrated.waterValues.waterCl || hydrated.waterValues.waterB) && (
                          <>
                            <div>
                              Cl:{' '}
                              <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                                {hydrated.waterValues.waterCl || '---'}
                              </span>
                            </div>
                            <div>
                              B:{' '}
                              <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                                {hydrated.waterValues.waterB || '---'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {hasSoil && (
                    <div>
                      <div className="font-black text-amber-900 border-b border-gray-200 pb-1 mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-amber-700" />
                          آنالیز خاک:
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {toPersianNumbers(Object.keys(hydrated.soilValues).length)} شاخص
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div>
                          EC:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.soilValues, analysis.soilEc, 'soilEc') ?? '---'}
                          </span>
                        </div>
                        <div>
                          pH:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.soilValues, analysis.soilPh, 'soilPh') ?? '---'}
                          </span>
                        </div>
                        <div>
                          آهک:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.soilValues, analysis.soilTnv, 'soilTnv') ?? '---'}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {hasLeaf && (
                    <div>
                      <div className="font-black text-emerald-900 border-b border-gray-200 pb-1 mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                          عناصر برگ پسته:
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {toPersianNumbers(Object.keys(hydrated.leafValues).length)} شاخص
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div>
                          N:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafN, 'leafN') ?? '---'}%
                          </span>
                        </div>
                        <div>
                          P:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafP, 'leafP') ?? '---'}%
                          </span>
                        </div>
                        <div>
                          K:{' '}
                          <span className="font-mono tabular-nums font-bold text-emerald-700" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafRefK, 'leafRefK') ?? '---'}%
                          </span>
                        </div>
                        <div>
                          Fe:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafFe, 'leafFe') ?? '---'}
                          </span>
                        </div>
                        <div>
                          Zn:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafZn, 'leafZn') ?? '---'}
                          </span>
                        </div>
                        <div>
                          B:{' '}
                          <span className="font-mono tabular-nums font-bold text-gray-900" dir="ltr">
                            {getValueFromMap(hydrated.leafValues, analysis.leafB, 'leafB') ?? '---'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {analysis.leafInterpretation && (
                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-gray-400 block mb-0.5 font-medium">تفسیر آزمایشگاه:</span>
                      <p className="text-gray-700 font-bold line-clamp-2 leading-relaxed">
                        {analysis.leafInterpretation}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 pt-1">
                <span>مجموع {toPersianNumbers(totalRecordedCount)} شاخص ثبت‌شده</span>
                <div className="flex items-center gap-2">
                  {analysis.attachment?.data && (
                    <span className="text-emerald-700 flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      پیوست دارد
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingAnalysis(analysis)}
                    className="text-emerald-700 hover:text-emerald-900 font-black"
                  >
                    مشاهده برگه کامل
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredAnalyses.length === 0 && (
          <div className="col-span-full py-16 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-3xl bg-white">
            هیچ برگه آنالیز آزمایشگاهی مطابق با فیلتر انتخابی یافت نشد.
          </div>
        )}
      </div>

      {/* Modal: New / Edit Analysis */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-5xl w-full h-[94dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-4 sm:px-6 py-4 border-b border-gray-200 bg-white shrink-0 gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-lg font-black text-gray-900 truncate">
                  {editingAnalysis
                    ? 'ویرایش برگه آنالیز آزمایشگاهی آب، خاک و برگ'
                    : 'ثبت برگه آنالیز آزمایشگاهی (آب، خاک و برگ پسته)'}
                </h3>
                <p className="text-[11px] sm:text-xs text-gray-500 font-bold mt-0.5 truncate">
                  ابتدا نوع آزمایش و شاخص‌های مورد سنجش را انتخاب کرده و سپس مقادیر را دستی یا با هوش مصنوعی تکمیل کنید
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="analysis-entry-form"
              onSubmit={handleSave}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 sm:py-5 space-y-5"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* بخش ۱: مشخصات باغ، منبع آب، تاریخ و آزمایشگاه */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-gray-50/70 p-3.5 sm:p-5 rounded-2xl border border-gray-200/80 items-end">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">۱. انتخاب مالک (باغدار) *</label>
                  <select
                    required
                    disabled={Boolean(ownerFilter)}
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100"
                    value={formOwnerId}
                    onChange={e => {
                      const nextOwnerId = e.target.value;
                      setFormOwnerId(nextOwnerId);
                      const nextLands = getLandsByOwner(nextOwnerId);
                      const singleLand = nextLands.length === 1 ? nextLands[0] : undefined;
                      setForm(prev => ({
                        ...prev,
                        landId: singleLand ? singleLand.id : '',
                        waterSourceId: singleLand?.waterSourceId || prev.waterSourceId || ''
                      }));
                    }}
                  >
                    <option value="">-- ابتدا مالک (باغدار) را انتخاب کنید --</option>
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

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">۲. انتخاب قطعه باغ *</label>
                  <select
                    required
                    disabled={!formOwnerId || formOwnerLands.length === 0}
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                    value={form.landId || ''}
                    onChange={e => {
                      const nextLandId = e.target.value;
                      const pickedLand = lands.find(l => l.id === nextLandId);
                      setForm(prev => ({
                        ...prev,
                        landId: nextLandId,
                        waterSourceId: pickedLand?.waterSourceId || prev.waterSourceId || ''
                      }));
                    }}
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

                <div>
                  {(() => {
                    const selLand = lands.find(l => l.id === form.landId);
                    return (
                      <JalaliDatePicker
                        required
                        label="۳. تاریخ نمونه‌برداری و آزمایش"
                        placeholder="انتخاب تاریخ..."
                        value={form.analysisDate || ''}
                        latitude={Number(selLand?.latitude) || 30.4067}
                        longitude={Number(selLand?.longitude) || 55.9939}
                        locationName={selLand?.name ? `باغ: ${selLand.name}` : undefined}
                        onChange={val => setForm(prev => ({ ...prev, analysisDate: val }))}
                      />
                    );
                  })()}
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">منبع آب / چاه مرتبط (اختیاری)</label>
                  <select
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.waterSourceId || ''}
                    onChange={e => setForm(prev => ({ ...prev, waterSourceId: e.target.value }))}
                  >
                    <option value="">-- انتخاب چاه یا منبع آب --</option>
                    {ownerWaterSources.map(w => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.waterEc ? `(EC: ${w.waterEc})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">عمق نمونه‌برداری خاک / جزئیات</label>
                  <input
                    type="text"
                    placeholder="مثلاً: ۰ تا ۳۰ و ۳۰ تا ۶۰ سانتی‌متر"
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.sampleDepth ?? ''}
                    onChange={e => setForm(prev => ({ ...prev, sampleDepth: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">نام آزمایشگاه مرجع (اختیاری)</label>
                  <input
                    type="text"
                    placeholder="مثلاً: آزمایشگاه آب و خاک رفسنجان"
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.labName ?? ''}
                    onChange={e => setForm(prev => ({ ...prev, labName: e.target.value }))}
                  />
                </div>
              </div>

              {/* بخش ۲: انتخاب نوع آزمایش و شاخص‌های در حال انجام */}
              <div className="bg-white rounded-2xl border border-gray-200/90 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200">
                      <SlidersHorizontal className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-gray-900">
                        انتخاب نوع آزمایش‌ها و تست‌های در حال انجام
                      </h4>
                      <p className="text-[11px] text-gray-500 font-bold">
                        مشخص کنید کدام آزمایش‌ها (آب، خاک، برگ) و دقیقاً کدام پارامترها روی این نمونه انجام شده است
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl whitespace-nowrap">
                    {toPersianNumbers(selectedParamSet.size)} شاخص انتخاب‌شده
                  </span>
                </div>

                {/* دکمه‌های انتخاب آب / خاک / برگ */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['water', 'soil', 'leaf'] as LabTestType[]).map(type => {
                    const meta = TEST_TYPE_META[type];
                    const IconComp = meta.icon;
                    const isEnabled = activeTestTypes.includes(type);
                    const totalInCat = activeParamsByType[type].length;
                    const selectedInCat = activeParamsByType[type].filter(
                      p => p.code && selectedParamSet.has(p.code)
                    ).length;

                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleTestType(type)}
                        className={`p-3 rounded-2xl border text-right transition flex items-center justify-between gap-2 ${
                          isEnabled
                            ? meta.activeBtnClass
                            : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <IconComp className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-black truncate">{meta.label}</div>
                            <div
                              className={`text-[10px] font-bold ${
                                isEnabled ? 'text-white/85' : 'text-gray-500'
                              }`}
                            >
                              {toPersianNumbers(selectedInCat)} از {toPersianNumbers(totalInCat)} شاخص
                            </div>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-lg flex items-center justify-center border shrink-0 ${
                            isEnabled
                              ? 'bg-white text-emerald-800 border-white'
                              : 'bg-white border-gray-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* ماتریس انتخاب پارامترهای هر نوع آزمایش فعال */}
                {activeTestTypes.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {activeTestTypes.map(type => {
                      const meta = TEST_TYPE_META[type];
                      const params = activeParamsByType[type];
                      return (
                        <div
                          key={type}
                          className={`rounded-2xl border p-3.5 space-y-2.5 ${meta.sectionBgClass}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-black text-gray-900">
                              شاخص‌های {meta.label}:
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                              <button
                                type="button"
                                onClick={() => applyParamPreset(type, 'key')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-emerald-300 text-emerald-800 transition"
                              >
                                بسته کلیدی پسته
                              </button>
                              <button
                                type="button"
                                onClick={() => applyParamPreset(type, 'all')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-gray-300 text-gray-700 transition"
                              >
                                انتخاب همه ({toPersianNumbers(params.length)})
                              </button>
                              <button
                                type="button"
                                onClick={() => applyParamPreset(type, 'clear')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-rose-200 text-rose-700 transition"
                              >
                                پاک کردن
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {params.map(item => {
                              const code = item.code || item.id;
                              const isChecked = selectedParamSet.has(code);
                              const unit = extractUnitLabel(item.tag);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => toggleParam(code)}
                                  title={item.recommendedStage || item.description || item.title}
                                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition flex items-center gap-1.5 ${
                                    isChecked
                                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                                      : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                      isChecked
                                        ? 'bg-white text-emerald-700 border-white'
                                        : 'border-gray-300'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <span>{item.title}</span>
                                  {unit && (
                                    <span
                                      className={`text-[10px] font-mono ${
                                        isChecked ? 'text-emerald-100' : 'text-gray-400'
                                      }`}
                                    >
                                      ({unit})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* بخش ۳ (اختیاری): آپلود برگه آزمایش و تکمیل خودکار با هوش مصنوعی */}
              <div className="bg-emerald-50/50 rounded-2xl border border-emerald-200/90 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowLabAiPanel(prev => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right hover:bg-emerald-50 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 bg-emerald-700 text-white rounded-lg shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-black text-emerald-950 block truncate">
                        تکمیل خودکار فیلدهای آب، خاک و برگ از روی برگه آزمایش با هوش مصنوعی (اختیاری)
                      </span>
                      <span className="text-[11px] text-emerald-800/80 font-bold block truncate">
                        آپلود عکس یا PDF برگه آزمایشگاه جهت تشخیص خودکار نوع تست و استخراج مقادیر عددی
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-emerald-800 shrink-0 transition-transform ${
                      showLabAiPanel ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showLabAiPanel && (
                  <div className="p-4 pt-2 border-t border-emerald-200/70 bg-white space-y-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <label className="flex-1 border border-dashed border-emerald-300 hover:border-emerald-600 bg-emerald-50/30 hover:bg-emerald-50/70 rounded-xl p-3 cursor-pointer transition flex items-center gap-3">
                        <div className="p-2 bg-white border border-emerald-200 rounded-xl text-emerald-700 shrink-0">
                          <Upload className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-black text-gray-800 block truncate">
                            {uploadedSheet ? uploadedSheet.name : 'انتخاب تصویر یا فایل PDF برگه آزمایش'}
                          </span>
                          <span className="text-[10px] text-gray-500 font-bold">
                            فرمت‌های JPG، PNG، WebP و PDF (حداکثر ۱۲ مگابایت)
                          </span>
                        </div>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={handleLabSheetFileChange}
                        />
                      </label>

                      {uploadedSheet && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedSheet(null);
                            setForm(prev => ({ ...prev, attachment: undefined }));
                            setLabAiSuccess(null);
                          }}
                          className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-rose-50 hover:text-rose-700 text-gray-600 text-xs font-bold transition whitespace-nowrap"
                        >
                          حذف فایل
                        </button>
                      )}
                    </div>

                    {uploadedSheet && uploadedSheet.type.startsWith('image/') && (
                      <div className="flex items-center gap-3 p-2 bg-gray-50 rounded-xl border border-gray-200">
                        <img
                          src={uploadedSheet.data}
                          alt="پیش‌نمایش برگه آزمایش"
                          className="w-16 h-16 rounded-lg object-cover border border-gray-200 shrink-0"
                        />
                        <div className="text-[11px] text-gray-600 font-bold">
                          فایل برگه آزمایش آماده استخراج هوشمند است و همراه این رکورد نیز ضمیمه می‌شود.
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          className="w-3.5 h-3.5 accent-emerald-700 rounded"
                          checked={overwriteExistingFields}
                          onChange={e => setOverwriteExistingFields(e.target.checked)}
                        />
                        <span>جایگزینی فیلدهایی که قبلاً مقدار داشته‌اند</span>
                      </label>

                      <button
                        type="button"
                        onClick={handleExtractFromLabSheet}
                        disabled={isExtractingSheet || !uploadedSheet}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black transition flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs"
                      >
                        {isExtractingSheet ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>در حال خوانش برگه آزمایش...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>استخراج خودکار مقادیر از برگه</span>
                          </>
                        )}
                      </button>
                    </div>

                    {labAiSuccess && (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
                        <div className="font-black flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>
                            {labAiSuccess.count > 0
                              ? `${toPersianNumbers(labAiSuccess.count)} شاخص آزمایشگاهی استخراج و تست‌های مرتبط فعال شدند؛ لطفاً پیش از ذخیره بازبینی کنید.`
                              : 'برگه بررسی شد اما عدد مشخصی برای فیلدهای استاندارد یافت نشد؛ لطفاً مقادیر را به‌صورت دستی وارد کنید.'}
                          </span>
                        </div>
                        {labAiSuccess.notes && (
                          <p className="text-[11px] text-emerald-800 font-bold pr-5">
                            یادداشت خوانش: {labAiSuccess.notes}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {labAiError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    {labAiError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLabAiError(null)}
                    className="p-1 hover:bg-rose-100 rounded-lg"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* بخش ۴: فیلدهای ورود مقادیر برای تست‌های انتخاب‌شده */}
              {activeTestTypes.map(type => {
                const meta = TEST_TYPE_META[type];
                const IconComp = meta.icon;
                const selectedTypeParams = activeParamsByType[type].filter(
                  item => item.code && selectedParamSet.has(item.code)
                );

                return (
                  <div
                    key={type}
                    className="bg-gray-50/70 p-4 sm:p-5 rounded-2xl border border-gray-200/80 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-200/70">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg border ${meta.badgeClass}`}>
                          <IconComp className="w-4 h-4" />
                        </div>
                        <h4 className="text-xs sm:text-sm font-black text-gray-900">
                          ورود مقادیر {meta.label}
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-gray-500">
                        {toPersianNumbers(selectedTypeParams.length)} فیلد فعال
                      </span>
                    </div>

                    {selectedTypeParams.length === 0 ? (
                      <div className="text-xs font-bold text-gray-400 text-center py-4 bg-white rounded-xl border border-dashed border-gray-200">
                        هیچ پارامتری در این بخش انتخاب نشده است؛ از بخش «انتخاب تست‌های در حال انجام» در بالا پارامترهای مورد نظر را تیک بزنید.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {selectedTypeParams.map(param => {
                          const code = param.code!;
                          const unit = extractUnitLabel(param.tag);
                          const val = getDynamicParamValue(type, code);

                          if (code === 'soilTexture') {
                            return (
                              <div key={code} className="bg-white p-3 rounded-xl border border-gray-200/80 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-[11px] font-black text-gray-800">{param.title}</label>
                                  {unit && <span className="text-[10px] font-bold text-gray-400">{unit}</span>}
                                </div>
                                {soilTextureItems.length > 0 ? (
                                  <select
                                    className="w-full min-h-[38px] p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                    value={val}
                                    onChange={e => setDynamicParamValue(type, code, e.target.value)}
                                  >
                                    <option value="">-- انتخاب بافت خاک --</option>
                                    {val && !soilTextureItems.some(st => st.title === val) && (
                                      <option value={val}>{val}</option>
                                    )}
                                    {soilTextureItems.map(st => (
                                      <option key={st.id} value={st.title}>
                                        {st.title}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    placeholder="شنی لومی، لومی، رسی"
                                    className="w-full min-h-[38px] p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                    value={val}
                                    onChange={e => setDynamicParamValue(type, code, e.target.value)}
                                  />
                                )}
                                {param.recommendedStage && (
                                  <p className="text-[10px] text-emerald-800/80 font-bold leading-snug">
                                    {param.recommendedStage}
                                  </p>
                                )}
                              </div>
                            );
                          }

                          return (
                            <div key={code} className="bg-white p-3 rounded-xl border border-gray-200/80 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[11px] font-black text-gray-800">{param.title}</label>
                                {unit && (
                                  <span className="text-[10px] font-mono font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                                    {unit}
                                  </span>
                                )}
                              </div>
                              <input
                                type="text"
                                dir="ltr"
                                placeholder="0.00"
                                className="w-full min-h-[38px] p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold font-mono tabular-nums text-left outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                                value={val}
                                onChange={e => setDynamicParamValue(type, code, e.target.value)}
                              />
                              {param.recommendedStage && (
                                <p className="text-[10px] text-emerald-800/80 font-bold leading-snug">
                                  {param.recommendedStage}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* بخش ۵: تفسیر جامع و توصیه‌های اصلاحی/کودی */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-black text-gray-700 block">
                    تفسیر جامع آزمایشگاه و توصیه‌های اصلاحی آب، خاک و تغذیه
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateAiInterpretation}
                    disabled={isGeneratingInterpretation}
                    className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-black transition flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isGeneratingInterpretation ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>در حال نگارش تفسیر...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" />
                        <span>تولید تفسیر با هوش مصنوعی (اختیاری)</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={4}
                  placeholder="تحلیل کیفیت آب آبیاری، شوری/آهک خاک، تعادل عناصر برگ پسته و برنامه اصلاحی پیشنهادی..."
                  className="w-full p-3 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.leafInterpretation || ''}
                  onChange={e => setForm(prev => ({ ...prev, leafInterpretation: e.target.value }))}
                />
              </div>
            </form>

            <div className="flex gap-3 px-4 sm:px-6 py-3.5 border-t border-gray-200 bg-gray-50/95 shrink-0">
              <button
                type="submit"
                form="analysis-entry-form"
                disabled={isSaving}
                className="flex-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-black py-3 rounded-2xl shadow-sm transition text-xs flex items-center justify-center gap-2"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingAnalysis ? 'ذخیره تغییرات در پایگاه‌داده' : 'ثبت نهایی برگه آنالیز در پایگاه‌داده'}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowModal(false)}
                className="px-6 bg-white border border-gray-200 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-100 transition text-xs"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View Full Analysis Sheet */}
      {viewingAnalysis && (() => {
        const hydrated = hydrateAnalysisValues(viewingAnalysis);
        const waterEntries = Object.entries(hydrated.waterValues);
        const soilEntries = Object.entries(hydrated.soilValues);
        const leafEntries = Object.entries(hydrated.leafValues);
        const waterTitle = getWaterSourceName(viewingAnalysis.waterSourceId);

        return (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full p-5 sm:p-7 my-8 max-h-[90dvh] flex flex-col">
              <div className="flex justify-between items-start pb-4 border-b border-gray-100 mb-4 shrink-0 gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-gray-900">
                    برگه کامل آنالیز {getLandName(viewingAnalysis.landId)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-500 mt-1">
                    <span className="font-mono tabular-nums text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                      تاریخ: {toPersianNumbers(viewingAnalysis.analysisDate)}
                    </span>
                    <span>باغدار: {getOwnerByLand(viewingAnalysis.landId)}</span>
                    {waterTitle && <span className="text-sky-800">منبع آب: {waterTitle}</span>}
                    {viewingAnalysis.sampleDepth && <span>عمق: {viewingAnalysis.sampleDepth}</span>}
                    {viewingAnalysis.labName && <span>آزمایشگاه: {viewingAnalysis.labName}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingAnalysis(null)}
                  className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 text-xs pr-1">
                {waterEntries.length > 0 && (
                  <div className="bg-sky-50/40 p-4 rounded-2xl border border-sky-200/80 space-y-2.5">
                    <h4 className="font-black text-sky-900 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-sky-700" />
                      نتایج آنالیز آب آبیاری ({toPersianNumbers(waterEntries.length)} شاخص)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {waterEntries.map(([code, val]) => renderParamValueCell(code, val))}
                    </div>
                  </div>
                )}

                {soilEntries.length > 0 && (
                  <div className="bg-amber-50/40 p-4 rounded-2xl border border-amber-200/80 space-y-2.5">
                    <h4 className="font-black text-amber-900 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-amber-700" />
                      نتایج آنالیز خاک ({toPersianNumbers(soilEntries.length)} شاخص)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {soilEntries.map(([code, val]) => renderParamValueCell(code, val))}
                    </div>
                  </div>
                )}

                {leafEntries.length > 0 && (
                  <div className="bg-emerald-50/40 p-4 rounded-2xl border border-emerald-200/80 space-y-2.5">
                    <h4 className="font-black text-emerald-900 flex items-center gap-1.5">
                      <Sprout className="w-4 h-4 text-emerald-700" />
                      نتایج آنالیز برگ پسته ({toPersianNumbers(leafEntries.length)} شاخص)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {leafEntries.map(([code, val]) => renderParamValueCell(code, val))}
                    </div>
                  </div>
                )}

                {viewingAnalysis.leafInterpretation && (
                  <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
                    <h4 className="font-black text-gray-900 mb-1.5">تفسیر و توصیه‌های کارشناسی آزمایشگاه:</h4>
                    <p className="text-gray-800 leading-relaxed font-bold whitespace-pre-line">
                      {viewingAnalysis.leafInterpretation}
                    </p>
                  </div>
                )}

                {viewingAnalysis.attachment?.data && (
                  <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-black text-gray-900 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-emerald-700" />
                        فایل ضمیمه برگه آزمایش:
                      </h4>
                      <a
                        href={viewingAnalysis.attachment.data}
                        download={viewingAnalysis.attachment.name || 'lab-sheet'}
                        className="text-[11px] font-black text-emerald-700 hover:underline"
                      >
                        دانلود فایل ({viewingAnalysis.attachment.name})
                      </a>
                    </div>
                    {viewingAnalysis.attachment.type?.startsWith('image/') && (
                      <img
                        src={viewingAnalysis.attachment.data}
                        alt={viewingAnalysis.attachment.name || 'برگه آزمایش'}
                        className="w-full max-h-72 object-contain rounded-xl border border-gray-200 bg-white"
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-gray-100 mt-4 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setViewingAnalysis(null)}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-black px-6 py-2.5 rounded-xl text-xs"
                >
                  بستن
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default AnalysesTab;
