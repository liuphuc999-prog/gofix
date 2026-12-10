import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  callLogs,
  categories,
  contentPages,
  locations,
  reports,
  reviews,
  seoMetadata,
  settings,
  subscriptionPlans,
  subscriptions,
  users,
  workerCategories,
  workerImages,
  workerLocations,
  workerProfiles,
} from '../db/schema.ts';
import { hashIp, rateLimit } from '../lib/security.ts';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { searchPublicWorkers } from '../services/searchService.ts';

const router = Router();

// Short-lived view deduplication cache (ipHash:workerId -> expiresAtMs)
const recentViews = new Map<string, number>();
const VIEW_TTL_MS = 30 * 60 * 1000;
const viewCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, exp] of recentViews.entries()) {
    if (exp <= now) recentViews.delete(k);
  }
}, 5 * 60 * 1000);
if (typeof viewCleanupTimer.unref === 'function') {
  viewCleanupTimer.unref();
}

function shouldCountView(req: AuthRequest, workerId: number, isOwner: boolean, isAdmin: boolean): boolean {
  if (isOwner || isAdmin) return false;
  const ua = String(req.headers['user-agent'] || '');
  if (!ua || /bot|crawl|spider|slurp|curl|wget|headless|lighthouse/i.test(ua)) {
    return false;
  }
  const key = `${hashIp(req.ip || 'unknown')}:${workerId}`;
  const now = Date.now();
  const exp = recentViews.get(key);
  if (exp && exp > now) return false;
  if (recentViews.size > 20_000) {
    const first = recentViews.keys().next().value;
    if (first) recentViews.delete(first);
  }
  recentViews.set(key, now + VIEW_TTL_MS);
  return true;
}

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'gofix-api', timestamp: new Date().toISOString() });
});

router.get('/bootstrap', async (_req, res) => {
  try {
    const [cats, locs, plans, pubSettings, pages] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(eq(categories.isActive, true))
        .orderBy(asc(categories.sortOrder), asc(categories.id)),
      db
        .select()
        .from(locations)
        .where(eq(locations.isActive, true))
        .orderBy(asc(locations.sortOrder), asc(locations.id)),
      db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true)),
      db.select().from(settings).where(eq(settings.isPublic, true)),
      db
        .select({
          id: contentPages.id,
          slug: contentPages.slug,
          title: contentPages.title,
        })
        .from(contentPages)
        .where(eq(contentPages.isPublished, true)),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const s of pubSettings) {
      settingsMap[s.key] = s.value;
    }

    res.json({
      categories: cats,
      locations: locs,
      plans,
      settings: settingsMap,
      pages,
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình hệ thống.' });
  }
});

router.get('/workers/search', rateLimit(120, 60_000), async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const categorySlug = typeof req.query.category === 'string' ? req.query.category : undefined;
    const provinceSlug = typeof req.query.province === 'string' ? req.query.province : undefined;
    const wardSlug = typeof req.query.ward === 'string' ? req.query.ward : undefined;
    const lat = req.query.lat ? Number(req.query.lat) : undefined;
    const lng = req.query.lng ? Number(req.query.lng) : undefined;
    const radiusKm = req.query.radius ? Number(req.query.radius) : undefined;
    const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
    const verifiedOnly = req.query.verified === 'true';
    const sort =
      req.query.sort === 'nearest' ||
      req.query.sort === 'rating' ||
      req.query.sort === 'completeness' ||
      req.query.sort === 'relevance'
        ? req.query.sort
        : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 12;

    const result = await searchPublicWorkers({
      q,
      categorySlug,
      provinceSlug,
      wardSlug,
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : undefined,
      minRating: Number.isFinite(minRating) ? minRating : undefined,
      verifiedOnly,
      sort,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 12,
    });

    res.json(result);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Lỗi khi tìm kiếm hồ sơ thợ.' });
  }
});

