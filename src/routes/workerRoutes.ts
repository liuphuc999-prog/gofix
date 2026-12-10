import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  categories,
  locations,
  notifications,
  paymentTransactions,
  promoCodes,
  reviews,
  subscriptionPlans,
  subscriptions,
  users,
  workerCategories,
  workerImages,
  workerLocations,
  workerProfiles,
} from '../db/schema.ts';
import { normalizePhone, sanitizeUrl, slugifyVietnamese } from '../lib/security.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import {
  generateUniqueTransactionCode,
  getBankTransferConfig,
  vietQrAdapter,
} from '../services/paymentAdapter.ts';
import { deleteLocalUploadIfExists, saveWorkerImage } from '../services/storageAdapter.ts';

const router = Router();

function calculateProfileCompletion(profile: {
  displayName?: string;
  bio?: string;
  contactPhone?: string;
  contactAddress?: string;
  avatarUrl?: string;
  googleBusinessUrl?: string;
  catCount: number;
  locCount: number;
  imgCount: number;
}): number {
  let score = 0;
  if ((profile.displayName || '').length >= 2) score += 15;
  if ((profile.bio || '').length >= 30) score += 20;
  if ((profile.contactPhone || '').length >= 9) score += 15;
  if ((profile.contactAddress || '').length >= 5) score += 10;
  if (profile.avatarUrl) score += 10;
  if (profile.catCount > 0) score += 10;
  if (profile.locCount > 0) score += 10;
  if (profile.imgCount > 0) score += 5;
  if (profile.googleBusinessUrl) score += 5;
  return Math.min(100, score);
}

router.use(requireAuth);

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, user.id))
      .limit(1);

    if (!worker) {
      return res.json({ hasWorkerProfile: false, worker: null });
    }

    const [catLinks, locLinks, images, subs, txns, workerReviews, plans] = await Promise.all([
      db
        .select({ id: categories.id, name: categories.name, slug: categories.slug })
        .from(workerCategories)
        .innerJoin(categories, eq(workerCategories.categoryId, categories.id))
        .where(eq(workerCategories.workerId, worker.id)),
      db
        .select({ id: locations.id, name: locations.name, slug: locations.slug, level: locations.level })
        .from(workerLocations)
        .innerJoin(locations, eq(workerLocations.locationId, locations.id))
        .where(eq(workerLocations.workerId, worker.id)),
      db
        .select()
        .from(workerImages)
        .where(eq(workerImages.workerId, worker.id))
        .orderBy(asc(workerImages.sortOrder), desc(workerImages.createdAt)),
      db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.workerId, worker.id))
        .orderBy(desc(subscriptions.expiresAt))
        .limit(5),
      db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.workerId, worker.id))
        .orderBy(desc(paymentTransactions.createdAt))
        .limit(20),
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          status: reviews.status,
          workerReply: reviews.workerReply,
          workerRepliedAt: reviews.workerRepliedAt,
          createdAt: reviews.createdAt,
          customerName: users.fullName,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.customerId, users.id))
        .where(eq(reviews.workerId, worker.id))
        .orderBy(desc(reviews.createdAt))
        .limit(20),
      db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true)),
    ]);

    const currentSub = subs[0] || null;
    const nowMs = Date.now();
    const daysRemaining =
      currentSub && currentSub.status === 'active'
        ? Math.max(0, Math.ceil((new Date(currentSub.expiresAt).getTime() - nowMs) / (1000 * 60 * 60 * 24)))
        : 0;

    return res.json({
      hasWorkerProfile: true,
      worker: {
        ...worker,
        categories: catLinks,
        locations: locLinks,
        images,
      },
      subscription: currentSub ? { ...currentSub, daysRemaining } : null,
      transactions: txns,
      reviews: workerReviews,
      plans,
    });
  } catch (err) {
    console.error('Worker dashboard error:', err);
    return res.status(500).json({ error: 'Không thể tải bảng điều khiển đối tác.' });
  }
});

