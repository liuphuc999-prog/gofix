import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  categories,
  contentPages,
  locations,
  permissions,
  promoCodes,
  rolePermissions,
  roles,
  seoMetadata,
  settings,
  subscriptionPlans,
  systemReleases,
  users,
} from './schema.ts';
import { hashSecret } from '../lib/security.ts';

dotenv.config();

const INITIAL_ROLES = [
  { name: 'customer', displayName: 'Khách hàng', description: 'Tìm thợ, lưu yêu thích và đánh giá dịch vụ' },
  { name: 'worker', displayName: 'Đối tác thợ', description: 'Quản lý hồ sơ năng lực, hình ảnh và gói thành viên' },
  { name: 'moderator', displayName: 'Kiểm duyệt viên', description: 'Kiểm duyệt đánh giá và xử lý báo cáo vi phạm' },
  { name: 'admin', displayName: 'Quản trị viên', description: 'Vận hành hệ thống, duyệt thợ và đối soát thanh toán' },
  { name: 'super_admin', displayName: 'Quản trị cấp cao', description: 'Toàn quyền hệ thống, phân quyền RBAC và cấu hình' },
];

const INITIAL_PERMISSIONS = [
  { code: 'workers.approve', name: 'Duyệt hồ sơ thợ', module: 'worker' },
  { code: 'workers.suspend', name: 'Khóa/mở tài khoản & thợ', module: 'worker' },
  { code: 'payments.confirm', name: 'Đối soát & hoàn tiền giao dịch', module: 'payment' },
  { code: 'subscriptions.manage', name: 'Quản lý gói thành viên & mã KM', module: 'subscription' },
  { code: 'categories.manage', name: 'Quản lý ngành nghề', module: 'category' },
  { code: 'locations.manage', name: 'Quản lý địa giới hành chính', module: 'location' },
  { code: 'reviews.moderate', name: 'Kiểm duyệt đánh giá & khiếu nại', module: 'review' },
  { code: 'settings.manage', name: 'Cấu hình hệ thống & nội dung', module: 'settings' },
  { code: 'roles.manage', name: 'Phân quyền RBAC người dùng', module: 'admin' },
  { code: 'system.backup', name: 'Sao lưu & xuất snapshot dữ liệu', module: 'system' },
  { code: 'system.update', name: 'Quản lý nhật ký phiên bản', module: 'system' },
];

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  moderator: ['reviews.moderate'],
  admin: [
    'workers.approve',
    'workers.suspend',
    'payments.confirm',
    'subscriptions.manage',
    'categories.manage',
    'locations.manage',
    'reviews.moderate',
    'settings.manage',
    'system.backup',
  ],
  super_admin: INITIAL_PERMISSIONS.map((p) => p.code),
};