router.get('/workers/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const rows = await db
      .select({
        worker: workerProfiles,
        userActive: users.isActive,
      })
      .from(workerProfiles)
      .innerJoin(users, eq(workerProfiles.userId, users.id))
      .where(eq(workerProfiles.slug, slug))
      .limit(1);

    if (!rows.length || rows[0].worker.deletedAt) {
      return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ này.' });
    }

    const w = rows[0].worker;
    const activeSubs = await db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.workerId, w.id),
          eq(subscriptions.status, 'active'),
          sql`${subscriptions.expiresAt} > NOW()`
        )
      )
      .limit(1);

    const isOwner = req.authUser?.id === w.userId;
    const isAdmin = Boolean(req.authUser && ['admin', 'super_admin', 'moderator'].includes(req.authUser.role));
    const isPubliclyVisible =
      rows[0].userActive &&
      w.approvalStatus === 'approved' &&
      !w.isHidden &&
      w.completionPercent >= 60 &&
      activeSubs.length > 0;

    if (!isPubliclyVisible && !isOwner && !isAdmin) {
      return res.status(404).json({ error: 'Hồ sơ hiện không công khai hoặc đã hết hạn hiển thị.' });
    }

    const counted = shouldCountView(req, w.id, isOwner, isAdmin);
    if (counted) {
      await db
        .update(workerProfiles)
        .set({ viewCount: sql`${workerProfiles.viewCount} + 1` })
        .where(eq(workerProfiles.id, w.id));
    }

    const [wCats, wLocs, wImgs, wReviews] = await Promise.all([
      db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          iconName: categories.iconName,
        })
        .from(workerCategories)
        .innerJoin(categories, eq(workerCategories.categoryId, categories.id))
        .where(eq(workerCategories.workerId, w.id)),
      db
        .select({
          id: locations.id,
          name: locations.name,
          slug: locations.slug,
          level: locations.level,
        })
        .from(workerLocations)
        .innerJoin(locations, eq(workerLocations.locationId, locations.id))
        .where(eq(workerLocations.workerId, w.id)),
      db
        .select()
        .from(workerImages)
        .where(and(eq(workerImages.workerId, w.id), eq(workerImages.isApproved, true)))
        .orderBy(asc(workerImages.sortOrder), desc(workerImages.createdAt)),
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          workerReply: reviews.workerReply,
          workerRepliedAt: reviews.workerRepliedAt,
          createdAt: reviews.createdAt,
          customerName: users.fullName,
          customerAvatar: users.avatarUrl,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.customerId, users.id))
        .where(and(eq(reviews.workerId, w.id), eq(reviews.status, 'published')))
        .orderBy(desc(reviews.createdAt))
        .limit(30),
    ]);

    res.json({
      worker: {
        ...w,
        viewCount: counted ? w.viewCount + 1 : w.viewCount,
        categories: wCats,
        locations: wLocs,
        images: wImgs,
        reviews: wReviews,
      },
    });
  } catch (err) {
    console.error('Worker detail error:', err);
    res.status(500).json({ error: 'Không thể tải thông tin hồ sơ thợ.' });
  }
});

router.post('/workers/:id/call', optionalAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
  try {
    const workerId = Number(req.params.id);
    if (!Number.isInteger(workerId) || workerId <= 0) {
      return res.status(400).json({ error: 'Mã thợ không hợp lệ.' });
    }
    const source = typeof req.body?.source === 'string' ? req.body.source.slice(0, 32) : 'profile_page';
    const [worker] = await db
      .select({ id: workerProfiles.id, contactPhone: workerProfiles.contactPhone })
      .from(workerProfiles)
      .where(eq(workerProfiles.id, workerId))
      .limit(1);

    if (!worker) {
      return res.status(404).json({ error: 'Không tìm thấy thợ.' });
    }

    await db.transaction(async (tx) => {
      await tx.insert(callLogs).values({
        workerId: worker.id,
        callerUserId: req.authUser?.id || null,
        callerIpHash: hashIp(req.ip || ''),
        source,
      });
      await tx
        .update(workerProfiles)
        .set({ callCount: sql`${workerProfiles.callCount} + 1` })
        .where(eq(workerProfiles.id, worker.id));
    });

    res.json({ ok: true, phone: worker.contactPhone });
  } catch (err) {
    console.error('Call log error:', err);
    res.status(500).json({ error: 'Không thể ghi nhận cuộc gọi.' });
  }
});

router.post('/workers/:id/report', optionalAuth, rateLimit(10, 60_000), async (req: AuthRequest, res) => {
  try {
    const workerId = Number(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim().slice(0, 1000);

    if (!Number.isInteger(workerId) || workerId <= 0 || !reason) {
      return res.status(400).json({ error: 'Mã thợ hoặc lý do báo cáo không hợp lệ.' });
    }

    const [workerExists] = await db
      .select({ id: workerProfiles.id })
      .from(workerProfiles)
      .where(eq(workerProfiles.id, workerId))
      .limit(1);
    if (!workerExists) {
      return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ để báo cáo.' });
    }

    await db.insert(reports).values({
      workerId,
      reporterId: req.authUser?.id || null,
      reason: reason.slice(0, 160),
      details,
      status: 'pending',
    });

    res.json({ ok: true, message: 'Báo cáo đã được ghi nhận để đội ngũ kiểm duyệt xử lý.' });
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ error: 'Không thể gửi báo cáo.' });
  }
});

router.get('/pages/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const rows = await db
      .select()
      .from(contentPages)
      .where(and(eq(contentPages.slug, slug), eq(contentPages.isPublished, true)))
      .limit(1);
    if (!rows.length) {
      return res.status(404).json({ error: 'Không tìm thấy trang nội dung.' });
    }
    res.json({ page: rows[0] });
  } catch (err) {
    console.error('Page load error:', err);
    res.status(500).json({ error: 'Lỗi tải trang nội dung.' });
  }
});

router.get('/seo-meta', async (req, res) => {
  try {
    const pathParam = String(req.query.path || '/');
    const rows = await db.select().from(seoMetadata).where(eq(seoMetadata.path, pathParam)).limit(1);
    res.json({ seo: rows[0] || null });
  } catch {
    res.json({ seo: null });
  }
});

export default router;
