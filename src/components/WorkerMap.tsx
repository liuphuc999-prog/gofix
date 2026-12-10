import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { WorkerSummary } from '../types/gofix.ts';

interface WorkerMapProps {
  workers: WorkerSummary[];
  centerLat?: number;
  centerLng?: number;
  radiusKm?: number;
  onSelectWorker?: (slug: string) => void;
  heightClass?: string;
}

export const WorkerMap: React.FC<WorkerMapProps> = ({
  workers,
  centerLat,
  centerLng,
  radiusKm,
  onSelectWorker,
  heightClass = 'h-[420px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const fallbackLat = centerLat ?? workers[0]?.serviceLat ?? 10.7769;
    const fallbackLng = centerLng ?? workers[0]?.serviceLng ?? 106.7009;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        center: [fallbackLat, fallbackLng],
        zoom: 12,
        scrollWheelZoom: false,
      });

      const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      });
      tiles.on('tileerror', () => setTileError(true));
      tiles.addTo(mapRef.current);
    }

    const map = mapRef.current;

    // Clear old non-tile layers
    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer);
      }
    });

    if (typeof centerLat === 'number' && typeof centerLng === 'number') {
      const userMarker = L.circleMarker([centerLat, centerLng], {
        radius: 7,
        color: '#0F291E',
        fillColor: '#9AD94B',
        fillOpacity: 1,
        weight: 2,
      }).addTo(map);
      userMarker.bindTooltip('Vị trí tìm kiếm của bạn', { direction: 'top' });

      if (radiusKm && radiusKm > 0) {
        L.circle([centerLat, centerLng], {
          radius: radiusKm * 1000,
          color: '#16A34A',
          fillColor: '#16A34A',
          fillOpacity: 0.08,
          weight: 1.5,
        }).addTo(map);
      }
    }

    const bounds: L.LatLngTuple[] = [];
    if (typeof centerLat === 'number' && typeof centerLng === 'number') {
      bounds.push([centerLat, centerLng]);
    }

    workers.forEach((w) => {
      bounds.push([w.serviceLat, w.serviceLng]);
      const icon = L.divIcon({
        className: 'gofix-map-pin',
        html: `<div style="background:#16A34A;color:#fff;border:2px solid #fff;border-radius:999px;padding:3px 7px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 2px 8px rgba(15,41,30,0.28);font-family:'Be Vietnam Pro',sans-serif;">${w.displayName.split(' ').slice(-1)[0]} · ${w.avgRating.toFixed(1)}★</div>`,
        iconSize: [88, 24],
        iconAnchor: [44, 12],
      });

      const marker = L.marker([w.serviceLat, w.serviceLng], { icon }).addTo(map);

      const popupEl = document.createElement('div');
      popupEl.style.fontFamily = "'Be Vietnam Pro', sans-serif";
      popupEl.style.minWidth = '180px';

      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '700';
      titleEl.style.color = '#0F291E';
      titleEl.style.fontSize = '12.5px';
      titleEl.textContent = w.businessName || w.displayName;

      const metaEl = document.createElement('div');
      metaEl.style.color = '#475569';
      metaEl.style.fontSize = '11.5px';
      metaEl.style.marginTop = '3px';
      metaEl.textContent = `${w.categories[0]?.name || 'Dịch vụ địa phương'}${w.distanceKm !== null ? ` · ${w.distanceKm} km` : ''}`;

      const btnEl = document.createElement('button');
      btnEl.type = 'button';
      btnEl.textContent = 'Xem hồ sơ thợ';
      btnEl.style.marginTop = '8px';
      btnEl.style.width = '100%';
      btnEl.style.padding = '6px 10px';
      btnEl.style.borderRadius = '6px';
      btnEl.style.background = '#16A34A';
      btnEl.style.color = '#FFFFFF';
      btnEl.style.fontSize = '11.5px';
      btnEl.style.fontWeight = '600';
      btnEl.style.border = 'none';
      btnEl.style.cursor = 'pointer';
      btnEl.addEventListener('click', () => {
        onSelectWorker?.(w.slug);
      });

      popupEl.appendChild(titleEl);
      popupEl.appendChild(metaEl);
      popupEl.appendChild(btnEl);
      marker.bindPopup(popupEl);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [workers, centerLat, centerLng, radiusKm, onSelectWorker]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full z-0" />
      {tileError && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-white/95 px-3 py-1.5 text-xs text-slate-600 shadow">
          Bản đồ OpenStreetMap đang hiển thị tọa độ phục vụ khu vực
        </div>
      )}
    </div>
  );
};