const INITIAL_CATEGORIES = [
  { name: 'Sửa điện nước', slug: 'sua-dien-nuoc', iconName: 'Zap', description: 'Sửa chập điện, rò rỉ ống nước, lắp đặt thiết bị vệ sinh tại nhà.', sortOrder: 1 },
  { name: 'Điện lạnh & Máy lạnh', slug: 'dien-lanh-may-lanh', iconName: 'Wind', description: 'Vệ sinh, bơm gas, sửa chữa máy lạnh, tủ lạnh, máy giặt.', sortOrder: 2 },
  { name: 'Sửa chữa nhà cửa', slug: 'sua-chua-nha-cua', iconName: 'Home', description: 'Cải tạo nhà ở, xây tô, ốp lát gạch, sửa chữa dân dụng.', sortOrder: 3 },
  { name: 'Chống thấm dột', slug: 'chong-tham-dot', iconName: 'Droplets', description: 'Xử lý chống thấm sân thượng, nhà vệ sinh, tường nứt, mái tôn.', sortOrder: 4 },
  { name: 'Mộc & Nội thất', slug: 'moc-noi-that', iconName: 'Hammer', description: 'Đóng tủ bếp, sửa chữa đồ gỗ, lắp đặt sàn gỗ công nghiệp.', sortOrder: 5 },
  { name: 'Sơn nhà & Bả matit', slug: 'son-nha-ba-matit', iconName: 'Paintbrush', description: 'Sơn nước nội ngoại thất, sơn chống nóng, xử lý tường ẩm mốc.', sortOrder: 6 },
  { name: 'Nhôm kính & Cửa cuốn', slug: 'nhom-kinh-cua-cuon', iconName: 'DoorOpen', description: 'Lắp đặt, sửa chữa cửa nhôm Xingfa, cửa kính cường lực, cửa cuốn.', sortOrder: 7 },
  { name: 'Cơ khí & Hàn xì', slug: 'co-khi-han-xi', iconName: 'Wrench', description: 'Gia công cổng sắt, mái che, cầu thang, lan can inox.', sortOrder: 8 },
  { name: 'Sửa khóa & Két sắt', slug: 'sua-khoa-ket-sat', iconName: 'KeyRound', description: 'Mở khóa cửa, làm chìa, lắp đặt khóa vân tay thông minh 24/7.', sortOrder: 9 },
  { name: 'Thông tắc cống & Bồn cầu', slug: 'thong-tac-cong', iconName: 'Droplet', description: 'Thông nghẹt đường ống, hút hầm cầu, xử lý mùi hôi.', sortOrder: 10 },
  { name: 'Camera & Smart Home', slug: 'camera-smart-home', iconName: 'Camera', description: 'Lắp đặt camera an ninh, wifi, thiết bị nhà thông minh.', sortOrder: 11 },
  { name: 'Năng lượng mặt trời', slug: 'nang-luong-mat-troi', iconName: 'Sun', description: 'Lắp đặt máy nước nóng năng lượng mặt trời và điện áp mái.', sortOrder: 12 },
  { name: 'Sửa máy bơm nước', slug: 'sua-may-bom', iconName: 'Settings', description: 'Quấn motor, thay phốt, lắp bơm tăng áp gia đình.', sortOrder: 13 },
  { name: 'Trần thạch cao & Vách ngăn', slug: 'tran-thach-cao', iconName: 'Layers', description: 'Thi công trần chìm, trần thả, vách cách âm văn phòng.', sortOrder: 14 },
  { name: 'Vệ sinh công nghiệp', slug: 've-sinh-cong-nghiep', iconName: 'Sparkles', description: 'Tổng vệ sinh nhà sau xây dựng, giặt thảm, sofa tại nhà.', sortOrder: 15 },
  { name: 'Diệt mối & Côn trùng', slug: 'diet-moi-con-trung', iconName: 'ShieldAlert', description: 'Phun thuốc diệt muỗi, kiến ba khoang, phòng chống mối công trình.', sortOrder: 16 },
  { name: 'Sửa đồ gia dụng & Bếp từ', slug: 'sua-do-gia-dung', iconName: 'Plug', description: 'Sửa bếp từ, lò vi sóng, máy lọc nước RO tại nhà.', sortOrder: 17 },
  { name: 'Chuyển nhà & Vận tải', slug: 'chuyen-nha-van-tai', iconName: 'Truck', description: 'Chuyển nhà trọn gói, bốc xếp, xe tải nhỏ nội thành.', sortOrder: 18 },
  { name: 'Cây xanh & Sân vườn', slug: 'cay-xanh-san-vuon', iconName: 'Trees', description: 'Cắt tỉa cây xanh, thiết kế tiểu cảnh sân vườn ban công.', sortOrder: 19 },
  { name: 'Cứu hộ & Sửa xe lưu động', slug: 'sua-xe-luu-dong', iconName: 'Car', description: 'Vá vỏ, kích bình ắc quy, cứu hộ xe máy ô tô tận nơi.', sortOrder: 20 },
];