router.put('/profile', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const displayName = String(req.body?.displayName || '').trim();
    const businessName = String(req.body?.businessName || '').trim();
    const accountType = req.body?.accountType === 'business' ? 'business' : 'individual';
    const bio = String(req.body?.bio || '').trim().slice(0, 2000);
    const yearsExperience = Math.max(0, Math.min(60, Number(req.body?.yearsExperience) || 1));
    const contactPhone = normalizePhone(String(req.body?.contactPhone || user.phone || ''));
    const contactEmail = String(req.body?.contactEmail || user.email || '').trim();
    const contactAddress = String(req.body?.contactAddress || '').trim().slice(0, 250);
    const serviceLat = Number(req.body?.serviceLat) || 10.7769;
    const serviceLng = Number(req.body?.serviceLng) || 106.7009;
    const serviceRadiusKm = Math.max(1, Math.min(100, Number(req.body?.serviceRadiusKm) || 15));
    const googleBusinessUrl = sanitizeUrl(String(req.body?.googleBusinessUrl || ''));
    const websiteUrl = sanitizeUrl(String(req.body?.websiteUrl || ''));
    const facebookUrl = sanitizeUrl(String(req.body?.facebookUrl || ''));
    const zaloPhone = normalizePhone(String(req.body?.zaloPhone || ''));
    const categoryIds: number[] = Array.isArray(req.body?.categoryIds)
      ? req.body.categoryIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    const locationIds: number[] = Array.isArray(req.body?.locationIds)
      ? req.body.locationIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];

    if (displayName.length < 2 || contactPhone.length < 9) {
      return res.status(400).json({ error: 'Tên hiển thị và số điện thoại liên hệ là bắt buộc.' });
    }

    const updated = await db.transaction(async (tx) => {
      let [worker] = await tx
        .select()
        .from(workerProfiles)
        .where(eq(workerProfiles.userId, user.id))
        .limit(1);

      if (!worker) {
        const slug = `${slugifyVietnamese(`tho-${displayName}`) || 'tho-gofix'}-${user.id}`;
        const [created] = await tx
          .insert(workerProfiles)
          .values({
            userId: user.id,
            slug,
            displayName,
            businessName,
            accountType,
            bio,
            yearsExperience,
            contactPhone,
            contactEmail,
            contactAddress,
            serviceLat,
            serviceLng,
            serviceRadiusKm,
            googleBusinessUrl,
            websiteUrl,
            facebookUrl,
            zaloPhone,
            approvalStatus: 'pending',
            completionPercent: 65,
          })
          .returning();
        worker = created;
      }

      if (categoryIds.length > 0) {
        await tx.delete(workerCategories).where(eq(workerCategories.workerId, worker.id));
        for (const cId of categoryIds.slice(0, 8)) {
          await tx.insert(workerCategories).values({ workerId: worker.id, categoryId: cId }).onConflictDoNothing();
        }
      }

      if (locationIds.length > 0) {
        await tx.delete(workerLocations).where(eq(workerLocations.workerId, worker.id));
        for (const lId of locationIds.slice(0, 15)) {
          await tx.insert(workerLocations).values({ workerId: worker.id, locationId: lId }).onConflictDoNothing();
        }
      }

      const [catsCount, locsCount, imgsCount] = await Promise.all([
        tx.select({ c: sql<number>`COUNT(*)::int` }).from(workerCategories).where(eq(workerCategories.workerId, worker.id)),
        tx.select({ c: sql<number>`COUNT(*)::int` }).from(workerLocations).where(eq(workerLocations.workerId, worker.id)),
        tx.select({ c: sql<number>`COUNT(*)::int` }).from(workerImages).where(eq(workerImages.workerId, worker.id)),
      ]);

      const completionPercent = calculateProfileCompletion({
        displayName,
        bio,
        contactPhone,
        contactAddress,
        avatarUrl: worker.avatarUrl,
        googleBusinessUrl,
        catCount: catsCount[0]?.c || 0,
        locCount: locsCount[0]?.c || 0,
        imgCount: imgsCount[0]?.c || 0,
      });

      const [saved] = await tx
        .update(workerProfiles)
        .set({
          displayName,
          businessName,
          accountType,
          bio,
          yearsExperience,
          contactPhone,
          contactEmail,
          contactAddress,
          serviceLat,
          serviceLng,
          serviceRadiusKm,
          googleBusinessUrl,
          websiteUrl,
          facebookUrl,
          zaloPhone,
          completionPercent,
          updatedAt: new Date(),
        })
        .where(eq(workerProfiles.id, worker.id))
        .returning();

      return saved;
    });

    res.json({ ok: true, worker: updated });
  } catch (err) {
    console.error('Update worker profile error:', err);
    res.status(500).json({ error: 'Không thể lưu hồ sơ thợ.' });
  }
});

