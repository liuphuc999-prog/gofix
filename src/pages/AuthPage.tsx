import React, { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AuthPageProps {
  initialMode?: 'login' | 'register-customer' | 'register-worker' | 'reset';
  onNavigate: (path: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = 'login', onNavigate }) => {
  const { bootstrap, refreshSession, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState<'login' | 'register-customer' | 'register-worker' | 'reset'>(initialMode);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [accountType, setAccountType] = useState<'individual' | 'business'>('individual');
  const [businessName, setBusinessName] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<number[]>([]);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categories = bootstrap?.categories || [];
  const locations = bootstrap?.locations || [];

  const handleSendOtp = async (targetPhone: string, purpose: 'register' | 'login' | 'reset_password') => {
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'GOFIX-App' },
        body: JSON.stringify({ phone: targetPhone, purpose }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không gửi được OTP');
      setOtpSent(true);
      setOtpHint(data.previewHintCode ? `Mã OTP thử nghiệm (Sandbox): ${data.previewHintCode}` : '');
      setSuccess('Đã gửi mã OTP tới số điện thoại của bạn.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gửi OTP');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'GOFIX-App' },
        body: JSON.stringify({
          identifier,
          password: loginMethod === 'password' ? password : '',
          otpCode: loginMethod === 'otp' ? otpCode : '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại');
      await refreshSession();
      if (['admin', 'super_admin', 'moderator'].includes(data.user.role)) {
        onNavigate('/admin');
      } else if (data.user.role === 'worker') {
        onNavigate('/worker-dashboard');
      } else {
        onNavigate('/tai-khoan');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const role = mode === 'register-worker' ? 'worker' : 'customer';
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'GOFIX-App' },
        body: JSON.stringify({
          fullName,
          phone,
          otpCode,
          email,
          password,
          role,
          accountType,
          businessName,
          categoryIds: selectedCategories,
          locationIds: selectedLocations,
          acceptedTerms,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đăng ký thất bại');
      await refreshSession();
      onNavigate(role === 'worker' ? '/worker-dashboard' : '/tai-khoan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'GOFIX-App' },
        body: JSON.stringify({ phone, otpCode, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Khôi phục mật khẩu thất bại');
      setSuccess(data.message || 'Đã đổi mật khẩu thành công.');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Khôi phục mật khẩu thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    try {
      const loggedInUser = await loginWithGoogle();
      if (loggedInUser && ['admin', 'super_admin', 'moderator'].includes(loggedInUser.role)) {
        onNavigate('/admin');
      } else if (loggedInUser?.role === 'worker') {
        onNavigate('/worker-dashboard');
      } else {
        onNavigate('/tai-khoan');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập Google chưa hoàn tất.');
    }
  };

  const toggleId = (list: number[], setList: (v: number[]) => void, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] py-6 sm:py-10 pb-20 md:pb-10">
      <div className="mx-auto max-w-xl px-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          {/* Mode selector */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-emerald-50/80 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setSuccess('');
              }}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'login' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register-customer');
                setError('');
                setSuccess('');
              }}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'register-customer' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
              }`}
            >
              Đăng ký khách
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register-worker');
                setError('');
                setSuccess('');
              }}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'register-worker' ? 'bg-white text-[#0F291E] shadow-sm' : 'text-slate-600'
              }`}
            >
              Đăng ký thợ
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700">
              {error}
            </div>
          )}
          {success && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800">
              {success}
            </div>
          )}
          {otpHint && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-[#0F291E] font-mono-num">
              {otpHint}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
              <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">Đăng nhập GOFIX</h1>

              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setLoginMethod('password')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium ${
                    loginMethod === 'password'
                      ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Mật khẩu
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMethod('otp')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium ${
                    loginMethod === 'otp'
                      ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Mã OTP SMS
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">
                  Số điện thoại hoặc Email
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="0903112233 hoặc email@domain.vn"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              {loginMethod === 'password' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Mật khẩu</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Mã OTP 6 số</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Nhập mã OTP"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num focus:border-[#16A34A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendOtp(identifier, 'login')}
                      className="rounded-lg border border-[#16A34A] px-3 py-2 text-xs font-semibold text-[#15803D] whitespace-nowrap"
                    >
                      Gửi OTP
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="font-medium text-[#16A34A] hover:underline"
                >
                  Quên mật khẩu?
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/cai-dat')}
                  className="font-medium text-slate-500 hover:text-[#0F291E]"
                >
                  Khởi tạo Admin lần đầu
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[42px] rounded-lg bg-[#16A34A] py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                {submitting ? 'Đang xử lý...' : 'Đăng nhập'}
              </button>

              <div className="relative my-3 flex items-center justify-center">
                <span className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-xs text-slate-400">hoặc</span>
                <span className="border-t border-slate-200 w-full" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2 text-xs sm:text-sm font-semibold text-[#0F291E] hover:bg-emerald-50/50"
              >
                Đăng nhập nhanh bằng Google
              </button>
            </form>
          )}

          {(mode === 'register-customer' || mode === 'register-worker') && (
            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">
                  {mode === 'register-worker' ? 'Đăng ký Đối tác Thợ GOFIX' : 'Đăng ký tài khoản Khách hàng'}
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {mode === 'register-worker'
                    ? 'Tạo hồ sơ thợ, chọn khu vực phục vụ và đăng ký gói thành viên 100.000đ/30 ngày.'
                    : 'Lưu danh sách thợ uy tín và chia sẻ đánh giá dịch vụ thực tế.'}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Số điện thoại Việt Nam *</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0903112233"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num focus:border-[#16A34A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendOtp(phone, 'register')}
                    className="rounded-lg bg-[#0F291E] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#15803D]"
                  >
                    {otpSent ? 'Gửi lại OTP' : 'Lấy mã OTP'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Mã xác minh OTP *</label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Nhập 6 số OTP"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@domain.vn"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F291E]">Mật khẩu *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
              </div>

              {mode === 'register-worker' && (
                <div className="space-y-3.5 border-t border-slate-200 pt-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">Loại hình hoạt động</label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAccountType('individual')}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                          accountType === 'individual'
                            ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                            : 'border-slate-300 text-slate-600'
                        }`}
                      >
                        Thợ cá nhân
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccountType('business')}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                          accountType === 'business'
                            ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                            : 'border-slate-300 text-slate-600'
                        }`}
                      >
                        Doanh nghiệp / Đội thợ
                      </button>
                    </div>
                  </div>

                  {accountType === 'business' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">Tên đơn vị / cửa hàng</label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Ví dụ: Điện Lạnh Hoàng Gia"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">
                      Chọn ngành nghề chính (tối đa 5)
                    </label>
                    <div className="mt-1.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                      {categories.map((c) => {
                        const active = selectedCategories.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleId(selectedCategories, setSelectedCategories, c.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F291E]">
                      Khu vực phục vụ ban đầu
                    </label>
                    <div className="mt-1.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                      {locations.map((l) => {
                        const active = selectedLocations.includes(l.id);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => toggleId(selectedLocations, setSelectedLocations, l.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0F291E] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                            }`}
                          >
                            {l.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-[#16A34A]"
                />
                <span>
                  Tôi đồng ý với{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/trang/dieu-khoan-su-dung')}
                    className="font-semibold text-[#16A34A] underline"
                  >
                    Điều khoản sử dụng
                  </button>{' '}
                  và{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/trang/chinh-sach-bao-mat')}
                    className="font-semibold text-[#16A34A] underline"
                  >
                    Chính sách bảo vệ dữ liệu cá nhân
                  </button>{' '}
                  theo quy định pháp luật Việt Nam.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {submitting ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="mt-5 space-y-3.5">
              <h1 className="text-lg sm:text-xl font-bold text-[#0F291E]">Khôi phục mật khẩu</h1>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Số điện thoại đã đăng ký</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0903112233"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendOtp(phone, 'reset_password')}
                    className="rounded-lg bg-[#0F291E] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Gửi OTP
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Mã OTP</label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F291E]">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs sm:text-sm font-medium"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Đặt lại mật khẩu
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