const INITIAL_PROVINCES = [
  { name: 'TP. Hồ Chí Minh', slug: 'tp-ho-chi-minh', latitude: 10.7769, longitude: 106.7009, sortOrder: 1 },
  { name: 'Hà Nội', slug: 'ha-noi', latitude: 21.0285, longitude: 105.8542, sortOrder: 2 },
  { name: 'Đà Nẵng', slug: 'da-nang', latitude: 16.0544, longitude: 108.2022, sortOrder: 3 },
  { name: 'Bình Dương', slug: 'binh-duong', latitude: 10.9805, longitude: 106.6519, sortOrder: 4 },
  { name: 'Đồng Nai', slug: 'dong-nai', latitude: 10.9574, longitude: 106.8427, sortOrder: 5 },
  { name: 'Cần Thơ', slug: 'can-tho', latitude: 10.0452, longitude: 105.7469, sortOrder: 6 },
];

const INITIAL_WARDS: { provinceSlug: string; name: string; slug: string; latitude: number; longitude: number; sortOrder: number }[] = [
  { provinceSlug: 'tp-ho-chi-minh', name: 'Phường Bến Nghé, Quận 1', slug: 'phuong-ben-nghe-q1', latitude: 10.7798, longitude: 106.7023, sortOrder: 1 },
  { provinceSlug: 'tp-ho-chi-minh', name: 'Phường Thảo Điền, TP. Thủ Đức', slug: 'phuong-thao-dien-thu-duc', latitude: 10.8038, longitude: 106.7336, sortOrder: 2 },
  { provinceSlug: 'tp-ho-chi-minh', name: 'Phường Tân Phong, Quận 7', slug: 'phuong-tan-phong-q7', latitude: 10.7294, longitude: 106.7095, sortOrder: 3 },
  { provinceSlug: 'tp-ho-chi-minh', name: 'Phường 12, Quận Tân Bình', slug: 'phuong-12-tan-binh', latitude: 10.7931, longitude: 106.6476, sortOrder: 4 },
  { provinceSlug: 'ha-noi', name: 'Phường Dịch Vọng, Cầu Giấy', slug: 'phuong-dich-vong-cau-giay', latitude: 21.0338, longitude: 105.7905, sortOrder: 5 },
  { provinceSlug: 'ha-noi', name: 'Phường Trung Hòa, Cầu Giấy', slug: 'phuong-trung-hoa-cau-giay', latitude: 21.0125, longitude: 105.8012, sortOrder: 6 },
  { provinceSlug: 'da-nang', name: 'Phường Hải Châu I, Hải Châu', slug: 'phuong-hai-chau-1', latitude: 16.0715, longitude: 108.2215, sortOrder: 7 },
];

const INITIAL_SETTINGS = [
  { key: 'site_name', value: 'GOFIX – Tìm Thợ Nhanh', groupName: 'general', isPublic: true },
  { key: 'site_slogan', value: 'TÌM THỢ GIỎI – GẦN NHÀ – NHANH CHÓNG', groupName: 'general', isPublic: true },
  { key: 'support_phone', value: '1900 6868', groupName: 'general', isPublic: true },
  { key: 'support_email', value: 'hotro@gofix.vn', groupName: 'general', isPublic: true },
  { key: 'timezone', value: 'Asia/Ho_Chi_Minh', groupName: 'general', isPublic: false },
  { key: 'app_version', value: '1.0.0', groupName: 'system', isPublic: false },
  { key: 'installer_locked', value: 'false', groupName: 'system', isPublic: false },
  { key: 'map_provider', value: 'openstreetmap', groupName: 'map', isPublic: true },
  { key: 'default_search_radius_km', value: '15', groupName: 'map', isPublic: true },
  { key: 'sms_provider', value: 'vietnam_sms_adapter', groupName: 'sms', isPublic: false },
  // Intentionally empty by default: Admin must configure real receiving bank details before generating VietQR
  { key: 'bank_name', value: '', groupName: 'payment', isPublic: false },
  { key: 'bank_account_number', value: '', groupName: 'payment', isPublic: false },
  { key: 'bank_account_name', value: '', groupName: 'payment', isPublic: false },
  { key: 'bank_bin', value: '', groupName: 'payment', isPublic: false },
];

