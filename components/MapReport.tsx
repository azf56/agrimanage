import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Land, WaterSource, LabAnalysis, Owner } from '../types';
import { Droplets, AlertCircle, Layers, Trees, Link2, Eye, EyeOff, RotateCcw, Users } from 'lucide-react';
import { parseCoordinates, createOSMUrl } from './OSMMapPicker';
import { toPersianNumbers } from '../jalaliDate';

interface MapReportProps {
  lands: Land[];
  owners?: Owner[];
  waterSources?: WaterSource[];
  waterTests?: any[];
  labAnalyses?: LabAnalysis[];
  soilTests?: any[];
  defaultOwnerId?: string;
}

// Distinct, high-contrast water-network hues so lands fed by different wells are visually grouped
const WELL_PALETTE = [
  '#0284c7', // sky-600
  '#2563eb', // blue-600
  '#0d9488', // teal-600
  '#4f46e5', // indigo-600
  '#0891b2', // cyan-600
  '#7c3aed', // violet-600
  '#0369a1', // sky-700
  '#0f766e'  // teal-700
];

function calcDistanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function formatDistanceFa(meters: number): string {
  if (!Number.isFinite(meters) || meters < 1) return 'کمتر از ۱ متر';
  if (meters < 1000) return `${toPersianNumbers(Math.round(meters))} متر`;
  return `${toPersianNumbers((meters / 1000).toFixed(2))} کیلومتر`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const MapReport: React.FC<MapReportProps> = ({
  lands = [],
  owners = [],
  waterSources = [],
  waterTests = [],
  labAnalyses = [],
  soilTests = [],
  defaultOwnerId = ''
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);

  const [showConnections, setShowConnections] = useState(true);
  const [focusedWellId, setFocusedWellId] = useState<string>('');
  const [onlyDefaultOwner, setOnlyDefaultOwner] = useState(false);

  // Reset owner filter if default owner is cleared
  useEffect(() => {
    if (!defaultOwnerId) {
      setOnlyDefaultOwner(false);
    }
  }, [defaultOwnerId]);

  const activeDefaultOwner = useMemo(
    () => (defaultOwnerId ? owners.find(o => o.id === defaultOwnerId) || null : null),
    [defaultOwnerId, owners]
  );

  const ownerMap = useMemo(() => {
    const map = new Map<string, Owner>();
    owners.forEach(o => map.set(o.id, o));
    return map;
  }, [owners]);

  const parseCoords = (url?: string, lat?: string | number, lng?: string | number): [number, number] | null => {
    const latNum = typeof lat === 'string' ? parseFloat(lat) : Number(lat);
    const lngNum = typeof lng === 'string' ? parseFloat(lng) : Number(lng);

    if (latNum && lngNum && !isNaN(latNum) && !isNaN(lngNum)) {
      return [latNum, lngNum];
    }
    return parseCoordinates(url);
  };

  const visibleLands = useMemo(() => {
    let list = lands;
    if (onlyDefaultOwner && defaultOwnerId) {
      list = list.filter(l => l.ownerId === defaultOwnerId || l.farmerId === defaultOwnerId);
    }
    if (focusedWellId) {
      list = list.filter(l => l.waterSourceId === focusedWellId);
    }
    return list;
  }, [lands, onlyDefaultOwner, defaultOwnerId, focusedWellId]);

  const allWaterRaw = useMemo(
    () => (waterSources.length > 0 ? waterSources : waterTests),
    [waterSources, waterTests]
  );

  const visibleWaters = useMemo(() => {
    if (focusedWellId) {
      return allWaterRaw.filter((w: any) => w.id === focusedWellId);
    }
    if (onlyDefaultOwner && defaultOwnerId) {
      const neededWellIds = new Set(visibleLands.map(l => l.waterSourceId).filter(Boolean));
      return allWaterRaw.filter((w: any) => neededWellIds.has(w.id));
    }
    return allWaterRaw;
  }, [allWaterRaw, focusedWellId, onlyDefaultOwner, defaultOwnerId, visibleLands]);

  // Pre-compute well summaries and connection stats for sidebar & map rendering
  const wellSummaries = useMemo(() => {
    const baseLands =
      onlyDefaultOwner && defaultOwnerId
        ? lands.filter(l => l.ownerId === defaultOwnerId || l.farmerId === defaultOwnerId)
        : lands;

    return allWaterRaw.map((water: any, idx: number) => {
      const coords = parseCoords(water.wellMapUrl || water.osmUrl, water.latitude, water.longitude);
      const connectedLands = baseLands.filter(l => l.waterSourceId === water.id);
      const connectedWithCoords = connectedLands.filter(l =>
        Boolean(parseCoords(l.osmUrl || l.googleMapUrl, l.latitude, l.longitude))
      );
      const totalHectares = connectedLands.reduce(
        (sum, l) => sum + (Number(l.areaHectares) || Number(l.area) || 0),
        0
      );
      return {
        id: water.id as string,
        name: (water.name || water.wellName || 'چاه کشاورزی') as string,
        color: WELL_PALETTE[idx % WELL_PALETTE.length],
        coords,
        connectedLands,
        connectedWithCoordsCount: connectedWithCoords.length,
        totalHectares
      };
    });
  }, [allWaterRaw, lands, onlyDefaultOwner, defaultOwnerId]);

  const totalRenderedConnections = useMemo(() => {
    const wellCoordsMap = new Map<string, [number, number]>();
    visibleWaters.forEach((w: any) => {
      const c = parseCoords(w.wellMapUrl || w.osmUrl, w.latitude, w.longitude);
      if (c && w.id) wellCoordsMap.set(w.id, c);
    });
    return visibleLands.reduce((acc, land) => {
      if (!land.waterSourceId || !wellCoordsMap.has(land.waterSourceId)) return acc;
      const lc = parseCoords(land.osmUrl || land.googleMapUrl, land.latitude, land.longitude);
      return lc ? acc + 1 : acc;
    }, 0);
  }, [visibleLands, visibleWaters]);

  useEffect(() => {
    const L = (window as any).L;
    if (typeof window === 'undefined' || !L || !mapContainerRef.current) return;

    if (!mapRef.current) {
      const osmStandard = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      });
      const osmTopo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: 'Map data: OpenStreetMap contributors, SRTM | OpenTopoMap',
        maxZoom: 17
      });
      const satellite = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Esri World Imagery',
          maxZoom: 19
        }
      );

      mapRef.current = L.map(mapContainerRef.current, {
        center: [35.118, 57.184],
        zoom: 12,
        layers: [osmStandard]
      });

      const baseMaps = {
        'نقشه خیابان‌ها OpenStreetMap': osmStandard,
        'نقشه توپوگرافی': osmTopo,
        'نقشه ماهواره‌ای': satellite
      };
      L.control.layers(baseMaps, {}, { position: 'topleft' }).addTo(mapRef.current);

      layerGroupRef.current = L.featureGroup().addTo(mapRef.current);

      setTimeout(() => {
        if (mapRef.current) {
          mapRef.current.invalidateSize();
        }
      }, 200);
    }

    // Reset markers & lines
    if (layerGroupRef.current) {
      layerGroupRef.current.clearLayers();
    }

    const L_INSTANCE = (window as any).L;

    // Build lookup of water sources with coordinates and assigned network color
    const waterLookup = new Map<
      string,
      { water: any; coords: [number, number]; color: string }
    >();
    const colorByWellId = new Map<string, string>();
    wellSummaries.forEach(ws => colorByWellId.set(ws.id, ws.color));

    visibleWaters.forEach((water: any, idx: number) => {
      const coords = parseCoords(water.wellMapUrl || water.osmUrl, water.latitude, water.longitude);
      if (coords && water.id) {
        waterLookup.set(water.id, {
          water,
          coords,
          color: colorByWellId.get(water.id) || WELL_PALETTE[idx % WELL_PALETTE.length]
        });
      }
    });

    // 1. Draw Well-to-Land Connection Lines first (so markers stay cleanly on top)
    if (showConnections) {
      visibleLands.forEach(land => {
        if (!land.waterSourceId) return;
        const wellEntry = waterLookup.get(land.waterSourceId);
        if (!wellEntry) return;
        const landCoords = parseCoords(land.osmUrl || land.googleMapUrl, land.latitude, land.longitude);
        if (!landCoords) return;

        const distanceText = formatDistanceFa(calcDistanceMeters(wellEntry.coords, landCoords));
        const ownerName = ownerMap.get(land.ownerId || land.farmerId || '')?.name || 'نامشخص';
        const wellName = wellEntry.water.name || wellEntry.water.wellName || 'چاه موتور';
        const landName = land.name || land.title || 'باغ پسته';

        // Crisp white halo underneath for visibility on satellite & terrain tiles
        const haloLine = L_INSTANCE.polyline([wellEntry.coords, landCoords], {
          color: '#ffffff',
          weight: 6,
          opacity: 0.75,
          interactive: false
        });
        layerGroupRef.current.addLayer(haloLine);

        // Styled dashed irrigation supply line
        const supplyLine = L_INSTANCE.polyline([wellEntry.coords, landCoords], {
          color: wellEntry.color,
          weight: 3,
          opacity: 0.92,
          dashArray: '8, 6',
          lineCap: 'round'
        });

        const tooltipHTML = `
          <div style="direction: rtl; text-align: right; font-family: system-ui, -apple-system, sans-serif; font-size: 11px; line-height: 1.6;">
            <div style="font-weight: 800; color: #0f172a;">💧 ${escapeHtml(wellName)} ← 🌿 ${escapeHtml(landName)}</div>
            <div style="color: #475569;">مالک: <b>${escapeHtml(ownerName)}</b> · فاصله مستقیم: <b>${escapeHtml(distanceText)}</b></div>
          </div>
        `;

        supplyLine.bindTooltip(tooltipHTML, {
          sticky: true,
          direction: 'top',
          opacity: 0.96
        });

        supplyLine.on('mouseover', () => {
          supplyLine.setStyle({ weight: 5, opacity: 1 });
        });
        supplyLine.on('mouseout', () => {
          supplyLine.setStyle({ weight: 3, opacity: 0.92 });
        });

        layerGroupRef.current.addLayer(supplyLine);
      });
    }

    // 2. Process Lands (باغات پسته)
    visibleLands.forEach(land => {
      const coords = parseCoords(land.osmUrl || land.googleMapUrl, land.latitude, land.longitude);
      if (coords) {
        const osmLink = createOSMUrl(coords[0], coords[1]);
        const ownerName = ownerMap.get(land.ownerId || land.farmerId || '')?.name || 'نامشخص';
        const assignedWell = land.waterSourceId ? waterLookup.get(land.waterSourceId) : undefined;
        const assignedWellFallback = land.waterSourceId
          ? allWaterRaw.find((w: any) => w.id === land.waterSourceId)
          : undefined;
        const wellLabel = assignedWell?.water?.name || assignedWellFallback?.name || 'تعریف نشده';

        const latestAnalysis = (labAnalyses || soilTests)
          .filter((t: any) => t.landId === land.id)
          .sort(
            (a: any, b: any) =>
              new Date(b.analysisDate || b.testDate || '').getTime() -
              new Date(a.analysisDate || a.testDate || '').getTime()
          )[0];

        const popupHTML = `
          <div style="direction: rtl; text-align: right; min-width: 260px; font-family: system-ui, -apple-system, sans-serif; padding: 4px;">
            <div style="border-bottom: 2px solid #16a34a; margin-bottom: 8px; padding-bottom: 6px;">
              <span style="background: #dcfce7; color: #166534; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 6px; display: inline-block; margin-bottom: 4px;">باغ پسته</span>
              <h3 style="margin: 0; color: #14532d; font-size: 15px; font-weight: 800;">${escapeHtml(land.name || land.title)}</h3>
              <div style="font-size: 11px; color: #15803d; font-weight: 700; margin-top: 2px;">مالک: ${escapeHtml(ownerName)}</div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px; font-size: 11px;">
               <div style="background: #f0fdf4; padding: 6px; border-radius: 8px; border: 1px solid #dcfce7;"><b>رقم:</b><br/>${escapeHtml(land.pistachioRootstock || land.cropType || 'پسته')}</div>
               <div style="background: #f0fdf4; padding: 6px; border-radius: 8px; border: 1px solid #dcfce7;"><b>مساحت:</b><br/>${escapeHtml(land.areaHectares || land.area || 1)} هکتار</div>
            </div>
            <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
              <span style="color: #1e40af;">منبع آب متصل:</span>
              <b style="color: #1e3a8a;">${escapeHtml(wellLabel)}</b>
            </div>
            ${latestAnalysis ? `
              <div style="background: #fdf4ff; border: 1px solid #f5d0fe; border-radius: 8px; padding: 6px; margin-bottom: 8px; font-size: 11px;">
                <p style="margin: 0 0 4px 0; font-size: 10px; font-weight: bold; color: #86198f;">
                  آخرین آنالیز (${escapeHtml(latestAnalysis.analysisDate || latestAnalysis.testDate)})
                </p>
                <div style="display: flex; justify-content: space-between;"><span>EC خاک:</span> <b>${escapeHtml(latestAnalysis.soilEc || latestAnalysis.ec || '-')}</b></div>
                <div style="display: flex; justify-content: space-between;"><span>pH:</span> <b>${escapeHtml(latestAnalysis.soilPh || latestAnalysis.ph || '-')}</b></div>
              </div>
            ` : ''}
            <a href="${osmLink}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background: #16a34a; color: white; text-decoration: none; padding: 5px 8px; border-radius: 6px; font-size: 11px; font-weight: bold;">
              مشاهده موقعیت در OpenStreetMap ↗
            </a>
          </div>
        `;

        const marker = L_INSTANCE.marker(coords, {
          icon: L_INSTANCE.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
          })
        }).bindPopup(popupHTML, { maxWidth: 350 });
        layerGroupRef.current.addLayer(marker);
      }
    });

    // 3. Process Water Sources (چاه‌های موتور)
    visibleWaters.forEach((water: any) => {
      const coords = parseCoords(water.wellMapUrl || water.osmUrl, water.latitude, water.longitude);
      if (coords) {
        const osmLink = createOSMUrl(coords[0], coords[1]);
        const connectedToWell = visibleLands.filter(l => l.waterSourceId === water.id);
        const totalWellArea = connectedToWell.reduce(
          (sum, l) => sum + (Number(l.areaHectares) || Number(l.area) || 0),
          0
        );
        const wellColor = colorByWellId.get(water.id) || '#2563eb';
        const connectedListHTML =
          connectedToWell.length > 0
            ? `
              <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
                <div style="font-weight: 800; color: #166534; margin-bottom: 4px;">
                  باغات متصل به این چاه (${toPersianNumbers(connectedToWell.length)} قطعه · ${toPersianNumbers(totalWellArea.toFixed(1))} هکتار):
                </div>
                <div style="color: #14532d; line-height: 1.6;">
                  ${connectedToWell.map(l => `• ${escapeHtml(l.name || l.title)}`).join('<br/>')}
                </div>
              </div>
            `
            : '';

        const popupHTML = `
          <div style="direction: rtl; text-align: right; min-width: 260px; font-family: system-ui, -apple-system, sans-serif; padding: 4px;">
            <div style="border-bottom: 2px solid ${wellColor}; margin-bottom: 8px; padding-bottom: 6px;">
              <span style="background: #dbeafe; color: #1e40af; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 6px; display: inline-block; margin-bottom: 4px;">چاه موتور و منبع آب</span>
              <h3 style="margin: 0; color: #1e3a8a; font-size: 15px; font-weight: 800;">${escapeHtml(water.name || water.wellName || 'چاه کشاورزی')}</h3>
            </div>
            <div style="background: #eff6ff; border: 1px solid #dbeafe; border-radius: 8px; padding: 6px; margin-bottom: 8px; font-size: 11px;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 3px;"><span>دبی:</span> <b>${escapeHtml(water.flowRate || '-')}</b></div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 3px;"><span>شوری (EC):</span> <b>${escapeHtml(water.waterEc || water.ec || '-')}</b></div>
              <div style="display: flex; justify-content: space-between;"><span>اسیدیته (pH):</span> <b>${escapeHtml(water.waterPh || water.ph || '-')}</b></div>
            </div>
            ${connectedListHTML}
            <a href="${osmLink}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background: #2563eb; color: white; text-decoration: none; padding: 5px 8px; border-radius: 6px; font-size: 11px; font-weight: bold;">
              مشاهده موقعیت در OpenStreetMap ↗
            </a>
          </div>
        `;

        const marker = L_INSTANCE.marker(coords, {
          icon: L_INSTANCE.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
          })
        }).bindPopup(popupHTML, { maxWidth: 350 });
        layerGroupRef.current.addLayer(marker);
      }
    });

    // Auto-zoom to fit markers & lines
    if (layerGroupRef.current && layerGroupRef.current.getLayers().length > 0) {
      try {
        mapRef.current.fitBounds(layerGroupRef.current.getBounds().pad(0.2));
      } catch {
        // ignore bounds calculation error if single point or zero width
      }
    }
  }, [
    visibleLands,
    visibleWaters,
    allWaterRaw,
    labAnalyses,
    soilTests,
    showConnections,
    wellSummaries,
    ownerMap
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3.5 bg-white p-4 rounded-3xl border border-gray-100 shadow-sm">
        <div>
          <h2 className="text-base sm:text-lg font-black text-gray-800">
            نقشه یکپارچه OpenStreetMap باغات پسته و منابع آب
          </h2>
          <p className="text-xs text-gray-500 font-bold mt-0.5">
            پایش موقعیت مکانی قطعات باغات، چاه‌های موتور و خطوط اتصال شبکه آب‌رسانی
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setShowConnections(prev => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black border transition flex items-center gap-1.5 whitespace-nowrap ${
              showConnections
                ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            {showConnections ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>خطوط اتصال چاه به باغات ({toPersianNumbers(totalRenderedConnections)})</span>
          </button>

          {activeDefaultOwner && (
            <button
              type="button"
              onClick={() => setOnlyDefaultOwner(prev => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border transition flex items-center gap-1.5 whitespace-nowrap ${
                onlyDefaultOwner
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {onlyDefaultOwner
                  ? `فقط باغات ${activeDefaultOwner.name}`
                  : `فیلتر باغات ${activeDefaultOwner.name}`}
              </span>
            </button>
          )}

          {focusedWellId && (
            <button
              type="button"
              onClick={() => setFocusedWellId('')}
              className="px-3 py-2 rounded-xl text-xs font-black bg-gray-100 hover:bg-gray-200 text-gray-800 transition flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>نمایش همه چاه‌ها</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 bg-white p-2 rounded-3xl shadow-sm border border-gray-100 overflow-hidden h-[520px] sm:h-[600px] relative">
          <div ref={mapContainerRef} className="h-full w-full z-10 rounded-2xl"></div>

          <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 bg-white/95 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl shadow-xl border border-gray-200 text-xs font-bold flex flex-col gap-2 min-w-[190px]">
            <div className="flex items-center gap-2.5">
              <div className="w-3.5 h-3.5 rounded-full bg-emerald-600 shadow-sm border-2 border-white shrink-0"></div>
              <span className="text-gray-700 tabular-nums">باغات پسته ({toPersianNumbers(visibleLands.length)})</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-3.5 h-3.5 rounded-full bg-blue-600 shadow-sm border-2 border-white shrink-0"></div>
              <span className="text-gray-700 tabular-nums">چاه‌های موتور ({toPersianNumbers(visibleWaters.length)})</span>
            </div>
            {showConnections && (
              <div className="flex items-center gap-2.5">
                <div className="w-5 border-t-2 border-dashed border-sky-600 shrink-0"></div>
                <span className="text-gray-700 tabular-nums">
                  اتصال چاه به باغ ({toPersianNumbers(totalRenderedConnections)})
                </span>
              </div>
            )}
            <div className="pt-2 border-t flex items-center gap-1.5 text-[10px] text-emerald-800 font-black">
              <Layers className="w-3.5 h-3.5" /> نقشه فعال: OpenStreetMap
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Well-to-Land Network Directory */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-sky-700 shrink-0" />
                شبکه چاه‌ها و باغات متصل
              </h3>
              <span className="text-[11px] font-bold text-gray-500 tabular-nums">
                {toPersianNumbers(wellSummaries.length)} منبع آب
              </span>
            </div>

            {wellSummaries.length === 0 ? (
              <p className="text-xs text-gray-400 font-bold py-4 text-center">
                هنوز هیچ چاه یا منبع آبی ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pl-0.5">
                {wellSummaries.map(well => {
                  const isFocused = focusedWellId === well.id;
                  return (
                    <button
                      key={well.id}
                      type="button"
                      onClick={() => setFocusedWellId(prev => (prev === well.id ? '' : well.id))}
                      className={`w-full text-right p-3 rounded-2xl border transition space-y-1.5 ${
                        isFocused
                          ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-200'
                          : 'bg-gray-50/70 border-gray-200/80 hover:bg-white hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white shadow-xs"
                            style={{ backgroundColor: well.color }}
                          />
                          <span className="text-xs font-black text-gray-900 truncate">
                            {well.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-black text-sky-800 whitespace-nowrap tabular-nums">
                          {toPersianNumbers(well.connectedLands.length)} باغ
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-gray-500 font-bold tabular-nums">
                        <span>سطح زیرپوشش: {toPersianNumbers(well.totalHectares.toFixed(1))} هکتار</span>
                        {!well.coords && (
                          <span className="text-amber-700">بدون مختصات</span>
                        )}
                      </div>

                      {well.connectedLands.length > 0 && (
                        <div className="text-[10px] text-gray-600 font-bold truncate pt-1 border-t border-gray-200/70">
                          {well.connectedLands.map(l => l.name || l.title).join(' · ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Guide Box */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-100 shadow-sm">
            <h3 className="text-xs font-black text-gray-800 mb-2.5 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-emerald-700" />
              راهنمای لایه‌ها و پایش مکانی
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed font-medium mb-3">
              زمین‌هایی که منبع آب مشترک دارند با خطوط نقطه‌چین رنگی به چاه موتور خود متصل نمایش داده می‌شوند. با کلیک روی هر چاه در فهرست بالا، فقط همان چاه و باغات متصل به آن روی نقشه متمرکز می‌شوند.
            </p>
            <div className="p-3 bg-emerald-50 text-emerald-900 rounded-2xl border border-emerald-100 text-xs font-bold flex items-center gap-2">
              <Trees className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>برای مشاهده فاصله مستقیم و مشخصات خط آب‌رسانی، نشانگر را روی خط اتصال نگه دارید.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapReport;
