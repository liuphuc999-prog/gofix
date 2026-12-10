import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  categories,
  favorites,
  locations,
  notifications,
  reviewReports,
  reviews,
  roles,
  users,
  workerCategories,
  workerLocations,
  workerProfiles,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  clearSessionCookie,
  hashSecret,
  isValidVietnamPhone,
  normalizePhone,
  rateLimit,
  setSessionCookie,
  signSessionToken,
  slugifyVietnamese,
  verifySecret,
} from '../lib/security.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { issueOtpCode, verifyOtpCode } from '../services/smsAdapter.ts';

const router = Router();

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

router.post('/otp/send', rateLimit(5, 60_000), async (req, res) => {
  try {
    const rawPhone = String(req.body?.phone || '');
    const purpose = String(req.body?.purpose || 'register');
    if (!isValidVietnamPhone(rawPhone)) {
      return res.status(400).json({ error: 'Số điện thoại Việt Nam không hợp lệ (ví dụ: 0903112233).' });
    }
    if (!['register', 'login', 'change_phone', 'reset_password'].includes(purpose)) {
      return res.status(400).json({ error: 'Mục đích OTP không hợp lệ.' });
    }

    const result = await issueOtpCode(rawPhone, purpose);
    return res.json({
      ok: true,
      message: 'Mã OTP đã được gửi tới số điện thoại của bạn.',
      ...result,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'SMS_GATEWAY_UNCONFIGURED') {
      return res.status(503).json({
        error: 'Cổng gửi tin nhắn SMS chưa được cấu hình trên máy chủ production.',
      });
    }
    if (msg === 'SMS_DELIVERY_FAILED') {
      return res.status(502).json({ error: 'Không thể gửi tin nhắn OTP qua nhà mạng lúc này.' });
    }
    console.error('OTP send error:', err);
    return res.status(500).json({ error: 'Không thể gửi mã OTP lúc này.' });
  }
});

router.post('/register', rateLimit(10, 60_000), async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const rawPhone = String(req.body?.phone || '');
    const otpCode = String(req.body?.otpCode || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const accountRole = req.body?.role === 'worker' ? 'worker' : 'customer';
    const accountType = req.body?.accountType === 'business' ? 'business' : 'individual';
    const acceptedTerms = req.body?.acceptedTerms === true;

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: 'Vui lòng nhập họ tên đầy đủ.' });
    }
    if (!isValidVietnamPhone(rawPhone)) {
      return res.status(400).json({ error: 'Số điện thoại không hợp lệ.' });
    }
    if (!acceptedTerms) {
      return res.status(400).json({ error: 'Bạn cần đồng ý với điều khoản và chính sách bảo mật dữ liệu.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    const otpCheck = await verifyOtpCode(rawPhone, 'register', otpCode);
    if (!otpCheck.valid) {
      return res.status(400).json({ error: otpCheck.reason || 'Xác minh OTP thất bại.' });
    }

    const phone = normalizePhone(rawPhone);
    const existingPhone = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone)).limit(1);
    if (existingPhone.length) {
      return res.status(409).json({ error: 'Số điện thoại này đã được đăng ký tài khoản.' });
    }

    if (email) {
      const existingEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existingEmail.length) {
        return res.status(409).json({ error: 'Email này đã được sử dụng.' });
      }
    }

    const roleRows = await db.select().from(roles).where(eq(roles.name, accountRole)).limit(1);
    if (!roleRows.length) {
      return res.status(500).json({ error: 'Không tìm thấy cấu hình vai trò. Vui lòng chạy seed database.' });
    }

    const passwordHash = hashSecret(password);
    const uid = `gf_${crypto.randomUUID()}`;

    const createdUser = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({
          uid,
          email: email || null,
          phone,
          fullName,
          passwordHash,
          roleId: roleRows[0].id,
          isActive: true,
          isPhoneVerified: true,
          privacyConsentAt: new Date(),
        })
        .returning();

      if (accountRole === 'worker') {
        const baseSlug = slugifyVietnamese(`tho-${fullName}`) || `tho-${insertedUser.id}`;
        const slug = `${baseSlug}-${insertedUser.id}`;
        const defaultLat = Number(req.body?.serviceLat) || 10.7769;
        const defaultLng = Number(req.body?.serviceLng) || 106.7009;

        const [worker] = await tx
          .insert(workerProfiles)
          .values({
            userId: insertedUser.id,
            slug,
            displayName: fullName,
            businessName: String(req.body?.businessName || '').trim(),
            accountType,
            bio: String(req.body?.bio || '').trim() || `Đối tác thợ ${fullName} phục vụ tận nơi nhanh chóng.`,
            contactPhone: phone,
            contactEmail: email,
            contactAddress: String(req.body?.contactAddress || 'TP. Hồ Chí Minh').trim(),
            serviceLat: defaultLat,
            serviceLng: defaultLng,
            serviceRadiusKm: 15,
            approvalStatus: 'pending',
            completionPercent: 65,
          })
          .returning();

        const catIds: number[] = Array.isArray(req.body?.categoryIds) ? req.body.categoryIds.map(Number).filter(Boolean) : [];
        if (catIds.length) {
          for (const cId of catIds.slice(0, 5)) {
            await tx.insert(workerCategories).values({ workerId: worker.id, categoryId: cId }).onConflictDoNothing();
          }
        } else {
          const [firstCat] = await tx.select({ id: categories.id }).from(categories).limit(1);
          if (firstCat) {
            await tx.insert(workerCategories).values({ workerId: worker.id, categoryId: firstCat.id }).onConflictDoNothing();
          }
        }

        const locIds: number[] = Array.isArray(req.body?.locationIds) ? req.body.locationIds.map(Number).filter(Boolean) : [];
        if (locIds.length) {
          for (const lId of locIds.slice(0, 10)) {
            await tx.insert(workerLocations).values({ workerId: worker.id, locationId: lId }).onConflictDoNothing();
          }
        } else {
          const [firstLoc] = await tx.select({ id: locations.id }).from(locations).limit(1);
          if (firstLoc) {
            await tx.insert(workerLocations).values({ workerId: worker.id, locationId: firstLoc.id }).onConflictDoNothing();
          }
        }

        await tx.insert(notifications).values({
          userId: insertedUser.id,
          title: 'Chào mừng đối tác thợ gia nhập GOFIX',
          body: 'Vui lòng hoàn thiện hồ sơ và kích hoạt gói thành viên GOFIX BASIC để hiển thị công khai sau khi Admin duyệt.',
          type: 'approval',
          linkUrl: '/worker-dashboard',
        });
      }

      return insertedUser;
    });

    const token = signSessionToken({
      userId: createdUser.id,
      uid: createdUser.uid,
      role: accountRole,
    });
    setSessionCookie(req, res, token);

    return res.status(201).json({
      ok: true,
      user: {
        id: createdUser.id,
        uid: createdUser.uid,
        fullName: createdUser.fullName,
        phone: createdUser.phone,
        email: createdUser.email,
        role: accountRole,
        isPhoneVerified: createdUser.isPhoneVerified,
      },
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'Số điện thoại hoặc email đã tồn tại trong hệ thống.' });
    }
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Đăng ký tài khoản thất bại.' });
  }
});