async function seed() {
  console.log('Starting GOFIX database seed...');

  // 1. Roles
  const roleIdByName = new Map<string, number>();
  for (const r of INITIAL_ROLES) {
    await db.insert(roles).values(r).onConflictDoNothing({ target: roles.name });
    const [row] = await db.select().from(roles).where(eq(roles.name, r.name)).limit(1);
    if (row) roleIdByName.set(r.name, row.id);
  }

  // 2. Permissions & Role-Permission links
  const permIdByCode = new Map<string, number>();
  for (const p of INITIAL_PERMISSIONS) {
    await db.insert(permissions).values(p).onConflictDoNothing({ target: permissions.code });
    const [row] = await db.select().from(permissions).where(eq(permissions.code, p.code)).limit(1);
    if (row) permIdByCode.set(p.code, row.id);
  }

  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
    const roleId = roleIdByName.get(roleName);
    if (!roleId) continue;
    for (const code of permCodes) {
      const permissionId = permIdByCode.get(code);
      if (permissionId) {
        await db.insert(rolePermissions).values({ roleId, permissionId }).onConflictDoNothing();
      }
    }
  }

  // 3. Categories
  for (const cat of INITIAL_CATEGORIES) {
    await db
      .insert(categories)
      .values({
        ...cat,
        seoTitle: `${cat.name} | GOFIX – Tìm Thợ Nhanh`,
        seoDescription: cat.description,
      })
      .onConflictDoNothing({ target: categories.slug });
  }

  // 4. Locations (Provinces + Wards)
  const provinceIdBySlug = new Map<string, number>();
  for (const prov of INITIAL_PROVINCES) {
    await db
      .insert(locations)
      .values({ ...prov, level: 'province', parentId: null, isActive: true })
      .onConflictDoNothing({ target: locations.slug });
    const [row] = await db.select().from(locations).where(eq(locations.slug, prov.slug)).limit(1);
    if (row) provinceIdBySlug.set(prov.slug, row.id);
  }

  for (const ward of INITIAL_WARDS) {
    const parentId = provinceIdBySlug.get(ward.provinceSlug) || null;
    await db
      .insert(locations)
      .values({
        name: ward.name,
        slug: ward.slug,
        level: 'ward',
        parentId,
        latitude: ward.latitude,
        longitude: ward.longitude,
        sortOrder: ward.sortOrder,
        isActive: true,
      })
      .onConflictDoNothing({ target: locations.slug });
  }

  // 5. Subscription plans & Promo codes
  await db
    .insert(subscriptionPlans)
    .values({
      code: 'GOFIX_BASIC',
      name: 'Gói Đối Tác GOFIX BASIC',
      priceVnd: 100000,
      durationDays: 30,
      description: 'Hiển thị hồ sơ thợ công khai trên bản đồ và kết quả tìm kiếm theo khu vực trong 30 ngày.',
      isActive: true,
    })
    .onConflictDoNothing({ target: subscriptionPlans.code });

  await db
    .insert(promoCodes)
    .values([
      { code: 'GOFIXNEW', discountPercent: 20, discountAmountVnd: 0, maxUses: 200, isActive: true },
      { code: 'THO2025', discountPercent: 0, discountAmountVnd: 20000, maxUses: 100, isActive: true },
    ])
    .onConflictDoNothing({ target: promoCodes.code });

  // 6. Settings (only insert missing keys so existing admin settings are preserved)
  for (const s of INITIAL_SETTINGS) {
    await db.insert(settings).values(s).onConflictDoNothing({ target: settings.key });
  }

  // 7. Content pages, SEO metadata, initial release note
  const pages = [
    {
      slug: 'gioi-thieu',
      title: 'Giới thiệu về GOFIX – Tìm Thợ Nhanh',
      body: 'GOFIX là nền tảng kết nối trực tiếp khách hàng tại Việt Nam với đội ngũ thợ và đơn vị dịch vụ địa phương uy tín, minh bạch đánh giá và hoàn toàn miễn phí tìm kiếm cho khách hàng.',
    },
    {
      slug: 'dieu-khoan-su-dung',
      title: 'Điều khoản sử dụng GOFIX',
      body: 'Khách hàng tìm kiếm và liên hệ thợ trực tiếp miễn phí. Đối tác thợ chịu trách nhiệm về chất lượng thi công, báo giá minh bạch và tuân thủ quy định hiển thị 5 điều kiện trên GOFIX.',
    },
    {
      slug: 'chinh-sach-bao-mat',
      title: 'Chính sách bảo mật & Bảo vệ dữ liệu cá nhân',
      body: 'GOFIX tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân. Tọa độ GPS của khách hàng chỉ được dùng tạm thời để tính khoảng cách đến thợ gần nhất và không lưu trữ lịch sử di chuyển.',
    },
    {
      slug: 'huong-dan-thanh-toan',
      title: 'Hướng dẫn kích hoạt gói đối tác thợ',
      body: 'Đối tác thợ tạo mã thanh toán VietQR trong Kênh Đối Tác, chuyển khoản đúng nội dung giao dịch để Admin đối soát và kích hoạt chu kỳ hiển thị 30 ngày.',
    },
  ];
  for (const pg of pages) {
    await db
      .insert(contentPages)
      .values({ ...pg, seoTitle: `${pg.title} | GOFIX`, seoDescription: pg.body.slice(0, 150), isPublished: true })
      .onConflictDoNothing({ target: contentPages.slug });
  }

  await db
    .insert(seoMetadata)
    .values({
      path: '/',
      title: 'GOFIX – Tìm Thợ Nhanh | Kết Nối Thợ Giỏi Gần Nhà',
      description: 'Tìm thợ điện nước, điện lạnh, sửa nhà, mộc nội thất uy tín gần nhà trên GOFIX.',
      ogTitle: 'GOFIX – Tìm Thợ Nhanh',
      ogDescription: 'Tìm thợ giỏi – gần nhà – nhanh chóng tại Việt Nam.',
    })
    .onConflictDoNothing({ target: seoMetadata.path });

  await db
    .insert(systemReleases)
    .values({
      version: '1.0.0',
      title: 'GOFIX Core Marketplace Release',
      changelog: 'Khởi tạo hệ thống tìm thợ, RBAC, VietQR EMVCo, kiểm duyệt đánh giá và bản đồ OpenStreetMap.',
      affectedModules: 'Auth, Search, Worker, Billing, Admin',
      status: 'installed',
      installedAt: new Date(),
    })
    .onConflictDoNothing({ target: systemReleases.version });

  // 8. Optional CLI initial Super Admin creation via ADMIN_EMAIL & ADMIN_PASSWORD
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  const adminName = process.env.ADMIN_NAME?.trim() || 'Quản trị viên GOFIX';

  if (adminEmail && adminPassword) {
    if (adminPassword.length < 8) {
      throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
    }
    const superRoleId = roleIdByName.get('super_admin');
    if (!superRoleId) throw new Error('super_admin role missing.');

    const existingSuperAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.roleId, superRoleId))
      .limit(1);

    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, adminEmail))
      .limit(1);

    if (existingSuperAdmins.length === 0 && existingEmail.length === 0) {
      await db.insert(users).values({
        uid: `gf_admin_${crypto.randomUUID()}`,
        email: adminEmail,
        fullName: adminName,
        passwordHash: hashSecret(adminPassword),
        roleId: superRoleId,
        isActive: true,
        isPhoneVerified: true,
        privacyConsentAt: new Date(),
      });
      await db
        .update(settings)
        .set({ value: 'true', updatedAt: new Date() })
        .where(eq(settings.key, 'installer_locked'));
      console.log(`Created initial super_admin account: ${adminEmail} and locked web installer.`);
    } else {
      console.log('Super admin or target email already exists; skipping CLI admin creation.');
    }
  }

  console.log('GOFIX database seed completed successfully.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
