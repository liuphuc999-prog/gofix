import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  DatabaseBackup,
  Flag,
  FolderTree,
  LogOut,
  RefreshCw,
  Settings,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AdminOverview {
  stats: {
    totalCustomers: number;
    totalWorkers: number;
    activeWorkers: number;
    pendingWorkers: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    pendingPayments: number;
    monthlyRevenueVnd: number;
    totalViews: number;
    totalCalls: number;
  };
  recentLogs: {
    id: number;
    action: string;
    targetType: string;
    targetId: string;
    details: string;
    createdAt: string;
    adminName: string;
  }[];
}

export const AdminDashboardPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { user, bootstrap, apiFetch, refreshBootstrap, logout } = useAuth();
  const [tab, setTab] = useState<
    'overview' | 'workers' | 'payments' | 'users' | 'taxonomy' | 'moderation' | 'settings' | 'system'
  >('overview');
  const [feedback, setFeedback] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [workers, setWorkers] = useState<
    {
      id: number;
      displayName: string;
      businessName: string;
      contactPhone: string;
      approvalStatus: string;
      isVerified: boolean;
      isHidden: boolean;
      completionPercent: number;
      subscription: { status: string; expiresAt: string } | null;
    }[]
  >([]);
  const [payments, setPayments] = useState<
    {
      id: number;
      transactionCode: string;
      workerName: string;
      workerPhone: string;
      planName: string;
      finalAmountVnd: number;
      transferContent: string;
      status: string;
      note: string;
      createdAt: string;
    }[]
  >([]);
  const [usersList, setUsersList] = useState<
    {
      id: number;
      fullName: string;
      email: string | null;
      phone: string | null;
      isActive: boolean;
      roleName: string;
      roleDisplayName: string;
    }[]
  >([]);
  const [rolesList, setRolesList] = useState<{ id: number; name: string; displayName: string }[]>([]);
  const [promoCodes, setPromoCodes] = useState<
    { id: number; code: string; discountPercent: number; discountAmountVnd: number; usedCount: number; maxUses: number }[]
  >([]);
  const [modData, setModData] = useState<{
    reviews: { id: number; workerName: string; customerName: string; rating: number; comment: string; status: string }[];
    workerReports: { id: number; workerName: string; reason: string; details: string; status: string }[];
  }>({ reviews: [], workerReports: [] });
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [pagesList, setPagesList] = useState<{ id: number; title: string; body: string }[]>([]);
  const [systemOps, setSystemOps] = useState<{
    currentVersion: string;
    backups: { id: number; version: string; backupType: string; recordCountsSummary: string; createdAt: string }[];
    releases: {
      id: number;
      version: string;
      title: string;
      changelog: string;
      affectedModules: string;
      status: string;
    }[];
  } | null>(null);

  // Forms
  const [newCatName, setNewCatName] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocLevel, setNewLocLevel] = useState<'province' | 'ward'>('ward');
  const [newLocParentId, setNewLocParentId] = useState<number>(0);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoPercent, setNewPromoPercent] = useState(10);

  const loadSection = useCallback(async () => {
    if (!user || !['moderator', 'admin', 'super_admin'].includes(user.role)) return;
    try {
      if (tab === 'overview') {
        const res = await apiFetch<AdminOverview>('/api/admin/overview');
        setOverview(res);
      } else if (tab === 'workers') {
        const res = await apiFetch<{ workers: typeof workers }>('/api/admin/workers');
        setWorkers(res.workers || []);
      } else if (tab === 'payments') {
        const [payRes, promoRes] = await Promise.all([
          apiFetch<{ payments: typeof payments }>('/api/admin/payments'),
          apiFetch<{ promoCodes: typeof promoCodes }>('/api/admin/promo-codes'),
        ]);
        setPayments(payRes.payments || []);
        setPromoCodes(promoRes.promoCodes || []);
      } else if (tab === 'users') {
        const res = await apiFetch<{ users: typeof usersList; roles: typeof rolesList }>('/api/admin/users');
        setUsersList(res.users || []);
        setRolesList(res.roles || []);
      } else if (tab === 'moderation') {
        const res = await apiFetch<typeof modData>('/api/admin/reviews');
        setModData(res);
      } else if (tab === 'settings') {
        const res = await apiFetch<{
          settings: { key: string; value: string }[];
          pages: { id: number; title: string; body: string }[];
        }>('/api/admin/settings');
        const map: Record<string, string> = {};
        for (const s of res.settings) map[s.key] = s.value;
        setSettingsMap(map);
        setPagesList(res.pages || []);
      } else if (tab === 'system') {
        const res = await apiFetch<typeof systemOps>('/api/admin/system-ops');
        setSystemOps(res);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không có quyền truy cập mục này.');
    }
  }, [user, tab, apiFetch]);

  useEffect(() => {
    loadSection();
  }, [loadSection]);

  if (!user || !['moderator', 'admin', 'super_admin'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <ShieldAlert className="mx-auto h-9 w-9 text-amber-600" />
        <h1 className="mt-3 text-lg sm:text-xl font-bold text-[#0F291E]">Khu vực Quản trị GOFIX</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
          Bạn cần đăng nhập bằng tài khoản Quản trị viên hoặc Kiểm duyệt viên để truy cập.
        </p>
        <div className="mt-5 flex justify-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/dang-nhap')}
            className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/cai-dat')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F291E]"
          >
            Trình cài đặt / Tạo Admin
          </button>
        </div>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, msg: string) => {
    setFeedback('');
    try {
      await fn();
      setFeedback(msg);
      await loadSection();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Thao tác thất bại.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-20 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        <aside className="w-full border-b border-emerald-950/10 bg-[#0F291E] p-4 text-white lg:min-h-[calc(100vh-3.5rem)] lg:w-60 lg:border-b-0 lg:p-5">
          <div className="text-[11px] font-bold text-[#9AD94B] uppercase">GOFIX Admin Console</div>
          <div className="mt-0.5 text-sm font-bold truncate">{user.fullName}</div>
          <div className="text-xs text-emerald-100/75">{user.roleDisplayName || user.role}</div>

          <nav className="mt-4 flex flex-wrap gap-1 lg:flex-col">
            {(
              [
                ['overview', 'Tổng quan & Nhật ký', Activity],
                ['workers', 'Duyệt & Quản lý thợ', Wrench],
                ['payments', 'Giao dịch & Gói', CreditCard],
                ['users', 'Khách hàng & Phân quyền', Users],
                ['taxonomy', 'Ngành nghề & Địa giới', FolderTree],
                ['moderation', 'Đánh giá & Khiếu nại', Flag],
                ['settings', 'Cấu hình & Nội dung', Settings],
                ['system', 'Sao lưu & Nâng cấp', DatabaseBackup],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                  tab === key ? 'bg-[#16A34A] text-white' : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/');
            }}
            className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-emerald-100 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </aside>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          {feedback && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#0F291E]">
              {feedback}
            </div>
          )}

          {tab === 'overview' && overview && (
            <div className="space-y-5">
              <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Tổng quan vận hành hệ thống</h1>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  ['Tổng khách hàng', overview.stats.totalCustomers],
                  ['Tổng đối tác thợ', overview.stats.totalWorkers],
                  ['Thợ đang hoạt động', overview.stats.activeWorkers],
                  ['Hồ sơ chờ duyệt', overview.stats.pendingWorkers],
                  ['Gói còn hiệu lực', overview.stats.activeSubscriptions],
                  ['Gói hết hạn', overview.stats.expiredSubscriptions],
                  ['GD chờ xác nhận', overview.stats.pendingPayments],
                  ['Doanh thu tháng', `${overview.stats.monthlyRevenueVnd.toLocaleString('vi-VN')}đ`],
                  ['Tổng lượt xem', overview.stats.totalViews],
                  ['Tổng lượt gọi', overview.stats.totalCalls],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="text-[11px] text-slate-500">{label}</div>
                    <div className="mt-1 text-base sm:text-lg font-bold text-[#0F291E] tabular-nums">{val}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Nhật ký thao tác quản trị</h2>
                <div className="mt-3.5 divide-y divide-slate-100 text-xs">
                  {overview.recentLogs.map((l) => (
                    <div key={l.id} className="flex flex-col justify-between gap-1 py-2 sm:flex-row">
                      <div>
                        <span className="font-semibold text-[#0F291E]">{l.adminName}</span> ·{' '}
                        <span className="font-mono-num text-[#15803D]">{l.action}</span> — {l.details}
                      </div>
                      <span className="text-slate-400 tabular-nums">
                        {new Date(l.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'workers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Duyệt hồ sơ & quản lý đối tác thợ</h1>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () => apiFetch('/api/admin/subscriptions/sweep-expired', { method: 'POST' }),
                      'Đã quét và ẩn các gói hết hạn.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F291E]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Chạy quét gói hết hạn (Cron)
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-emerald-50/50 text-slate-500 uppercase">
                    <tr>
                      <th className="p-3">Đối tác</th>
                      <th className="p-3">Hoàn thiện</th>
                      <th className="p-3">Trạng thái duyệt</th>
                      <th className="p-3">Gói thành viên</th>
                      <th className="p-3">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workers.map((w) => (
                      <tr key={w.id}>
                        <td className="p-3">
                          <div className="font-bold text-[#0F291E]">{w.displayName}</div>
                          <div className="text-slate-500 font-mono-num">{w.contactPhone}</div>
                        </td>
                        <td className="p-3 tabular-nums font-semibold">{w.completionPercent}%</td>
                        <td className="p-3">
                          <span className="font-semibold">{w.approvalStatus}</span>
                          {w.isVerified && <span className="ml-1 text-[#15803D]">· Đã xác minh</span>}
                          {w.isHidden && <span className="ml-1 text-rose-600">· Đang ẩn</span>}
                        </td>
                        <td className="p-3 tabular-nums">
                          {w.subscription
                            ? `${w.subscription.status} (${new Date(w.subscription.expiresAt).toLocaleDateString('vi-VN')})`
                            : 'Chưa có gói'}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(`/api/admin/workers/${w.id}/status`, {
                                      method: 'POST',
                                      body: JSON.stringify({ approvalStatus: 'approved', isVerified: true }),
                                    }),
                                  `Đã duyệt & xác minh ${w.displayName}`
                                )
                              }
                              className="rounded bg-[#16A34A] px-2.5 py-1 font-semibold text-white"
                            >
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(`/api/admin/workers/${w.id}/status`, {
                                      method: 'POST',
                                      body: JSON.stringify({ isHidden: !w.isHidden }),
                                    }),
                                  `Đã đổi trạng thái ẩn của ${w.displayName}`
                                )
                              }
                              className="rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-700"
                            >
                              {w.isHidden ? 'Hiện lại' : 'Ẩn'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(`/api/admin/subscriptions/${w.id}/extend`, {
                                      method: 'POST',
                                      body: JSON.stringify({ days: 30, reason: 'Admin gia hạn thủ công' }),
                                    }),
                                  `Đã gia hạn +30 ngày cho ${w.displayName}`
                                )
                              }
                              className="rounded bg-[#0F291E] px-2.5 py-1 font-semibold text-white"
                            >
                              +30 ngày
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="space-y-5">
              <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Quản lý giao dịch & mã khuyến mãi</h1>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-emerald-50/50 text-slate-500 uppercase">
                    <tr>
                      <th className="p-3">Mã GD</th>
                      <th className="p-3">Đối tác</th>
                      <th className="p-3 text-right">Số tiền</th>
                      <th className="p-3">Trạng thái</th>
                      <th className="p-3">Đối soát</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-mono-num font-bold text-[#0F291E]">{p.transactionCode}</td>
                        <td className="p-3">
                          {p.workerName} · <span className="font-mono-num">{p.workerPhone}</span>
                        </td>
                        <td className="p-3 text-right font-bold tabular-nums">
                          {p.finalAmountVnd.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="p-3 font-semibold">{p.status}</td>
                        <td className="p-3">
                          {p.status === 'pending' ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () => apiFetch(`/api/admin/payments/${p.id}/confirm`, { method: 'POST' }),
                                    `Đã xác nhận giao dịch ${p.transactionCode} và kích hoạt gói.`
                                  )
                                }
                                className="rounded bg-[#16A34A] px-2.5 py-1 font-semibold text-white"
                              >
                                Xác nhận nhận tiền
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () => apiFetch(`/api/admin/payments/${p.id}/reject`, { method: 'POST' }),
                                    `Đã từ chối giao dịch ${p.transactionCode}.`
                                  )
                                }
                                className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white"
                              >
                                Từ chối
                              </button>
                            </div>
                          ) : p.status === 'completed' ? (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () => apiFetch(`/api/admin/payments/${p.id}/refund`, { method: 'POST' }),
                                  `Đã đánh dấu hoàn tiền ${p.transactionCode}`
                                )
                              }
                              className="rounded border border-slate-300 px-2.5 py-1 text-slate-600"
                            >
                              Hoàn tiền
                            </button>
                          ) : (
                            <span className="text-slate-400">Đã xử lý</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Tạo mã khuyến mãi mới</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newPromoCode}
                    onChange={(e) => setNewPromoCode(e.target.value)}
                    placeholder="Mã CODE"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm uppercase font-mono-num"
                  />
                  <input
                    type="number"
                    value={newPromoPercent}
                    onChange={(e) => setNewPromoPercent(Number(e.target.value))}
                    className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await apiFetch('/api/admin/promo-codes', {
                          method: 'POST',
                          body: JSON.stringify({ code: newPromoCode, discountPercent: newPromoPercent }),
                        });
                        setNewPromoCode('');
                      }, 'Đã tạo mã khuyến mãi.')
                    }
                    className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    Thêm mã
                  </button>
                </div>
                <div className="mt-3.5 flex flex-wrap gap-2.5 text-xs">
                  {promoCodes.map((pc) => (
                    <div key={pc.id} className="rounded-lg border border-slate-200 px-3 py-1.5 font-mono-num">
                      <strong>{pc.code}</strong> · Giảm{' '}
                      {pc.discountPercent > 0 ? `${pc.discountPercent}%` : `${pc.discountAmountVnd}đ`} ·{' '}
                      {pc.usedCount}/{pc.maxUses} lượt
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <h1 className="text-lg sm:text-2xl font-bold text-[#0F291E]">Quản lý tài khoản & phân quyền RBAC</h1>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-emerald-50/50 text-slate-500 uppercase">
                    <tr>
                      <th className="p-3">Họ tên</th>
                      <th className="p-3">Liên hệ</th>
                      <th className="p-3">Vai trò</th>
                      <th className="p-3">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3 font-semibold text-[#0F291E]">{u.fullName}</td>
                        <td className="p-3">{u.phone || u.email}</td>
                        <td className="p-3">
                          <select
                            value={u.roleName}
                            disabled={user.role !== 'super_admin'}
                            onChange={(e) =>
                              runAction(
                                () =>
                                  apiFetch(`/api/admin/users/${u.id}/role`, {
                                    method: 'POST',
                                    body: JSON.stringify({ roleName: e.target.value }),
                                  }),
                                `Đã cập nhật vai trò cho ${u.fullName}`
                              )
                            }
                            className="rounded border border-slate-300 px-2 py-1"
                          >
                            {rolesList.map((r) => (
                              <option key={r.id} value={r.name}>
                                {r.displayName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () => apiFetch(`/api/admin/users/${u.id}/toggle-active`, { method: 'POST' }),
                                'Đã cập nhật trạng thái tài khoản.'
                              )
                            }
                            className={`rounded px-2.5 py-1 font-semibold ${
                              u.isActive ? 'bg-emerald-50 text-[#15803D]' : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {u.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'taxonomy' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">Quản lý ngành nghề</h2>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Tên ngành nghề mới..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await apiFetch('/api/admin/categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: newCatName }),
                        });
                        setNewCatName('');
                        await refreshBootstrap();
                      }, 'Đã thêm ngành nghề.')
                    }
                    className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white"
                  >
                    Thêm
                  </button>
                </div>
                <div className="mt-3.5 max-h-96 space-y-1.5 overflow-y-auto text-xs">
                  {(bootstrap?.categories || []).map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                      <span className="font-semibold text-[#0F291E]">{c.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(async () => {
                            await apiFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                            await refreshBootstrap();
                          }, 'Đã xóa ngành nghề.')
                        }
                        className="text-rose-600 hover:underline"
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">Quản lý địa giới hành chính</h2>
                <div className="mt-3 space-y-2">
                  <div className="flex gap-2">
                    <select
                      value={newLocLevel}
                      onChange={(e) => setNewLocLevel(e.target.value as 'province' | 'ward')}
                      className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs sm:text-sm"
                    >
                      <option value="province">Tỉnh / Thành phố</option>
                      <option value="ward">Phường / Xã</option>
                    </select>
                    {newLocLevel === 'ward' && (
                      <select
                        value={newLocParentId}
                        onChange={(e) => setNewLocParentId(Number(e.target.value))}
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs sm:text-sm"
                      >
                        <option value={0}>Chọn Tỉnh/TP trực thuộc</option>
                        {(bootstrap?.locations || [])
                          .filter((l) => l.level === 'province')
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLocName}
                      onChange={(e) => setNewLocName(e.target.value)}
                      placeholder="Tên khu vực..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runAction(async () => {
                          await apiFetch('/api/admin/locations', {
                            method: 'POST',
                            body: JSON.stringify({
                              name: newLocName,
                              level: newLocLevel,
                              parentId: newLocParentId || null,
                            }),
                          });
                          setNewLocName('');
                          await refreshBootstrap();
                        }, 'Đã thêm địa giới mới.')
                      }
                      className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white"
                    >
                      Thêm
                    </button>
                  </div>
                </div>
                <div className="mt-3.5 max-h-80 space-y-1.5 overflow-y-auto text-xs">
                  {(bootstrap?.locations || []).map((l) => (
                    <div key={l.id} className="rounded-lg border border-slate-100 px-3 py-2">
                      <span className="font-semibold text-[#0F291E]">{l.name}</span> ·{' '}
                      <span className="text-slate-500">{l.level}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'moderation' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Kiểm duyệt đánh giá</h2>
                  <span className="text-xs font-semibold text-amber-700">
                    {modData.reviews.filter((r) => r.status === 'pending').length} chờ duyệt
                  </span>
                </div>
                <div className="mt-3.5 space-y-2.5 text-xs">
                  {modData.reviews.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded-lg border p-3 ${
                        r.status === 'pending' ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'
                      }`}
                    >
                      <div className="font-bold text-[#0F291E]">
                        {r.customerName} → {r.workerName} ({r.rating}★)
                      </div>
                      <p className="mt-1 text-slate-600">{r.comment}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span>
                          Trạng thái:{' '}
                          <strong className={r.status === 'published' ? 'text-[#15803D]' : 'text-amber-700'}>
                            {r.status === 'pending'
                              ? 'Chờ duyệt'
                              : r.status === 'published'
                              ? 'Đang hiển thị'
                              : r.status === 'hidden'
                              ? 'Đã ẩn'
                              : r.status}
                          </strong>
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(`/api/admin/reviews/${r.id}/moderate`, {
                                    method: 'POST',
                                    body: JSON.stringify({ status: 'published' }),
                                  }),
                                'Đã duyệt hiển thị đánh giá.'
                              )
                            }
                            className="rounded bg-[#16A34A] px-2 py-0.5 text-white font-semibold"
                          >
                            Duyệt hiển thị
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(`/api/admin/reviews/${r.id}/moderate`, {
                                    method: 'POST',
                                    body: JSON.stringify({ status: 'hidden', note: 'Vi phạm tiêu chuẩn' }),
                                  }),
                                'Đã ẩn đánh giá.'
                              )
                            }
                            className="rounded border border-rose-200 px-2 py-0.5 text-rose-600 font-semibold"
                          >
                            Ẩn
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm sm:text-base font-bold text-[#0F291E]">Xử lý khiếu nại hồ sơ</h2>
                <div className="mt-3.5 space-y-2.5 text-xs">
                  {modData.workerReports.length === 0 ? (
                    <p className="text-slate-500">Không có báo cáo vi phạm nào.</p>
                  ) : (
                    modData.workerReports.map((rep) => (
                      <div key={rep.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="font-bold text-[#0F291E]">
                          {rep.workerName} — {rep.reason}
                        </div>
                        <p className="mt-1 text-slate-600">{rep.details}</p>
                        <div className="mt-2 flex items-center justify-between">
                          <span>Trạng thái: {rep.status}</span>
                          {rep.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(`/api/admin/reports/${rep.id}/resolve`, {
                                      method: 'POST',
                                      body: JSON.stringify({ status: 'resolved', note: 'Đã xử lý' }),
                                    }),
                                  'Đã xử lý khiếu nại.'
                                )
                              }
                              className="rounded bg-[#16A34A] px-2.5 py-1 font-semibold text-white"
                            >
                              Đánh dấu đã xử lý
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">Cấu hình website & chuyển khoản VietQR</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Cần điền đầy đủ Mã BIN ngân hàng (6 số NAPAS, ví dụ: 970422 MB Bank, 970436 Vietcombank, 970415 VietinBank, 970418 BIDV, 970407 Techcombank), Số tài khoản và Tên chủ tài khoản để kích hoạt thanh toán VietQR.
                </p>
                <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {[
                    ['site_name', 'Tên website', 'GOFIX – Tìm Thợ Nhanh'],
                    ['support_phone', 'Hotline hỗ trợ', '1900 6868'],
                    ['support_email', 'Email hỗ trợ', 'hotro@gofix.vn'],
                    ['bank_bin', 'Mã BIN ngân hàng (6 số NAPAS)', '970422'],
                    ['bank_name', 'Tên ngân hàng', 'MB Bank'],
                    ['bank_account_number', 'Số tài khoản nhận tiền', ''],
                    ['bank_account_name', 'Chủ tài khoản (Không dấu)', 'CONG TY GOFIX'],
                  ].map(([k, label, placeholder]) => (
                    <div key={k}>
                      <label className="block text-[11px] font-semibold text-[#0F291E]">{label}</label>
                      <input
                        type="text"
                        value={settingsMap[k] || ''}
                        placeholder={placeholder}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, [k]: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono-num"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await apiFetch('/api/admin/settings', {
                        method: 'PUT',
                        body: JSON.stringify({ settings: settingsMap }),
                      });
                      await refreshBootstrap();
                    }, 'Đã lưu cấu hình hệ thống.')
                  }
                  className="mt-4 rounded-lg bg-[#16A34A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#15803D]"
                >
                  Lưu cấu hình
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">Quản lý trang nội dung & chính sách</h2>
                {pagesList.map((pg, idx) => (
                  <div key={pg.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <input
                      type="text"
                      value={pg.title}
                      onChange={(e) => {
                        const copy = [...pagesList];
                        copy[idx] = { ...pg, title: e.target.value };
                        setPagesList(copy);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs sm:text-sm font-bold"
                    />
                    <textarea
                      rows={3}
                      value={pg.body}
                      onChange={(e) => {
                        const copy = [...pagesList];
                        copy[idx] = { ...pg, body: e.target.value };
                        setPagesList(copy);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(`/api/admin/content-pages/${pg.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ title: pg.title, body: pg.body }),
                            }),
                          `Đã cập nhật trang "${pg.title}".`
                        )
                      }
                      className="rounded-lg bg-[#0F291E] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Cập nhật trang
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'system' && systemOps && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">Sao lưu & kiểm kê dữ liệu hệ thống</h2>
                <p className="mt-1 text-xs text-slate-500">
                  &ldquo;Xuất file JSON sao lưu&rdquo; tải toàn bộ dữ liệu ứng dụng (đã lọc mật khẩu). Nút &ldquo;Ghi nhận kiểm kê&rdquo; lưu nhật ký thống kê số lượng bản ghi.
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => apiFetch('/api/admin/backups/create', { method: 'POST' }),
                        'Đã ghi nhận bản kiểm kê số lượng dữ liệu.'
                      )
                    }
                    className="rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    Ghi nhận kiểm kê bản ghi
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const snap = await apiFetch('/api/admin/backups/export');
                      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `gofix-backup-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#0F291E]"
                  >
                    Xuất file JSON sao lưu đầy đủ
                  </button>
                </div>

                <div className="mt-3.5 space-y-2 text-xs">
                  {systemOps.backups.map((b) => (
                    <div key={b.id} className="rounded-lg border border-slate-100 p-3">
                      <div className="font-semibold text-[#0F291E] font-mono-num">
                        v{b.version} · {b.backupType}
                      </div>
                      <div className="mt-0.5 text-slate-500">{b.recordCountsSummary}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F291E]">
                  Nhật ký phiên bản & mốc phát hành (Hiện tại: v{systemOps.currentVersion})
                </h2>
                <div className="mt-3.5 space-y-3 text-xs">
                  {systemOps.releases.map((rel) => (
                    <div key={rel.id} className="rounded-xl border border-slate-200 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F291E] font-mono-num">v{rel.version}</span>
                        <span className="font-semibold text-[#15803D]">{rel.status}</span>
                      </div>
                      <div className="mt-1 font-semibold">{rel.title}</div>
                      <p className="mt-1 text-slate-600">{rel.changelog}</p>
                      <div className="mt-1.5 text-slate-500">Module ảnh hưởng: {rel.affectedModules}</div>
                      {rel.status === 'available' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () => apiFetch(`/api/admin/updates/${rel.version}/apply`, { method: 'POST' }),
                              `Đã ghi nhận triển khai phiên bản v${rel.version}.`
                            )
                          }
                          className="mt-2.5 rounded-lg bg-[#9AD94B] px-3.5 py-2 font-bold text-[#0F291E]"
                        >
                          Đánh dấu đã triển khai phiên bản
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
