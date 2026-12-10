import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  LocateFixed,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { WorkerSummary } from '../types/gofix.ts';
import { CategoryIcon, getCategoryTone } from '../components/CategoryIcon.tsx';
import { WorkerCard } from '../components/WorkerCard.tsx';
import { WorkerMap } from '../components/WorkerMap.tsx';
import heroTechImg from '../assets/images/hero_gofix_technician_1796700897020.webp';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const FAQS = [
  {
    q: 'Khách hàng tìm thợ trên GOFIX có mất phí không?',
    a: 'Hoàn toàn miễn phí. Bạn không cần đăng ký tài khoản vẫn có thể tìm kiếm theo ngành nghề, khu vực, xem hồ sơ năng lực, đánh giá và gọi điện trực tiếp cho thợ.',
  },
  {
    q: 'Tại sao tôi nên chia sẻ vị trí hiện tại khi tìm thợ?',
    a: 'Khi bạn cho phép trình duyệt lấy tọa độ tạm thời, GOFIX sẽ tính khoảng cách thực tế đến khu vực phục vụ của từng thợ để sắp xếp những thợ gần nhà bạn nhất. GOFIX không lưu tọa độ nhà riêng của bạn.',
  },
  {
    q: 'Thợ có thể mua gói để đứng đầu bất chấp đánh giá thấp không?',
    a: 'Không. Gói thành viên 100.000 VNĐ/tháng chỉ giúp kích hoạt hiển thị hồ sơ hợp lệ. Thứ tự kết quả dựa trên khoảng cách địa lý, điểm đánh giá thực tế và mức độ hoàn thiện hồ sơ.',
  },
  {
    q: 'Điều kiện để đối tác thợ hiển thị công khai trên GOFIX là gì?',
    a: 'Hồ sơ phải đồng thời đáp ứng 5 tiêu chí: tài khoản đang hoạt động, đã được Admin GOFIX phê duyệt, thông tin tối thiểu đạt từ 60%, không bị tạm ẩn và gói thành viên còn hiệu lực 30 ngày.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { bootstrap } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [featuredWorkers, setFeaturedWorkers] = useState<WorkerSummary[]>([]);
  const [loadingWorkers, setLoadingWorkers] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    const loadFeatured = async () => {
      setLoadingWorkers(true);
      try {
        const res = await fetch('/api/workers/search?limit=6&sort=relevance');
        const data = await res.json();
        if (active) setFeaturedWorkers(data.items || []);
      } catch {
        if (active) setFeaturedWorkers([]);
      } finally {
        if (active) setLoadingWorkers(false);
      }
    };
    loadFeatured();
    return () => {
      active = false;
    };
  }, []);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setGpsStatus('Đang xác định vị trí...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('Đã lấy tọa độ hiện tại.');
      },
      () => {
        setGpsStatus('Không thể truy cập GPS — bạn vẫn có thể chọn Tỉnh/Thành phố.');
      },
      { timeout: 8000 }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedProvince) params.set('province', selectedProvince);
    if (userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lng', String(userCoords.lng));
      params.set('sort', 'nearest');
    }
    const qs = params.toString();
    onNavigate(qs ? `/tim-tho?${qs}` : '/tim-tho');
  };

  const categories = bootstrap?.categories || [];
  const provinces = (bootstrap?.locations || []).filter((l) => l.level === 'province');

  return (
    <div className="bg-[#F4F7F5] pb-16 md:pb-0">
      {/* Hero Section: Compact mobile-first search & clean focal anchor */}
      <section className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="text-[11px] font-bold tracking-wider text-[#16A34A] uppercase">
                GOFIX – Tìm thợ nhanh
              </p>
              <h1 className="mt-1.5 text-[clamp(1.65rem,3.2vw,2.75rem)] font-bold leading-[1.15] tracking-tight text-[#0F291E]">
                Tìm thợ giỏi, gần nhà bạn
              </h1>
              <p className="mt-2.5 max-w-2xl text-xs sm:text-sm text-slate-600 leading-relaxed">
                Kết nối nhanh với thợ uy tín quanh khu vực của bạn. Xem hồ sơ năng lực, ảnh công trình thực tế, đánh giá minh bạch và gọi trực tiếp không qua trung gian.
              </p>

              {/* Unified Search Form */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-5 rounded-xl border border-emerald-200/80 bg-[#F4F7F5] p-3.5 sm:p-4"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="hero-search-q" className="block text-[11px] font-semibold text-[#0F291E]">
                      Bạn cần tìm thợ gì?
                    </label>
                    <div className="relative mt-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="hero-search-q"
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Ví dụ: sửa máy lạnh, điện nước..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs sm:text-sm text-[#0F291E] placeholder:text-slate-400 focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="hero-search-cat" className="block text-[11px] font-semibold text-[#0F291E]">
                      Ngành nghề
                    </label>
                    <select
                      id="hero-search-cat"
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-[#0F291E] focus:border-[#16A34A] focus:outline-none"
                    >
                      <option value="">Tất cả ngành nghề</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.slug}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-5">
                    <label htmlFor="hero-search-loc" className="block text-[11px] font-semibold text-[#0F291E]">
                      Khu vực của bạn
                    </label>
                    <div className="relative mt-1">
                      <MapPin className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#16A34A]" />
                      <select
                        id="hero-search-loc"
                        value={selectedProvince}
                        onChange={(e) => setSelectedProvince(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs sm:text-sm text-[#0F291E] focus:border-[#16A34A] focus:outline-none"
                      >
                        <option value="">Toàn quốc / Chọn tỉnh thành</option>
                        {provinces.map((loc) => (
                          <option key={loc.id} value={loc.slug}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:col-span-7">
                    <button
                      type="button"
                      onClick={handleUseGps}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F291E] hover:bg-emerald-50 transition-colors whitespace-nowrap"
                    >
                      <LocateFixed className="h-3.5 w-3.5 text-[#16A34A]" />
                      Gần tôi (GPS)
                    </button>

                    <button
                      type="submit"
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap"
                    >
                      Tìm thợ ngay
                    </button>
                  </div>
                </div>

                {gpsStatus && (
                  <p className="mt-2 text-xs font-medium text-[#15803D]">{gpsStatus}</p>
                )}
              </form>
            </div>

            <div className="lg:col-span-5 flex">
              <div className="relative w-full overflow-hidden rounded-2xl border border-emerald-950/10 bg-[#0F291E] min-h-[200px] sm:min-h-[260px]">
                <img
                  src={heroTechImg}
                  alt="Kỹ thuật viên điện dân dụng đang kiểm tra tủ điện gia đình"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F291E]/85 via-[#0F291E]/25 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-[11px] font-bold tracking-wide text-[#9AD94B] uppercase">
                    Tìm thợ giỏi – gần nhà – nhanh chóng
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-white/90">
                    Mọi hồ sơ thợ đều trải qua bước kiểm duyệt thông tin trước khi hiển thị tìm kiếm công khai.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column Value / Proof Strip below Hero */}
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:mt-8 sm:pt-6 lg:grid-cols-4">
            <div>
              <div className="text-lg sm:text-xl font-bold text-[#15803D] tabular-nums">20+</div>
              <div className="mt-0.5 text-xs text-slate-600">Ngành nghề sửa chữa & xây dựng</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-bold text-[#0F291E] tabular-nums">0đ</div>
              <div className="mt-0.5 text-xs text-slate-600">Phí tìm kiếm & gọi cho khách hàng</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-bold text-[#0F291E] tabular-nums">5 tiêu chí</div>
              <div className="mt-0.5 text-xs text-slate-600">Kiểm soát hiển thị hồ sơ công khai</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-bold text-[#15803D] tabular-nums">100.000đ</div>
              <div className="mt-0.5 text-xs text-slate-600">Gói thành viên đối tác / 30 ngày</div>
            </div>
          </div>
        </div>
      </section>

      {/* 01. Service Categories Grid */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[#0F291E]">
              01. Danh mục dịch vụ phổ biến
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Chọn đúng chuyên môn thợ bạn đang cần để xem danh sách gần khu vực.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/nganh-nghe')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#16A34A] hover:text-[#15803D] whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Xem tất cả 20 ngành nghề
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 sm:gap-3">
          {categories.slice(0, 15).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate(`/tim-tho?category=${encodeURIComponent(cat.slug)}`)}
              className="group flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-2.5 sm:p-3 text-left transition-colors hover:border-[#16A34A] hover:bg-emerald-50/30"
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${getCategoryTone(
                  cat.iconName
                )}`}
              >
                <CategoryIcon name={cat.iconName} className="h-4 w-4" />
              </div>
              <span className="text-xs sm:text-[13px] font-semibold text-[#0F291E] line-clamp-2">
                {cat.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 02. Featured Workers + Interactive Map */}
      <section className="border-y border-emerald-950/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[#0F291E]">
                02. Thợ đang hoạt động & bản đồ khu vực
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Danh sách thợ đã duyệt hồ sơ và đang mở phục vụ trên hệ thống GOFIX.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/tim-tho')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F291E] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
            >
              Mở trang tìm kiếm đầy đủ
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              {loadingWorkers ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
                  ))}
                </div>
              ) : featuredWorkers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-[#F4F7F5] p-6 text-center">
                  <p className="text-xs sm:text-sm text-slate-600">Chưa có thợ nào đang hiển thị trong khu vực này.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {featuredWorkers.slice(0, 4).map((w) => (
                    <WorkerCard
                      key={w.id}
                      worker={w}
                      onViewProfile={(slug) => onNavigate(`/tho/${slug}`)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <WorkerMap
                workers={featuredWorkers}
                centerLat={userCoords?.lat}
                centerLng={userCoords?.lng}
                onSelectWorker={(slug) => onNavigate(`/tho/${slug}`)}
                heightClass="h-[340px] sm:h-[420px] lg:h-full lg:min-h-[500px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 03. How It Works & Partner Callout */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 lg:col-span-7">
            <h2 className="text-lg sm:text-2xl font-bold text-[#0F291E]">03. Quy trình tìm thợ nhanh</h2>
            <div className="mt-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-[#15803D] tabular-nums">
                  1
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-[#0F291E]">Chọn ngành nghề & khu vực</h3>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Tìm theo 20+ ngành nghề dân sinh và lọc theo tỉnh/phường hoặc bán kính GPS gần vị trí của bạn.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-[#15803D] tabular-nums">
                  2
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-[#0F291E]">So sánh hồ sơ, ảnh công trình & đánh giá</h3>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Xem số năm kinh nghiệm, ảnh công trình thực tế, liên kết Google Business Profile và nhận xét từ khách hàng trước.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-[#15803D] tabular-nums">
                  3
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-[#0F291E]">Gọi điện trực tiếp cho thợ</h3>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Trao đổi trực tiếp về sự cố, lịch hẹn và chi phí minh bạch ngay với thợ mà không mất phí trung gian.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl bg-[#0F291E] p-5 text-white sm:p-7 lg:col-span-5">
            <div>
              <p className="text-[11px] font-bold tracking-wider text-[#9AD94B] uppercase">
                Dành cho đối tác thợ & đơn vị dịch vụ
              </p>
              <h2 className="mt-1.5 text-lg sm:text-xl font-bold text-white">
                Mở hồ sơ thợ trên GOFIX với gói 100.000 VNĐ/tháng
              </h2>
              <p className="mt-2.5 text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
                Tiếp cận khách hàng đúng khu vực hoạt động, hiển thị ảnh công trình, số điện thoại gọi trực tiếp và thống kê lượt xem/cuộc gọi minh bạch.
              </p>
              <ul className="mt-4 space-y-2 text-xs sm:text-sm text-emerald-50">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#9AD94B]" />
                  Trang hồ sơ riêng chuẩn SEO trên Google
                </li>
                <li className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#9AD94B]" />
                  Chọn nhiều ngành nghề & nhiều phường/xã phục vụ
                </li>
                <li className="flex items-center gap-2">
                  <Wrench className="h-3.5 w-3.5 shrink-0 text-[#9AD94B]" />
                  Thanh toán VietQR linh hoạt, kích hoạt chu kỳ 30 ngày
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('/dang-ky-tho')}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#9AD94B] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F291E] hover:bg-[#8bc93d] transition-colors"
              >
                Đăng ký làm đối tác thợ
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 04. FAQ */}
      <section className="border-t border-emerald-950/10 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <h2 className="text-lg sm:text-2xl font-bold text-[#0F291E]">04. Câu hỏi thường gặp</h2>
          <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm sm:text-[15px] font-semibold text-[#0F291E]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180 text-[#16A34A]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
