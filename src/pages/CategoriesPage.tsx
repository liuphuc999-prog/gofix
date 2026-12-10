import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { CategoryIcon, getCategoryTone } from '../components/CategoryIcon.tsx';

export const CategoriesPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { bootstrap } = useAuth();
  const [filter, setFilter] = useState('');

  const categories = (bootstrap?.categories || []).filter((c) =>
    !filter.trim()
      ? true
      : c.name.toLowerCase().includes(filter.toLowerCase()) ||
        c.description.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F4F7F5] py-6 sm:py-10 pb-20 md:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 border-b border-emerald-950/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Danh mục ngành nghề dịch vụ</h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Chọn lĩnh vực kỹ thuật hoặc sửa chữa bạn cần để kết nối trực tiếp với thợ địa phương.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Lọc nhanh ngành nghề..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate(`/tim-tho?category=${encodeURIComponent(cat.slug)}`)}
              className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 text-left transition-colors hover:border-[#16A34A]"
            >
              <div>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${getCategoryTone(
                    cat.iconName
                  )}`}
                >
                  <CategoryIcon name={cat.iconName} className="h-4 w-4" />
                </div>
                <h2 className="mt-3 text-sm sm:text-[15px] font-bold text-[#0F291E]">{cat.name}</h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {cat.description}
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A]">
                Tìm thợ ngay
                <ArrowRight className="h-3 w-3" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
