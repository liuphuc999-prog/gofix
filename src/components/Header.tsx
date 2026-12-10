import React from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentPath, onNavigate }) => {
  const { user, unreadNotifications } = useAuth();

  const navItems = [
    { label: 'Tìm thợ', path: '/tim-tho' },
    { label: 'Ngành nghề', path: '/nganh-nghe' },
    { label: 'Đăng ký thợ', path: '/dang-ky-tho' },
    { label: 'Cài đặt', path: '/cai-dat' },
  ];

  const getAccountDestination = () => {
    if (!user) return '/dang-nhap';
    if (['admin', 'super_admin', 'moderator'].includes(user.role)) return '/admin';
    if (user.role === 'worker') return '/worker-dashboard';
    return '/tai-khoan';
  };

  const getAccountLabel = () => {
    if (!user) return 'Đăng nhập';
    if (['admin', 'super_admin', 'moderator'].includes(user.role)) return 'Quản trị';
    if (user.role === 'worker') return 'Kênh thợ';
    return unreadNotifications > 0 ? `Tài khoản (${unreadNotifications})` : 'Tài khoản';
  };

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-950/10 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-12 md:h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Clean single-element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="text-lg font-bold tracking-tight text-[#15803D] whitespace-nowrap shrink-0"
        >
          GOFIX
        </a>

        {/* Zone 2: Desktop single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-600">
          {navItems.map((item) => {
            const active = currentPath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.path);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active
                    ? 'border-[#16A34A] text-[#0F291E] font-semibold'
                    : 'border-transparent hover:text-[#15803D] hover:border-emerald-200'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (plus mobile compact search trigger) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/tim-tho')}
            className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-[#0F291E] hover:bg-emerald-50"
            aria-label="Tìm thợ nhanh"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate(getAccountDestination())}
            className="inline-flex items-center justify-center rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap shrink-0"
          >
            {getAccountLabel()}
          </button>
        </div>
      </div>
    </header>
  );
};