// Secure image upload via storageAdapter (Cloudinary or persistent UPLOAD_DIR)
router.post('/images', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, user.id))
      .limit(1);

    if (!worker) {
      return res.status(404).json({ error: 'Bạn chưa tạo hồ sơ thợ.' });
    }

    const existingImages = await db
      .select({ id: workerImages.id })
      .from(workerImages)
      .where(eq(workerImages.workerId, worker.id));

    const kind = req.body?.kind === 'avatar' || req.body?.kind === 'cover' ? req.body.kind : 'gallery';
    if (kind === 'gallery' && existingImages.length >= 12) {
      return res.status(400).json({ error: 'Mỗi hồ sơ chỉ được đăng tối đa 12 ảnh công trình.' });
    }

    const dataUrl = String(req.body?.dataUrl || '');
    const caption = String(req.body?.caption || '').trim().slice(0, 160);

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return res.status(400).json({ error: 'Chỉ chấp nhận định dạng ảnh JPG, PNG hoặc WebP.' });
    }

    const mime = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'Dung lượng ảnh vượt quá giới hạn 2MB.' });
    }

    const isJpg = mime === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = mime === 'image/png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp =
      mime === 'image/webp' &&
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP';

    if (!isJpg && !isPng && !isWebp) {
      return res.status(400).json({ error: 'Tệp tải lên không khớp chữ ký hình ảnh hợp lệ.' });
    }

    const publicUrl = await saveWorkerImage({ workerId: worker.id, buffer: buf, mime });

    if (kind === 'avatar') {
      await db.update(workerProfiles).set({ avatarUrl: publicUrl, updatedAt: new Date() }).where(eq(workerProfiles.id, worker.id));
      return res.status(201).json({ ok: true, imageUrl: publicUrl });
    }
    if (kind === 'cover') {
      await db.update(workerProfiles).set({ coverUrl: publicUrl, updatedAt: new Date() }).where(eq(workerProfiles.id, worker.id));
      return res.status(201).json({ ok: true, imageUrl: publicUrl });
    }

    const [createdImg] = await db
      .insert(workerImages)
      .values({
        workerId: worker.id,
        imageUrl: publicUrl,
        caption,
        sortOrder: existingImages.length + 1,
        isApproved: true,
      })
      .returning();

    return res.status(201).json({ ok: true, image: createdImg });
  } catch (err) {
    console.error('Upload image error:', err);
    return res.status(500).json({ error: 'Không thể tải ảnh lên.' });
  }
});

router.delete('/images/:id', async (req: AuthRequest, res) => {
  try {
    const imgId = Number(req.params.id);
    if (!Number.isInteger(imgId) || imgId <= 0) {
      return res.status(400).json({ error: 'Mã ảnh không hợp lệ.' });
    }
    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, req.authUser!.id))
      .limit(1);

    if (!worker) return res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });

    const [deleted] = await db
      .delete(workerImages)
      .where(and(eq(workerImages.id, imgId), eq(workerImages.workerId, worker.id)))
      .returning();

    if (!deleted) return res.status(404).json({ error: 'Không tìm thấy ảnh cần xóa.' });
    deleteLocalUploadIfExists(deleted.imageUrl);

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể xóa ảnh.' });
  }
});

router.post('/reviews/:id/reply', async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const replyText = String(req.body?.reply || '').trim().slice(0, 1000);
    if (!Number.isInteger(reviewId) || reviewId <= 0 || !replyText) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung phản hồi hợp lệ.' });
    }

    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, req.authUser!.id))
      .limit(1);
    if (!worker) return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });

    const [updated] = await db
      .update(reviews)
      .set({ workerReply: replyText, workerRepliedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(reviews.id, reviewId), eq(reviews.workerId, worker.id)))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy đánh giá.' });
    res.json({ ok: true, review: updated });
  } catch {
    res.status(500).json({ error: 'Không thể gửi phản hồi đánh giá.' });
  }
});