router.post('/login', rateLimit(15, 60_000), async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');
    const otpCode = String(req.body?.otpCode || '').trim();

    if (!identifier) {
      return res.status(400).json({ error: 'Vui lòng nhập số điện thoại hoặc email.' });
    }

    const isEmail = identifier.includes('@');
    const normalizedPhone = isEmail ? '' : normalizePhone(identifier);

    const rows = await db
      .select({
        user: users,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(isEmail ? eq(users.email, identifier.toLowerCase()) : eq(users.phone, normalizedPhone))
      .limit(1);

    // Prevent account enumeration: uniform generic 401 when account missing or credentials wrong
    if (!rows.length) {
      return res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
    }

    const { user, roleName } = rows[0];
    if (!user.isActive) {
      return res.status(403).json({ error: 'Tài khoản đã bị khóa.' });
    }

    if (otpCode) {
      if (!user.phone) {
        return res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
      }
      const otpCheck = await verifyOtpCode(user.phone, 'login', otpCode);
      if (!otpCheck.valid) {
        return res.status(401).json({ error: otpCheck.reason || 'Thông tin đăng nhập không chính xác.' });
      }
    } else {
      if (!password || !verifySecret(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
      }
    }

    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      role: roleName,
    });
    setSessionCookie(req, res, token);

    return res.json({
      ok: true,
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: roleName,
        isPhoneVerified: user.isPhoneVerified,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Đăng nhập thất bại.' });
  }
});

// Exchange Firebase ID token for httpOnly session cookie so Google login persists across F5/PWA
router.post('/firebase-session', rateLimit(20, 60_000), async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      return res.status(400).json({ error: 'Thiếu mã xác thực Google.' });
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const decodedEmail = decoded.email ? decoded.email.toLowerCase() : null;

    let rows = await db
      .select({ user: users, roleName: roles.name })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (!rows.length && decodedEmail) {
      // Link to existing user by verified email if uid differs
      rows = await db
        .select({ user: users, roleName: roles.name })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.email, decodedEmail))
        .limit(1);
    }

    if (!rows.length) {
      const roleRows = await db.select().from(roles).where(eq(roles.name, 'customer')).limit(1);
      if (!roleRows.length) {
        return res.status(500).json({ error: 'Chưa khởi tạo vai trò hệ thống.' });
      }
      await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email: decodedEmail,
          fullName: decoded.name || decodedEmail?.split('@')[0] || 'Thành viên GOFIX',
          avatarUrl: decoded.picture || null,
          roleId: roleRows[0].id,
          isActive: true,
          isPhoneVerified: false,
          privacyConsentAt: new Date(),
        })
        .onConflictDoNothing();

      rows = await db
        .select({ user: users, roleName: roles.name })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.uid, decoded.uid))
        .limit(1);
    }

    if (!rows.length) {
      return res.status(401).json({ error: 'Không thể khởi tạo phiên đăng nhập Google.' });
    }

    const { user, roleName } = rows[0];
    if (!user.isActive) {
      return res.status(403).json({ error: 'Tài khoản đã bị khóa.' });
    }

    const sessionToken = signSessionToken({
      userId: user.id,
      uid: user.uid,
      role: roleName,
    });
    setSessionCookie(req, res, sessionToken);

    return res.json({
      ok: true,
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: roleName,
        isPhoneVerified: user.isPhoneVerified,
      },
    });
  } catch (err) {
    console.error('Firebase session error:', err);
    return res.status(401).json({ error: 'Xác thực Google không hợp lệ hoặc đã hết hạn.' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

router.post('/reset-password', rateLimit(5, 60_000), async (req, res) => {
  try {
    const rawPhone = String(req.body?.phone || '');
    const otpCode = String(req.body?.otpCode || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!isValidVietnamPhone(rawPhone) || newPassword.length < 6) {
      return res.status(400).json({ error: 'Số điện thoại hoặc mật khẩu mới không hợp lệ.' });
    }

    const otpCheck = await verifyOtpCode(rawPhone, 'reset_password', otpCode);
    if (!otpCheck.valid) {
      return res.status(400).json({ error: otpCheck.reason || 'Mã OTP không đúng.' });
    }

    const phone = normalizePhone(rawPhone);
    const updated = await db
      .update(users)
      .set({ passwordHash: hashSecret(newPassword), updatedAt: new Date() })
      .where(eq(users.phone, phone))
      .returning({ id: users.id });

    if (!updated.length) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản với số điện thoại này.' });
    }

    return res.json({ ok: true, message: 'Khôi phục mật khẩu thành công. Bạn có thể đăng nhập ngay.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Không thể đặt lại mật khẩu.' });
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [workerRows, unreadRows] = await Promise.all([
      db.select().from(workerProfiles).where(eq(workerProfiles.userId, user.id)).limit(1),
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false))),
    ]);

    res.json({
      user,
      workerProfile: workerRows[0] || null,
      unreadNotifications: unreadRows[0]?.count || 0,
    });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Không thể lấy thông tin tài khoản.' });
  }
});

