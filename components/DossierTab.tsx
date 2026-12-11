import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Users,
  Trees,
  Search,
  X,
  RotateCcw,
  PlusCircle,
  MapPin
} from 'lucide-react';
import {
  Owner,
  Land,
  WaterSource,
  Visit,
  Task,
  LabAnalysis,
  User
} from '../types';
import { toPersianNumbers } from '../jalaliDate';
import LandDossierModal from './LandDossierModal';

interface DossierTabProps {
  owners: Owner[];
  lands: Land[];
  waterSources: WaterSource[];
  visits: Visit[];
  tasks: Task[];
  labAnalyses: LabAnalysis[];
  user: User | null;
  initialLandId?: string | null;
  defaultOwnerId?: string;
  onEditLand?: (land: Land) => void;
  onNavigateToArazi?: () => void;
}

export const DossierTab: React.FC<DossierTabProps> = ({
  owners,
  lands,
  waterSources,
  visits,
  tasks,
  labAnalyses,
  user,
  initialLandId,
  defaultOwnerId = '',
  onEditLand,
  onNavigateToArazi
}) => {
  const isFarmer = user?.role === 'farmer';

  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(defaultOwnerId || '');
  const [selectedLandId, setSelectedLandId] = useState<string>(initialLandId || '');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // همگام‌سازی در صورت ورود مستقیم با یک باغ مشخص
  useEffect(() => {
    if (initialLandId) {
      const target = lands.find(l => l.id === initialLandId);
      if (target) {
        setSelectedLandId(target.id);
        setSelectedOwnerId(target.ownerId || target.farmerId || '');
      }
    }
  }, [initialLandId, lands]);

  // همگام‌سازی با باغدار پیش‌فرض انتخاب‌شده در بالای سامانه
  useEffect(() => {
    if (initialLandId || isFarmer) return;
    setSelectedOwnerId(defaultOwnerId || '');
  }, [defaultOwnerId, initialLandId, isFarmer]);

  // نگاشت سریع مالکان برای نمایش نام باغدار کنار هر باغ
  const ownerMap = useMemo(() => {
    const map = new Map<string, Owner>();
    for (const o of owners) {
      map.set(o.id, o);
    }
    return map;
  }, [owners]);

  // تعداد باغات هر مالک
  const ownerLandCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of lands) {
      const oid = l.ownerId || l.farmerId;
      if (oid) {
        counts.set(oid, (counts.get(oid) || 0) + 1);
      }
    }
    return counts;
  }, [lands]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // فیلتر مالکان بر اساس جستجو
  const filteredOwners = useMemo(() => {
    if (!normalizedQuery) return owners;
    return owners.filter(owner => {
      const ownerMatches =
        owner.name.toLowerCase().includes(normalizedQuery) ||
        (owner.mobile && owner.mobile.includes(normalizedQuery)) ||
        (owner.nationalId && owner.nationalId.includes(normalizedQuery));
      if (ownerMatches) return true;
      // اگر نام یکی از باغات این مالک با جستجو مطابقت داشت، مالک را نگه می‌داریم
      return lands.some(
        l =>
          (l.ownerId === owner.id || l.farmerId === owner.id) &&
          ((l.name || l.title || '').toLowerCase().includes(normalizedQuery) ||
            (l.pistachioRootstock || '').toLowerCase().includes(normalizedQuery))
      );
    });
  }, [owners, lands, normalizedQuery]);

  // فیلتر باغات بر اساس مالک انتخاب‌شده و عبارت جستجو
  const filteredLands = useMemo(() => {
    return lands.filter(land => {
      const landOwnerId = land.ownerId || land.farmerId || '';
      if (selectedOwnerId && landOwnerId !== selectedOwnerId) {
        return false;
      }
      if (!normalizedQuery) return true;
      const owner = ownerMap.get(landOwnerId);
      return (
        (land.name || land.title || '').toLowerCase().includes(normalizedQuery) ||
        (land.pistachioRootstock || '').toLowerCase().includes(normalizedQuery) ||
        (owner?.name || '').toLowerCase().includes(normalizedQuery) ||
        (owner?.mobile || '').includes(normalizedQuery)
      );
    });
  }, [lands, selectedOwnerId, normalizedQuery, ownerMap]);

  // انتخاب خودکار اولین باغ معتبر وقتی لیست فیلترشده تغییر می‌کند یا در بارگذاری اولیه
  useEffect(() => {
    if (filteredLands.length === 0) {
      if (selectedLandId !== '') setSelectedLandId('');
      return;
    }
    const stillValid = filteredLands.some(l => l.id === selectedLandId);
    if (!stillValid) {
      setSelectedLandId(filteredLands[0].id);
    }
  }, [filteredLands, selectedLandId]);

  const handleOwnerChange = (ownerId: string) => {
    setSelectedOwnerId(ownerId);
    if (!ownerId) return;
    const ownerLands = lands.filter(l => (l.ownerId || l.farmerId) === ownerId);
    if (ownerLands.length > 0) {
      setSelectedLandId(ownerLands[0].id);
    } else {
      setSelectedLandId('');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedOwnerId('');
    if (lands.length > 0) {
      setSelectedLandId(lands[0].id);
    }
  };

  const selectedLand = useMemo(
    () => filteredLands.find(l => l.id === selectedLandId) || null,
    [filteredLands, selectedLandId]
  );

  const selectedOwner = useMemo(() => {
    if (selectedLand) {
      const oid = selectedLand.ownerId || selectedLand.farmerId;
      return oid ? ownerMap.get(oid) : undefined;
    }
    if (selectedOwnerId) {
      return ownerMap.get(selectedOwnerId);
    }
    return undefined;
  }, [selectedLand, selectedOwnerId, ownerMap]);

  const selectedWaterSource = useMemo(() => {
    if (!selectedLand?.waterSourceId) return undefined;
    return waterSources.find(w => w.id === selectedLand.waterSourceId);
  }, [selectedLand, waterSources]);

  const hasActiveFilter = Boolean(selectedOwnerId || searchQuery.trim());

  return (
    <div className="space-y-5">
      {/* نوار انتخاب باغدار و باغ (در نسخه چاپی A4 مخفی می‌شود) */}
      <section className="bg-white rounded-3xl border border-gray-200/90 p-4 sm:p-5 space-y-4 no-print print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-emerald-50 text-emerald-800 rounded-xl shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-gray-900 truncate">
                جستجو و انتخاب پرونده باغی
              </h2>
              <div className="flex items-center gap-2 text-xs text-gray-500 font-bold tabular-nums">
                <span>{toPersianNumbers(owners.length)} باغدار</span>
                <span aria-hidden="true">·</span>
                <span>{toPersianNumbers(lands.length)} قطعه باغ ثبت‌شده</span>
              </div>
            </div>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="self-start sm:self-auto px-3 py-1.5 rounded-xl text-xs font-bold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200/80 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>نمایش همه</span>
            </button>
          )}
        </div>

        {/* ردیف ۱: دو انتخاب‌گر هم‌اندازه برای باغدار و قطعه باغ */}
        <div className={`grid grid-cols-1 ${isFarmer ? 'sm:grid-cols-1' : 'sm:grid-cols-2'} gap-3`}>
          {!isFarmer && (
            <div className="space-y-1.5">
              <label
                htmlFor="dossier-owner-select"
                className="text-xs font-black text-gray-700 flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                <span>انتخاب باغدار (مالک)</span>
              </label>
              <select
                id="dossier-owner-select"
                value={selectedOwnerId}
                onChange={e => handleOwnerChange(e.target.value)}
                className="w-full h-11 px-3.5 bg-gray-50 hover:bg-white focus:bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 transition"
              >
                <option value="">
                  همه باغداران ({toPersianNumbers(filteredOwners.length)} نفر)
                </option>
                {filteredOwners.map(owner => {
                  const count = ownerLandCounts.get(owner.id) || 0;
                  return (
                    <option key={owner.id} value={owner.id}>
                      {owner.name} — {toPersianNumbers(count)} باغ
                      {owner.mobile ? ` (${toPersianNumbers(owner.mobile)})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="dossier-land-select"
              className="text-xs font-black text-gray-700 flex items-center gap-1.5"
            >
              <Trees className="w-3.5 h-3.5 text-emerald-700" />
              <span>انتخاب باغ (قطعه)</span>
            </label>
            <select
              id="dossier-land-select"
              value={selectedLandId}
              onChange={e => setSelectedLandId(e.target.value)}
              disabled={filteredLands.length === 0}
              className="w-full h-11 px-3.5 bg-gray-50 hover:bg-white focus:bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {filteredLands.length === 0 ? (
                <option value="">باغی برای نمایش یافت نشد</option>
              ) : (
                filteredLands.map(land => {
                  const landOwner = ownerMap.get(land.ownerId || land.farmerId || '');
                  const area = land.areaHectares || land.area || 0;
                  return (
                    <option key={land.id} value={land.id}>
                      {land.name || land.title} — {toPersianNumbers(area)} هکتار
                      {!selectedOwnerId && landOwner ? ` (${landOwner.name})` : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>
        </div>

        {/* ردیف ۲: جستجوی سریع مستقل */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="جستجوی سریع نام باغدار، شماره موبایل، نام باغ یا رقم پسته..."
            className="w-full h-11 pr-10 pl-10 bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-800 placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1.5 text-gray-400 hover:text-gray-700 absolute left-2 top-1/2 -translate-y-1/2 rounded-lg transition"
              title="پاک کردن جستجو"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* جابه‌جایی سریع بین باغات (در صورت وجود بیش از یک باغ در لیست) */}
        {filteredLands.length > 1 && (
          <div className="pt-1">
            <div className="text-[11px] font-bold text-gray-500 mb-2">
              {selectedOwnerId && selectedOwner
                ? `باغات ${selectedOwner.name} (${toPersianNumbers(filteredLands.length)} قطعه):`
                : `دسترسی سریع به باغات (${toPersianNumbers(filteredLands.length)} قطعه):`}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
              {filteredLands.map(land => {
                const isSelected = land.id === selectedLandId;
                const landOwner = ownerMap.get(land.ownerId || land.farmerId || '');
                const area = land.areaHectares || land.area || 0;
                return (
                  <button
                    key={land.id}
                    type="button"
                    onClick={() => setSelectedLandId(land.id)}
                    className={`w-full text-right px-3 py-2.5 rounded-xl border transition flex flex-col gap-0.5 min-w-0 ${
                      isSelected
                        ? 'bg-emerald-700 border-emerald-700 text-white shadow-xs'
                        : 'bg-gray-50/80 border-gray-200 text-gray-800 hover:bg-emerald-50/70 hover:border-emerald-300'
                    }`}
                  >
                    <span className="text-xs font-black truncate w-full">
                      {land.name || land.title}
                    </span>
                    <span
                      className={`text-[11px] font-medium truncate w-full tabular-nums ${
                        isSelected ? 'text-emerald-100' : 'text-gray-500'
                      }`}
                    >
                      {toPersianNumbers(area)} هکتار
                      {!selectedOwnerId && landOwner ? ` · ${landOwner.name}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* نمایش گزارش کامل و قابل چاپ پرونده باغ انتخاب‌شده */}
      {selectedLand ? (
        <LandDossierModal
          key={selectedLand.id}
          embedded
          land={selectedLand}
          owner={selectedOwner}
          waterSource={selectedWaterSource}
          visits={visits}
          tasks={tasks}
          labAnalyses={labAnalyses}
          user={user}
          onEditLand={onEditLand}
        />
      ) : (
        <div className="bg-white rounded-3xl border border-gray-200 p-8 sm:p-12 text-center space-y-3 no-print">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            {lands.length === 0 ? <Trees className="w-6 h-6" /> : <MapPin className="w-6 h-6" />}
          </div>

          {lands.length === 0 ? (
            <>
              <h3 className="text-sm sm:text-base font-black text-gray-900">
                هنوز هیچ باغی در سامانه ثبت نشده است
              </h3>
              <p className="text-xs text-gray-500 font-bold max-w-md mx-auto leading-relaxed">
                پس از ثبت مشخصات باغدار و قطعه باغ، شناسنامه فنی و پرونده جامع قابل چاپ هر باغ به‌صورت خودکار در این بخش در دسترس خواهد بود.
              </p>
              {!isFarmer && onNavigateToArazi && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onNavigateToArazi}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition whitespace-nowrap"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>ثبت اولین باغ و باغدار</span>
                  </button>
                </div>
              )}
            </>
          ) : selectedOwnerId && selectedOwner && !searchQuery.trim() ? (
            <>
              <h3 className="text-sm sm:text-base font-black text-gray-900">
                برای «{selectedOwner.name}» هنوز قطعه باغی ثبت نشده است
              </h3>
              <p className="text-xs text-gray-500 font-bold max-w-md mx-auto leading-relaxed">
                می‌توانید باغدار دیگری را انتخاب کنید یا از بخش مدیریت باغات، یک قطعه باغ جدید به نام این مالک ثبت نمایید.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-black transition whitespace-nowrap"
                >
                  نمایش همه باغات
                </button>
                {!isFarmer && onNavigateToArazi && (
                  <button
                    type="button"
                    onClick={onNavigateToArazi}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition whitespace-nowrap"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>ثبت باغ جدید</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h3 className="text-sm sm:text-base font-black text-gray-900">
                پرونده‌ای مطابق با جستجوی شما پیدا نشد
              </h3>
              <p className="text-xs text-gray-500 font-bold max-w-md mx-auto leading-relaxed">
                عبارت جستجو یا فیلتر باغدار را تغییر دهید تا لیست باغات نمایش داده شود.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>پاک کردن فیلترها</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default DossierTab;