router.post('/payments/create', requireRole(['worker', 'admin', 'super_admin']), async (req: AuthRequest, res) => {
  try {
    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, req.authUser!.id))
      .limit(1);

    if (!worker) {
      return res.status(400).json({ error: 'Vui lòng tạo hồ sơ thợ trước khi đăng ký gói thành viên.' });
    }

    const planCode = String(req.body?.planCode || 'GOFIX_BASIC');
    const promoInput = String(req.body?.promoCode || '').trim().toUpperCase();

    const bankConfig = await getBankTransferConfig();

    const result = await db.transaction(async (tx) => {
      const [plan] = await tx
        .select()
        .from(subscriptionPlans)
        .where(and(eq(subscriptionPlans.code, planCode), eq(subscriptionPlans.isActive, true)))
        .limit(1);

      if (!plan) {
        throw new Error('PLAN_NOT_FOUND');
      }

      let discountVnd = 0;
      let promoId: number | null = null;
      if (promoInput) {
        // Atomically reserve promo usage slot at creation time to prevent race-condition overuse
        const [reservedPromo] = await tx
          .update(promoCodes)
          .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
          .where(
            and(
              eq(promoCodes.code, promoInput),
              eq(promoCodes.isActive, true),
              sql`${promoCodes.usedCount} < ${promoCodes.maxUses}`,
              sql`(${promoCodes.expiresAt} IS NULL OR ${promoCodes.expiresAt} > NOW())`
            )
          )
          .returning();

        if (!reservedPromo) {
          throw new Error('PROMO_INVALID');
        }
        promoId = reservedPromo.id;
        discountVnd =
          reservedPromo.discountPercent > 0
            ? Math.round((plan.priceVnd * reservedPromo.discountPercent) / 100)
            : reservedPromo.discountAmountVnd;
      }

      const finalAmountVnd = Math.max(0, plan.priceVnd - discountVnd);
      const transactionCode = generateUniqueTransactionCode();
      const transferContent = `GOFIX ${transactionCode}`;

      const intent = await vietQrAdapter.createPaymentIntent({
        transactionCode,
        amountVnd: finalAmountVnd,
        transferContent,
        bankConfig,
      });

      const [txn] = await tx
        .insert(paymentTransactions)
        .values({
          transactionCode,
          workerId: worker.id,
          planId: plan.id,
          promoCodeId: promoId,
          amountVnd: plan.priceVnd,
          discountVnd,
          finalAmountVnd,
          gateway: intent.gateway,
          bankName: bankConfig.bankName,
          bankAccountNumber: bankConfig.bankAccountNumber,
          bankAccountName: bankConfig.bankAccountName,
          transferContent,
          status: 'pending',
        })
        .returning();

      await tx.insert(notifications).values({
        userId: req.authUser!.id,
        title: `Đã tạo lệnh thanh toán ${transactionCode}`,
        body:
          finalAmountVnd > 0
            ? `Vui lòng chuyển khoản ${finalAmountVnd.toLocaleString('vi-VN')} VNĐ với nội dung "${transferContent}". Gói sẽ kích hoạt ngay sau khi Admin đối soát.`
            : `Mã khuyến mãi miễn phí 100% đã được áp dụng cho lệnh ${transactionCode}. Vui lòng chờ Admin xác nhận kích hoạt gói.`,
        type: 'payment',
        linkUrl: '/worker-dashboard',
      });

      return { txn, qrDataUrl: intent.qrDataUrl, isZeroAmount: finalAmountVnd === 0 };
    });

    return res.status(201).json({
      ok: true,
      transaction: result.txn,
      qrDataUrl: result.qrDataUrl,
      isZeroAmount: result.isZeroAmount,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'BANK_NOT_CONFIGURED') {
      return res.status(503).json({
        error: 'Admin chưa cấu hình tài khoản ngân hàng nhận thanh toán VietQR. Vui lòng liên hệ quản trị viên.',
      });
    }
    if (msg === 'PLAN_NOT_FOUND') {
      return res.status(404).json({ error: 'Gói thành viên không khả dụng.' });
    }
    if (msg === 'PROMO_INVALID') {
      return res.status(400).json({ error: 'Mã khuyến mãi không hợp lệ, đã hết hạn hoặc hết lượt sử dụng.' });
    }
    console.error('Create payment error:', err);
    return res.status(500).json({ error: 'Không thể khởi tạo giao dịch thanh toán.' });
  }
});

router.post('/payments/:id/receipt', async (req: AuthRequest, res) => {
  try {
    const txnId = Number(req.params.id);
    if (!Number.isInteger(txnId) || txnId <= 0) {
      return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
    }
    const note = String(req.body?.note || '').trim().slice(0, 300);

    const [worker] = await db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, req.authUser!.id))
      .limit(1);

    if (!worker) return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });

    const [updated] = await db
      .update(paymentTransactions)
      .set({
        note: note || 'Đối tác đã báo chuyển khoản, chờ Admin đối soát.',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(paymentTransactions.id, txnId),
          eq(paymentTransactions.workerId, worker.id),
          eq(paymentTransactions.status, 'pending')
        )
      )
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Không tìm thấy giao dịch đang chờ xác nhận.' });
    }

    return res.json({
      ok: true,
      transaction: updated,
      message: 'Đã ghi nhận thông báo chuyển khoản. Hệ thống sẽ kích hoạt gói ngay sau khi Admin xác nhận giao dịch.',
    });
  } catch {
    return res.status(500).json({ error: 'Không thể cập nhật thông tin chuyển khoản.' });
  }
});

export default router;
