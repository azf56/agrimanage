import React, { useState, useEffect, useMemo } from 'react';
import {
  getTodayJalali,
  PERSIAN_MONTHS,
  PERSIAN_WEEKDAYS_SHORT,
  getJalaliMonthDays,
  getFirstWeekdayOfJalaliMonth,
  jalaliToISODate,
  toPersianNumbers,
  formatJalali
} from '../jalaliDate';
import {
  fetchAgriWeather,
  recomputeWeatherWithThresholds,
  getDayStatusForFilter,
  evaluateTaskWeather,
  fetchWeatherThresholds,
  saveWeatherThresholds,
  WeatherData,
  PRESET_PISTACHIO_REGIONS,
  PISTACHIO_CULTIVAR_PRESETS,
  CALENDAR_FILTER_OPTIONS,
  OPERATION_TYPE_LABELS,
  DailyWeatherForecast,
  AgriWeatherAlert
} from '../weatherService';
import {
  Land,
  Visit,
  Task,
  CalendarOperationFilter,
  AgroClimateThresholds,
  DEFAULT_AGRO_THRESHOLDS
} from '../types';
import {
  Sun,
  CloudSun,
  Cloud,
  CloudRain,
  CloudLightning,
  Snowflake,
  Wind,
  Calendar as CalendarIcon,
  ChevronRight,
  ChevronLeft,
  Droplets,
  Thermometer,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  RotateCw,
  MapPin,
  CheckCircle2,
  ArrowUpRight,
  SlidersHorizontal,
  Snowflake as ChillIcon,
  Sprout,
  Scissors,
  SprayCan,
  Check,
  Clock
} from 'lucide-react';

interface JalaliWeatherCalendarProps {
  lands?: Land[];
  visits?: Visit[];
  tasks?: Task[];
  onSelectDate?: (jalaliStr: string) => void;
  mode?: 'full' | 'forecastOnly';
  onOpenFullWeather?: () => void;
  thresholds?: AgroClimateThresholds;
  onSaveThresholds?: (next: AgroClimateThresholds) => Promise<{ success: boolean; error?: string }>;
  canEditThresholds?: boolean;
  authToken?: string | null;
}

