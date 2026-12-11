import React, { useState, useEffect, useMemo } from 'react';
import { LabAnalysis, Land, Owner, User, LookupItem } from '../types';
import {
  FlaskConical,
  Plus,
  Search,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Eye,
  X,
  Check,
  FileText,
  Layers,
  Sprout,
  Sparkles,
  Upload,
  Loader2,
  ChevronDown,
  CheckCircle2,
  AlertTriangle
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
  ownerFilter?: string;
  defaultOwnerId?: string;
  externalCreateTrigger?: { nonce: number; landId?: string } | null;
  onExternalCreateHandled?: () => void;
}

export const AnalysesTab: React.FC<AnalysesTabProps> = ({
  labAnalyses,
  setLabAnalyses,
  lands,
  owners,
  user,
  lookups = [],
  ownerFilter,
  defaultOwnerId = '',
  externalCreateTrigger,
  onExternalCreateHandled
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingAnalysis, setEditingAnalysis] = useState<LabAnalysis | null>(null);
  const [viewingAnalysis, setViewingAnalysis] = useState<LabAnalysis | null>(null);
  const [formOwnerId, setFormOwnerId] = useState<string>(ownerFilter || defaultOwnerId || '');

  const soilTextureItems = lookups.filter(l => l.category === 'soil_textures' && l.isActive);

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

  const createEmptyAnalysisForm = (defaultLandId = ''): Partial<LabAnalysis> => ({
    landId: defaultLandId,
    analysisDate: getTodayJalali().formatted,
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
  });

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
    resetLabAiState();
    setFormOwnerId(nextOwnerId);
    setForm(createEmptyAnalysisForm(validLandId));
    setShowModal(true);
    onExternalCreateHandled?.();
  }, [externalCreateTrigger?.nonce]);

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
        headers: { 'Content-Type': 'application/json' },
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

      setForm(prev => ({
        ...prev,
        analysisDate: data.analysisDate && (overwriteExistingFields || !prev.analysisDate) ? data.analysisDate : prev.analysisDate,
        soilEc: pickVal(prev.soilEc, data.soilEc),
        soilPh: pickVal(prev.soilPh, data.soilPh),
        soilTexture: pickVal(prev.soilTexture, data.soilTexture),
        soilTnv: pickVal(prev.soilTnv, data.soilTnv),
        soilOc: pickVal(prev.soilOc, data.soilOc),
        soilSar: pickVal(prev.soilSar, data.soilSar),
        leafN: pickVal(prev.leafN, data.leafN),
        leafP: pickVal(prev.leafP, data.leafP),
        leafRefK: pickVal(prev.leafRefK, data.leafRefK),
        leafFe: pickVal(prev.leafFe, data.leafFe),
        leafZn: pickVal(prev.leafZn, data.leafZn),
        leafB: pickVal(prev.leafB, data.leafB),
        leafInterpretation: pickVal(prev.leafInterpretation, data.leafInterpretation),
        attachment: targetFile
      }));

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
    const hasAnyValue = [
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
      setLabAiError('برای تولید تفسیر، حداقل چند مورد از مقادیر آزمایش خاک یا برگ را وارد کنید.');
      return;
    }

    setIsGeneratingInterpretation(true);
    setLabAiError(null);
    try {
      const selLand = scopedLands.find(l => l.id === form.landId);
      const response = await fetch('/api/ai/interpret-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          values: form,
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
    const o = owners.find(item => item.id === l.ownerId);
    return o ? o.name : '---';
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.landId) {
      alert('انتخاب باغ الزامی است.');
      return;
    }

    if (editingAnalysis) {
      setLabAnalyses(prev => prev.map(a => a.id === editingAnalysis.id ? { ...a, ...form as LabAnalysis } : a));
    } else {
      const newAnalysis: LabAnalysis = {
        id: Math.random().toString(36).substr(2, 9),
        ...(form as LabAnalysis)
      };
      setLabAnalyses(prev => [newAnalysis, ...prev]);
    }
    setShowModal(false);
    setEditingAnalysis(null);
  };

  const filteredAnalyses = scopedAnalyses.filter(a => {
    return getLandName(a.landId).toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.analysisDate || '').includes(searchTerm) ||
      (a.leafInterpretation || '').toLowerCase().includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      {/* Header controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 rounded-3xl border border-gray-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-100">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-gray-800">آنالیزهای آزمایشگاهی آب، خاک و برگ پسته</h2>
            <p className="text-xs text-gray-500 font-bold">ثبت نتایج آزمایشات، تعیین عناصر غذایی، شوری، آهک و تفسیر تغذیه‌ای</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-56">
            <Search className="w-4 h-4 text-gray-400 absolute right-3 top-3" />
            <input
              type="text"
              placeholder="جستجو در آزمایش‌ها..."
              className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-9 pl-4 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>

          {user?.role !== 'farmer' && (
            <button
              onClick={() => {
                setEditingAnalysis(null);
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
              className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> ثبت برگه آنالیز جدید
            </button>
          )}
        </div>
      </div>

      {/* Analyses List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredAnalyses.map(analysis => {
          const landName = getLandName(analysis.landId);
          const ownerName = getOwnerByLand(analysis.landId);

          return (
            <div key={analysis.id} className="bg-white rounded-3xl border border-gray-200/80 p-5 shadow-sm hover:border-emerald-300 transition flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-mono font-bold bg-gray-100 text-gray-700 px-2.5 py-1 rounded-xl">
                    📅 {analysis.analysisDate}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setViewingAnalysis(analysis)}
                      className="p-1.5 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100 transition"
                      title="مشاهده کامل"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {user?.role !== 'farmer' && (
                      <>
                        <button
                          onClick={() => {
                            setEditingAnalysis(analysis);
                            resetLabAiState();
                            setUploadedSheet(analysis.attachment || null);
                            const targetLand = lands.find(l => l.id === analysis.landId);
                            setFormOwnerId(targetLand?.ownerId || targetLand?.farmerId || '');
                            setForm(analysis);
                            setShowModal(true);
                          }}
                          className="p-1.5 bg-gray-50 text-gray-700 rounded-lg hover:bg-emerald-50 hover:text-emerald-700 transition"
                          title="ویرایش"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm('آیا از حذف این آنالیز مطمئن هستید؟')) {
                              setLabAnalyses(prev => prev.filter(a => a.id !== analysis.id));
                            }
                          }}
                          className="p-1.5 bg-gray-50 text-gray-600 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <h3 className="font-black text-gray-800 text-base mb-1">{landName}</h3>
                <p className="text-xs text-emerald-700 font-bold mb-3">باغدار: {ownerName}</p>

                <div className="space-y-2 text-xs bg-gray-50/80 p-3 rounded-2xl border border-gray-200/70">
                  <div className="font-black text-gray-800 border-b border-gray-200 pb-1 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-gray-600" /> آنالیز خاک:
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[11px]">
                    <div>EC: <span className="font-bold text-gray-900">{analysis.soilEc}</span></div>
                    <div>pH: <span className="font-bold text-gray-900">{analysis.soilPh}</span></div>
                    <div>آهک: <span className="font-bold text-gray-900">{analysis.soilTnv}%</span></div>
                  </div>

                  <div className="font-black text-gray-800 border-b border-gray-200 pt-1 pb-1 flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5 text-emerald-700" /> عناصر برگ پسته:
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[11px]">
                    <div>N: <span className="font-bold text-gray-900">{analysis.leafN}%</span></div>
                    <div>P: <span className="font-bold text-gray-900">{analysis.leafP}%</span></div>
                    <div>K: <span className="font-bold text-emerald-700">{analysis.leafRefK}%</span></div>
                    <div>Fe: <span className="font-bold text-gray-900">{analysis.leafFe}ppm</span></div>
                    <div>Zn: <span className="font-bold text-gray-900">{analysis.leafZn}ppm</span></div>
                    <div>B: <span className="font-bold text-gray-900">{analysis.leafB}ppm</span></div>
                  </div>

                  {analysis.leafInterpretation && (
                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-gray-400 block mb-0.5 font-medium">تفسیر آزمایشگاه:</span>
                      <p className="text-gray-700 font-bold line-clamp-2">{analysis.leafInterpretation}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredAnalyses.length === 0 && (
          <div className="col-span-full py-16 text-center text-gray-400 border-2 border-dashed rounded-3xl">
            هیچ برگه آنالیز آزمایشگاهی ثبت نشده است.
          </div>
        )}
      </div>

      {/* Modal: New / Edit Analysis */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-w-4xl w-full h-[94dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-4 sm:px-6 py-4 border-b border-gray-200 bg-white shrink-0 gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-lg font-black text-gray-800 truncate">
                  {editingAnalysis ? 'ویرایش نتایج آنالیز آزمایشگاهی' : 'ثبت برگه آزمایش خاک و برگ پسته'}
                </h3>
                <p className="text-[11px] sm:text-xs text-gray-500 font-bold mt-0.5 truncate">
                  ورود داده‌های آزمایشگاهی، تعیین عناصر پرمصرف و کم‌مصرف و تفسیر
                </p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="analysis-entry-form"
              onSubmit={handleSave}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 sm:py-5 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-gray-50/70 p-3.5 sm:p-5 rounded-2xl border border-gray-200/80 items-end">
                {/* ۱. انتخاب مالک (باغدار) */}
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
                      setForm(prev => ({
                        ...prev,
                        landId: nextLands.length === 1 ? nextLands[0].id : ''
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

                {/* ۲. انتخاب قطعه باغ (فیلترشده بر اساس مالک) */}
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">۲. انتخاب قطعه باغ *</label>
                  <select
                    required
                    disabled={!formOwnerId || formOwnerLands.length === 0}
                    className="w-full min-h-[42px] p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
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

                {/* ۳. تاریخ نمونه‌برداری */}
                <div>
                  {(() => {
                    const selLand = lands.find(l => l.id === form.landId);
                    return (
                      <JalaliDatePicker
                        required
                        label="تاریخ نمونه‌برداری و آزمایش"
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
              </div>

              {/* بخش اختیاری: آپلود برگه آزمایش و تکمیل خودکار فیلدها با هوش مصنوعی */}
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
                        تکمیل خودکار فیلدها از روی برگه آزمایش با هوش مصنوعی (اختیاری)
                      </span>
                      <span className="text-[11px] text-emerald-800/80 font-bold block truncate">
                        آپلود عکس یا PDF برگه آزمایشگاه جهت خوانش خودکار مقادیر خاک و برگ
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
                              ? `${toPersianNumbers(labAiSuccess.count)} شاخص آزمایشگاهی استخراج و در فیلدهای زیر تکمیل شد؛ لطفاً پیش از ذخیره بازبینی کنید.`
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
                  <button type="button" onClick={() => setLabAiError(null)} className="p-1 hover:bg-rose-100 rounded-lg">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* بخش خاک */}
              <div className="bg-gray-50/70 p-5 rounded-2xl border border-gray-200/80 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-200/60">
                  <div className="p-1.5 bg-gray-200 text-gray-800 rounded-lg">
                    <FlaskConical className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-black text-gray-900">آنالیز فیزیکی و شیمیایی خاک</h4>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">شوری خاک EC (dS/m)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.soilEc ?? ''}
                      onChange={e => setForm({ ...form, soilEc: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">اسیدیته خاک pH</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.soilPh ?? ''}
                      onChange={e => setForm({ ...form, soilPh: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">بافت خاک</label>
                    {soilTextureItems.length > 0 ? (
                      <select
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        value={form.soilTexture || ''}
                        onChange={e => setForm({ ...form, soilTexture: e.target.value })}
                      >
                        <option value="">-- انتخاب بافت خاک --</option>
                        {form.soilTexture && !soilTextureItems.some(st => st.title === form.soilTexture) && (
                          <option value={form.soilTexture}>{form.soilTexture}</option>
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
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        value={form.soilTexture || ''}
                        onChange={e => setForm({ ...form, soilTexture: e.target.value })}
                      />
                    )}
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">آهک کل TNV (%)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.soilTnv ?? ''}
                      onChange={e => setForm({ ...form, soilTnv: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">کربن آلی OC (%)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.soilOc ?? ''}
                      onChange={e => setForm({ ...form, soilOc: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">نسبت جذب سدیم SAR</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.soilSar ?? ''}
                      onChange={e => setForm({ ...form, soilSar: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* بخش برگ */}
              <div className="bg-gray-50/70 p-5 rounded-2xl border border-gray-200/80 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-200/60">
                  <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                    <Sprout className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-black text-gray-900">آنالیز عناصر برگ پسته (ماکرو و میکرو)</h4>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">ازت برگ N (%)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafN ?? ''}
                      onChange={e => setForm({ ...form, leafN: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">فسفر برگ P (%)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafP ?? ''}
                      onChange={e => setForm({ ...form, leafP: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">پتاسیم برگ K (%)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafRefK ?? ''}
                      onChange={e => setForm({ ...form, leafRefK: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">آهن Fe (ppm)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafFe ?? ''}
                      onChange={e => setForm({ ...form, leafFe: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">روی Zn (ppm)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafZn ?? ''}
                      onChange={e => setForm({ ...form, leafZn: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-gray-700 mb-1 block">بور B (ppm)</label>
                    <input
                      type="text"
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                      value={form.leafB ?? ''}
                      onChange={e => setForm({ ...form, leafB: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-black text-gray-700 block">
                    تفسیر جامع آزمایشگاه و توصیه‌های کودی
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
                  rows={3}
                  placeholder="تحلیل وضعیت عناصر و توصیه‌های تغذیه برگی یا خاکی پسته..."
                  className="w-full p-3 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.leafInterpretation || ''}
                  onChange={e => setForm({ ...form, leafInterpretation: e.target.value })}
                />
              </div>

            </form>

            <div className="flex gap-3 px-4 sm:px-6 py-3.5 border-t border-gray-200 bg-gray-50/95 shrink-0">
              <button
                type="submit"
                form="analysis-entry-form"
                className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-3 rounded-2xl shadow-md transition text-xs"
              >
                {editingAnalysis ? 'ذخیره تغییرات آنالیز' : 'ثبت برگه آنالیز آزمایشگاه'}
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-6 bg-white border border-gray-200 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-100 transition text-xs"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View Details */}
      {viewingAnalysis && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 md:p-8 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-6">
              <div>
                <h3 className="text-lg font-black text-gray-800">
                  برگه کامل آنالیز {getLandName(viewingAnalysis.landId)}
                </h3>
                <span className="text-xs font-mono font-bold text-gray-500">تاریخ: {viewingAnalysis.analysisDate}</span>
              </div>
              <button onClick={() => setViewingAnalysis(null)} className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
                <h4 className="font-black text-gray-900 mb-2 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-gray-700" /> آنالیز خاک:
                </h4>
                <div className="grid grid-cols-2 gap-2 text-gray-800">
                  <div>EC: <b className="font-mono font-bold">{viewingAnalysis.soilEc}</b></div>
                  <div>pH: <b className="font-mono font-bold">{viewingAnalysis.soilPh}</b></div>
                  <div>بافت خاک: <b>{viewingAnalysis.soilTexture || '---'}</b></div>
                  <div>آهک کل: <b className="font-mono font-bold">{viewingAnalysis.soilTnv}%</b></div>
                  <div>کربن آلی: <b className="font-mono font-bold">{viewingAnalysis.soilOc}%</b></div>
                  <div>SAR: <b className="font-mono font-bold">{viewingAnalysis.soilSar}</b></div>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
                <h4 className="font-black text-emerald-800 mb-2 flex items-center gap-1.5">
                  <Sprout className="w-4 h-4" /> عناصر برگ:
                </h4>
                <div className="grid grid-cols-3 gap-2 text-gray-800">
                  <div>ازت (N): <b className="font-mono font-bold">{viewingAnalysis.leafN}%</b></div>
                  <div>فسفر (P): <b className="font-mono font-bold">{viewingAnalysis.leafP}%</b></div>
                  <div>پتاسیم (K): <b className="font-mono font-bold text-emerald-700">{viewingAnalysis.leafRefK}%</b></div>
                  <div>آهن (Fe): <b className="font-mono font-bold">{viewingAnalysis.leafFe} ppm</b></div>
                  <div>روی (Zn): <b className="font-mono font-bold">{viewingAnalysis.leafZn} ppm</b></div>
                  <div>بور (B): <b className="font-mono font-bold">{viewingAnalysis.leafB} ppm</b></div>
                </div>
              </div>

              {viewingAnalysis.leafInterpretation && (
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
                  <h4 className="font-black text-gray-900 mb-1">تفسیر آزمایشگاه:</h4>
                  <p className="text-gray-800 leading-relaxed font-bold whitespace-pre-line">{viewingAnalysis.leafInterpretation}</p>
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
                      className="w-full max-h-64 object-contain rounded-xl border border-gray-200 bg-white"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-gray-100 mt-6 flex justify-end">
              <button
                onClick={() => setViewingAnalysis(null)}
                className="bg-emerald-700 text-white font-black px-6 py-2.5 rounded-xl text-xs"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default AnalysesTab;
