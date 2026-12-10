import React from 'react';
import { Grid2X2, Home, Search, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface BottomNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentPath, onNavigate }) => {
  const { user } = useAuth();

  const accountPath = !user
    ? '/dang-nhap'
    : ['admin', 'super_admin', 'moderator'].includes(user.role)
    ? '/admin'
    : user.role === 'worker'
    ? '/worker-dashboard'
    : '/tai-khoan';

  const items = [
    { label: 'Trang chủ', path: '/', icon: Home },
    { label: 'Tìm thợ', path: '/tim-tho', icon: Search },
    { label: 'Ngành nghề', path: '/nganh-nghe', icon: Grid2X2 },
    {
      label: user ? (user.role === 'worker' ? 'Kênh thợ' : 'Tài khoản') : 'Đăng nhập',
      path: accountPath,
      icon: User,
    },
  ];

  return (
    <nav
      aria-label="Điều hướng di động"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden pb-safe"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            currentPath === item.path ||
            (item.path === '/tim-tho' && currentPath.startsWith('/tho'));
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => onNavigate(item.path)}
              className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#16A34A]' : 'text-slate-500 hover:text-[#0F291E]'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