router.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const newPhone = req.body?.newPhone ? String(req.body.newPhone) : '';
    const otpCode = req.body?.otpCode ? String(req.body.otpCode) : '';

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (fullName.length >= 2) {
      updates.fullName = fullName;
    }

    if (email) {
      const existingEmail = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, user.id)))
        .limit(1);
      if (existingEmail.length) {
        return res.status(409).json({ error: 'Email này đã được sử dụng bởi tài khoản khác.' });
      }
      updates.email = email;
    }

    if (newPhone) {
      if (!isValidVietnamPhone(newPhone)) {
        return res.status(400).json({ error: 'Số điện thoại mới không hợp lệ.' });
      }
      const normalized = normalizePhone(newPhone);
      const existingPhone = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.phone, normalized), ne(users.id, user.id)))
        .limit(1);
      if (existingPhone.length) {
        return res.status(409).json({ error: 'Số điện thoại này đã được sử dụng bởi tài khoản khác.' });
      }

      const otpCheck = await verifyOtpCode(newPhone, 'change_phone', otpCode);
      if (!otpCheck.valid) {
        return res.status(400).json({ error: otpCheck.reason || 'Xác minh OTP đổi số thất bại.' });
      }
      updates.phone = normalized;
      updates.isPhoneVerified = true;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, user.id))
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        isPhoneVerified: users.isPhoneVerified,
      });

    return res.json({ ok: true, user: updated });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'Email hoặc số điện thoại đã được tài khoản khác sử dụng.' });
    }
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật thông tin cá nhân.' });
  }
});

router.get('/favorites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        favoriteId: favorites.id,
        createdAt: favorites.createdAt,
        worker: workerProfiles,
      })
      .from(favorites)
      .innerJoin(workerProfiles, eq(favorites.workerId, workerProfiles.id))
      .where(eq(favorites.customerId, user.id))
      .orderBy(desc(favorites.createdAt));

    res.json({ favorites: rows });
  } catch (err) {
    console.error('Favorites list error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách yêu thích.' });
  }
});

