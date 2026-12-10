import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext.tsx';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { CategoriesPage } from './pages/CategoriesPage.tsx';
import { ContentPage } from './pages/ContentPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';

const WorkerDetailPage = lazy(() =>
  import('./pages/WorkerDetailPage.tsx').then((m) => ({ default: m.WorkerDetailPage }))
);
const CustomerDashboardPage = lazy(() =>
  import('./pages/CustomerDashboardPage.tsx').then((m) => ({ default: m.CustomerDashboardPage }))
);
const WorkerDashboardPage = lazy(() =>
  import('./pages/WorkerDashboardPage.tsx').then((m) => ({ default: m.WorkerDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage }))
);
const InstallerWizardPage = lazy(() =>
  import('./pages/InstallerWizardPage.tsx').then((m) => ({ default: m.InstallerWizardPage }))
);

function RouteSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

function parseLocation() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search.replace(/^\?/, ''),
  };
}

function AppShell() {
  const [loc, setLoc] = useState(parseLocation);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url.pathname + url.search);
    setLoc({ pathname: url.pathname, search: url.search.replace(/^\?/, '') });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const p = loc.pathname;
    if (p === '/') {
      document.title = 'GOFIX – Tìm Thợ Nhanh | Kết Nối Thợ Giỏi Gần Nhà';
    } else if (p === '/tim-tho') {
      document.title = 'Tìm Thợ Địa Phương Uy Tín | GOFIX';
    } else if (p === '/nganh-nghe') {
      document.title = 'Danh Mục 20+ Ngành Nghề Dịch Vụ | GOFIX';
    } else if (p === '/dang-ky-tho') {
      document.title = 'Đăng Ký Đối Tác Thợ | GOFIX';
    } else if (p === '/admin') {
      document.title = 'Quản Trị Hệ Thống | GOFIX';
    } else if (p === '/worker-dashboard') {
      document.title = 'Kênh Đối Tác Thợ | GOFIX';
    } else if (p === '/cai-dat') {
      document.title = 'Trình Cài Đặt Hệ Thống | GOFIX';
    }
  }, [loc.pathname]);

  const renderPage = () => {
    const p = loc.pathname;
    if (p === '/' || p === '') return <HomePage onNavigate={navigate} />;
    if (p === '/tim-tho') return <SearchPage queryString={loc.search} onNavigate={navigate} />;
    if (p === '/nganh-nghe') return <CategoriesPage onNavigate={navigate} />;
    if (p.startsWith('/tho/')) {
      return <WorkerDetailPage slug={p.slice(5)} onNavigate={navigate} />;
    }
    if (p.startsWith('/tho-')) {
      return <WorkerDetailPage slug={p.slice(1)} onNavigate={navigate} />;
    }
    if (p.startsWith('/trang/')) {
      return <ContentPage slug={p.slice(7)} onNavigate={navigate} />;
    }
    if (p === '/dang-nhap') return <AuthPage initialMode="login" onNavigate={navigate} />;
    if (p === '/dang-ky') return <AuthPage initialMode="register-customer" onNavigate={navigate} />;
    if (p === '/dang-ky-tho') return <AuthPage initialMode="register-worker" onNavigate={navigate} />;
    if (p === '/tai-khoan') return <CustomerDashboardPage onNavigate={navigate} />;
    if (p === '/worker-dashboard') return <WorkerDashboardPage onNavigate={navigate} />;
    if (p === '/admin') return <AdminDashboardPage onNavigate={navigate} />;
    if (p === '/cai-dat') return <InstallerWizardPage onNavigate={navigate} />;
    return <HomePage onNavigate={navigate} />;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7F5] text-[#0F291E]">
      <Header currentPath={loc.pathname} onNavigate={navigate} />
      <div className="flex-1">
        <Suspense fallback={<RouteSkeleton />}>{renderPage()}</Suspense>
      </div>
      <Footer onNavigate={navigate} />
      <BottomNav currentPath={loc.pathname} onNavigate={navigate} />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
