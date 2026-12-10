import React, { useCallback, useEffect, useState } from 'react';
import { LocateFixed, Map as MapIcon, List, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { WorkerSummary } from '../types/gofix.ts';
import { WorkerCard } from '../components/WorkerCard.tsx';
import { WorkerMap } from '../components/WorkerMap.tsx';

interface SearchPageProps {
  queryString: string;
  onNavigate: (path: string) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({ queryString, onNavigate }) => {
  const { bootstrap } = useAuth();
  const initialParams = new URLSearchParams(queryString);

  const [q, setQ] = useState(initialParams.get('q') || '');
  const [categorySlug, setCategorySlug] = useState(initialParams.get('category') || '');
  const [provinceSlug, setProvinceSlug] = useState(initialParams.get('province') || '');
  const [wardSlug, setWardSlug] = useState(initialParams.get('ward') || '');
  const [radiusKm, setRadiusKm] = useState<number>(Number(initialParams.get('radius')) || 15);
  const [minRating, setMinRating] = useState<number>(Number(initialParams.get('minRating')) || 0);
  const [verifiedOnly, setVerifiedOnly] = useState(initialParams.get('verified') === 'true');
  const [sort, setSort] = useState<'nearest' | 'rating' | 'completeness' | 'relevance'>(
    (initialParams.get('sort') as 'nearest' | 'rating' | 'completeness' | 'relevance') || 'relevance'
  );
  const [lat, setLat] = useState<number | undefined>(
    initialParams.get('lat') ? Number(initialParams.get('lat')) : undefined
  );
  const [lng, setLng] = useState<number | undefined>(
    initialParams.get('lng') ? Number(initialParams.get('lng')) : undefined
  );
  const [page, setPage] = useState(1);

  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');

  const categories = bootstrap?.categories || [];
  const locations = bootstrap?.locations || [];
  const provinces = locations.filter((l) => l.level === 'province');
  const selectedProvinceObj = provinces.find((p) => p.slug === provinceSlug);
  const wards = selectedProvinceObj
    ? locations.filter((l) => l.level === 'ward' && l.parentId === selectedProvinceObj.id)
    : locations.filter((l) => l.level === 'ward');

  const fetchWorkers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (categorySlug) params.set('category', categorySlug);
      if (provinceSlug) params.set('province', provinceSlug);
      if (wardSlug) params.set('ward', wardSlug);
      if (typeof lat === 'number' && typeof lng === 'number') {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
        params.set('radius', String(radiusKm));
      }
      if (minRating > 0) params.set('minRating', String(minRating));
      if (verifiedOnly) params.set('verified', 'true');
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '10');

      const res = await fetch(`/api/workers/search?${params.toString()}`);
      const data = await res.json();
      setWorkers(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 0);
    } catch {
      setWorkers([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [q, categorySlug, provinceSlug, wardSlug, lat, lng, radiusKm, minRating, verifiedOnly, sort, page]);

  useEffect(() => {
    fetchWorkers();
  }, [fetchWorkers]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsMessage('Trình duyệt không hỗ trợ GPS.');
      return;
    }
    setGpsMessage('Đang lấy tọa độ...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setSort('nearest');
        setPage(1);
        setGpsMessage('Đã cập nhật tọa độ hiện tại.');
      },
      () => {
        setGpsMessage('Không thể truy cập vị trí. Hãy chọn Tỉnh/Phường thủ công.');
      },
      { timeout: 8000 }
    );
  };

  const clearFilters = () => {
    setQ('');
    setCategorySlug('');
    setProvinceSlug('');
    setWardSlug('');
    setLat(undefined);
    setLng(undefined);
    setMinRating(0);
    setVerifiedOnly(false);
    setSort('relevance');
    setPage(1);
    setGpsMessage('');
  };

  const mapCenterLat = lat ?? selectedProvinceObj?.latitude;
  const mapCenterLng = lng ?? selectedProvinceObj?.longitude;

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-20 md:pb-12">
      <div className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Tìm kiếm thợ địa phương</h1>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 tabular-nums">
                Hiển thị {total} hồ sơ đạt chuẩn kiểm duyệt và còn hiệu lực
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-emerald-50/80 p-1 self-start">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`hidden lg:inline-flex rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'split' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
                }`}
              >
                Danh sách + Bản đồ
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'list' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Danh sách
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'map' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Bản đồ
              </button>
            </div>
          </div>

          {/* Mobile compact search bar + filter toggle */}
          <div className="mt-3 flex items-center gap-2 md:hidden">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm tên thợ, sửa điện nước..."
                className="w-full rounded-lg border border-slate-300 bg-[#F4F7F5] py-2 pl-8 pr-3 text-xs text-[#0F291E] focus:border-[#16A34A] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50/70 px-2.5 text-xs font-semibold text-[#15803D] whitespace-nowrap"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              GPS
            </button>
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                showMobileFilters
                  ? 'border-[#16A34A] bg-[#16A34A] text-white'
                  : 'border-slate-300 bg-white text-[#0F291E]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Lọc
            </button>
          </div>

          {/* Filters */}
          <div
            className={`mt-3 grid-cols-1 gap-2.5 rounded-xl border border-emerald-200/80 bg-[#F4F7F5] p-3.5 md:mt-4 md:grid md:grid-cols-12 ${
              showMobileFilters ? 'grid' : 'hidden'
            }`}
          >
            <div className="hidden md:block md:col-span-3">
              <label className="block text-[11px] font-semibold text-[#0F291E]">Từ khóa</label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tên thợ, dịch vụ..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-[#0F291E]">Ngành nghề</label>
              <select
                value={categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
              >
                <option value="">Tất cả ngành nghề</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-[#0F291E]">Tỉnh / Thành phố</label>
              <select
                value={provinceSlug}
                onChange={(e) => {
                  setProvinceSlug(e.target.value);
                  setWardSlug('');
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
              >
                <option value="">Tất cả</option>
                {provinces.map((p) => (
                  <option key={p.id} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-[#0F291E]">Phường / Xã</label>
              <select
                value={wardSlug}
                onChange={(e) => {
                  setWardSlug(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
              >
                <option value="">Tất cả khu vực</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.slug}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden md:flex md:col-span-2 items-end">
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#16A34A] bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-[#15803D] hover:bg-emerald-50 whitespace-nowrap"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Gần tôi (GPS)
              </button>
            </div>

            {/* Secondary filters + Sort */}
            <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2.5 border-t border-emerald-950/10 pt-2.5">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {typeof lat === 'number' && (
                  <label className="flex items-center gap-1.5 font-medium text-[#0F291E]">
                    <span>Bán kính:</span>
                    <select
                      value={radiusKm}
                      onChange={(e) => {
                        setRadiusKm(Number(e.target.value));
                        setPage(1);
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value={5}>5 km</option>
                      <option value={10}>10 km</option>
                      <option value={15}>15 km</option>
                      <option value={25}>25 km</option>
                      <option value={50}>50 km</option>
                    </select>
                  </label>
                )}

                <label className="flex items-center gap-1.5 font-medium text-[#0F291E]">
                  <SlidersHorizontal className="h-3 w-3 text-[#16A34A]" />
                  <span>Đánh giá:</span>
                  <select
                    value={minRating}
                    onChange={(e) => {
                      setMinRating(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value={0}>Mọi mức sao</option>
                    <option value={4}>Từ 4.0 sao</option>
                    <option value={4.5}>Từ 4.5 sao</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5 font-medium text-[#0F291E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => {
                      setVerifiedOnly(e.target.checked);
                      setPage(1);
                    }}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-[#16A34A]"
                  />
                  <span>Chỉ thợ đã xác minh</span>
                </label>

                <button
                  type="button"
                  onClick={clearFilters}
                  className="font-semibold text-slate-500 hover:text-[#15803D]"
                >
                  Đặt lại
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white p-1 border border-slate-200">
                {(
                  [
                    ['relevance', 'Phù hợp'],
                    ['nearest', 'Gần nhất'],
                    ['rating', 'Sao cao'],
                    ['completeness', 'Hồ sơ đủ'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSort(key)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      sort === key ? 'bg-[#16A34A] text-white' : 'text-slate-600 hover:text-[#0F291E]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {gpsMessage && <p className="mt-2 text-xs font-medium text-[#15803D]">{gpsMessage}</p>}
        </div>
      </div>

      {/* Results Area */}
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:pt-7 sm:px-6 lg:px-8">
        {viewMode === 'map' ? (
          <WorkerMap
            workers={workers}
            centerLat={mapCenterLat}
            centerLng={mapCenterLng}
            radiusKm={typeof lat === 'number' ? radiusKm : undefined}
            onSelectWorker={(slug) => onNavigate(`/tho/${slug}`)}
            heightClass="h-[520px] sm:h-[620px]"
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className={viewMode === 'split' ? 'lg:col-span-7' : 'lg:col-span-12'}>
              {loading ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
                  ))}
                </div>
              ) : workers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                  <h2 className="text-base font-bold text-[#0F291E]">Không tìm thấy thợ phù hợp</h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
                    Hãy thử mở rộng bán kính tìm kiếm, chọn tất cả phường/xã hoặc đặt lại bộ lọc.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Xem tất cả thợ đang hoạt động
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={
                      viewMode === 'split'
                        ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                        : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3'
                    }
                  >
                    {workers.map((w) => (
                      <WorkerCard
                        key={w.id}
                        worker={w}
                        onViewProfile={(slug) => onNavigate(`/tho/${slug}`)}
                      />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="mt-6 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F291E] disabled:opacity-50"
                      >
                        Trang trước
                      </button>
                      <span className="px-2 text-xs text-slate-600 tabular-nums">
                        Trang {page} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F291E] disabled:opacity-50"
                      >
                        Trang sau
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {viewMode === 'split' && (
              <div className="hidden lg:block lg:col-span-5">
                <div className="lg:sticky lg:top-20">
                  <WorkerMap
                    workers={workers}
                    centerLat={mapCenterLat}
                    centerLng={mapCenterLng}
                    radiusKm={typeof lat === 'number' ? radiusKm : undefined}
                    onSelectWorker={(slug) => onNavigate(`/tho/${slug}`)}
                    heightClass="h-[580px]"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
