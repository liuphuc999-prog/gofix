import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Flag,
  Heart,
  MapPin,
  Phone,
  Share2,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { WorkerDetail } from '../types/gofix.ts';
import { WorkerMap } from '../components/WorkerMap.tsx';

interface WorkerDetailPageProps {
  slug: string;
  onNavigate: (path: string) => void;
}

export const WorkerDetailPage: React.FC<WorkerDetailPageProps> = ({ slug, onNavigate }) => {
  const { user, apiFetch } = useAuth();
  const [worker, setWorker] = useState<WorkerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favorited, setFavorited] = useState(false);
  const [shareMsg, setShareMsg] = useState('');
  const [activeImage, setActiveImage] = useState<string | null>(null);

  // Review form state
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report modal state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Thông tin không chính xác');
  const [reportDetails, setReportDetails] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');

  const loadWorker = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ worker: WorkerDetail }>(`/api/workers/${encodeURIComponent(slug)}`);
      setWorker(data.worker);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tìm thấy hồ sơ thợ.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, slug]);

  useEffect(() => {
    loadWorker();
  }, [loadWorker]);

  useEffect(() => {
    if (!user || !worker) return;
    apiFetch<{ favorites: { worker: { id: number } }[] }>('/api/auth/favorites')
      .then((res) => {
        setFavorited(res.favorites.some((f) => f.worker.id === worker.id));
      })
      .catch(() => {});
  }, [user, worker, apiFetch]);

  const handleCall = async () => {
    if (!worker) return;
    try {
      const data = await apiFetch<{ phone: string }>(`/api/workers/${worker.id}/call`, {
        method: 'POST',
        body: JSON.stringify({ source: 'profile_page' }),
      });
      window.location.href = `tel:${data.phone || worker.contactPhone}`;
    } catch {
      window.location.href = `tel:${worker.contactPhone}`;
    }
  };

  const handleToggleFavorite = async () => {
    if (!worker) return;
    if (!user) {
      onNavigate('/dang-nhap');
      return;
    }
    try {
      const res = await apiFetch<{ favorited: boolean }>(`/api/auth/favorites/${worker.id}`, {
        method: 'POST',
      });
      setFavorited(res.favorited);
      setShareMsg(res.favorited ? 'Đã lưu thợ vào danh sách yêu thích' : 'Đã bỏ lưu khỏi danh sách yêu thích');
      setTimeout(() => setShareMsg(''), 2500);
    } catch (err) {
      setShareMsg(err instanceof Error ? err.message : 'Không thể cập nhật yêu thích.');
      setTimeout(() => setShareMsg(''), 3000);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      setShareMsg('Đã sao chép liên kết hồ sơ');
      setTimeout(() => setShareMsg(''), 2500);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!worker) return;
    setSubmittingReview(true);
    setReviewFeedback('');
    try {
      const res = await apiFetch<{ message?: string }>('/api/auth/reviews', {
        method: 'POST',
        body: JSON.stringify({
          workerId: worker.id,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewFeedback(
        res.message || 'Đánh giá của bạn đã được ghi nhận và đang chờ kiểm duyệt trước khi hiển thị công khai.'
      );
      await loadWorker();
    } catch (err) {
      setReviewFeedback(err instanceof Error ? err.message : 'Không thể gửi đánh giá.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!worker) return;
    try {
      await apiFetch(`/api/workers/${worker.id}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      setReportFeedback('Đã gửi báo cáo tới bộ phận kiểm duyệt GOFIX.');
      setReportDetails('');
      setTimeout(() => {
        setShowReportModal(false);
        setReportFeedback('');
      }, 1500);
    } catch (err) {
      setReportFeedback(err instanceof Error ? err.message : 'Gửi báo cáo thất bại.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !worker) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center">
        <h1 className="text-lg font-bold text-[#0F291E]">Không thể hiển thị hồ sơ thợ</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate('/tim-tho')}
          className="mt-5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
        >
          Quay lại tìm kiếm thợ
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-24 md:pb-14">
      {/* Breadcrumb bar */}
      <div className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/tim-tho')}
              className="inline-flex items-center gap-1 font-medium text-[#16A34A] hover:underline shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Tìm thợ
            </button>
            <span>/</span>
            <span className="truncate font-medium text-[#0F291E]">{worker.displayName}</span>
          </div>
          {shareMsg && <span className="font-medium text-[#15803D] shrink-0">{shareMsg}</span>}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pt-4 sm:pt-6 sm:px-6 lg:px-8">
        {/* Profile Header Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="relative h-36 bg-[#0F291E] sm:h-48">
            {worker.coverUrl && (
              <img
                src={worker.coverUrl}
                alt={`Ảnh bìa của ${worker.displayName}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-80"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F291E]/85 via-transparent to-transparent" />
          </div>

          <div className="px-4 pb-5 sm:px-6">
            <div className="-mt-8 sm:-mt-10 relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex items-end gap-3.5">
                <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-white bg-emerald-50 shadow-sm flex items-center justify-center">
                  {worker.avatarUrl ? (
                    <img
                      src={worker.avatarUrl}
                      alt={worker.displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Wrench className="h-6 w-6 text-[#16A34A]" />
                  )}
                </div>

                <div className="pb-0.5 min-w-0">
                  <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E] leading-tight">
                    {worker.businessName || worker.displayName}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600">
                    <span>{worker.displayName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{worker.accountType === 'business' ? 'Đơn vị dịch vụ' : 'Thợ cá nhân'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{worker.yearsExperience} năm KN</span>
                    {worker.isVerified && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Đã duyệt GOFIX
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCall}
                  className="inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Gọi: {worker.contactPhone}
                </button>
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                    favorited
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-300 bg-white text-[#0F291E] hover:bg-emerald-50/50'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-rose-500 text-rose-500' : ''}`} />
                  {favorited ? 'Đã lưu' : 'Lưu'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F291E] hover:bg-emerald-50/50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Chia sẻ
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportModal(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:text-rose-700"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Báo cáo
                </button>
              </div>
            </div>

            {/* Key stats row */}
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">Điểm đánh giá</div>
                <div className="mt-0.5 flex items-center gap-1 text-base font-bold text-[#0F291E] tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {worker.avgRating > 0 ? worker.avgRating.toFixed(1) : 'Chưa có'}
                  <span className="text-xs font-normal text-slate-500">({worker.reviewCount})</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Phạm vi phục vụ</div>
                <div className="mt-0.5 text-base font-bold text-[#15803D] tabular-nums">
                  Bán kính {worker.serviceRadiusKm} km
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Lượt xem hồ sơ</div>
                <div className="mt-0.5 text-base font-bold text-[#0F291E] tabular-nums">
                  {worker.viewCount.toLocaleString('vi-VN')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Lượt liên hệ gọi</div>
                <div className="mt-0.5 text-base font-bold text-[#0F291E] tabular-nums">
                  {worker.callCount.toLocaleString('vi-VN')}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left main column */}
          <div className="space-y-6 lg:col-span-8">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-[#0F291E]">Giới thiệu năng lực & dịch vụ</h2>
              <p className="mt-2.5 whitespace-pre-line text-xs sm:text-sm text-slate-700 leading-relaxed">
                {worker.bio}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-[11px] font-semibold text-slate-500 uppercase">Ngành nghề phụ trách</h3>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#0F291E]">
                    {worker.categories.map((c) => c.name).join(' · ')}
                  </p>
                </div>
                <div>
                  <h3 className="text-[11px] font-semibold text-slate-500 uppercase">Khu vực hoạt động</h3>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#0F291E]">
                    {worker.locations.map((l) => l.name).join(', ') || worker.contactAddress}
                  </p>
                </div>
              </div>
            </section>

            {/* Work Gallery */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-[#0F291E]">Hình ảnh công trình thực tế</h2>
              {worker.images.length === 0 ? (
                <p className="mt-2.5 text-xs sm:text-sm text-slate-500">Đối tác chưa cập nhật thêm hình ảnh công trình.</p>
              ) : (
                <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {worker.images.map((img, i) => (
                    <figure
                      key={img.id || i}
                      onClick={() => setActiveImage(img.imageUrl)}
                      className="cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <div className="aspect-[4/3] overflow-hidden">
                        <img
                          src={img.imageUrl}
                          alt={img.caption || worker.displayName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover hover:scale-[1.02] transition-transform"
                        />
                      </div>
                      {img.caption && (
                        <figcaption className="px-3 py-2 text-xs text-slate-600">{img.caption}</figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}
            </section>

            {/* Reviews Section */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col justify-between gap-1.5 sm:flex-row sm:items-center">
                <h2 className="text-base font-bold text-[#0F291E]">
                  Đánh giá từ khách hàng ({worker.reviewCount})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Đánh giá phản ánh trải nghiệm do thành viên đăng nhập chia sẻ
                </span>
              </div>

              {user ? (
                <form onSubmit={handleReviewSubmit} className="mt-4 rounded-xl border border-emerald-200/80 bg-[#F4F7F5] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#0F291E]">Viết đánh giá của bạn</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className="p-1"
                          aria-label={`${star} sao`}
                        >
                          <Star
                            className={`h-4 w-4 ${
                              star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Tiêu đề ngắn (ví dụ: Sửa nhanh, báo giá đúng hẹn)"
                    className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    required
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Chia sẻ trải nghiệm thực tế của bạn (tối thiểu 10 ký tự)..."
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#15803D]">{reviewFeedback}</span>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
                    >
                      {submittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-4 flex flex-col items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-[#F4F7F5] p-3.5 sm:flex-row sm:items-center">
                  <p className="text-xs sm:text-sm text-slate-600">
                    Chỉ tài khoản đã đăng nhập mới có thể gửi đánh giá để hạn chế spam.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dang-nhap')}
                    className="rounded-lg bg-[#0F291E] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Đăng nhập để đánh giá
                  </button>
                </div>
              )}

              <div className="mt-5 divide-y divide-slate-100">
                {worker.reviews.length === 0 ? (
                  <p className="py-3 text-xs sm:text-sm text-slate-500">Chưa có đánh giá nào được đăng.</p>
                ) : (
                  worker.reviews.map((rev) => (
                    <div key={rev.id} className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm font-semibold text-[#0F291E]">
                          {rev.customerName}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                            {rev.rating} <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          </span>
                          <span>·</span>
                          <span>{new Date(rev.createdAt).toLocaleDateString('vi-VN')}</span>
                        </div>
                      </div>
                      {rev.title && (
                        <div className="mt-1 text-xs sm:text-sm font-semibold text-[#0F291E]">{rev.title}</div>
                      )}
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{rev.comment}</p>
                      {rev.workerReply && (
                        <div className="mt-2.5 rounded-lg bg-[#F4F7F5] p-2.5 text-xs text-slate-700">
                          <span className="font-semibold text-[#15803D]">Phản hồi từ đối tác: </span>
                          {rev.workerReply}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Right Sidebar */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Thông tin liên hệ & khu vực</h2>
              <p className="mt-1 text-[11px] text-slate-500">
                Vị trí hiển thị là tâm khu vực phục vụ; địa chỉ nhà riêng không công khai.
              </p>

              <div className="mt-3.5 space-y-2 text-xs sm:text-sm text-slate-700">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  <span>{worker.contactAddress}</span>
                </div>
                {worker.zaloPhone && (
                  <div>
                    <span className="font-semibold text-[#0F291E]">Zalo hỗ trợ: </span>
                    <span className="tabular-nums">{worker.zaloPhone}</span>
                  </div>
                )}
              </div>

              {worker.googleBusinessUrl && (
                <a
                  href={worker.googleBusinessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F291E] hover:bg-emerald-50"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#16A34A]" />
                  Xem Google Business Profile
                </a>
              )}
              {worker.googleBusinessUrl && (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Liên kết ngoài do đối tác tự cung cấp để tham khảo thêm.
                </p>
              )}

              <div className="mt-4">
                <WorkerMap
                  workers={[worker]}
                  centerLat={worker.serviceLat}
                  centerLng={worker.serviceLng}
                  radiusKm={worker.serviceRadiusKm}
                  heightClass="h-[240px]"
                />
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Lightbox Modal */}
      {activeImage && (
        <div
          onClick={() => setActiveImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <img
            src={activeImage}
            alt="Ảnh công trình phóng to"
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F291E]/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5">
            <h3 className="text-base font-bold text-[#0F291E]">Báo cáo hồ sơ thợ</h3>
            <form onSubmit={handleReportSubmit} className="mt-3.5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F291E]">Lý do</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                >
                  <option value="Thông tin không chính xác">Thông tin không chính xác</option>
                  <option value="Số điện thoại không liên lạc được">Số điện thoại không liên lạc được</option>
                  <option value="Báo giá không minh bạch / có dấu hiệu lừa đảo">Báo giá không minh bạch / có dấu hiệu lừa đảo</option>
                  <option value="Hình ảnh giả mạo">Hình ảnh giả mạo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F291E]">Chi tiết thêm</label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Mô tả sự việc để Admin xác minh..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              {reportFeedback && <p className="text-xs font-medium text-[#15803D]">{reportFeedback}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Gửi báo cáo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
