import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Image as ImageIcon,
  LocateFixed,
  LogOut,
  MessageSquare,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface WorkerDashboardData {
  hasWorkerProfile: boolean;
  worker: {
    id: number;
    slug: string;
    displayName: string;
    businessName: string;
    accountType: 'individual' | 'business';
    bio: string;
    yearsExperience: number;
    contactPhone: string;
    contactEmail: string;
    contactAddress: string;
    serviceLat: number;
    serviceLng: number;
    serviceRadiusKm: number;
    googleBusinessUrl: string;
    websiteUrl: string;
    facebookUrl: string;
    zaloPhone: string;
    avatarUrl: string;
    coverUrl: string;
    approvalStatus: string;
    isVerified: boolean;
    isHidden: boolean;
    completionPercent: number;
    avgRating: number;
    reviewCount: number;
    viewCount: number;
    callCount: number;
    rejectionReason: string;
    categories: { id: number; name: string }[];
    locations: { id: number; name: string }[];
    images: { id: number; imageUrl: string; caption: string }[];
  } | null;
  subscription: {
    status: string;
    activatedAt: string;
    expiresAt: string;
    daysRemaining: number;
  } | null;
  transactions: {
    id: number;
    transactionCode: string;
    finalAmountVnd: number;
    status: string;
    transferContent: string;
    createdAt: string;
    note: string;
  }[];
  reviews: {
    id: number;
    rating: number;
    title: string;
    comment: string;
    workerReply: string;
    customerName: string;
    createdAt: string;
  }[];
  plans: {
    id: number;
    code: string;
    name: string;
    priceVnd: number;
    durationDays: number;
    description: string;
  }[];
}

