import React, { useState, useEffect, useMemo } from 'react';
import { Land, Owner, WaterSource, Visit, Task, LabAnalysis, User } from '../types';
import {
  X,
  Printer,
  FileText,
  Trees,
  Users,
  Droplets,
  ClipboardCheck,
  CheckSquare,
  FlaskConical,
  History,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Edit2,
  SlidersHorizontal,
  ShieldAlert,
  Sprout,
  Activity,
  Phone,
  Download
} from 'lucide-react';
import { getTodayJalali, parseJalaliString, toPersianNumbers } from '../jalaliDate';
import { defaultLookupItems } from '../defaultLookups';

const LAB_PARAM_META = new Map(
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

function formatUnitFromTag(tag?: string): string {
  if (!tag) return '';
  const unit = tag.split('|')[0].replace(/^واحد:\s*/i, '').trim();
  return unit === '-' ? '' : unit;
}

function getMergedAnalysisMaps(a: LabAnalysis) {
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

function buildExtraParamsText(
  map: Record<string, string | number>,
  excludeKeys: Set<string>
): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(map)) {
    if (excludeKeys.has(k) || v === undefined || v === null || String(v).trim() === '') continue;
    const meta = LAB_PARAM_META.get(k);
    const unit = formatUnitFromTag(meta?.tag);
    parts.push(`${meta?.title || k}: ${v}${unit ? ` ${unit}` : ''}`);
  }
  return parts.join(' | ');
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface LandDossierModalProps {
  land: Land;
  owner?: Owner;
  waterSource?: WaterSource;
  visits: Visit[];
  tasks: Task[];
  labAnalyses: LabAnalysis[];
  user: User | null;
  onClose?: () => void;
  onEditLand?: (land: Land) => void;
  embedded?: boolean;
}

interface TimelineEntry {
  id: string;
  type: 'visit' | 'task' | 'analysis';
  date: string;
  sortKey: number;
  title: string;
  subtitle?: string;
  description?: string;
  statusLabel: string;
  statusTone: 'emerald' | 'amber' | 'rose' | 'blue';
}

function getJalaliSortKey(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = parseJalaliString(dateStr);
  if (!parsed) return 0;
  return parsed.year * 10000 + parsed.month * 100 + parsed.day;
}

export const LandDossierModal: React.FC<LandDossierModalProps> = ({
  land,
  owner,
  waterSource,
  visits,
  tasks,
  labAnalyses,
  user,
  onClose,
  onEditLand,
  embedded = false
}) => {
  const isFarmer = user?.role === 'farmer';
  const [timelineFilter, setTimelineFilter] = useState<'all' | 'visit' | 'task' | 'analysis'>('all');
  const [showPrintOptions, setShowPrintOptions] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  // بخش‌های قابل انتخاب برای نمایش و چاپ
  const [sections, setSections] = useState({
    priorHistory: true,
    timeline: true,
    visits: true,
    tasks: true,
    analyses: true
  });

  // فعال‌سازی حالت چاپ اختصاصی پرونده روی body (برای هر دو حالت مودال و صفحه اختصاصی)
  useEffect(() => {
    const className = embedded ? 'dossier-inline-print-active' : 'dossier-print-active';
    document.body.classList.add(className);
    return () => {
      document.body.classList.remove(className);
    };
  }, [embedded]);

  const landVisits = useMemo(
    () =>
      visits
        .filter(v => v.landId === land.id)
        .sort((a, b) => getJalaliSortKey(b.visitDate) - getJalaliSortKey(a.visitDate)),
    [visits, land.id]
  );

  const landTasks = useMemo(
    () =>
      tasks
        .filter(t => t.landId === land.id)
        .sort((a, b) => getJalaliSortKey(b.createdAt || b.dueDate) - getJalaliSortKey(a.createdAt || a.dueDate)),
    [tasks, land.id]
  );

  const landAnalyses = useMemo(
    () =>
      labAnalyses
        .filter(a => a.landId === land.id)
        .sort((a, b) => getJalaliSortKey(b.analysisDate) - getJalaliSortKey(a.analysisDate)),
    [labAnalyses, land.id]
  );

  const timelineItems = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [];

    for (const v of landVisits) {
      entries.push({
        id: `visit-${v.id}`,
        type: 'visit',
        date: v.visitDate || '---',
        sortKey: getJalaliSortKey(v.visitDate),
        title: `پایش میدانی باغ${v.growthStage ? ` — ${v.growthStage}` : ''}`,
        subtitle: [
          v.cropYearStatus ? `وضعیت سال: ${v.cropYearStatus}` : '',
          v.psyllid ? `پسیل: ${v.psyllid}` : ''
        ]
          .filter(Boolean)
          .join(' | '),
        description: v.expertRecommendation || v.ipmApplied || v.nutrientDeficiency || '',
        statusLabel: v.isApproved ? 'تایید شده' : 'در انتظار بررسی',
        statusTone: v.isApproved ? 'emerald' : 'amber'
      });
    }

    for (const t of landTasks) {
      const catLabel =
        t.category === 'pest_control'
          ? 'آفات و بیماری‌ها'
          : t.category === 'nutrition'
            ? 'تغذیه و کوددهی'
            : 'عملیات زراعی';

      entries.push({
        id: `task-${t.id}`,
        type: 'task',
        date: t.createdAt || t.dueDate || '---',
        sortKey: getJalaliSortKey(t.createdAt || t.dueDate),
        title: t.title,
        subtitle: `دسته: ${catLabel}${t.dueDate ? ` | مهلت اجرا: ${t.dueDate}` : ''}`,
        description: t.farmerNote
          ? `${t.description ? t.description + ' — ' : ''}گزارش باغدار: ${t.farmerNote}`
          : t.description || '',
        statusLabel: t.isConfirmed
          ? 'تایید نهایی کارشناس'
          : t.farmerDone
            ? 'انجام شده (منتظر تایید)'
            : 'در انتظار اجرا',
        statusTone: t.isConfirmed ? 'emerald' : t.farmerDone ? 'amber' : 'rose'
      });
    }

    for (const a of landAnalyses) {
      const { water, soil, leaf, types } = getMergedAnalysisMaps(a);
      const typeNames = types
        .map(t => (t === 'water' ? 'آب' : t === 'soil' ? 'خاک' : 'برگ'))
        .join('، ');
      const subParts: string[] = [];
      if (Object.keys(water).length > 0) {
        subParts.push(`آب (ECw: ${water.waterEc ?? '---'} | SAR: ${water.waterSar ?? '---'} | B: ${water.waterB ?? '---'})`);
      }
      if (Object.keys(soil).length > 0) {
        subParts.push(`خاک (EC: ${soil.soilEc ?? '---'} | pH: ${soil.soilPh ?? '---'})`);
      }
      if (Object.keys(leaf).length > 0) {
        subParts.push(`برگ (N: ${leaf.leafN ?? '---'}% | K: ${leaf.leafRefK ?? '---'}% | Zn: ${leaf.leafZn ?? '---'})`);
      }

      entries.push({
        id: `analysis-${a.id}`,
        type: 'analysis',
        date: a.analysisDate || '---',
        sortKey: getJalaliSortKey(a.analysisDate),
        title: `ثبت نتایج آنالیز آزمایشگاهی (${typeNames || 'خاک و برگ'})`,
        subtitle: subParts.join(' — '),
        description: a.leafInterpretation || '',
        statusLabel: 'آزمایشگاه',
        statusTone: 'blue'
      });
    }

    return entries.sort((a, b) => b.sortKey - a.sortKey);
  }, [landVisits, landTasks, landAnalyses]);

  const filteredTimeline = useMemo(
    () => (timelineFilter === 'all' ? timelineItems : timelineItems.filter(i => i.type === timelineFilter)),
    [timelineItems, timelineFilter]
  );

  const completedTasksCount = landTasks.filter(t => t.farmerDone).length;
  const confirmedTasksCount = landTasks.filter(t => t.isConfirmed).length;
  const lastVisit = landVisits[0];
  const nextScheduledVisit = landVisits.find(v => v.nextVisitDate)?.nextVisitDate;
  const prior = land.priorHistory;
  const hasPriorHistory = Boolean(
    prior &&
      (prior.lastYearCropStatus ||
        prior.averageDryYieldKgPerHa ||
        (prior.chronicIssues && prior.chronicIssues.length > 0) ||
        prior.nutritionHistory ||
        prior.sprayingHistory ||
        prior.agronomyHistory ||
        prior.generalNotes)
  );

  const today = getTodayJalali();
  const todayFormatted = `${today.weekdayName}، ${toPersianNumbers(today.day)} ${today.monthName} ${toPersianNumbers(today.year)}`;

  // تولید فایل HTML مستقل، آفلاین و کاملاً استاندارد A4 برای چاپ یا ذخیره PDF در هر مرورگری
  const buildStandalonePrintHtml = (): string => {
    const landTitle = escapeHtml(land.name || land.title || 'باغ پسته');
    const areaText = escapeHtml(toPersianNumbers(land.areaHectares || land.area || 0));
    const rootstockText = escapeHtml(land.pistachioRootstock || 'نامشخص');
    const plantingYearText = land.plantingYear ? escapeHtml(toPersianNumbers(land.plantingYear)) : 'ثبت نشده';
    const irrigationText = `${escapeHtml(land.irrigationSystem || '---')} (${escapeHtml(land.irrigationPeriod || '---')})`;
    const coordsText =
      land.latitude && land.longitude
        ? `${Number(land.latitude).toFixed(4)}, ${Number(land.longitude).toFixed(4)}`
        : 'ثبت نشده';

    const priorSectionHtml = sections.priorHistory
      ? `
      <section class="section amber-box avoid-break">
        <div class="section-header">
          <h3>سابقه و وضعیت اولیه باغ (در بدو ثبت‌نام و پیش از ورود به سامانه)</h3>
          ${prior?.recordedAt ? `<span class="badge">${escapeHtml(prior.recordedAt)}</span>` : ''}
        </div>
        ${
          hasPriorHistory && prior
            ? `
          <div class="grid-2">
            <div class="mini-card"><span>وضعیت باردهی سال قبل:</span><strong>${escapeHtml(prior.lastYearCropStatus || 'نامشخص')}</strong></div>
            <div class="mini-card"><span>میانگین عملکرد قبلی (پسته خشک):</span><strong>${
              prior.averageDryYieldKgPerHa
                ? `${escapeHtml(toPersianNumbers(prior.averageDryYieldKgPerHa))} کیلوگرم/هکتار`
                : 'ثبت نشده'
            }</strong></div>
          </div>
          ${
            prior.chronicIssues && prior.chronicIssues.length > 0
              ? `<div class="chips-wrap"><span class="label">آفات و تنش‌های مزمن قبلی:</span> ${prior.chronicIssues
                  .map(i => `<span class="chip">${escapeHtml(i)}</span>`)
                  .join('')}</div>`
              : ''
          }
          <div class="grid-3">
            ${prior.nutritionHistory ? `<div class="note-card"><strong>سابقه تغذیه و چالکود قبلی:</strong><p>${escapeHtml(prior.nutritionHistory)}</p></div>` : ''}
            ${prior.sprayingHistory ? `<div class="note-card"><strong>سابقه سمپاشی و مبارزه قبلی:</strong><p>${escapeHtml(prior.sprayingHistory)}</p></div>` : ''}
            ${prior.agronomyHistory ? `<div class="note-card"><strong>سابقه هرس و عملیات زراعی:</strong><p>${escapeHtml(prior.agronomyHistory)}</p></div>` : ''}
          </div>
          ${prior.generalNotes ? `<div class="note-card" style="margin-top:8px;"><strong>توضیحات تکمیلی باغدار:</strong><p>${escapeHtml(prior.generalNotes)}</p></div>` : ''}
        `
            : `<p class="empty">سابقه اولیه برای این باغ ثبت نشده است.</p>`
        }
      </section>`
      : '';

    const timelineSectionHtml = sections.timeline
      ? `
      <section class="section">
        <div class="section-header"><h3>خط زمانی یکپارچه اقدامات و سوابق (${escapeHtml(toPersianNumbers(filteredTimeline.length))} رویداد)</h3></div>
        ${
          filteredTimeline.length > 0
            ? filteredTimeline
                .map(
                  item => `
              <div class="item-row avoid-break">
                <div class="item-top">
                  <div><span class="mono-tag">${escapeHtml(item.date)}</span> <strong>${escapeHtml(item.title)}</strong></div>
                  <span class="status status-${item.statusTone}">${escapeHtml(item.statusLabel)}</span>
                </div>
                ${item.subtitle ? `<div class="sub">${escapeHtml(item.subtitle)}</div>` : ''}
                ${item.description ? `<div class="desc">${escapeHtml(item.description)}</div>` : ''}
              </div>`
                )
                .join('')
            : `<p class="empty">رویدادی ثبت نشده است.</p>`
        }
      </section>`
      : '';

    const visitsSectionHtml = sections.visits
      ? `
      <section class="section">
        <div class="section-header"><h3>سوابق پایش میدانی، آفات و توصیه‌های کارشناسی (${escapeHtml(toPersianNumbers(landVisits.length))} بازدید)</h3></div>
        ${
          landVisits.length > 0
            ? landVisits
                .map(
                  v => `
              <div class="item-row avoid-break">
                <div class="item-top">
                  <div>
                    <span class="mono-tag">${escapeHtml(v.visitDate)}</span>
                    ${v.growthStage ? `<span class="tag">${escapeHtml(v.growthStage)}</span>` : ''}
                    ${v.cropYearStatus ? `<span class="tag">${escapeHtml(v.cropYearStatus)}</span>` : ''}
                  </div>
                  <span class="status ${v.isApproved ? 'status-emerald' : 'status-amber'}">${v.isApproved ? 'تایید کارشناس' : 'در انتظار بررسی'}</span>
                </div>
                <div class="grid-2" style="margin-top:6px;">
                  <div class="mini-card"><span>پسیل:</span><strong>${escapeHtml(v.psyllid || '---')} ${v.psyllaDensity ? `(${escapeHtml(v.psyllaDensity)})` : ''}</strong></div>
                  <div class="mini-card"><span>تغذیه و شوری:</span><strong>${escapeHtml([v.nutrientDeficiency, v.salinityInjury].filter(Boolean).join(' | ') || 'مطلوب')}</strong></div>
                </div>
                ${v.expertRecommendation ? `<div class="rec-box"><strong>توصیه تخصصی:</strong> ${escapeHtml(v.expertRecommendation)}</div>` : ''}
              </div>`
                )
                .join('')
            : `<p class="empty">گزارش بازدیدی ثبت نشده است.</p>`
        }
      </section>`
      : '';

    const tasksSectionHtml = sections.tasks
      ? `
      <section class="section">
        <div class="section-header"><h3>کارنامه دستورالعمل‌ها و اقدامات IPM (${escapeHtml(toPersianNumbers(landTasks.length))} مورد)</h3></div>
        ${
          landTasks.length > 0
            ? landTasks
                .map(
                  t => `
              <div class="item-row avoid-break">
                <div class="item-top">
                  <strong>${escapeHtml(t.title)}</strong>
                  <span class="status ${t.isConfirmed ? 'status-emerald' : t.farmerDone ? 'status-amber' : 'status-rose'}">${
                    t.isConfirmed ? 'تایید نهایی کارشناس' : t.farmerDone ? 'انجام شده (منتظر تایید)' : 'در انتظار اجرا'
                  }</span>
                </div>
                ${t.description ? `<div class="desc">${escapeHtml(t.description)}</div>` : ''}
                <div class="grid-3" style="margin-top:6px;">
                  <div class="mini-card"><span>صدور / مهلت:</span><strong>${escapeHtml(t.createdAt || '---')} / ${escapeHtml(t.dueDate || '---')}</strong></div>
                  <div class="mini-card"><span>اجرای باغدار:</span><strong>${t.farmerDone ? `انجام شد (${escapeHtml(t.farmerDoneAt || '---')})` : 'انجام نشده'}</strong></div>
                  <div class="mini-card"><span>تایید ناظر:</span><strong>${t.isConfirmed ? `${escapeHtml(t.confirmedByName || 'تایید شد')} (${escapeHtml(t.confirmedAt || '---')})` : '---'}</strong></div>
                </div>
                ${t.farmerNote ? `<div class="sub" style="margin-top:4px;"><strong>گزارش باغدار:</strong> ${escapeHtml(t.farmerNote)}</div>` : ''}
              </div>`
                )
                .join('')
            : `<p class="empty">دستورالعملی ثبت نشده است.</p>`
        }
      </section>`
      : '';

    const analysesSectionHtml = sections.analyses
      ? `
      <section class="section avoid-break">
        <div class="section-header"><h3>سوابق آزمایش‌های آب، خاک و برگ (${escapeHtml(toPersianNumbers(landAnalyses.length))} برگه)</h3></div>
        ${
          landAnalyses.length > 0
            ? `
          <table>
            <thead>
              <tr>
                <th>تاریخ / نوع</th><th>آب (ECw / pH / SAR)</th><th>EC خاک</th><th>pH خاک</th><th>بافت / آهک</th>
                <th>N%</th><th>P%</th><th>K%</th><th>Fe / Zn / B</th>
              </tr>
            </thead>
            <tbody>
              ${landAnalyses
                .map(a => {
                  const { water, soil, leaf, types } = getMergedAnalysisMaps(a);
                  const typeLabel = types
                    .map(t => (t === 'water' ? 'آب' : t === 'soil' ? 'خاک' : 'برگ'))
                    .join('، ');
                  const extraWater = buildExtraParamsText(water, new Set(['waterEc', 'waterPh', 'waterSar']));
                  const extraSoil = buildExtraParamsText(
                    soil,
                    new Set(['soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar'])
                  );
                  const extraLeaf = buildExtraParamsText(
                    leaf,
                    new Set(['leafN', 'leafP', 'leafRefK', 'leafFe', 'leafZn', 'leafB'])
                  );
                  const extraText = [
                    extraWater ? `سایر شاخص‌های آب: ${extraWater}` : '',
                    extraSoil ? `سایر شاخص‌های خاک: ${extraSoil}` : '',
                    extraLeaf ? `سایر شاخص‌های برگ: ${extraLeaf}` : ''
                  ]
                    .filter(Boolean)
                    .join(' — ');
                  const waterCell =
                    Object.keys(water).length > 0
                      ? `${escapeHtml(water.waterEc ?? '-')} / ${escapeHtml(water.waterPh ?? '-')} / ${escapeHtml(water.waterSar ?? '-')}`
                      : '---';
                  return `
                <tr>
                  <td>${escapeHtml(a.analysisDate)}<div style="font-size:10px;color:#047857;">${escapeHtml(typeLabel)}</div></td>
                  <td dir="ltr">${waterCell}</td>
                  <td>${escapeHtml(soil.soilEc ?? '---')}</td>
                  <td>${escapeHtml(soil.soilPh ?? '---')}</td>
                  <td>${escapeHtml(soil.soilTexture || '---')} ${soil.soilTnv !== undefined ? `(${escapeHtml(soil.soilTnv)}%)` : ''}</td>
                  <td>${escapeHtml(leaf.leafN ?? '---')}</td>
                  <td>${escapeHtml(leaf.leafP ?? '---')}</td>
                  <td>${escapeHtml(leaf.leafRefK ?? '---')}</td>
                  <td>${escapeHtml(leaf.leafFe ?? '-')} / ${escapeHtml(leaf.leafZn ?? '-')} / ${escapeHtml(leaf.leafB ?? '-')}</td>
                </tr>
                ${
                  extraText
                    ? `<tr><td colspan="9" style="text-align:right;background:#f8fafc;font-size:10px;">${escapeHtml(extraText)}</td></tr>`
                    : ''
                }
                ${
                  a.leafInterpretation
                    ? `<tr><td colspan="9" style="text-align:right;background:#faf5ff;"><strong>تفسیر آزمایشگاه:</strong> ${escapeHtml(a.leafInterpretation)}</td></tr>`
                    : ''
                }`;
                })
                .join('')}
            </tbody>
          </table>`
            : `<p class="empty">آزمایشی ثبت نشده است.</p>`
        }
      </section>`
      : '';

    return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>شناسنامه و پرونده باغ - ${landTitle}</title>
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;700;900&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Vazirmatn', Tahoma, Arial, sans-serif; }
    body { margin: 0; padding: 16px; background: #f8fafc; color: #111827; font-size: 12px; line-height: 1.6; }
    .toolbar { max-width: 900px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; background: #065f46; color: #fff; padding: 10px 16px; border-radius: 12px; }
    .toolbar button { background: #fff; color: #065f46; border: none; padding: 8px 18px; border-radius: 8px; font-weight: 900; cursor: pointer; font-size: 12px; }
    .page { max-width: 900px; margin: 0 auto; background: #fff; border: 1px solid #d1d5db; border-radius: 16px; padding: 20px; }
    .header { border: 1.5px solid #065f46; border-radius: 12px; padding: 14px; background: #f0fdf4; margin-bottom: 14px; }
    .header-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #bbf7d0; padding-bottom: 10px; margin-bottom: 10px; gap: 12px; }
    .header h1 { margin: 2px 0 0; font-size: 17px; font-weight: 900; color: #064e3b; }
    .meta { font-size: 11px; color: #374151; text-align: left; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px; }
    .card h4 { margin: 0 0 6px; padding-bottom: 4px; border-bottom: 1px solid #f3f4f6; font-size: 12px; color: #065f46; }
    .kv { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; margin-bottom: 3px; }
    .kv span { color: #6b7280; }
    .kpi { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px; }
    .kpi .k-label { font-size: 10px; color: #6b7280; }
    .kpi .k-val { font-size: 15px; font-weight: 900; color: #111827; margin-top: 2px; }
    .section { border: 1px solid #d1d5db; border-radius: 12px; padding: 12px; margin-bottom: 12px; }
    .amber-box { border-color: #fcd34d; background: #fffbeb; }
    .section-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 10px; }
    .section-header h3 { margin: 0; font-size: 13px; font-weight: 900; color: #111827; }
    .mini-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 6px 8px; font-size: 11px; display: flex; justify-content: space-between; gap: 6px; }
    .note-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px; font-size: 11px; }
    .note-card p { margin: 4px 0 0; color: #374151; }
    .chips-wrap { margin: 8px 0; font-size: 11px; }
    .chip { display: inline-block; background: #fef3c7; border: 1px solid #f59e0b; color: #78350f; padding: 2px 8px; border-radius: 6px; font-weight: 700; margin: 2px; }
    .item-row { border: 1px solid #e5e7eb; border-radius: 10px; padding: 9px; margin-bottom: 8px; background: #fff; }
    .item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .mono-tag { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 1px 7px; border-radius: 6px; font-weight: 700; font-size: 11px; }
    .tag { background: #f3f4f6; padding: 1px 7px; border-radius: 6px; font-size: 10px; margin-right: 4px; }
    .sub { font-size: 11px; color: #4b5563; margin-top: 4px; }
    .desc { font-size: 11px; color: #1f2937; margin-top: 4px; }
    .rec-box { margin-top: 6px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 6px 8px; font-size: 11px; }
    .status { font-size: 10px; font-weight: 900; padding: 2px 8px; border-radius: 6px; }
    .status-emerald { background: #d1fae5; color: #065f46; }
    .status-amber { background: #fef3c7; color: #92400e; }
    .status-rose { background: #ffe4e6; color: #9f1239; }
    .status-blue { background: #dbeafe; color: #1e40af; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #d1d5db; padding: 6px; text-align: center; }
    th { background: #f3f4f6; font-weight: 900; }
    .empty { color: #6b7280; text-align: center; font-size: 11px; margin: 6px 0; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 18px; padding-top: 14px; border-top: 1.5px dashed #9ca3af; }
    .sig-box { border: 1px solid #d1d5db; border-radius: 10px; padding: 10px 12px; min-height: 85px; display: flex; flex-direction: column; justify-content: space-between; font-size: 11px; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .page { border: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>شناسنامه و پرونده جامع باغ پسته:</strong> ${landTitle}</div>
    <button onclick="window.print()">چاپ پرونده / ذخیره PDF</button>
  </div>
  <div class="page">
    <div class="header avoid-break">
      <div class="header-top">
        <div>
          <div style="font-size:11px;font-weight:700;color:#047857;">سامانه جامع مدیریت هوشمند باغات پسته (AgriManage)</div>
          <h1>شناسنامه فنی و پرونده جامع باغ پسته</h1>
        </div>
        <div class="meta">
          <div>کد پرونده: <strong>AGR-${escapeHtml(land.id)}</strong></div>
          <div>تاریخ گزارش: <strong>${escapeHtml(todayFormatted)}</strong></div>
          <div>تنظیم‌کننده: <strong>${escapeHtml(user?.name || 'کارشناس سامانه')}</strong></div>
        </div>
      </div>
      <div class="grid-3">
        <div class="card">
          <h4>مشخصات قطعه باغ</h4>
          <div class="kv"><span>نام قطعه:</span><strong>${landTitle}</strong></div>
          <div class="kv"><span>مساحت:</span><strong>${areaText} هکتار</strong></div>
          <div class="kv"><span>رقم و پایه:</span><strong>${rootstockText}</strong></div>
          <div class="kv"><span>سال احداث:</span><strong>${plantingYearText}</strong></div>
          <div class="kv"><span>آبیاری:</span><strong>${irrigationText}</strong></div>
          <div class="kv"><span>مختصات:</span><strong dir="ltr">${escapeHtml(coordsText)}</strong></div>
        </div>
        <div class="card">
          <h4>مشخصات مالک / باغدار</h4>
          <div class="kv"><span>نام مالک:</span><strong>${escapeHtml(owner?.name || 'ثبت نشده')}</strong></div>
          <div class="kv"><span>کد ملی:</span><strong>${owner?.nationalId ? escapeHtml(toPersianNumbers(owner.nationalId)) : '---'}</strong></div>
          <div class="kv"><span>شماره همراه:</span><strong>${owner?.mobile ? escapeHtml(toPersianNumbers(owner.mobile)) : '---'}</strong></div>
          <div class="kv"><span>تلفن ثابت:</span><strong>${owner?.phone ? escapeHtml(toPersianNumbers(owner.phone)) : '---'}</strong></div>
        </div>
        <div class="card">
          <h4>منبع آب متصل</h4>
          <div class="kv"><span>عنوان چاه/منبع:</span><strong>${escapeHtml(waterSource?.name || 'متصل نشده')}</strong></div>
          <div class="kv"><span>عمق چاه:</span><strong>${waterSource?.wellDepth ? `${escapeHtml(toPersianNumbers(waterSource.wellDepth))} متر` : '---'}</strong></div>
          <div class="kv"><span>دبی خروجی:</span><strong>${escapeHtml(waterSource?.flowRate || '---')}</strong></div>
          <div class="kv"><span>کیفیت آب:</span><strong>EC: ${escapeHtml(waterSource?.waterEc || '-')} | pH: ${escapeHtml(waterSource?.waterPh || '-')} | SAR: ${escapeHtml(waterSource?.waterSar || '-')}</strong></div>
        </div>
      </div>
    </div>

    <div class="grid-4 avoid-break">
      <div class="kpi"><div class="k-label">کل پایش‌های میدانی</div><div class="k-val">${escapeHtml(toPersianNumbers(landVisits.length))} مورد</div></div>
      <div class="kpi"><div class="k-label">دستورالعمل‌های انجام‌شده</div><div class="k-val">${escapeHtml(toPersianNumbers(completedTasksCount))} از ${escapeHtml(toPersianNumbers(landTasks.length))}</div></div>
      <div class="kpi"><div class="k-label">آزمایش‌های خاک و برگ</div><div class="k-val">${escapeHtml(toPersianNumbers(landAnalyses.length))} برگه</div></div>
      <div class="kpi"><div class="k-label">بازدید بعدی</div><div class="k-val">${escapeHtml(nextScheduledVisit || 'تعیین نشده')}</div></div>
    </div>

    ${priorSectionHtml}
    ${timelineSectionHtml}
    ${visitsSectionHtml}
    ${tasksSectionHtml}
    ${analysesSectionHtml}

    <div class="signatures avoid-break">
      <div class="sig-box">
        <strong>تایید و امضای کارشناس ناظر / مسئول فنی باغات</strong>
        <div style="display:flex;justify-content:space-between;color:#6b7280;"><span>نام: ${escapeHtml(user?.name || '..................')}</span><span>تاریخ و امضا</span></div>
      </div>
      <div class="sig-box">
        <strong>تایید و امضای مالک / بهره‌بردار باغ</strong>
        <div style="display:flex;justify-content:space-between;color:#6b7280;"><span>نام: ${escapeHtml(owner?.name || '..................')}</span><span>تاریخ و امضا</span></div>
      </div>
    </div>
  </div>
</body>
</html>`;
  };

  // دانلود مستقیم فایل چاپی A4 (قابل اجرا در موبایل، دسکتاپ و حتی محیط‌های iframe محدود)
  const handleDownloadPrintableFile = () => {
    const html = buildStandalonePrintHtml();
    const blob = new Blob(['\ufeff', html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (land.name || land.title || 'orchard').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_');
    link.href = url;
    link.download = `پرونده_باغ_${safeName}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  // چاپ مستقیم بدون تاخیر setTimeout؛ در صورت مسدود بودن window.print توسط iframe، دانلود خودکار نسخه چاپی انجام می‌شود
  const handlePrint = () => {
    setShowPrintOptions(false);
    setPrintNotice(null);

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    const startTime = Date.now();
    try {
      window.print();
    } catch {
      // اگر مرورگر خطا داد به حالت دانلود فایل چاپی می‌رویم
    }
    const elapsed = Date.now() - startTime;

    setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      // در مرورگرهای استاندارد، یا رویداد beforeprint رخ می‌دهد یا پنجره چاپ اجرا را بیش از ۱۰۰ میلی‌ثانیه نگه می‌دارد
      if (!beforePrintFired && elapsed < 100) {
        handleDownloadPrintableFile();
        setPrintNotice(
          'مرورگر یا محیط پیش‌نمایش فعلی اجازه باز شدن مستقیم پنجره چاپ را نداد؛ فایل چاپی A4 پرونده به‌صورت خودکار دانلود شد. آن را باز کرده و چاپ یا ذخیره PDF بگیرید.'
        );
      }
    }, 150);
  };

  const toggleSection = (key: keyof typeof sections) => {
    setSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      id="land-dossier-print-area"
      className={
        embedded
          ? 'w-full print:p-0 print:m-0 print:bg-white'
          : 'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-2 sm:p-4 md:p-6 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible'
      }
    >
      <div
        className={
          embedded
            ? 'bg-white rounded-3xl border border-gray-200 shadow-xs overflow-hidden print:rounded-none print:shadow-none print:border-none'
            : 'max-w-5xl mx-auto bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden print:max-w-none print:rounded-none print:shadow-none print:border-none'
        }
      >
        {/* نوار کنترل بالای پرونده (در نسخه چاپی مخفی می‌شود) */}
        <div
          className={`${
            embedded ? 'bg-gray-50/70' : 'sticky top-0 z-20 bg-white/95 backdrop-blur-md'
          } border-b border-gray-200 px-4 py-3 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print print:hidden`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-gray-900 truncate">
                شناسنامه و پرونده جامع: {land.name || land.title}
              </h2>
              <p className="text-[11px] text-gray-500 font-bold">
                گزارش یکپارچه سوابق قبلی، پایش‌ها، آزمایش‌ها و دستورالعمل‌ها (آماده چاپ A4)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowPrintOptions(prev => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-black border transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                showPrintOptions
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>بخش‌های چاپ</span>
            </button>

            {!isFarmer && onEditLand && (
              <button
                type="button"
                onClick={() => onEditLand(land)}
                className="px-3 py-2 rounded-xl text-xs font-black bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>ویرایش باغ و سابقه</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPrintableFile}
              className="px-3 py-2 rounded-xl text-xs font-black bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="دانلود فایل مستقل چاپی (A4)"
            >
              <Download className="w-4 h-4" />
              <span>دانلود فایل چاپی</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-md transition flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ پرونده / PDF</span>
            </button>

            {!embedded && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="hidden sm:flex p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition"
                title="بستن پرونده"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* پیام راهنما در صورت مسدود بودن پنجره چاپ مستقیم در پیش‌نمایش iframe */}
        {printNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 sm:px-6 flex items-center justify-between gap-3 text-xs font-bold text-amber-900 no-print print:hidden">
            <span>{printNotice}</span>
            <button
              type="button"
              onClick={() => setPrintNotice(null)}
              className="p-1 text-amber-700 hover:bg-amber-100 rounded-lg shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* دکمه بستن سریع روی موبایل در گوشه (فقط در حالت مودال) */}
        {!embedded && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="sm:hidden fixed top-4 left-4 z-30 p-2 bg-white/95 border border-gray-200 shadow-md text-gray-600 rounded-xl no-print print:hidden"
            title="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* پنل انتخاب بخش‌های گزارش قبل از چاپ */}
        {showPrintOptions && (
          <div className="bg-emerald-50/60 border-b border-emerald-200/80 px-4 py-3 sm:px-6 no-print print:hidden">
            <p className="text-xs font-black text-emerald-900 mb-2">
              بخش‌هایی که می‌خواهید در پرونده و نسخه چاپی A4 نمایش داده شوند را انتخاب کنید:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-bold">
              {[
                { key: 'priorHistory' as const, label: 'سابقه قبلی باغ' },
                { key: 'timeline' as const, label: 'خط زمانی اقدامات' },
                { key: 'visits' as const, label: 'گزارش پایش‌ها' },
                { key: 'tasks' as const, label: 'کارنامه دستورالعمل‌ها' },
                { key: 'analyses' as const, label: 'آنالیز خاک و برگ' }
              ].map(item => (
                <label
                  key={item.key}
                  className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition ${
                    sections[item.key]
                      ? 'bg-white border-emerald-400 text-emerald-900'
                      : 'bg-white/60 border-gray-200 text-gray-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={sections[item.key]}
                    onChange={() => toggleSection(item.key)}
                    className="accent-emerald-700 w-3.5 h-3.5"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* بدنه اصلی شناسنامه و گزارش چاپی A4 */}
        {/* ============================================================ */}
        <div className="p-4 sm:p-6 md:p-8 space-y-6 print:p-0 print:space-y-4">
          {/* سربرگ رسمی شناسنامه */}
          <div className="border-2 border-emerald-800/20 bg-gradient-to-l from-emerald-50/80 via-white to-white rounded-3xl p-4 sm:p-5 print:rounded-xl print:border-gray-400 print-avoid-break">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-emerald-900/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
                  <Trees className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-black text-emerald-700 block">
                    سامانه جامع مدیریت هوشمند باغات پسته (AgriManage)
                  </span>
                  <h1 className="text-base sm:text-xl font-black text-gray-900 mt-0.5">
                    شناسنامه فنی و پرونده جامع باغ پسته
                  </h1>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:text-left gap-2 sm:gap-1 text-[11px] font-bold text-gray-600 bg-white/80 sm:bg-transparent p-2.5 sm:p-0 rounded-xl border sm:border-none border-gray-200">
                <div>
                  <span className="text-gray-400">کد پرونده: </span>
                  <span className="font-mono font-black text-gray-900">AGR-{land.id}</span>
                </div>
                <div>
                  <span className="text-gray-400">تاریخ گزارش: </span>
                  <span className="font-black text-gray-900">{todayFormatted}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-400">تنظیم‌کننده: </span>
                  <span className="font-black text-gray-800">{user?.name || 'کارشناس سامانه'}</span>
                </div>
              </div>
            </div>

            {/* ۱. مشخصات باغ، مالک و منبع آب در ۳ ستون منظم */}
            <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-3.5 pt-4 text-xs">
              {/* کارت مشخصات باغ */}
              <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 space-y-2">
                <h3 className="font-black text-emerald-800 text-xs flex items-center gap-1.5 border-b border-gray-100 pb-2">
                  <Trees className="w-4 h-4" />
                  مشخصات قطعه باغ
                </h3>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">نام قطعه:</span>
                    <span className="font-black text-gray-900 text-left">{land.name || land.title}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">مساحت:</span>
                    <span className="font-black text-emerald-800">
                      {toPersianNumbers(land.areaHectares || land.area || 0)} هکتار
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">رقم و پایه:</span>
                    <span className="font-bold text-gray-800 text-left">{land.pistachioRootstock || 'نامشخص'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">سال احداث / پیوند:</span>
                    <span className="font-mono font-bold text-gray-800">
                      {land.plantingYear ? toPersianNumbers(land.plantingYear) : 'ثبت نشده'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">سیستم آبیاری:</span>
                    <span className="font-bold text-gray-800 text-left">{land.irrigationSystem || '---'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-400">مدار آبیاری:</span>
                    <span className="font-bold text-gray-800">{land.irrigationPeriod || '---'}</span>
                  </div>
                  {land.latitude && land.longitude && (
                    <div className="flex justify-between gap-2 pt-1 border-t border-gray-100">
                      <span className="text-gray-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-emerald-600" /> مختصات:
                      </span>
                      <span className="font-mono font-bold text-gray-700" dir="ltr">
                        {Number(land.latitude).toFixed(4)}, {Number(land.longitude).toFixed(4)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* کارت مشخصات مالک */}
              <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 space-y-2">
                <h3 className="font-black text-blue-800 text-xs flex items-center gap-1.5 border-b border-gray-100 pb-2">
                  <Users className="w-4 h-4" />
                  مشخصات مالک / باغدار
                </h3>
                {owner ? (
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">نام و نام خانوادگی:</span>
                      <span className="font-black text-gray-900">{owner.name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">کد ملی:</span>
                      <span className="font-mono font-bold text-gray-800">
                        {owner.nationalId ? toPersianNumbers(owner.nationalId) : '---'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">شماره همراه:</span>
                      <span className="font-mono font-black text-emerald-700 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {toPersianNumbers(owner.mobile)}
                      </span>
                    </div>
                    {owner.phone && (
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-400">تلفن ثابت:</span>
                        <span className="font-mono font-bold text-gray-700">{toPersianNumbers(owner.phone)}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 font-bold py-4 text-center">مالکی برای این قطعه ثبت نشده است.</p>
                )}
              </div>

              {/* کارت مشخصات منبع آب */}
              <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 space-y-2">
                <h3 className="font-black text-teal-800 text-xs flex items-center gap-1.5 border-b border-gray-100 pb-2">
                  <Droplets className="w-4 h-4" />
                  منبع آب و کیفیت آبیاری
                </h3>
                {waterSource ? (
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">عنوان منبع آب:</span>
                      <span className="font-black text-gray-900 text-left">{waterSource.name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">عمق چاه:</span>
                      <span className="font-bold text-gray-800">
                        {waterSource.wellDepth ? `${toPersianNumbers(waterSource.wellDepth)} متر` : '---'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400">دبی خروجی:</span>
                      <span className="font-bold text-gray-800 text-left">{waterSource.flowRate || '---'}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-gray-100 text-center">
                      <div className="bg-teal-50/70 rounded-lg p-1.5">
                        <span className="text-[10px] text-gray-500 block">EC آب</span>
                        <span className="font-black text-teal-900">{waterSource.waterEc || '---'}</span>
                      </div>
                      <div className="bg-teal-50/70 rounded-lg p-1.5">
                        <span className="text-[10px] text-gray-500 block">pH آب</span>
                        <span className="font-black text-teal-900">{waterSource.waterPh || '---'}</span>
                      </div>
                      <div className="bg-teal-50/70 rounded-lg p-1.5">
                        <span className="text-[10px] text-gray-500 block">SAR</span>
                        <span className="font-black text-teal-900">{waterSource.waterSar || '---'}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 font-bold py-4 text-center">منبع آب به این باغ متصل نشده است.</p>
                )}
              </div>
            </div>
          </div>

          {/* ۲. کارت‌های شاخص وضعیت (KPIs) */}
          <div className="grid grid-cols-2 md:grid-cols-4 print:grid-cols-4 gap-3 print-avoid-break">
            <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-gray-500 text-[11px] font-bold mb-1">
                <span>کل پایش‌های میدانی</span>
                <ClipboardCheck className="w-4 h-4 text-emerald-700" />
              </div>
              <div className="text-lg font-black text-gray-900">{toPersianNumbers(landVisits.length)} مورد</div>
              <div className="text-[10px] text-gray-500 font-bold mt-0.5">
                آخرین بازدید: {lastVisit?.visitDate || 'ثبت نشده'}
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-gray-500 text-[11px] font-bold mb-1">
                <span>دستورالعمل‌های IPM</span>
                <CheckSquare className="w-4 h-4 text-blue-700" />
              </div>
              <div className="text-lg font-black text-gray-900">
                {toPersianNumbers(completedTasksCount)} از {toPersianNumbers(landTasks.length)}
              </div>
              <div className="text-[10px] text-emerald-700 font-bold mt-0.5">
                تایید نهایی کارشناس: {toPersianNumbers(confirmedTasksCount)} مورد
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-gray-500 text-[11px] font-bold mb-1">
                <span>آزمایش‌های خاک و برگ</span>
                <FlaskConical className="w-4 h-4 text-purple-700" />
              </div>
              <div className="text-lg font-black text-gray-900">{toPersianNumbers(landAnalyses.length)} برگه</div>
              <div className="text-[10px] text-gray-500 font-bold mt-0.5">
                آخرین آنالیز: {landAnalyses[0]?.analysisDate || 'ثبت نشده'}
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-gray-500 text-[11px] font-bold mb-1">
                <span>بازدید بعدی پیشنهادی</span>
                <Calendar className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-base font-black text-amber-800 font-mono">
                {nextScheduledVisit || 'تعیین نشده'}
              </div>
              <div className="text-[10px] text-gray-500 font-bold mt-0.5">
                سال زراعی: {lastVisit?.cropYearStatus || prior?.lastYearCropStatus || '---'}
              </div>
            </div>
          </div>

          {/* ۳. بخش سابقه و وضعیت اولیه باغ (پیش از ثبت در سامانه) */}
          {sections.priorHistory && (
            <section className="rounded-3xl border border-amber-200/90 bg-amber-50/35 p-4 sm:p-5 space-y-3 print:rounded-xl print:bg-white print:border-gray-300 print-avoid-break">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-2.5 print:border-gray-200">
                <h3 className="text-sm font-black text-amber-950 flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-700" />
                  <span>سابقه و وضعیت اولیه باغ (در بدو ثبت‌نام و پیش از ورود به سامانه)</span>
                </h3>
                {prior?.recordedAt && (
                  <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-100/80 px-2.5 py-0.5 rounded-lg">
                    تاریخ ثبت سابقه: {prior.recordedAt}
                  </span>
                )}
              </div>

              {hasPriorHistory && prior ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                    <div className="bg-white rounded-2xl border border-amber-200/70 p-3 flex items-center justify-between">
                      <span className="text-gray-500 font-bold">وضعیت باردهی سال قبل:</span>
                      <span className="font-black text-gray-900">{prior.lastYearCropStatus || 'نامشخص'}</span>
                    </div>
                    <div className="bg-white rounded-2xl border border-amber-200/70 p-3 flex items-center justify-between">
                      <span className="text-gray-500 font-bold">میانگین عملکرد قبلی (پسته خشک):</span>
                      <span className="font-black text-emerald-800">
                        {prior.averageDryYieldKgPerHa
                          ? `${toPersianNumbers(prior.averageDryYieldKgPerHa)} کیلوگرم / هکتار`
                          : 'ثبت نشده'}
                      </span>
                    </div>
                  </div>

                  {prior.chronicIssues && prior.chronicIssues.length > 0 && (
                    <div className="bg-white rounded-2xl border border-amber-200/70 p-3">
                      <span className="text-[11px] font-black text-gray-600 block mb-2">
                        سابقه آفات، بیماری‌ها و تنش‌های مزمن قبلی:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {prior.chronicIssues.map(issue => (
                          <span
                            key={issue}
                            className="text-[11px] font-black bg-amber-100/80 text-amber-950 border border-amber-300/80 px-2.5 py-1 rounded-lg"
                          >
                            {issue}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-3">
                    {prior.nutritionHistory && (
                      <div className="bg-white rounded-2xl border border-gray-200 p-3">
                        <span className="text-[11px] font-black text-emerald-800 block mb-1">
                          سابقه تغذیه و چالکود قبلی:
                        </span>
                        <p className="text-xs text-gray-700 leading-relaxed font-medium">{prior.nutritionHistory}</p>
                      </div>
                    )}
                    {prior.sprayingHistory && (
                      <div className="bg-white rounded-2xl border border-gray-200 p-3">
                        <span className="text-[11px] font-black text-rose-800 block mb-1">
                          سابقه سمپاشی و مبارزه قبلی:
                        </span>
                        <p className="text-xs text-gray-700 leading-relaxed font-medium">{prior.sprayingHistory}</p>
                      </div>
                    )}
                    {prior.agronomyHistory && (
                      <div className="bg-white rounded-2xl border border-gray-200 p-3">
                        <span className="text-[11px] font-black text-blue-800 block mb-1">
                          سابقه هرس و عملیات زراعی:
                        </span>
                        <p className="text-xs text-gray-700 leading-relaxed font-medium">{prior.agronomyHistory}</p>
                      </div>
                    )}
                  </div>

                  {prior.generalNotes && (
                    <div className="bg-white rounded-2xl border border-gray-200 p-3">
                      <span className="text-[11px] font-black text-gray-700 block mb-1">
                        یادداشت و توضیحات تکمیلی باغدار در بدو ثبت‌نام:
                      </span>
                      <p className="text-xs text-gray-700 leading-relaxed font-medium whitespace-pre-line">
                        {prior.generalNotes}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white/80 rounded-2xl border border-dashed border-amber-300 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <span className="text-gray-500 font-bold">
                    هنوز سابقه قبلی (سال‌آوری، آفات مزمن و کوددهی/سمپاشی سال گذشته) برای این باغ ثبت نشده است.
                  </span>
                  {!isFarmer && onEditLand && (
                    <button
                      type="button"
                      onClick={() => onEditLand(land)}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-black text-xs transition shrink-0 print:hidden"
                    >
                      ثبت سابقه قبلی باغ
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ۴. خط زمانی یکپارچه اقدامات (Unified Timeline) */}
          {sections.timeline && (
            <section className="rounded-3xl border border-gray-200 p-4 sm:p-5 space-y-3.5 print:rounded-xl print:border-gray-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-gray-100 pb-3">
                <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-700" />
                  <span>خط زمانی یکپارچه اقدامات و سوابق باغ ({toPersianNumbers(filteredTimeline.length)} رویداد)</span>
                </h3>

                {/* تب‌های فیلتر هم‌اندازه برای خط زمانی (مخفی در چاپ) */}
                <div className="grid grid-cols-4 gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-black w-full sm:w-auto sm:min-w-[320px] print:hidden">
                  {[
                    { id: 'all' as const, label: 'همه' },
                    { id: 'visit' as const, label: 'پایش‌ها' },
                    { id: 'task' as const, label: 'دستورالعمل' },
                    { id: 'analysis' as const, label: 'آزمایش' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTimelineFilter(tab.id)}
                      className={`w-full py-1.5 px-1.5 rounded-lg transition text-center ${
                        timelineFilter === tab.id ? 'bg-emerald-700 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTimeline.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredTimeline.map(item => (
                    <div
                      key={item.id}
                      className="bg-gray-50/70 border border-gray-200/80 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 print:bg-white print-avoid-break"
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-black bg-white border border-gray-200 px-2 py-0.5 rounded-lg text-gray-700">
                            {item.date}
                          </span>
                          <span className="text-xs font-black text-gray-900">{item.title}</span>
                        </div>
                        {item.subtitle && <p className="text-[11px] font-bold text-gray-600">{item.subtitle}</p>}
                        {item.description && (
                          <p className="text-[11px] text-gray-700 leading-relaxed">{item.description}</p>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-black px-2.5 py-1 rounded-lg border whitespace-nowrap self-start shrink-0 ${
                          item.statusTone === 'emerald'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : item.statusTone === 'amber'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : item.statusTone === 'rose'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-bold text-center py-6">
                  هنوز رویدادی در این دسته برای این باغ ثبت نشده است.
                </p>
              )}
            </section>
          )}

          {/* ۵. جدول سوابق پایش میدانی و آفات */}
          {sections.visits && (
            <section className="rounded-3xl border border-gray-200 p-4 sm:p-5 space-y-3 print:rounded-xl print:border-gray-300">
              <h3 className="text-sm font-black text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-2.5">
                <ClipboardCheck className="w-4 h-4 text-emerald-700" />
                <span>سوابق پایش میدانی، آفات و توصیه‌های کارشناسی ({toPersianNumbers(landVisits.length)} بازدید)</span>
              </h3>

              {landVisits.length > 0 ? (
                <div className="space-y-2.5">
                  {landVisits.map(visit => (
                    <div
                      key={visit.id}
                      className="border border-gray-200/90 rounded-2xl p-3.5 bg-white space-y-2 print-avoid-break"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black bg-emerald-50 text-emerald-900 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                            تاریخ: {visit.visitDate}
                          </span>
                          {visit.growthStage && (
                            <span className="font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded-lg">
                              فاز رشدی: {visit.growthStage}
                            </span>
                          )}
                          {visit.cropYearStatus && (
                            <span className="font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg">
                              {visit.cropYearStatus}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg ${
                            visit.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {visit.isApproved ? 'تایید کارشناس' : 'در انتظار بررسی'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-2 text-[11px] bg-gray-50 rounded-xl p-2.5 border border-gray-100">
                        <div>
                          <span className="text-gray-400 block">پسیل و تراکم:</span>
                          <span className="font-bold text-gray-800">
                            {visit.psyllid || '---'} {visit.psyllaDensity ? `(${visit.psyllaDensity})` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">سایر آفات / کنه:</span>
                          <span className="font-bold text-gray-800">
                            {[visit.stinkbugStatus, visit.miteStatus, visit.otherPests]
                              .filter(s => s && !s.includes('بدون آلودگی'))
                              .join('، ') || 'بدون آلودگی خاص'}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">تغذیه و شوری:</span>
                          <span className="font-bold text-gray-800">
                            {[visit.nutrientDeficiency, visit.salinityInjury].filter(Boolean).join(' | ') || 'مطلوب'}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">شادابی و باردهی:</span>
                          <span className="font-bold text-gray-800">
                            {[visit.treeVigor, visit.fruitLoad].filter(Boolean).join(' / ') || '---'}
                          </span>
                        </div>
                      </div>

                      {visit.expertRecommendation && (
                        <div className="text-xs bg-emerald-50/50 border border-emerald-200/70 rounded-xl p-2.5">
                          <span className="font-black text-emerald-900">توصیه تخصصی: </span>
                          <span className="text-gray-800 font-medium leading-relaxed">{visit.expertRecommendation}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-bold text-center py-6">
                  هنوز گزارش بازدید میدانی برای این باغ ثبت نشده است.
                </p>
              )}
            </section>
          )}

          {/* ۶. کارنامه دستورالعمل‌ها و اجرای باغدار */}
          {sections.tasks && (
            <section className="rounded-3xl border border-gray-200 p-4 sm:p-5 space-y-3 print:rounded-xl print:border-gray-300">
              <h3 className="text-sm font-black text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-2.5">
                <CheckSquare className="w-4 h-4 text-blue-700" />
                <span>کارنامه دستورالعمل‌ها و اقدامات انجام‌شده ({toPersianNumbers(landTasks.length)} مورد)</span>
              </h3>

              {landTasks.length > 0 ? (
                <div className="space-y-2.5">
                  {landTasks.map(task => (
                    <div
                      key={task.id}
                      className="border border-gray-200/90 rounded-2xl p-3.5 bg-white space-y-2 print-avoid-break"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 border border-gray-200 flex items-center gap-1">
                            {task.category === 'pest_control' && <ShieldAlert className="w-3 h-3" />}
                            {task.category === 'nutrition' && <Sprout className="w-3 h-3 text-emerald-700" />}
                            {task.category === 'agronomy' && <Activity className="w-3 h-3" />}
                            {task.category === 'pest_control'
                              ? 'آفات و بیماری‌ها'
                              : task.category === 'nutrition'
                                ? 'تغذیه و کوددهی'
                                : 'عملیات زراعی'}
                          </span>
                          <span className="text-xs font-black text-gray-900">{task.title}</span>
                        </div>

                        <span
                          className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg border flex items-center gap-1 ${
                            task.isConfirmed
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : task.farmerDone
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {task.isConfirmed ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : task.farmerDone ? (
                            <Clock className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {task.isConfirmed
                            ? 'تایید نهایی کارشناس'
                            : task.farmerDone
                              ? 'انجام شده (در انتظار تایید)'
                              : 'در انتظار اجرا'}
                        </span>
                      </div>

                      {task.description && (
                        <p className="text-xs text-gray-600 leading-relaxed">{task.description}</p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 text-[11px] bg-gray-50 rounded-xl p-2.5 border border-gray-100">
                        <div>
                          <span className="text-gray-400">صدور / مهلت: </span>
                          <span className="font-mono font-bold text-gray-800">
                            {task.createdAt || '---'} / {task.dueDate || '---'}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400">اجرای باغدار: </span>
                          <span className="font-bold text-gray-800">
                            {task.farmerDone ? `انجام شد (${task.farmerDoneAt || '---'})` : 'انجام نشده'}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400">تایید ناظر: </span>
                          <span className="font-bold text-emerald-800">
                            {task.isConfirmed ? `${task.confirmedByName || 'تایید شد'} (${task.confirmedAt || '---'})` : '---'}
                          </span>
                        </div>
                      </div>

                      {task.farmerNote && (
                        <div className="text-[11px] bg-blue-50/60 border border-blue-200/70 rounded-xl p-2 text-gray-800">
                          <span className="font-black text-blue-900">گزارش اجرای باغدار: </span>
                          {task.farmerNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-bold text-center py-6">
                  هنوز دستورالعملی برای این باغ صادر نشده است.
                </p>
              )}
            </section>
          )}

          {/* ۷. جدول مقایسه‌ای سوابق آنالیز آب، خاک و برگ */}
          {sections.analyses && (
            <section className="rounded-3xl border border-gray-200 p-4 sm:p-5 space-y-3 print:rounded-xl print:border-gray-300 print-avoid-break">
              <h3 className="text-sm font-black text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-2.5">
                <FlaskConical className="w-4 h-4 text-purple-700" />
                <span>سوابق آزمایش‌های آب، خاک و برگ ({toPersianNumbers(landAnalyses.length)} برگه)</span>
              </h3>

              {landAnalyses.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-gray-100 text-gray-700 font-black">
                        <th className="p-2 border border-gray-200 text-right">تاریخ / نوع</th>
                        <th className="p-2 border border-gray-200 text-center">آب (ECw / pH / SAR)</th>
                        <th className="p-2 border border-gray-200 text-center">EC خاک</th>
                        <th className="p-2 border border-gray-200 text-center">pH خاک</th>
                        <th className="p-2 border border-gray-200 text-center">بافت / آهک</th>
                        <th className="p-2 border border-gray-200 text-center">ازت (N%)</th>
                        <th className="p-2 border border-gray-200 text-center">فسفر (P%)</th>
                        <th className="p-2 border border-gray-200 text-center">پتاسیم (K%)</th>
                        <th className="p-2 border border-gray-200 text-center">Fe / Zn / B</th>
                      </tr>
                    </thead>
                    <tbody>
                      {landAnalyses.map(a => {
                        const { water, soil, leaf, types } = getMergedAnalysisMaps(a);
                        const typeLabel = types
                          .map(t => (t === 'water' ? 'آب' : t === 'soil' ? 'خاک' : 'برگ'))
                          .join('، ');
                        const extraWater = buildExtraParamsText(water, new Set(['waterEc', 'waterPh', 'waterSar']));
                        const extraSoil = buildExtraParamsText(
                          soil,
                          new Set(['soilEc', 'soilPh', 'soilTexture', 'soilTnv', 'soilOc', 'soilSar'])
                        );
                        const extraLeaf = buildExtraParamsText(
                          leaf,
                          new Set(['leafN', 'leafP', 'leafRefK', 'leafFe', 'leafZn', 'leafB'])
                        );

                        return (
                          <React.Fragment key={a.id}>
                            <tr className="bg-white font-bold text-gray-800">
                              <td className="p-2 border border-gray-200 whitespace-nowrap">
                                <div className="font-mono">{a.analysisDate}</div>
                                <div className="text-[10px] text-emerald-700">{typeLabel || 'خاک و برگ'}</div>
                              </td>
                              <td className="p-2 border border-gray-200 text-center font-mono" dir="ltr">
                                {Object.keys(water).length > 0
                                  ? `${water.waterEc ?? '-'} / ${water.waterPh ?? '-'} / ${water.waterSar ?? '-'}`
                                  : '---'}
                              </td>
                              <td className="p-2 border border-gray-200 text-center font-mono">{soil.soilEc ?? '---'}</td>
                              <td className="p-2 border border-gray-200 text-center font-mono">{soil.soilPh ?? '---'}</td>
                              <td className="p-2 border border-gray-200 text-center">
                                {soil.soilTexture || '---'} {soil.soilTnv !== undefined ? `(${soil.soilTnv}%)` : ''}
                              </td>
                              <td className="p-2 border border-gray-200 text-center font-mono">{leaf.leafN ?? '---'}</td>
                              <td className="p-2 border border-gray-200 text-center font-mono">{leaf.leafP ?? '---'}</td>
                              <td className="p-2 border border-gray-200 text-center font-mono text-emerald-800">{leaf.leafRefK ?? '---'}</td>
                              <td className="p-2 border border-gray-200 text-center font-mono">
                                {leaf.leafFe ?? '-'} / {leaf.leafZn ?? '-'} / {leaf.leafB ?? '-'}
                              </td>
                            </tr>
                            {(extraWater || extraSoil || extraLeaf) && (
                              <tr className="bg-gray-50/80">
                                <td colSpan={9} className="p-2 border border-gray-200 text-[10px] text-gray-700 leading-relaxed space-y-0.5">
                                  {extraWater && <div><span className="font-black text-sky-900">تکمیلی آب: </span>{extraWater}</div>}
                                  {extraSoil && <div><span className="font-black text-amber-900">تکمیلی خاک: </span>{extraSoil}</div>}
                                  {extraLeaf && <div><span className="font-black text-emerald-900">تکمیلی برگ: </span>{extraLeaf}</div>}
                                </td>
                              </tr>
                            )}
                            {a.leafInterpretation && (
                              <tr className="bg-purple-50/40">
                                <td colSpan={9} className="p-2 border border-gray-200 text-gray-700 leading-relaxed">
                                  <span className="font-black text-purple-900">تفسیر آزمایشگاه: </span>
                                  {a.leafInterpretation}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-bold text-center py-6">
                  هنوز برگه آنالیز آزمایشگاهی برای این باغ ثبت نشده است.
                </p>
              )}
            </section>
          )}

          {/* پاورقی رسمی و محل امضای کارشناس و باغدار (مخصوص نسخه چاپی و بایگانی) */}
          <div className="border-t-2 border-dashed border-gray-300 pt-5 mt-6 print-avoid-break">
            <div className="grid grid-cols-2 gap-6 text-xs">
              <div className="border border-gray-200 rounded-2xl p-4 min-h-[96px] flex flex-col justify-between bg-gray-50/40 print:bg-white">
                <span className="font-black text-gray-800">تایید و امضای کارشناس ناظر / مسئول فنی باغات</span>
                <div className="flex justify-between items-end text-[11px] text-gray-500 pt-6">
                  <span>نام: {user?.name || '........................'}</span>
                  <span>تاریخ و امضا</span>
                </div>
              </div>

              <div className="border border-gray-200 rounded-2xl p-4 min-h-[96px] flex flex-col justify-between bg-gray-50/40 print:bg-white">
                <span className="font-black text-gray-800">تایید و امضای مالک / بهره‌بردار باغ</span>
                <div className="flex justify-between items-end text-[11px] text-gray-500 pt-6">
                  <span>نام: {owner?.name || '........................'}</span>
                  <span>تاریخ و امضا</span>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-gray-400 font-bold text-center mt-4">
              این پرونده به‌صورت سیستمی از سامانه جامع مدیریت باغات پسته (AgriManage) در تاریخ {todayFormatted} استخراج گردیده است.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LandDossierModal;
