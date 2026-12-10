import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';

export const ContentPage: React.FC<{ slug: string; onNavigate: (path: string) => void }> = ({
  slug,
  onNavigate,
}) => {
  const [page, setPage] = useState<{ title: string; body: string; updatedAt: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/pages/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setPage(d.page))
      .catch(() => setPage(null))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="min-h-screen bg-[#F4F7F5] py-6 sm:py-10 pb-20 md:pb-12">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#16A34A] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Về trang chủ
        </button>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
          {loading ? (
            <div className="h-40 animate-pulse rounded bg-slate-100" />
          ) : !page ? (
            <p className="text-xs sm:text-sm text-slate-600">Không tìm thấy nội dung trang này.</p>
          ) : (
            <>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F291E]">{page.title}</h1>
              <p className="mt-1.5 text-xs text-slate-400">
                Cập nhật: {new Date(page.updatedAt).toLocaleDateString('vi-VN')}
              </p>
              <div className="mt-5 whitespace-pre-line text-xs sm:text-sm text-slate-700 leading-relaxed">
                {page.body}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