router.post('/favorites/:workerId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const workerId = Number(req.params.workerId);
    if (!Number.isInteger(workerId) || workerId <= 0) {
      return res.status(400).json({ error: 'Mã thợ không hợp lệ.' });
    }

    const [workerExists] = await db
      .select({ id: workerProfiles.id })
      .from(workerProfiles)
      .where(eq(workerProfiles.id, workerId))
      .limit(1);
    if (!workerExists) {
      return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });
    }

    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.customerId, user.id), eq(favorites.workerId, workerId)))
      .limit(1);

    if (existing.length) {
      await db.delete(favorites).where(eq(favorites.id, existing[0].id));
      return res.json({ favorited: false });
    }

    await db.insert(favorites).values({ customerId: user.id, workerId });
    return res.json({ favorited: true });
  } catch (err) {
    console.error('Toggle favorite error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật yêu thích.' });
  }
});

router.get('/reviews/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        status: reviews.status,
        workerReply: reviews.workerReply,
        createdAt: reviews.createdAt,
        workerName: workerProfiles.displayName,
        workerSlug: workerProfiles.slug,
      })
      .from(reviews)
      .innerJoin(workerProfiles, eq(reviews.workerId, workerProfiles.id))
      .where(eq(reviews.customerId, user.id))
      .orderBy(desc(reviews.createdAt));

    res.json({ reviews: rows });
  } catch (err) {
    console.error('My reviews error:', err);
    res.status(500).json({ error: 'Không thể tải đánh giá của bạn.' });
  }
});

router.post('/reviews', requireAuth, rateLimit(5, 300_000), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const workerId = Number(req.body?.workerId);
    const rating = Number(req.body?.rating);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const comment = String(req.body?.comment || '').trim().slice(0, 1500);

    if (!user.isPhoneVerified && !['admin', 'super_admin'].includes(user.role)) {
      return res.status(403).json({
        error: 'Vui lòng xác minh số điện thoại trong mục Tài khoản trước khi gửi đánh giá.',
      });
    }

    if (!Number.isInteger(workerId) || workerId <= 0 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
    }
    if (comment.length < 15) {
      return res.status(400).json({ error: 'Nội dung đánh giá cần tối thiểu 15 ký tự để đảm bảo minh bạch.' });
    }

    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.id, workerId))
      .limit(1);

    if (!worker) {
      return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });
    }
    if (worker.userId === user.id) {
      return res.status(403).json({ error: 'Bạn không thể tự đánh giá hồ sơ của chính mình.' });
    }

    // Anti-spam check: max 1 review per customer per worker within 7 days
    const recent = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(
        and(
          eq(reviews.workerId, workerId),
          eq(reviews.customerId, user.id),
          gt(reviews.createdAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))
        )
      )
      .limit(1);

    if (recent.length) {
      return res.status(429).json({ error: 'Bạn vừa gửi đánh giá cho thợ này gần đây. Vui lòng thử lại sau.' });
    }

    // Store in pending moderation queue first to prevent spam/fake reviews
    const created = await db.transaction(async (tx) => {
      const [rev] = await tx
        .insert(reviews)
        .values({
          workerId,
          customerId: user.id,
          rating,
          title,
          comment,
          status: 'pending',
        })
        .returning();

      await tx.insert(notifications).values({
        userId: worker.userId,
        title: `Có đánh giá ${rating} sao mới đang chờ duyệt`,
        body: `${user.fullName} vừa gửi nhận xét. Đánh giá sẽ hiển thị sau khi Admin kiểm duyệt.`,
        type: 'review',
        linkUrl: '/worker-dashboard',
      });

      return rev;
    });

    return res.status(201).json({
      ok: true,
      review: created,
      message: 'Đánh giá của bạn đã được ghi nhận và đang chờ kiểm duyệt trước khi hiển thị công khai.',
    });
  } catch (err) {
    console.error('Create review error:', err);
    return res.status(500).json({ error: 'Không thể gửi đánh giá.' });
  }
});

router.post('/reviews/:id/report', requireAuth, rateLimit(10, 60_000), async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const reason = String(req.body?.reason || '').trim().slice(0, 250);
    if (!Number.isInteger(reviewId) || reviewId <= 0 || !reason) {
      return res.status(400).json({ error: 'Mã đánh giá hoặc lý do báo cáo không hợp lệ.' });
    }

    const [reviewExists] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .limit(1);
    if (!reviewExists) {
      return res.status(404).json({ error: 'Không tìm thấy đánh giá để báo cáo.' });
    }

    await db.insert(reviewReports).values({
      reviewId,
      reporterId: req.authUser!.id,
      reason,
      status: 'pending',
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Review report error:', err);
    return res.status(500).json({ error: 'Không thể báo cáo đánh giá.' });
  }
});

router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Không thể tải thông báo.' });
  }
});

router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể cập nhật trạng thái thông báo.' });
  }
});

export default router;