export const WorkerDashboardPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { user, bootstrap, apiFetch, logout } = useAuth();
  const [data, setData] = useState<WorkerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'profile' | 'images' | 'reviews' | 'billing'>('overview');
  const [feedback, setFeedback] = useState('');

  // Editable profile fields
  const [displayName, setDisplayName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [accountType, setAccountType] = useState<'individual' | 'business'>('individual');
  const [bio, setBio] = useState('');
  const [yearsExperience, setYearsExperience] = useState(1);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactAddress, setContactAddress] = useState('');
  const [serviceLat, setServiceLat] = useState(10.7769);
  const [serviceLng, setServiceLng] = useState(106.7009);
  const [serviceRadiusKm, setServiceRadiusKm] = useState(15);
  const [googleBusinessUrl, setGoogleBusinessUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [zaloPhone, setZaloPhone] = useState('');
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [locationIds, setLocationIds] = useState<number[]>([]);

  // Image upload
  const [imgCaption, setImgCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  // Payment intent
  const [promoCode, setPromoCode] = useState('');
  const [activeQr, setActiveQr] = useState<{
    id: number;
    transactionCode: string;
    finalAmountVnd: number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
    transferContent: string;
    qrDataUrl: string;
    isZeroAmount?: boolean;
  } | null>(null);

  // Review reply draft
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<WorkerDashboardData>('/api/worker/dashboard');
      setData(res);
      if (res.worker) {
        const w = res.worker;
        setDisplayName(w.displayName);
        setBusinessName(w.businessName);
        setAccountType(w.accountType);
        setBio(w.bio);
        setYearsExperience(w.yearsExperience);
        setContactPhone(w.contactPhone);
        setContactEmail(w.contactEmail);
        setContactAddress(w.contactAddress);
        setServiceLat(w.serviceLat);
        setServiceLng(w.serviceLng);
        setServiceRadiusKm(w.serviceRadiusKm);
        setGoogleBusinessUrl(w.googleBusinessUrl);
        setWebsiteUrl(w.websiteUrl);
        setFacebookUrl(w.facebookUrl);
        setZaloPhone(w.zaloPhone);
        setCategoryIds(w.categories.map((c) => c.id));
        setLocationIds(w.locations.map((l) => l.id));
      } else {
        setDisplayName(user.fullName);
        setContactPhone(user.phone || '');
        setContactEmail(user.email || '');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Lỗi tải dashboard');
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">Kênh Đối Tác Thợ GOFIX</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600">Vui lòng đăng nhập tài khoản thợ để quản lý hồ sơ và gói thành viên.</p>
        <button
          type="button"
          onClick={() => onNavigate('/dang-nhap')}
          className="mt-4 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiFetch('/api/worker/profile', {
        method: 'PUT',
        body: JSON.stringify({
          displayName,
          businessName,
          accountType,
          bio,
          yearsExperience,
          contactPhone,
          contactEmail,
          contactAddress,
          serviceLat,
          serviceLng,
          serviceRadiusKm,
          googleBusinessUrl,
          websiteUrl,
          facebookUrl,
          zaloPhone,
          categoryIds,
          locationIds,
        }),
      });
      setFeedback('Đã lưu hồ sơ đối tác thành công.');
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể lưu hồ sơ.');
    }
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setServiceLat(Math.round(pos.coords.latitude * 10000) / 10000);
      setServiceLng(Math.round(pos.coords.longitude * 10000) / 10000);
      setFeedback('Đã cập nhật tọa độ khu vực phục vụ.');
    });
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover' | 'gallery'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFeedback('Dung lượng ảnh tối đa 2MB.');
      return;
    }
    setUploading(true);
    setFeedback('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch('/api/worker/images', {
          method: 'POST',
          body: JSON.stringify({
            kind,
            dataUrl: reader.result,
            caption: imgCaption,
          }),
        });
        setImgCaption('');
        setFeedback('Tải ảnh lên thành công.');
        await loadDashboard();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Tải ảnh thất bại.');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteImage = async (id: number) => {
    await apiFetch(`/api/worker/images/${id}`, { method: 'DELETE' });
    loadDashboard();
  };

  const handleCreatePayment = async () => {
    setFeedback('');
    try {
      const res = await apiFetch<{
        transaction: {
          id: number;
          transactionCode: string;
          finalAmountVnd: number;
          bankName: string;
          bankAccountNumber: string;
          bankAccountName: string;
          transferContent: string;
        };
        qrDataUrl: string;
        isZeroAmount?: boolean;
      }>('/api/worker/payments/create', {
        method: 'POST',
        body: JSON.stringify({ planCode: 'GOFIX_BASIC', promoCode }),
      });
      setActiveQr({ ...res.transaction, qrDataUrl: res.qrDataUrl, isZeroAmount: res.isZeroAmount });
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể tạo lệnh thanh toán.');
    }
  };

  const handleConfirmTransferNotice = async (txnId: number) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/worker/payments/${txnId}/receipt`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Đối tác đã chuyển khoản qua QR ngân hàng.' }),
      });
      setFeedback(res.message);
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Lỗi gửi thông báo.');
    }
  };

  const handleReplyReview = async (reviewId: number) => {
    const reply = replyDrafts[reviewId] || '';
    if (!reply.trim()) return;
    await apiFetch(`/api/worker/reviews/${reviewId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    });
    setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    loadDashboard();
  };

  const toggleId = (arr: number[], setArr: (v: number[]) => void, id: number) => {
    setArr(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  const w = data?.worker;
  const sub = data?.subscription;
  const isSubActive = sub?.status === 'active' && (sub?.daysRemaining || 0) > 0;

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-20 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="w-full border-b border-emerald-950/10 bg-white p-3.5 lg:min-h-[calc(100vh-3.5rem)] lg:w-60 lg:border-b-0 lg:border-r lg:p-5">
          <div className="text-[11px] font-semibold text-slate-400 uppercase">Bảng điều khiển thợ</div>
          <div className="mt-0.5 text-sm font-bold text-[#0F291E] truncate">{w?.displayName || user.fullName}</div>

          <nav className="mt-4 flex flex-wrap gap-1.5 lg:flex-col">
            {(
              [
                ['overview', 'Tổng quan', BarChart3],
                ['profile', 'Hồ sơ & khu vực', User],
                ['images', 'Ảnh công trình', ImageIcon],
                ['reviews', 'Đánh giá', MessageSquare],
                ['billing', 'Gói thành viên & QR', CreditCard],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  tab === key
                    ? 'bg-[#16A34A] text-white font-semibold'
                    : 'text-slate-700 hover:bg-emerald-50/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="mt-5 flex lg:flex-col gap-2 border-t border-slate-200 pt-3.5">
            {w && (
              <button
                type="button"
                onClick={() => onNavigate(`/tho/${w.slug}`)}
                className="inline-flex flex-1 lg:w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F291E] hover:bg-emerald-50/50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Xem trang công khai
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('/');
              }}
              className="inline-flex flex-1 lg:w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          {feedback && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#0F291E]">
              {feedback}
            </div>
          )}

          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-5">
                  <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Tổng quan hiệu quả hồ sơ</h1>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="text-[11px] text-slate-500">Trạng thái duyệt hồ sơ</div>
                      <div className="mt-1.5 text-sm sm:text-base font-bold text-[#0F291E]">
                        {w?.approvalStatus === 'approved'
                          ? 'Đã duyệt'
                          : w?.approvalStatus === 'rejected'
                          ? 'Bị từ chối'
                          : w?.approvalStatus === 'suspended'
                          ? 'Đang tạm đình chỉ'
                          : 'Chờ Admin duyệt'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="text-[11px] text-slate-500">Gói thành viên GOFIX BASIC</div>
                      <div className="mt-1.5 text-sm sm:text-base font-bold text-[#0F291E] tabular-nums">
                        {isSubActive ? `Còn ${sub?.daysRemaining} ngày` : 'Hết hạn'}
                      </div>
                      {sub && (
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          Hết hạn: {new Date(sub.expiresAt).toLocaleDateString('vi-VN')}
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="text-[11px] text-slate-500">Lượt xem / Lượt gọi</div>
                      <div className="mt-1.5 text-sm sm:text-base font-bold text-[#0F291E] tabular-nums">
                        {w?.viewCount || 0} xem · {w?.callCount || 0} gọi
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="text-[11px] text-slate-500">Hoàn thiện hồ sơ</div>
                      <div className="mt-1.5 text-base font-bold text-[#16A34A] tabular-nums">
                        {w?.completionPercent || 0}%
                      </div>
                    </div>
                  </div>

                  {/* 5 visibility conditions checklist */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">
                      5 điều kiện hiển thị trên tìm kiếm công khai
                    </h2>
                    <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs sm:text-sm">
                      {[
                        ['Tài khoản hoạt động', true],
                        ['Admin đã duyệt hồ sơ', w?.approvalStatus === 'approved'],
                        ['Gói thành viên còn hiệu lực', isSubActive],
                        ['Hồ sơ tối thiểu đạt >= 60%', (w?.completionPercent || 0) >= 60],
                        ['Không ở trạng thái tạm ẩn', !w?.isHidden],
                      ].map(([label, ok]) => (
                        <div
                          key={String(label)}
                          className="flex items-center gap-2 rounded-lg border border-slate-100 bg-[#F4F7F5] px-3 py-2"
                        >
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${ok ? 'text-[#16A34A]' : 'text-slate-300'}`}
                          />
                          <span className={ok ? 'font-medium text-[#0F291E]' : 'text-slate-500'}>
                            {String(label)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {!isSubActive && (
                      <button
                        type="button"
                        onClick={() => setTab('billing')}
                        className="mt-4 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                      >
                        Gia hạn gói 100.000đ / 30 ngày ngay
                      </button>
                    )}
                  </div>
                </div>
              )}

              {tab === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base sm:text-xl font-bold text-[#0F291E]">Cập nhật hồ sơ, ngành nghề & khu vực</h2>
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Tên hiển thị *</label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Tên cửa hàng / đơn vị</label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Số điện thoại nhận khách *</label>
                      <input
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Số năm kinh nghiệm</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={yearsExperience}
                        onChange={(e) => setYearsExperience(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Giới thiệu dịch vụ & kinh nghiệm</label>
                      <textarea
                        rows={4}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#0F291E]">
                        Địa chỉ / khu vực phục vụ mô tả
                      </label>
                      <input
                        type="text"
                        value={contactAddress}
                        onChange={(e) => setContactAddress(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Vĩ độ tâm phục vụ (Lat)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={serviceLat}
                        onChange={(e) => setServiceLat(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Kinh độ tâm phục vụ (Lng)</label>
                      <div className="mt-1 flex gap-2">
                        <input
                          type="number"
                          step="0.0001"
                          value={serviceLng}
                          onChange={(e) => setServiceLng(Number(e.target.value))}
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={handleUseCurrentGps}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-2 text-xs font-semibold text-[#15803D]"
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                          Lấy GPS
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Bán kính phục vụ (km)</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={serviceRadiusKm}
                        onChange={(e) => setServiceRadiusKm(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Số Zalo</label>
                      <input
                        type="tel"
                        value={zaloPhone}
                        onChange={(e) => setZaloPhone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Liên kết Google Business Profile</label>
                      <input
                        type="url"
                        value={googleBusinessUrl}
                        onChange={(e) => setGoogleBusinessUrl(e.target.value)}
                        placeholder="https://maps.google.com/..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Website / Facebook</label>
                      <input
                        type="url"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">Ngành nghề chuyên môn</label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(bootstrap?.categories || []).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleId(categoryIds, setCategoryIds, c.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            categoryIds.includes(c.id)
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">Khu vực hoạt động</label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(bootstrap?.locations || []).map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => toggleId(locationIds, setLocationIds, l.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            locationIds.includes(l.id)
                              ? 'bg-[#0F291E] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {l.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="rounded-lg bg-[#16A34A] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Lưu hồ sơ thợ
                  </button>
                </form>
              )}

              {tab === 'images' && (
                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base sm:text-xl font-bold text-[#0F291E]">Quản lý ảnh đại diện & công trình</h2>
                  <p className="text-xs text-slate-500">
                    Chấp nhận JPG, PNG, WebP tối đa 2MB. Tối đa 12 ảnh công trình thực tế.
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-[#F4F7F5] p-3.5 text-xs sm:text-sm font-semibold text-[#0F291E] hover:border-[#16A34A]">
                      <Upload className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Cập nhật ảnh đại diện</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => handleFileUpload(e, 'avatar')}
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-[#F4F7F5] p-3.5 text-xs sm:text-sm font-semibold text-[#0F291E] hover:border-[#16A34A]">
                      <Upload className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Cập nhật ảnh bìa</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => handleFileUpload(e, 'cover')}
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-[#F4F7F5] p-3.5">
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={imgCaption}
                        onChange={(e) => setImgCaption(e.target.value)}
                        placeholder="Mô tả ngắn cho ảnh công trình mới..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
                      />
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{uploading ? 'Đang tải...' : 'Thêm ảnh công trình'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploading}
                          onChange={(e) => handleFileUpload(e, 'gallery')}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {(w?.images || []).map((img) => (
                      <div key={img.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <img
                          src={img.imageUrl}
                          alt={img.caption || 'Ảnh công trình'}
                          className="aspect-[4/3] w-full object-cover"
                        />
                        <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                          <span className="truncate text-slate-600">{img.caption || 'Công trình'}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteImage(img.id)}
                            className="text-rose-600 hover:text-rose-800"
                            aria-label="Xóa ảnh"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'reviews' && (
                <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base sm:text-xl font-bold text-[#0F291E]">Đánh giá từ khách hàng</h2>
                  {(data?.reviews || []).length === 0 ? (
                    <p className="text-xs sm:text-sm text-slate-500">Chưa có đánh giá nào.</p>
                  ) : (
                    data?.reviews.map((rev) => (
                      <div key={rev.id} className="rounded-xl border border-slate-200 p-3.5">
                        <div className="flex items-center justify-between text-xs sm:text-sm">
                          <span className="font-bold text-[#0F291E]">{rev.customerName}</span>
                          <span className="font-semibold text-amber-600 tabular-nums">{rev.rating} ★</span>
                        </div>
                        <p className="mt-1 text-xs sm:text-sm text-slate-700">{rev.comment}</p>
                        {rev.workerReply ? (
                          <div className="mt-2 rounded-lg bg-[#F4F7F5] p-2.5 text-xs text-slate-700">
                            <strong>Phản hồi của bạn:</strong> {rev.workerReply}
                          </div>
                        ) : (
                          <div className="mt-2.5 flex gap-2">
                            <input
                              type="text"
                              value={replyDrafts[rev.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                              }
                              placeholder="Viết lời cảm ơn hoặc giải thích..."
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleReplyReview(rev.id)}
                              className="rounded-lg bg-[#0F291E] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Trả lời
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'billing' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
                      <h2 className="text-base sm:text-xl font-bold text-[#0F291E]">Gói thành viên GOFIX BASIC</h2>
                      <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#16A34A] tabular-nums">
                        {(data?.plans[0]?.priceVnd || 100000).toLocaleString('vi-VN')} VNĐ
                        <span className="text-xs sm:text-sm font-normal text-slate-500">
                          {' '}
                          / {data?.plans[0]?.durationDays || 30} ngày
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {data?.plans[0]?.description}
                      </p>

                      <div className="mt-4 flex gap-2">
                        <input
                          type="text"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value)}
                          placeholder="Mã khuyến mãi (GOFIXNEW)"
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm uppercase font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={handleCreatePayment}
                          className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
                        >
                          Tạo mã QR
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
                      <h3 className="text-sm sm:text-base font-bold text-[#0F291E]">Thông tin chuyển khoản VietQR</h3>
                      {activeQr ? (
                        <div className="mt-3.5 flex flex-col gap-3.5 sm:flex-row sm:items-center">
                          {activeQr.isZeroAmount || !activeQr.qrDataUrl ? (
                            <div className="flex h-40 w-40 shrink-0 flex-col items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center">
                              <CheckCircle2 className="h-8 w-8 text-[#16A34A]" />
                              <span className="mt-1.5 text-xs font-bold text-[#0F291E]">Miễn phí 100%</span>
                              <span className="mt-0.5 text-[11px] text-slate-600">Không cần chuyển khoản</span>
                            </div>
                          ) : (
                            <img
                              src={activeQr.qrDataUrl}
                              alt="Mã QR chuyển khoản GOFIX"
                              className="h-40 w-40 rounded-lg border border-slate-200"
                            />
                          )}
                          <div className="space-y-1 text-xs text-slate-700">
                            {!activeQr.isZeroAmount && (
                              <>
                                <div>
                                  <strong>Ngân hàng:</strong> {activeQr.bankName}
                                </div>
                                <div className="font-mono-num">
                                  <strong>Số TK:</strong> {activeQr.bankAccountNumber}
                                </div>
                                <div>
                                  <strong>Chủ TK:</strong> {activeQr.bankAccountName}
                                </div>
                              </>
                            )}
                            <div className="text-sm font-bold text-[#15803D] tabular-nums">
                              Số tiền: {activeQr.finalAmountVnd.toLocaleString('vi-VN')} VNĐ
                            </div>
                            <div className="rounded bg-emerald-50 px-2.5 py-1 font-mono-num font-semibold text-[#0F291E]">
                              Mã GD: {activeQr.transferContent}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleConfirmTransferNotice(activeQr.id)}
                              className="mt-1.5 w-full rounded-lg bg-[#9AD94B] px-3 py-2 text-xs font-bold text-[#0F291E]"
                            >
                              {activeQr.isZeroAmount
                                ? 'Gửi yêu cầu kích hoạt 0đ (Chờ Admin duyệt)'
                                : 'Báo đã chuyển khoản (Chờ Admin duyệt)'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2.5 text-xs sm:text-sm text-slate-500">
                          Nhấn &ldquo;Tạo mã QR&rdquo; để nhận mã giao dịch duy nhất và QR chuyển khoản.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Transactions table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
                    <h3 className="text-sm sm:text-base font-bold text-[#0F291E]">Lịch sử giao dịch</h3>
                    <table className="mt-3.5 w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                        <tr>
                          <th className="py-2 pr-3">Mã giao dịch</th>
                          <th className="py-2 pr-3">Nội dung CK</th>
                          <th className="py-2 pr-3 text-right">Số tiền</th>
                          <th className="py-2 pr-3">Trạng thái</th>
                          <th className="py-2">Ngày tạo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(data?.transactions || []).map((t) => (
                          <tr key={t.id}>
                            <td className="py-2.5 pr-3 font-mono-num font-semibold text-[#0F291E]">
                              {t.transactionCode}
                            </td>
                            <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-600">
                              {t.transferContent}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                              {t.finalAmountVnd.toLocaleString('vi-VN')}đ
                            </td>
                            <td className="py-2.5 pr-3 text-xs font-semibold">
                              {t.status === 'completed' ? (
                                <span className="text-[#15803D]">Thành công</span>
                              ) : t.status === 'rejected' ? (
                                <span className="text-rose-700">Từ chối</span>
                              ) : t.status === 'refunded' ? (
                                <span className="text-slate-500">Hoàn tiền</span>
                              ) : (
                                <span className="text-amber-600">Chờ Admin xác nhận</span>
                              )}
                            </td>
                            <td className="py-2.5 text-xs text-slate-500 tabular-nums">
                              {new Date(t.createdAt).toLocaleDateString('vi-VN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
