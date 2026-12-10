import React from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const Footer: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { bootstrap } = useAuth();
  const supportPhone = bootstrap?.settings.support_phone || '1900 6868';
  const supportEmail = bootstrap?.settings.support_email || 'hotro@gofix.vn';

  return (
    <footer className="border-t border-emerald-950/20 bg-[#0F291E] text-white pb-16 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-2.5">
            <div className="text-lg font-bold tracking-tight text-[#9AD94B]">GOFIX</div>
            <p className="text-xs text-emerald-100/80 leading-relaxed">
              TÌM THỢ GIỎI – GẦN NHÀ – NHANH CHÓNG. Nền tảng kết nối khách hàng với thợ và đơn vị dịch vụ địa phương tại Việt Nam.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="compact" />
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Khách hàng</h3>
            <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
              <li>
                <button type="button" onClick={() => onNavigate('/tim-tho')} className="hover:text-white">
                  Tìm thợ gần nhà
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/nganh-nghe')} className="hover:text-white">
                  Danh mục 20+ ngành nghề
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tai-khoan')} className="hover:text-white">
                  Thợ đã lưu & đánh giá
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Đối tác thợ</h3>
            <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
              <li>
                <button type="button" onClick={() => onNavigate('/dang-ky-tho')} className="hover:text-white">
                  Đăng ký mở hồ sơ thợ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/worker-dashboard')} className="hover:text-white">
                  Quản lý hồ sơ & gói thành viên
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/trang/quy-trinh-duyet-ho-so')} className="hover:text-white">
                  Quy tắc duyệt & hiển thị
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Pháp lý & Hỗ trợ</h3>
            <ul className="mt-3 space-y-2 text-xs text-emerald-100/80">
              <li>
                <button type="button" onClick={() => onNavigate('/trang/chinh-sach-bao-mat')} className="hover:text-white">
                  Chính sách bảo mật dữ liệu
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/trang/dieu-khoan-su-dung')} className="hover:text-white">
                  Điều khoản sử dụng
                </button>
              </li>
              <li className="pt-1 text-white font-medium tabular-nums">
                Tổng đài: {supportPhone}
              </li>
              <li>{supportEmail}</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-emerald-200/70 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} GOFIX – Tìm Thợ Nhanh. Bảo lưu mọi quyền.</p>
          <p>Múi giờ vận hành: Asia/Ho_Chi_Minh</p>
        </div>
      </div>
    </footer>
  );
};
