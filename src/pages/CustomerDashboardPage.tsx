import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Heart, LogOut, Star, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { WorkerSummary } from '../types/gofix.ts';

interface CustomerDashboardProps {
  onNavigate: (path: string) => void;
}

export const CustomerDashboardPage: React.FC<CustomerDashboardProps> = ({ onNavigate }) => {
  const { user, apiFetch, refreshSession, logout } = useAuth();
  const [tab, setTab] = useState<'profile' | 'favorites' | 'reviews' | 'notifications'>('favorites');

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [newPhone, setNewPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  const [favorites, setFavorites] = useState<{ favoriteId: number; worker: WorkerSummary }[]>([]);
  const [myReviews, setMyReviews] = useState<
    {
      id: number;
      rating: number;
      title: string;
      comment: string;
      status?: string;
      workerName: string;
      workerSlug: string;
      createdAt: string;
    }[]
  >([]);
  const [notifications, setNotifications] = useState<
    { id: number; title: string; body: string; isRead: boolean; createdAt: string }[]
  >([]);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [favRes, revRes, notifRes] = await Promise.all([
        apiFetch<{ favorites: { favoriteId: number; worker: WorkerSummary }[] }>('/api/auth/favorites'),
        apiFetch<{
          reviews: {
            id: number;
            rating: number;
            title: string;
            comment: string;
            status?: string;
            workerName: string;
            workerSlug: string;
            createdAt: string;
          }[];
        }>('/api/auth/reviews/my'),
        apiFetch<{ notifications: { id: number; title: string; body: string; isRead: boolean; createdAt: string }[] }>(
          '/api/auth/notifications'
        ),
      ]);
      setFavorites(favRes.favorites || []);
      setMyReviews(revRes.reviews || []);
      setNotifications(notifRes.notifications || []);
    } catch {
      // Handled gracefully
    }
  }, [user, apiFetch]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email || '');
      loadData();
    }
  }, [user, loadData]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">Tài khoản thành viên GOFIX</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600">Vui lòng đăng nhập để quản lý thợ yêu thích và đánh giá.</p>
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
    setProfileMsg('');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          email,
          ...(newPhone ? { newPhone, otpCode } : {}),
        }),
      });
      await refreshSession();
      setNewPhone('');
      setOtpCode('');
      setProfileMsg('Đã cập nhật thông tin tài khoản.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Cập nhật thất bại.');
    }
  };

  const handleSendPhoneChangeOtp = async () => {
    try {
      const res = await apiFetch<{ previewHintCode?: string }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: newPhone, purpose: 'change_phone' }),
      });
      setOtpHint(res.previewHintCode ? `Mã OTP đổi số (Sandbox): ${res.previewHintCode}` : 'Đã gửi OTP.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Lỗi gửi OTP');
    }
  };

  const handleRemoveFavorite = async (workerId: number) => {
    await apiFetch(`/api/auth/favorites/${workerId}`, { method: 'POST' });
    loadData();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/auth/notifications/read-all', { method: 'POST' });
    await refreshSession();
    loadData();
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] py-6 sm:py-8 pb-20 md:pb-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 border-b border-emerald-950/10 pb-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Xin chào, {user.fullName}</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              {user.phone || user.email} · {user.roleDisplayName || user.role}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {user.role === 'worker' && (
              <button
                type="button"
                onClick={() => onNavigate('/worker-dashboard')}
                className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                Mở kênh đối tác thợ
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-emerald-50/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5">
          {(
            [
              ['favorites', 'Thợ đã lưu', Heart],
              ['reviews', 'Đánh giá của tôi', Star],
              ['notifications', 'Thông báo', Bell],
              ['profile', 'Hồ sơ & đổi SĐT', User],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#16A34A] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50/60'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5">
          {tab === 'favorites' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {favorites.length === 0 ? (
                <div className="col-span-full rounded-xl border border-slate-200 bg-white p-7 text-center">
                  <p className="text-xs sm:text-sm text-slate-600">Bạn chưa lưu thợ nào vào danh sách yêu thích.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/tim-tho')}
                    className="mt-3.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Tìm thợ ngay
                  </button>
                </div>
              ) : (
                favorites.map((item) => (
                  <div key={item.favoriteId} className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm sm:text-base font-bold text-[#0F291E]">
                      {item.worker.businessName || item.worker.displayName}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">{item.worker.contactAddress}</p>
                    <p className="mt-2 text-xs sm:text-sm font-semibold text-[#15803D] tabular-nums">
                      {item.worker.contactPhone}
                    </p>
                    <div className="mt-3.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/tho/${item.worker.slug}`)}
                        className="flex-1 rounded-lg bg-[#16A34A] py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
                      >
                        Xem hồ sơ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFavorite(item.worker.id)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600"
                      >
                        Bỏ lưu
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              {myReviews.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500">Bạn chưa gửi đánh giá nào.</p>
              ) : (
                myReviews.map((rev) => (
                  <div key={rev.id} className="border-b border-slate-100 pb-3.5 last:border-0">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/tho/${rev.workerSlug}`)}
                        className="text-sm font-bold text-[#16A34A] hover:underline"
                      >
                        {rev.workerName}
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          {rev.status === 'pending'
                            ? 'Chờ duyệt'
                            : rev.status === 'published'
                            ? 'Đã hiển thị'
                            : rev.status === 'hidden'
                            ? 'Đã ẩn'
                            : ''}
                        </span>
                        <span className="text-xs text-amber-600 font-semibold tabular-nums">{rev.rating} ★</span>
                      </div>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-700">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Thông báo của bạn</h2>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-semibold text-[#16A34A] hover:underline"
                >
                  Đánh dấu đã đọc tất cả
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="py-4 text-xs sm:text-sm text-slate-500">Chưa có thông báo mới.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`py-3 ${n.isRead ? 'opacity-70' : ''}`}>
                      <div className="text-xs sm:text-sm font-semibold text-[#0F291E]">{n.title}</div>
                      <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="max-w-xl rounded-xl border border-slate-200 bg-white p-5 space-y-3.5">
              <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Thông tin cá nhân & đổi số điện thoại</h2>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Họ tên</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <div className="border-t border-slate-100 pt-3.5">
                <label className="block text-[11px] font-semibold text-[#0F291E]">
                  {user.isPhoneVerified
                    ? 'Đổi số điện thoại mới (tùy chọn)'
                    : 'Xác minh số điện thoại (Bắt buộc để gửi đánh giá thợ)'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Số điện thoại mới"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={handleSendPhoneChangeOtp}
                    className="rounded-lg bg-[#0F291E] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Gửi OTP
                  </button>
                </div>
                {otpHint && <p className="mt-1 text-xs text-[#15803D] font-mono-num">{otpHint}</p>}
                {newPhone && (
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Nhập mã OTP xác minh đổi số"
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                  />
                )}
              </div>
              {profileMsg && <p className="text-xs font-medium text-[#15803D]">{profileMsg}</p>}
              <button
                type="submit"
                className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                Lưu thay đổi
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
