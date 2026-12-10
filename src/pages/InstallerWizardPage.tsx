import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, Lock, Server, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export const InstallerWizardPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { refreshSession, refreshBootstrap } = useAuth();
  const [step, setStep] = useState(1);
  const [statusLoading, setStatusLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [requiresInstallToken, setRequiresInstallToken] = useState(false);
  const [installDisabledInProd, setInstallDisabledInProd] = useState(false);
  const [installToken, setInstallToken] = useState('');
  const [tablesCount, setTablesCount] = useState(0);
  const [runtimeInfo, setRuntimeInfo] = useState<{
    nodeVersion: string;
    databaseEngine: string;
    timezone: string;
  } | null>(null);

  const [dbChecked, setDbChecked] = useState(false);
  const [dbPingMsg, setDbPingMsg] = useState('');

  // Website config
  const [siteName, setSiteName] = useState('GOFIX – Tìm Thợ Nhanh');
  const [supportEmail, setSupportEmail] = useState('hotro@gofix.vn');
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');

  // Admin account
  const [adminName, setAdminName] = useState('Quản trị viên GOFIX');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    fetch('/api/installer/status', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        setIsLocked(Boolean(d.isLocked));
        setRequiresInstallToken(Boolean(d.requiresInstallToken));
        setInstallDisabledInProd(Boolean(d.installDisabledInProdWithoutToken));
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const handleCheckDb = async () => {
    setError('');
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'GOFIX-App' };
      if (installToken.trim()) {
        headers['x-install-token'] = installToken.trim();
      }
      const res = await fetch('/api/installer/check-db', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Kết nối database thất bại');
      setDbChecked(true);
      setTablesCount(Number(data.tables || 0));
      setRuntimeInfo(data.runtime || null);
      setDbPingMsg(`Kết nối thành công (${data.tables} bảng chuẩn hóa sẵn sàng).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kiểm tra database');
    }
  };

  const handleFinishInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (adminPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setRunning(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GOFIX-App',
      };
      if (installToken.trim()) {
        headers['x-install-token'] = installToken.trim();
      }
      const res = await fetch('/api/installer/run', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          installToken: installToken.trim(),
          siteName,
          supportEmail,
          timezone,
          adminName,
          adminEmail,
          adminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cài đặt thất bại');
      await refreshSession();
      await refreshBootstrap();
      setStep(7);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi cài đặt hệ thống');
    } finally {
      setRunning(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (isLocked && step !== 7) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] py-10 pb-20 md:pb-12">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <Lock className="mx-auto h-9 w-9 text-[#0F291E]" />
          <h1 className="mt-3 text-lg sm:text-xl font-bold text-[#0F291E]">
            Trình cài đặt GOFIX đã được khóa bảo mật
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Hệ thống đã hoàn tất khởi tạo cơ sở dữ liệu và tài khoản Quản trị cấp cao. Để bảo vệ dữ liệu hiện có, trình cài đặt không thể chạy lại.
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
            >
              Mở trang Quản trị
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F291E]"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    'Chào mừng',
    'Yêu cầu hệ thống',
    'Kết nối Database',
    'Cấu hình website',
    'Tài khoản Admin',
    'Khởi tạo & Khóa',
    'Hoàn tất',
  ];

  return (
    <div className="min-h-screen bg-[#F4F7F5] py-6 sm:py-10 pb-20 md:pb-12">
      <div className="mx-auto max-w-3xl px-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
            <div>
              <p className="text-[11px] font-bold text-[#16A34A] uppercase">
                GOFIX Installation Wizard
              </p>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">
                Bước {step}/7: {steps[step - 1]}
              </h1>
            </div>
            <span className="font-mono-num text-xs font-semibold text-slate-500">
              {tablesCount > 0 ? `${tablesCount} bảng SQL` : 'PostgreSQL'}
            </span>
          </div>

          {/* Step progress bar */}
          <div className="mt-3.5 grid grid-cols-7 gap-1.5">
            {steps.map((label, i) => (
              <div
                key={label}
                className={`h-1.5 rounded-full ${
                  i + 1 <= step ? 'bg-[#16A34A]' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>

          {installDisabledInProd && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-800">
              Trình cài đặt web đang bị khóa trên môi trường production vì chưa cấu hình biến môi trường{' '}
              <code className="font-mono-num font-semibold">INSTALL_TOKEN</code> (tối thiểu 12 ký tự). Hãy chạy lệnh{' '}
              <code className="font-mono-num font-semibold">npm run db:seed</code> trên máy chủ để tạo Super Admin đầu tiên.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="mt-5">
            {step === 1 && (
              <div className="space-y-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                <p>
                  Chào mừng bạn đến với trình thiết lập <strong>GOFIX – Tìm Thợ Nhanh</strong>. Trình cài đặt sẽ kiểm tra môi trường máy chủ, xác nhận cơ sở dữ liệu PostgreSQL (Cloud SQL), cấu hình thông tin website và khởi tạo tài khoản Super Admin đầu tiên.
                </p>
                <p className="text-xs text-slate-500">
                  Sau khi hoàn tất, trình cài đặt sẽ tự động khóa vĩnh viễn để bảo vệ dữ liệu hệ thống.
                </p>
                {requiresInstallToken && !installDisabledInProd && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">
                      Mã bảo mật INSTALL_TOKEN (từ biến môi trường máy chủ) *
                    </label>
                    <input
                      type="password"
                      value={installToken}
                      onChange={(e) => setInstallToken(e.target.value)}
                      placeholder="Nhập INSTALL_TOKEN để xác thực quyền cài đặt"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                    />
                  </div>
                )}
                <button
                  type="button"
                  disabled={installDisabledInProd}
                  onClick={() => setStep(2)}
                  className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-50"
                >
                  Bắt đầu kiểm tra hệ thống
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                    <div className="flex items-center gap-2">
                      <Server className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Runtime</span>
                    </div>
                    <span className="font-mono-num font-semibold text-[#15803D]">
                      {runtimeInfo?.nodeVersion || 'Node.js Server'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                    <div className="flex items-center gap-2">
                      <Database className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Database Engine</span>
                    </div>
                    <span className="font-semibold text-[#15803D]">PostgreSQL</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                    <span>Schema chuẩn hóa</span>
                    <span className="font-mono-num font-semibold text-[#15803D]">
                      {tablesCount > 0 ? `${tablesCount} bảng đạt chuẩn` : 'Kiểm tra ở bước 3'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                    <span>Múi giờ</span>
                    <span className="font-mono-num font-semibold text-[#0F291E]">Asia/Ho_Chi_Minh</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-medium"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Tiếp tục bước 3
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <p className="text-xs sm:text-sm text-slate-600">
                  Xác minh kết nối thực tế tới Cloud SQL (PostgreSQL) trước khi cấu hình website.
                </p>
                {requiresInstallToken && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">INSTALL_TOKEN *</label>
                    <input
                      type="password"
                      value={installToken}
                      onChange={(e) => setInstallToken(e.target.value)}
                      placeholder="Nhập mã INSTALL_TOKEN"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCheckDb}
                  className="rounded-lg bg-[#0F291E] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
                >
                  Kiểm tra kết nối Database
                </button>
                {dbPingMsg && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-emerald-800">
                    {dbPingMsg}
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-medium"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    disabled={!dbChecked}
                    onClick={() => setStep(4)}
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Tiếp tục bước 4
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Tên website</label>
                  <input
                    type="text"
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Email quản trị / hỗ trợ</label>
                  <input
                    type="email"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Múi giờ</label>
                  <input
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-medium"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(5)}
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Tiếp tục bước 5
                  </button>
                </div>
              </div>
            )}

            {step === 5 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setStep(6);
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Họ tên Super Admin *</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Email đăng nhập Admin *</label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@gofix.vn"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">
                      Mật khẩu (tối thiểu 8 ký tự) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">Xác nhận mật khẩu *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-medium"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Xem lại & Khởi tạo
                  </button>
                </div>
              </form>
            )}

            {step === 6 && (
              <form onSubmit={handleFinishInstall} className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-[#F4F7F5] p-4 text-xs sm:text-sm space-y-1.5">
                  <div>
                    <strong>Website:</strong> {siteName} ({timezone})
                  </div>
                  <div>
                    <strong>Super Admin:</strong> {adminName} ({adminEmail})
                  </div>
                  <div>
                    <strong>Bảo mật:</strong> Mật khẩu được băm bằng scrypt và trình cài đặt sẽ bị khóa ngay sau khi hoàn tất.
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(5)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-medium"
                  >
                    Sửa lại
                  </button>
                  <button
                    type="submit"
                    disabled={running}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {running ? 'Đang khởi tạo...' : 'Xác nhận cài đặt & Khóa Installer'}
                  </button>
                </div>
              </form>
            )}

            {step === 7 && (
              <div className="space-y-4 text-center py-4">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A34A]" />
                <h2 className="text-lg sm:text-xl font-bold text-[#0F291E]">Cài đặt GOFIX thành công!</h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Tài khoản Super Admin đã được kích hoạt và trình cài đặt đã được khóa bảo mật.
                </p>
                <div className="flex justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Vào bảng điều khiển Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/')}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F291E]"
                  >
                    Xem trang chủ GOFIX
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
