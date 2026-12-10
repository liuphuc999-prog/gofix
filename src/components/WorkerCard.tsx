import React, { useState } from 'react';
import { MapPin, Phone, ShieldCheck, Star, Wrench } from 'lucide-react';
import type { WorkerSummary } from '../types/gofix.ts';

interface WorkerCardProps {
  worker: WorkerSummary;
  onViewProfile: (slug: string) => void;
  onCallRecorded?: (workerId: number, phone: string) => void;
}

export const WorkerCard: React.FC<WorkerCardProps> = ({
  worker,
  onViewProfile,
  onCallRecorded,
}) => {
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);

  const handleCall = async () => {
    setCalling(true);
    try {
      const res = await fetch(`/api/workers/${worker.id}/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'search_card' }),
      });
      const data = await res.json().catch(() => ({}));
      const phone = data.phone || worker.contactPhone;
      setRevealedPhone(phone);
      onCallRecorded?.(worker.id, phone);
      window.location.href = `tel:${phone}`;
    } finally {
      setCalling(false);
    }
  };

  const primaryImage = worker.images[0]?.imageUrl || worker.coverUrl;

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 transition-colors hover:border-emerald-300">
      <div>
        {/* Header row: compact avatar + name + verification text */}
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-emerald-100 bg-emerald-50/50 flex items-center justify-center">
            {worker.avatarUrl ? (
              <img
                src={worker.avatarUrl}
                alt={worker.displayName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Wrench className="h-5 w-5 text-[#16A34A]" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onViewProfile(worker.slug)}
              className="text-left text-[15px] font-bold text-[#0F291E] hover:text-[#16A34A] transition-colors line-clamp-1"
            >
              {worker.businessName || worker.displayName}
            </button>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500">
              <span>{worker.displayName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{worker.yearsExperience} năm KN</span>
              {worker.isVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#15803D]">
                    <ShieldCheck className="h-3 w-3" />
                    Đã duyệt
                  </span>
                </>
              )}
            </div>

            {/* Clean unboxed rating & distance metadata */}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-medium text-[#0F291E] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {worker.avgRating > 0 ? worker.avgRating.toFixed(1) : 'Mới'}
              </span>
              <span className="text-slate-400 font-normal">({worker.reviewCount} đánh giá)</span>
              {worker.distanceKm !== null && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-[#15803D] font-semibold">Cách {worker.distanceKm} km</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Categories & Locations as clean unboxed typographic line */}
        <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          <div className="line-clamp-1">
            <span className="font-semibold text-[#0F291E]">Ngành nghề: </span>
            {worker.categories.map((c) => c.name).join(' · ') || 'Dịch vụ địa phương'}
          </div>
          <div className="flex items-start gap-1.5 text-slate-500">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#16A34A]" />
            <span className="line-clamp-1">
              {worker.locations.map((l) => l.name).join(', ') || worker.contactAddress}
            </span>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">{worker.bio}</p>

        {primaryImage && (
          <div
            onClick={() => onViewProfile(worker.slug)}
            className="mt-2.5 aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-lg border border-slate-100 bg-slate-100"
          >
            <img
              src={primaryImage}
              alt={`Công trình của ${worker.displayName}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
            />
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="mt-3.5 flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onViewProfile(worker.slug)}
          className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-[#0F291E] hover:bg-emerald-50/50 transition-colors whitespace-nowrap"
        >
          Xem hồ sơ
        </button>
        <button
          type="button"
          disabled={calling}
          onClick={handleCall}
          className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <Phone className="h-3.5 w-3.5" />
          {revealedPhone || 'Gọi ngay'}
        </button>
      </div>
    </article>
  );
};