export const JalaliWeatherCalendar: React.FC<JalaliWeatherCalendarProps> = ({
  lands = [],
  visits = [],
  tasks = [],
  onSelectDate,
  mode = 'full',
  onOpenFullWeather,
  thresholds: propThresholds,
  onSaveThresholds,
  canEditThresholds = false,
  authToken = null
}) => {
  const today = getTodayJalali();
  const [viewYear, setViewYear] = useState<number>(today.year);
  const [viewMonth, setViewMonth] = useState<number>(today.month);
  const [selectedDay, setSelectedDay] = useState<number>(today.day);
  const [selectedForecast, setSelectedForecast] = useState<DailyWeatherForecast | null>(null);
  const [activeFilter, setActiveFilter] = useState<CalendarOperationFilter>('all');

  // Local mirror of thresholds (loaded from DB when propThresholds not supplied)
  const [localThresholds, setLocalThresholds] = useState<AgroClimateThresholds>(
    propThresholds || DEFAULT_AGRO_THRESHOLDS
  );
  const effectiveThresholds = propThresholds || localThresholds;

  // Expandable climate threshold & cultivar editor
  const [showThresholdDrawer, setShowThresholdDrawer] = useState(false);
  const [draftThresholds, setDraftThresholds] = useState<AgroClimateThresholds>(effectiveThresholds);
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [thresholdFeedback, setThresholdFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Active Station Location
  const [selectedLocation, setSelectedLocation] = useState<{ name: string; lat: number; lng: number }>({
    name: lands[0]?.name ? `باغ: ${lands[0].name}` : PRESET_PISTACHIO_REGIONS[0].name,
    lat: Number(lands[0]?.latitude) || PRESET_PISTACHIO_REGIONS[0].lat,
    lng: Number(lands[0]?.longitude) || PRESET_PISTACHIO_REGIONS[0].lng
  });

  const [rawWeatherData, setRawWeatherData] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState<boolean>(true);

  useEffect(() => {
    if (propThresholds) {
      setLocalThresholds(propThresholds);
      setDraftThresholds(propThresholds);
    } else {
      fetchWeatherThresholds(authToken).then(t => {
        setLocalThresholds(t);
        setDraftThresholds(t);
      });
    }
  }, [propThresholds, authToken]);

  const loadWeather = async (lat: number, lng: number, name: string) => {
    setLoadingWeather(true);
    try {
      const data = await fetchAgriWeather(lat, lng, name, effectiveThresholds);
      setRawWeatherData(data);
    } catch (e) {
      console.error('Weather load error:', e);
    } finally {
      setLoadingWeather(false);
    }
  };

  useEffect(() => {
    loadWeather(selectedLocation.lat, selectedLocation.lng, selectedLocation.name);
  }, [selectedLocation.lat, selectedLocation.lng]);

  // Instant reactive recomputation when thresholds change
  const weatherData = useMemo(() => {
    if (!rawWeatherData) return null;
    return recomputeWeatherWithThresholds(rawWeatherData, effectiveThresholds);
  }, [rawWeatherData, effectiveThresholds]);

  // Keep selectedForecast synced to recomputed daily item
  useEffect(() => {
    if (!weatherData?.daily?.length) {
      setSelectedForecast(null);
      return;
    }
    const targetIso = jalaliToISODate({ year: viewYear, month: viewMonth, day: selectedDay });
    const matched = weatherData.daily.find(d => d.date === targetIso);
    setSelectedForecast(matched || weatherData.daily[0]);
  }, [weatherData, viewYear, viewMonth, selectedDay]);

  const handleSaveDraftThresholds = async (next: AgroClimateThresholds) => {
    setSavingThresholds(true);
    setThresholdFeedback(null);
    const res = onSaveThresholds
      ? await onSaveThresholds(next)
      : await saveWeatherThresholds(next, authToken);

    setSavingThresholds(false);
    if (res.success) {
      const saved = next;
      setLocalThresholds(saved);
      setDraftThresholds(saved);
      setThresholdFeedback({ type: 'success', text: 'آستانه‌های اقلیمی در پایگاه‌داده ذخیره و اعمال شد.' });
    } else {
      setThresholdFeedback({ type: 'error', text: res.error || 'خطا در ذخیره تنظیمات در پایگاه‌داده.' });
    }
  };

  const handlePresetQuickSelect = async (presetId: string) => {
    const preset = PISTACHIO_CULTIVAR_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    const next: AgroClimateThresholds = {
      ...effectiveThresholds,
      cultivarPreset: preset.id,
      chillingTargetHours: preset.id === 'custom' ? draftThresholds.chillingTargetHours : preset.targetHours
    };
    setDraftThresholds(next);
    if (canEditThresholds) {
      await handleSaveDraftThresholds(next);
    } else {
      setLocalThresholds(next);
    }
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear(viewYear - 1);
      setViewMonth(12);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear(viewYear + 1);
      setViewMonth(1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(today.year);
    setViewMonth(today.month);
    setSelectedDay(today.day);
  };

  const renderWeatherIcon = (iconType: string, className = 'w-4 h-4') => {
    switch (iconType) {
      case 'sun':
        return <Sun className={`${className} text-amber-500`} />;
      case 'cloud-sun':
        return <CloudSun className={`${className} text-amber-500`} />;
      case 'cloud':
        return <Cloud className={`${className} text-gray-400`} />;
      case 'cloud-rain':
        return <CloudRain className={`${className} text-sky-600`} />;
      case 'cloud-lightning':
        return <CloudLightning className={`${className} text-purple-600`} />;
      case 'snowflake':
        return <Snowflake className={`${className} text-sky-500`} />;
      case 'wind':
        return <Wind className={`${className} text-emerald-600`} />;
      default:
        return <Sun className={`${className} text-amber-500`} />;
    }
  };

  const getStatusStyles = (status: string) => {
    switch (status) {
      case 'optimal':
        return {
          dot: 'bg-emerald-600',
          badge: 'bg-emerald-100 text-emerald-800',
          card: 'bg-emerald-50/80 border-emerald-200 text-emerald-950',
          text: 'text-emerald-700'
        };
      case 'moderate':
        return {
          dot: 'bg-amber-500',
          badge: 'bg-amber-100 text-amber-800',
          card: 'bg-amber-50/80 border-amber-200 text-amber-950',
          text: 'text-amber-700'
        };
      default:
        return {
          dot: 'bg-rose-600',
          badge: 'bg-rose-100 text-rose-800',
          card: 'bg-rose-50/80 border-rose-200 text-rose-950',
          text: 'text-rose-700'
        };
    }
  };

  const getAlertStyle = (severity: AgriWeatherAlert['severity']) => {
    if (severity === 'critical') return 'bg-rose-50 border-rose-200 text-rose-900';
    if (severity === 'warning') return 'bg-amber-50 border-amber-200 text-amber-900';
    if (severity === 'favorable') return 'bg-emerald-50 border-emerald-200 text-emerald-900';
    return 'bg-sky-50 border-sky-200 text-sky-900';
  };

  const daysInMonth = getJalaliMonthDays(viewYear, viewMonth);
  const startWeekday = getFirstWeekdayOfJalaliMonth(viewYear, viewMonth);

  const forecastMap: Record<string, DailyWeatherForecast> = {};
  if (weatherData?.daily) {
    weatherData.daily.forEach(f => {
      forecastMap[f.date] = f;
    });
  }

  const getActivitiesForJalaliDay = (day: number) => {
    const formatted = formatJalali({ year: viewYear, month: viewMonth, day }, true);
    const dayVisits = visits.filter(v => v.visitDate === formatted);
    const dayTasks = tasks.filter(t => t.dueDate === formatted);
    return { visits: dayVisits, tasks: dayTasks };
  };

  // Upcoming 16-day task conflicts count for summary visibility
  const upcomingTaskConflicts = useMemo(() => {
    if (!weatherData?.daily?.length) return 0;
    return tasks.filter(t => {
      if (t.farmerDone) return false;
      const evalRes = evaluateTaskWeather(t, weatherData.daily, effectiveThresholds);
      return evalRes.inForecastWindow && evalRes.hasConflict;
    }).length;
  }, [tasks, weatherData, effectiveThresholds]);

  // =========================================================================
  // DASHBOARD COMPACT FORECAST STRIP MODE
  // =========================================================================
  if (mode === 'forecastOnly') {
    const selectedEval = selectedForecast ? getDayStatusForFilter(selectedForecast, activeFilter) : null;
    const selectedEvalStyles = selectedEval ? getStatusStyles(selectedEval.status) : null;

    return (
      <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CloudSun className="w-4 h-4 text-emerald-700 shrink-0" />
            <h4 className="font-black text-gray-800 text-xs sm:text-sm truncate">
              پیش‌بینی ۱۶ روزه اقلیم باغات ({selectedLocation.name})
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as CalendarOperationFilter)}
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-2 py-1 font-bold outline-none text-[11px] cursor-pointer"
              title="فیلتر عملیات کشاورزی"
            >
              {CALENDAR_FILTER_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <select
                value={`${selectedLocation.lat},${selectedLocation.lng}`}
                onChange={(e) => {
                  const [lat, lng] = e.target.value.split(',').map(Number);
                  const foundPreset = PRESET_PISTACHIO_REGIONS.find(p => p.lat === lat && p.lng === lng);
                  const foundLand = lands.find(l => Number(l.latitude) === lat && Number(l.longitude) === lng);
                  const name = foundLand ? `باغ: ${foundLand.name || foundLand.title}` : (foundPreset?.name || 'موقعیت انتخابی');
                  setSelectedLocation({ lat, lng, name });
                }}
                className="bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 rounded-lg px-2.5 py-1 font-bold outline-none text-xs focus:ring-1 focus:ring-emerald-700 cursor-pointer max-w-[175px]"
              >
                <optgroup label="باغات ثبت شده">
                  {lands.filter(l => l.latitude && l.longitude).map(l => (
                    <option key={l.id} value={`${l.latitude},${l.longitude}`}>
                      {l.name || l.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="ایستگاه‌های اصلی اقلیم پسته">
                  {PRESET_PISTACHIO_REGIONS.map((region, idx) => (
                    <option key={idx} value={`${region.lat},${region.lng}`}>
                      {region.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              type="button"
              onClick={() => loadWeather(selectedLocation.lat, selectedLocation.lng, selectedLocation.name)}
              disabled={loadingWeather}
              className="p-1.5 text-gray-400 hover:text-emerald-700 hover:bg-gray-100 rounded-lg transition"
              title="بروزرسانی پیش‌بینی"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
            </button>

            {onOpenFullWeather && (
              <button
                type="button"
                onClick={onOpenFullWeather}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 whitespace-nowrap"
              >
                <span>تقویم و هواشناسی کامل</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {loadingWeather ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-gray-400 font-bold">
            <RotateCw className="w-4 h-4 animate-spin text-emerald-700" />
            <span>در حال دریافت پیش‌بینی ۱۶ روزه و نیاز سرمایی...</span>
          </div>
        ) : weatherData?.daily && weatherData.daily.length > 0 ? (
          <>
            <div className="flex gap-2.5 overflow-x-auto pb-2 custom-scrollbar">
              {weatherData.daily.map((item, idx) => {
                const isSelected = selectedForecast?.date === item.date;
                const dayStatus = getDayStatusForFilter(item, activeFilter);
                const styles = getStatusStyles(dayStatus.status);
                const hasCritical = item.dailyAlerts.some(a => a.severity === 'critical');

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedForecast(item)}
                    className={`min-w-[118px] p-3 rounded-xl border transition text-center flex flex-col items-center gap-1.5 relative ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700'
                        : 'border-gray-100 hover:border-gray-300 bg-gray-50/50 hover:bg-white'
                    }`}
                  >
                    {hasCritical && (
                      <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-rose-600" title="هشدار اقلیمی حاد" />
                    )}
                    <span className="text-xs font-bold text-gray-700 tabular-nums">{item.jalaliDateStr}</span>
                    {renderWeatherIcon(item.weatherIconType, 'w-5 h-5')}

                    <div className="text-xs font-bold text-gray-900 font-mono tabular-nums">
                      {toPersianNumbers(item.tempMax)}° / {toPersianNumbers(item.tempMin)}°
                    </div>

                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md max-w-full truncate ${styles.badge}`}>
                      {dayStatus.label.split('(')[0].trim()}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedForecast && selectedEval && selectedEvalStyles && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-gray-100 text-[11px] text-gray-600">
                <div className="flex flex-wrap items-center gap-2 font-bold">
                  <span className="text-gray-900 font-mono tabular-nums">{selectedForecast.jalaliDateStr}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedForecast.weatherDescription}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">باد {toPersianNumbers(selectedForecast.windSpeedMax)} km/h</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">بارش {toPersianNumbers(selectedForecast.precipitationProbability)}%</span>
                  {selectedForecast.dailyAlerts[0] && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {selectedForecast.dailyAlerts[0].title}
                      </span>
                    </>
                  )}
                </div>
                <span className={`font-black ${selectedEvalStyles.text}`}>
                  {selectedEval.label}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="py-6 text-center text-xs text-gray-400">
            اطلاعات پیش‌بینی ۱۶ روزه در دسترس نیست.
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // FULL PISTACHIO AGRO-CLIMATIC CALENDAR MODE
  // =========================================================================
  const selectedDayStatus = selectedForecast ? getDayStatusForFilter(selectedForecast, activeFilter) : null;

  return (
    <div className="space-y-5">
      {/* 1. Header Strip: Date, Station Selector, Telemetry & Chilling Summary Trigger */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 md:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-black text-gray-800">
              <CalendarIcon className="w-4 h-4 text-emerald-700" />
              <span>{today.weekdayName}، {toPersianNumbers(today.day)} {today.monthName} {toPersianNumbers(today.year)}</span>
            </div>

            <div className="h-4 w-px bg-gray-200 hidden sm:block" />

            <div className="flex items-center gap-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
              <span className="text-gray-500 font-medium">ایستگاه:</span>
              <select
                value={`${selectedLocation.lat},${selectedLocation.lng}`}
                onChange={(e) => {
                  const [lat, lng] = e.target.value.split(',').map(Number);
                  const foundPreset = PRESET_PISTACHIO_REGIONS.find(p => p.lat === lat && p.lng === lng);
                  const foundLand = lands.find(l => Number(l.latitude) === lat && Number(l.longitude) === lng);
                  const name = foundLand ? `باغ: ${foundLand.name || foundLand.title}` : (foundPreset?.name || 'موقعیت انتخابی');
                  setSelectedLocation({ lat, lng, name });
                }}
                className="bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 rounded-lg px-2.5 py-1 font-bold outline-none text-xs focus:ring-1 focus:ring-emerald-700 cursor-pointer"
              >
                <optgroup label="باغات ثبت شده">
                  {lands.filter(l => l.latitude && l.longitude).map(l => (
                    <option key={l.id} value={`${l.latitude},${l.longitude}`}>
                      {l.name || l.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="ایستگاه‌های اصلی اقلیم پسته">
                  {PRESET_PISTACHIO_REGIONS.map((region, idx) => (
                    <option key={idx} value={`${region.lat},${region.lng}`}>
                      {region.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {loadingWeather ? (
              <div className="flex items-center gap-2 text-gray-400 py-1">
                <RotateCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                <span>در حال دریافت داده‌های ساعتی و اقلیمی...</span>
              </div>
            ) : weatherData?.current ? (
              <div className="flex flex-wrap items-center gap-3 text-gray-600">
                <div className="flex items-center gap-1.5">
                  {renderWeatherIcon(weatherData.current.weatherIconType, 'w-5 h-5')}
                  <span className="text-base font-black text-gray-900 font-mono">
                    {toPersianNumbers(weatherData.current.temperature)}°
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium hidden sm:inline">
                    {weatherData.current.weatherDescription}
                  </span>
                </div>

                <div className="flex items-center gap-1 text-gray-700 font-medium" title="سرعت باد لحظه‌ای">
                  <Wind className="w-3.5 h-3.5 text-gray-400" />
                  <strong className="font-mono text-gray-900">{toPersianNumbers(weatherData.current.windSpeed)}</strong>
                  <span className="text-[10px] text-gray-400">km/h</span>
                </div>

                <div className="flex items-center gap-1 text-gray-700 font-medium hidden md:flex" title="رطوبت نسبی">
                  <Droplets className="w-3.5 h-3.5 text-gray-400" />
                  <strong className="font-mono text-gray-900">{toPersianNumbers(weatherData.current.relativeHumidity)}%</strong>
                </div>

                {upcomingTaskConflicts > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {toPersianNumbers(upcomingTaskConflicts)} دستورالعمل دارای مغایرت اقلیمی
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDraftThresholds(effectiveThresholds);
                    setThresholdFeedback(null);
                    setShowThresholdDrawer(!showThresholdDrawer);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-black transition ${
                    showThresholdDrawer
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>آستانه‌ها و نیاز سرمایی</span>
                </button>

                <button
                  type="button"
                  onClick={() => loadWeather(selectedLocation.lat, selectedLocation.lng, selectedLocation.name)}
                  disabled={loadingWeather}
                  className="p-1.5 text-gray-400 hover:text-emerald-700 hover:bg-gray-100 rounded-lg transition"
                  title="بروزرسانی وضعیت هوا"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Operation Type Segmented Filter Grid */}
        <div className="pt-3 border-t border-gray-100">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 bg-gray-100 p-1.5 rounded-2xl">
            {CALENDAR_FILTER_OPTIONS.map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveFilter(opt.id)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-[11px] font-black transition text-center flex items-center justify-center gap-1.5 ${
                  activeFilter === opt.id
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-white/70'
                }`}
              >
                {opt.id === 'spraying' && <SprayCan className="w-3.5 h-3.5 shrink-0" />}
                {opt.id === 'irrigation' && <Droplets className="w-3.5 h-3.5 shrink-0" />}
                {opt.id === 'nutrition' && <Sprout className="w-3.5 h-3.5 shrink-0" />}
                {opt.id === 'pruning_winter' && <Scissors className="w-3.5 h-3.5 shrink-0" />}
                {opt.id === 'climate_risk' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Expandable Chilling Hours & Regional Climate Thresholds Drawer (DB-Persisted) */}
      {(showThresholdDrawer || (weatherData?.chillingSummary && weatherData.chillingSummary.combined30DayHours > 0)) && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 md:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-sky-50 text-sky-700 rounded-xl border border-sky-100">
                <ChillIcon className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-gray-900">
                  پایش ساعات نیاز سرمایی پسته (دمای ≤ {toPersianNumbers(effectiveThresholds.chillingMaxTemp)}°C) و آستانه‌های منطقه
                </h4>
                <p className="text-[11px] text-gray-500 font-bold mt-0.5">
                  {weatherData?.chillingSummary?.statusLabel || 'محاسبه ساعتی از ۱۴ روز گذشته و ۱۶ روز آینده'}
                </p>
              </div>
            </div>

            {weatherData?.chillingSummary && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="bg-sky-50 border border-sky-200 text-sky-900 px-2.5 py-1 rounded-lg font-mono">
                  ۱۴ روز اخیر: {toPersianNumbers(weatherData.chillingSummary.past14DaysHours)} ساعت
                  <span className="text-sky-600 text-[10px] mr-1">
                    (مؤثر {toPersianNumbers(weatherData.chillingSummary.past14DaysEffectiveHours)})
                  </span>
                </span>
                <span className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1 rounded-lg font-mono">
                  ۱۶ روز پیش‌رو: {toPersianNumbers(weatherData.chillingSummary.forecast16DaysHours)} ساعت
                </span>
                <span className="bg-gray-900 text-white px-2.5 py-1 rounded-lg font-mono">
                  هدف رقم: {toPersianNumbers(weatherData.chillingSummary.combined30DayHours)} / {toPersianNumbers(weatherData.chillingSummary.targetHours)} ساعت ({toPersianNumbers(weatherData.chillingSummary.progressPercent)}%)
                </span>
              </div>
            )}
          </div>

          {weatherData?.chillingSummary && (
            <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
              <div
                className="bg-sky-600 h-full transition-all duration-300"
                style={{ width: `${weatherData.chillingSummary.progressPercent}%` }}
              />
            </div>
          )}

          {/* Quick Cultivar Preset Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {PISTACHIO_CULTIVAR_PRESETS.map(preset => {
              const isActive = effectiveThresholds.cultivarPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetQuickSelect(preset.id)}
                  className={`p-2 rounded-xl border text-right transition ${
                    isActive
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                      : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-white'
                  }`}
                >
                  <div className="text-[11px] font-black flex items-center justify-between">
                    <span className="truncate">{preset.label.split('(')[0].trim()}</span>
                    {isActive && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                  </div>
                  <div className="text-[10px] text-gray-500 font-mono mt-0.5">
                    {preset.id === 'custom' ? `${toPersianNumbers(effectiveThresholds.chillingTargetHours)} ساعت` : preset.note}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detailed Regional Thresholds Editor (Backend Persisted) */}
          {showThresholdDrawer && (
            <div className="pt-3 border-t border-gray-100 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">حداکثر باد سمپاشی (km/h)</label>
                  <input
                    type="number"
                    min={8}
                    max={35}
                    disabled={!canEditThresholds}
                    value={draftThresholds.sprayMaxWind}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', sprayMaxWind: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">سقف دمای سمپاشی (°C)</label>
                  <input
                    type="number"
                    min={24}
                    max={44}
                    disabled={!canEditThresholds}
                    value={draftThresholds.sprayMaxTemp}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', sprayMaxTemp: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">هشدار سرمای بهاره (°C)</label>
                  <input
                    type="number"
                    step={0.5}
                    min={-5}
                    max={8}
                    disabled={!canEditThresholds}
                    value={draftThresholds.frostWarningTemp}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', frostWarningTemp: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">تنش گرمای پسته (°C)</label>
                  <input
                    type="number"
                    min={32}
                    max={48}
                    disabled={!canEditThresholds}
                    value={draftThresholds.heatStressTemp}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', heatStressTemp: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">سقف دمای سرمایی (°C)</label>
                  <input
                    type="number"
                    step={0.1}
                    min={2}
                    max={12}
                    disabled={!canEditThresholds}
                    value={draftThresholds.chillingMaxTemp}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', chillingMaxTemp: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-600 block mb-1">هدف نیاز سرمایی (ساعت)</label>
                  <input
                    type="number"
                    min={200}
                    max={1500}
                    step={50}
                    disabled={!canEditThresholds}
                    value={draftThresholds.chillingTargetHours}
                    onChange={e => setDraftThresholds({ ...draftThresholds, cultivarPreset: 'custom', chillingTargetHours: Number(e.target.value) })}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold text-xs disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11px] font-bold">
                  {thresholdFeedback ? (
                    <span className={thresholdFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-700'}>
                      {thresholdFeedback.text}
                    </span>
                  ) : !canEditThresholds ? (
                    <span className="text-gray-500">تغییر دائمی آستانه‌های منطقه فقط توسط کارشناس یا مدیر سامانه ذخیره می‌شود.</span>
                  ) : (
                    <span className="text-gray-500">تنظیمات در پایگاه‌داده مرکزی ذخیره شده و برای کل باغات و دستورالعمل‌ها اعمال می‌شود.</span>
                  )}
                </div>

                {canEditThresholds && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveDraftThresholds({ ...DEFAULT_AGRO_THRESHOLDS })}
                      disabled={savingThresholds}
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-bold"
                    >
                      بازنشانی استاندارد
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveDraftThresholds(draftThresholds)}
                      disabled={savingThresholds}
                      className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-black flex items-center gap-1.5"
                    >
                      {savingThresholds && <RotateCw className="w-3.5 h-3.5 animate-spin" />}
                      <span>ذخیره آستانه‌ها در دیتابیس</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Main Two-Column View: Calendar Matrix (Left 7/12) + Comprehensive Day Panel (Right 5/12) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-7 bg-white p-5 md:p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <h3 className="font-black text-gray-900 text-sm md:text-base">
                {PERSIAN_MONTHS[viewMonth - 1]} {toPersianNumbers(viewYear)}
              </h3>
              <span className="text-[11px] text-gray-400 font-medium hidden sm:inline">
                ({CALENDAR_FILTER_OPTIONS.find(o => o.id === activeFilter)?.label})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoToday}
                className="bg-gray-100 hover:bg-emerald-50 hover:text-emerald-800 text-gray-700 font-bold px-2.5 py-1 rounded-lg text-xs transition"
              >
                امروز
              </button>

              <div className="flex items-center border border-gray-200 rounded-lg bg-gray-50/50 p-0.5">
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 hover:bg-white rounded text-gray-600 hover:text-gray-900 transition"
                  title="ماه بعد"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 hover:bg-white rounded text-gray-600 hover:text-gray-900 transition"
                  title="ماه قبل"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-gray-500 py-1">
            {PERSIAN_WEEKDAYS_SHORT.map((wd, i) => (
              <div key={i} className={`py-1 ${i === 6 ? 'text-rose-600' : ''}`}>
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: startWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[60px] rounded-xl bg-gray-50/40" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const isToday = viewYear === today.year && viewMonth === today.month && dayNum === today.day;
              const isSelected = dayNum === selectedDay;

              const isoDate = jalaliToISODate({ year: viewYear, month: viewMonth, day: dayNum });
              const dayForecast = forecastMap[isoDate];
              const dayStatus = dayForecast ? getDayStatusForFilter(dayForecast, activeFilter) : null;
              const statusStyle = dayStatus ? getStatusStyles(dayStatus.status) : null;
              const { visits: dayVisits, tasks: dayTasks } = getActivitiesForJalaliDay(dayNum);
              const hasActivities = dayVisits.length > 0 || dayTasks.length > 0;

              const dayHasTaskConflict =
                dayForecast &&
                dayTasks.some(
                  t => !t.farmerDone && evaluateTaskWeather(t, weatherData?.daily || [], effectiveThresholds).hasConflict
                );

              return (
                <button
                  key={`day-${dayNum}`}
                  type="button"
                  onClick={() => {
                    setSelectedDay(dayNum);
                    if (dayForecast) setSelectedForecast(dayForecast);
                    const formatted = formatJalali({ year: viewYear, month: viewMonth, day: dayNum });
                    if (onSelectDate) onSelectDate(formatted);
                  }}
                  className={`min-h-[60px] p-2 rounded-xl border text-right transition flex flex-col justify-between relative group ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700'
                      : dayHasTaskConflict
                      ? 'border-rose-300 bg-rose-50/30 hover:bg-rose-50/60'
                      : isToday
                      ? 'border-emerald-300 bg-emerald-50/30'
                      : 'border-gray-100 hover:border-gray-300 bg-white hover:bg-gray-50/80'
                  }`}
                >
                  <div className="flex justify-between items-start w-full">
                    <span className={`text-xs font-bold leading-none ${
                      isToday
                        ? 'text-emerald-800 font-black'
                        : isSelected
                        ? 'text-emerald-950 font-black'
                        : 'text-gray-800'
                    }`}>
                      {toPersianNumbers(dayNum)}
                    </span>

                    {dayForecast && (
                      <div className="opacity-85 group-hover:opacity-100 transition">
                        {renderWeatherIcon(dayForecast.weatherIconType, 'w-3.5 h-3.5')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between w-full mt-1">
                    {dayForecast && statusStyle ? (
                      <span
                        className={`w-2 h-2 rounded-full ${statusStyle.dot}`}
                        title={dayStatus?.label}
                      />
                    ) : (
                      <span className="w-2 h-2" />
                    )}

                    <div className="flex items-center gap-1">
                      {dayHasTaskConflict && (
                        <AlertTriangle className="w-3 h-3 text-rose-600" title="مغایرت آب‌وهوا با دستورالعمل این روز" />
                      )}
                      {hasActivities && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-gray-600"
                          title={`${dayVisits.length + dayTasks.length} برنامه باغبانی`}
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 text-[11px] text-gray-500 font-medium">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span>مساعد</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>احتیاط / مشروط</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>نامناسب / ممنوع</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-gray-600" />
                <span>برنامه ثبت‌شده</span>
              </span>
              <span className="flex items-center gap-1 text-rose-700 font-bold">
                <AlertTriangle className="w-3 h-3" />
                <span>تداخل دستورالعمل</span>
              </span>
            </div>
            <span className="text-gray-400 hidden md:inline">انتخاب روز برای تحلیل عملیات</span>
          </div>
        </div>

        {/* 3. Selected Day Comprehensive Details Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                <h4 className="font-black text-gray-900 text-sm">
                  {toPersianNumbers(selectedDay)} {PERSIAN_MONTHS[viewMonth - 1]} {toPersianNumbers(viewYear)}
                </h4>
              </div>
              <span className="text-[10px] font-bold bg-gray-100 text-gray-700 px-2 py-0.5 rounded">
                {viewYear === today.year && viewMonth === today.month && selectedDay === today.day ? 'امروز' : 'تحلیل روز'}
              </span>
            </div>

            {selectedForecast && selectedDayStatus ? (
              <div className="space-y-3.5">
                {/* Summary Bar */}
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="flex items-center gap-2.5">
                    {renderWeatherIcon(selectedForecast.weatherIconType, 'w-6 h-6')}
                    <div>
                      <div className="text-xs font-black text-gray-900">
                        {selectedForecast.weatherDescription}
                      </div>
                      <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                        حداکثر {toPersianNumbers(selectedForecast.tempMax)}° | حداقل {toPersianNumbers(selectedForecast.tempMin)}° | رطوبت {toPersianNumbers(selectedForecast.humidityMin)}–{toPersianNumbers(selectedForecast.humidityMax)}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* Highlighted Decision Card for Active Filter */}
                <div className={`p-3.5 rounded-xl border ${getStatusStyles(selectedDayStatus.status).card}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-black mb-1">
                    <div className="flex items-center gap-1.5">
                      {selectedDayStatus.status === 'optimal' ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      )}
                      <span>{selectedDayStatus.label}</span>
                    </div>
                  </div>
                  <p className="text-[11px] font-medium leading-relaxed">
                    {selectedDayStatus.reason}
                  </p>
                </div>

                {/* Active Daily Alerts (Frost, Heat, Fungal, Psyllid, Pollination, Harvest Aflatoxin) */}
                {selectedForecast.dailyAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-black text-gray-700">هشدارهای تخصصی اقلیم و آفات پسته:</div>
                    {selectedForecast.dailyAlerts.map(alert => (
                      <div key={alert.id} className={`p-2.5 rounded-xl border text-[11px] space-y-0.5 ${getAlertStyle(alert.severity)}`}>
                        <div className="font-black flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{alert.title}</span>
                        </div>
                        <p className="font-medium leading-relaxed opacity-90">{alert.description}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* 4-Operation Decision Matrix */}
                <div className="space-y-2">
                  <div className="text-[11px] font-black text-gray-700">ماتریس تصمیم‌گیری عملیات باغبانی:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(['spraying', 'irrigation', 'nutrition', 'pruning_winter'] as const).map(opKey => {
                      const op = selectedForecast.operations[opKey];
                      const opStyles = getStatusStyles(op.status);
                      return (
                        <div key={opKey} className="p-2.5 rounded-xl border border-gray-100 bg-gray-50/70 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-black text-gray-600">
                              {OPERATION_TYPE_LABELS[opKey]}
                            </span>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${opStyles.dot}`} />
                          </div>
                          <div className={`text-[11px] font-black ${opStyles.text}`}>
                            {op.label}
                          </div>
                          <p className="text-[10px] text-gray-500 leading-snug line-clamp-2" title={op.reason}>
                            {op.reason}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quantitative Telemetry */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 bg-gray-50 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block text-[10px]">حداکثر باد</span>
                    <strong className="text-gray-900 font-bold font-mono text-[11px]">
                      {toPersianNumbers(selectedForecast.windSpeedMax)} km/h
                    </strong>
                  </div>
                  <div className="p-2 bg-gray-50 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block text-[10px]">بارش ({toPersianNumbers(selectedForecast.precipitationProbability)}%)</span>
                    <strong className="text-gray-900 font-bold font-mono text-[11px]">
                      {toPersianNumbers(selectedForecast.precipitationSum)} mm
                    </strong>
                  </div>
                  <div className="p-2 bg-gray-50 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block text-[10px]">تبخیر ET0 / سرما</span>
                    <strong className="text-gray-900 font-bold font-mono text-[11px]">
                      {selectedForecast.evapotranspiration !== undefined ? `${toPersianNumbers(selectedForecast.evapotranspiration)}mm` : '--'} | {toPersianNumbers(selectedForecast.chillingHours)}h
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-gray-400 bg-gray-50 rounded-xl">
                اطلاعات پیش‌بینی ساعتی برای این تاریخ در بازه ۱۶ روزه قرار ندارد.
              </div>
            )}
          </div>

          {/* Activities & Weather Conflict Check for Selected Day */}
          {(() => {
            const { visits: dayVisits, tasks: dayTasks } = getActivitiesForJalaliDay(selectedDay);
            return (
              <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                  <h4 className="font-black text-gray-800 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>برنامه‌ها و هشدار تداخل دستورالعمل‌ها</span>
                  </h4>
                  <span className="text-[10px] font-bold text-gray-500 font-mono">
                    {toPersianNumbers(dayVisits.length + dayTasks.length)} مورد
                  </span>
                </div>

                {dayVisits.length === 0 && dayTasks.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-3 bg-gray-50 rounded-xl">
                    برنامه یا بازدیدی برای این تاریخ ثبت نشده است.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {dayVisits.map(v => (
                      <div key={v.id} className="p-2.5 bg-gray-50 rounded-xl border border-gray-100 text-xs">
                        <div className="font-bold text-gray-800">بازدید گیاه‌پزشکی</div>
                        <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">{v.expertRecommendation || 'بدون توضیحات'}</p>
                      </div>
                    ))}
                    {dayTasks.map(t => {
                      const taskEval = !t.farmerDone && weatherData?.daily
                        ? evaluateTaskWeather(t, weatherData.daily, effectiveThresholds)
                        : null;

                      return (
                        <div
                          key={t.id}
                          className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                            taskEval?.hasConflict
                              ? 'bg-rose-50/70 border-rose-200'
                              : taskEval?.isCaution
                              ? 'bg-amber-50/70 border-amber-200'
                              : 'bg-gray-50 border-gray-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-gray-900">{t.title}</span>
                            {t.farmerDone ? (
                              <span className="text-[10px] font-bold text-emerald-700">انجام‌شده</span>
                            ) : taskEval?.hasConflict ? (
                              <span className="text-[10px] font-black text-rose-700 flex items-center gap-1 shrink-0">
                                <AlertTriangle className="w-3 h-3" /> مغایرت آب‌وهوا
                              </span>
                            ) : taskEval?.isCaution ? (
                              <span className="text-[10px] font-black text-amber-700 flex items-center gap-1 shrink-0">
                                <Clock className="w-3 h-3" /> احتیاط زمانی
                              </span>
                            ) : null}
                          </div>
                          {taskEval && (taskEval.hasConflict || taskEval.isCaution) && (
                            <p className="text-[10px] font-bold text-rose-800 leading-snug">
                              {taskEval.summaryText}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* 4. 16-Day Horizontal Forecast Strip */}
      {weatherData?.daily && weatherData.daily.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-gray-800 text-xs flex items-center gap-2">
              <CloudSun className="w-4 h-4 text-emerald-700" />
              <span>پیش‌بینی ۱۶ روزه بر اساس فیلتر «{CALENDAR_FILTER_OPTIONS.find(o => o.id === activeFilter)?.label}»</span>
            </h4>
            <span className="text-[11px] text-gray-400 font-medium">برای مشاهده تحلیل روی روز کلیک کنید</span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-2 custom-scrollbar">
            {weatherData.daily.map((item, idx) => {
              const isSelected = selectedForecast?.date === item.date;
              const dayStatus = getDayStatusForFilter(item, activeFilter);
              const styles = getStatusStyles(dayStatus.status);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedForecast(item)}
                  className={`min-w-[116px] p-3 rounded-xl border transition text-center flex flex-col items-center gap-1.5 ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700'
                      : 'border-gray-100 hover:border-gray-300 bg-gray-50/50 hover:bg-white'
                  }`}
                >
                  <span className="text-xs font-bold text-gray-700">{item.jalaliDateStr}</span>
                  {renderWeatherIcon(item.weatherIconType, 'w-5 h-5')}

                  <div className="text-xs font-bold text-gray-900 font-mono">
                    {toPersianNumbers(item.tempMax)}° / {toPersianNumbers(item.tempMin)}°
                  </div>

                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md max-w-full truncate ${styles.badge}`}>
                    {dayStatus.label.split('(')[0].trim()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default JalaliWeatherCalendar;
