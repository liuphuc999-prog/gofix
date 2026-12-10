import { and, desc, eq, gt, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  categories,
  locations,
  subscriptions,
  users,
  workerCategories,
  workerImages,
  workerLocations,
  workerProfiles,
} from '../db/schema.ts';

export interface WorkerSearchFilters {
  q?: string;
  categorySlug?: string;
  provinceSlug?: string;
  wardSlug?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  minRating?: number;
  verifiedOnly?: boolean;
  sort?: 'nearest' | 'rating' | 'completeness' | 'relevance';
  page?: number;
  limit?: number;
}

export async function sweepExpiredSubscriptions(): Promise<number> {
  const updated = await db
    .update(subscriptions)
    .set({ status: 'expired', updatedAt: new Date() })
    .where(and(eq(subscriptions.status, 'active'), sql`${subscriptions.expiresAt} <= NOW()`))
    .returning({ id: subscriptions.id });
  return updated.length;
}

export async function searchPublicWorkers(filters: WorkerSearchFilters) {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(24, Math.max(1, filters.limit || 12));
  const offset = (page - 1) * limit;

  const hasCoords = typeof filters.lat === 'number' && typeof filters.lng === 'number';
  const distanceExpr = hasCoords
    ? sql<number>`ROUND((6371 * acos(LEAST(1.0, GREATEST(-1.0,
        cos(radians(${filters.lat!})) * cos(radians(${workerProfiles.serviceLat})) *
        cos(radians(${workerProfiles.serviceLng}) - radians(${filters.lng!})) +
        sin(radians(${filters.lat!})) * sin(radians(${workerProfiles.serviceLat}))
      ))))::numeric, 1)::float`
    : sql<number | null>`NULL`;

  // Mandatory 5 public visibility conditions + SQL-level filters
  const conditions: SQL[] = [
    eq(users.isActive, true),
    eq(workerProfiles.approvalStatus, 'approved'),
    eq(workerProfiles.isHidden, false),
    isNull(workerProfiles.deletedAt),
    sql`${workerProfiles.completionPercent} >= 60`,
  ];

  const kw = (filters.q || '').trim();
  if (kw) {
    const pattern = `%${kw}%`;
    conditions.push(
      sql`(
        ${workerProfiles.displayName} ILIKE ${pattern}
        OR ${workerProfiles.businessName} ILIKE ${pattern}
        OR ${workerProfiles.bio} ILIKE ${pattern}
        OR ${workerProfiles.contactAddress} ILIKE ${pattern}
        OR EXISTS (
          SELECT 1 FROM worker_categories wc
          INNER JOIN categories c ON c.id = wc.category_id
          WHERE wc.worker_id = ${workerProfiles.id} AND c.name ILIKE ${pattern}
        )
        OR EXISTS (
          SELECT 1 FROM worker_locations wl
          INNER JOIN locations l ON l.id = wl.location_id
          WHERE wl.worker_id = ${workerProfiles.id} AND l.name ILIKE ${pattern}
        )
      )`
    );
  }

  if (filters.categorySlug) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM worker_categories wc
        INNER JOIN categories c ON c.id = wc.category_id
        WHERE wc.worker_id = ${workerProfiles.id} AND c.slug = ${filters.categorySlug}
      )`
    );
  }

  const locSlug = filters.wardSlug || filters.provinceSlug;
  if (locSlug) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM worker_locations wl
        INNER JOIN locations l ON l.id = wl.location_id
        WHERE wl.worker_id = ${workerProfiles.id} AND l.slug = ${locSlug}
      )`
    );
  }

  if (filters.verifiedOnly) {
    conditions.push(eq(workerProfiles.isVerified, true));
  }

  if (typeof filters.minRating === 'number' && filters.minRating > 0) {
    conditions.push(sql`${workerProfiles.avgRating} >= ${filters.minRating}`);
  }

  if (hasCoords && typeof filters.radiusKm === 'number' && filters.radiusKm > 0) {
    // Bounding-box prefilter for fast SQL index use + exact Haversine radius filter
    const latDelta = filters.radiusKm / 111.0;
    const lngDelta = filters.radiusKm / Math.max(20, 111.32 * Math.cos((filters.lat! * Math.PI) / 180));
    conditions.push(
      sql`${workerProfiles.serviceLat} BETWEEN ${filters.lat! - latDelta} AND ${filters.lat! + latDelta}`,
      sql`${workerProfiles.serviceLng} BETWEEN ${filters.lng! - lngDelta} AND ${filters.lng! + lngDelta}`,
      sql`(6371 * acos(LEAST(1.0, GREATEST(-1.0,
        cos(radians(${filters.lat!})) * cos(radians(${workerProfiles.serviceLat})) *
        cos(radians(${workerProfiles.serviceLng}) - radians(${filters.lng!})) +
        sin(radians(${filters.lat!})) * sin(radians(${workerProfiles.serviceLat}))
      )))) <= ${filters.radiusKm}`
    );
  }

  const whereClause = and(...conditions);

  const sortMode = filters.sort || (hasCoords ? 'nearest' : 'relevance');
  const orderByClauses: SQL[] =
    sortMode === 'nearest' && hasCoords
      ? [
          sql`(6371 * acos(LEAST(1.0, GREATEST(-1.0,
            cos(radians(${filters.lat!})) * cos(radians(${workerProfiles.serviceLat})) *
            cos(radians(${workerProfiles.serviceLng}) - radians(${filters.lng!})) +
            sin(radians(${filters.lat!})) * sin(radians(${workerProfiles.serviceLat}))
          )))) ASC`,
        ]
      : sortMode === 'rating'
      ? [desc(workerProfiles.avgRating), desc(workerProfiles.reviewCount)]
      : sortMode === 'completeness'
      ? [desc(workerProfiles.completionPercent), desc(workerProfiles.avgRating)]
      : [
          sql`((CASE WHEN ${workerProfiles.isVerified} THEN 10 ELSE 0 END) + ${workerProfiles.avgRating} * 5 + ${workerProfiles.completionPercent} * 0.1) DESC`,
          desc(workerProfiles.reviewCount),
        ];

  const [countRows, pageRows] = await Promise.all([
    db
      .select({ total: sql<number>`COUNT(*)::int` })
      .from(workerProfiles)
      .innerJoin(users, eq(workerProfiles.userId, users.id))
      .innerJoin(
        subscriptions,
        and(
          eq(subscriptions.workerId, workerProfiles.id),
          eq(subscriptions.status, 'active'),
          gt(subscriptions.expiresAt, new Date())
        )
      )
      .where(whereClause),
    db
      .select({
        id: workerProfiles.id,
        slug: workerProfiles.slug,
        displayName: workerProfiles.displayName,
        businessName: workerProfiles.businessName,
        accountType: workerProfiles.accountType,
        bio: workerProfiles.bio,
        yearsExperience: workerProfiles.yearsExperience,
        contactPhone: workerProfiles.contactPhone,
        contactAddress: workerProfiles.contactAddress,
        serviceLat: workerProfiles.serviceLat,
        serviceLng: workerProfiles.serviceLng,
        serviceRadiusKm: workerProfiles.serviceRadiusKm,
        googleBusinessUrl: workerProfiles.googleBusinessUrl,
        zaloPhone: workerProfiles.zaloPhone,
        avatarUrl: workerProfiles.avatarUrl,
        coverUrl: workerProfiles.coverUrl,
        isVerified: workerProfiles.isVerified,
        isFeatured: workerProfiles.isFeatured,
        completionPercent: workerProfiles.completionPercent,
        avgRating: workerProfiles.avgRating,
        reviewCount: workerProfiles.reviewCount,
        viewCount: workerProfiles.viewCount,
        callCount: workerProfiles.callCount,
        subscriptionExpiresAt: subscriptions.expiresAt,
        distanceKm: distanceExpr,
      })
      .from(workerProfiles)
      .innerJoin(users, eq(workerProfiles.userId, users.id))
      .innerJoin(
        subscriptions,
        and(
          eq(subscriptions.workerId, workerProfiles.id),
          eq(subscriptions.status, 'active'),
          gt(subscriptions.expiresAt, new Date())
        )
      )
      .where(whereClause)
      .orderBy(...orderByClauses)
      .limit(limit)
      .offset(offset),
  ]);

  const total = countRows[0]?.total || 0;
  const totalPages = Math.ceil(total / limit);

  if (!pageRows.length) {
    return { items: [], total, page, limit, totalPages };
  }

  const workerIds = pageRows.map((w) => w.id);

  const [catLinks, locLinks, imgRows] = await Promise.all([
    db
      .select({
        workerId: workerCategories.workerId,
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        iconName: categories.iconName,
      })
      .from(workerCategories)
      .innerJoin(categories, eq(workerCategories.categoryId, categories.id))
      .where(inArray(workerCategories.workerId, workerIds)),
    db
      .select({
        workerId: workerLocations.workerId,
        id: locations.id,
        name: locations.name,
        slug: locations.slug,
        level: locations.level,
        parentId: locations.parentId,
      })
      .from(workerLocations)
      .innerJoin(locations, eq(workerLocations.locationId, locations.id))
      .where(inArray(workerLocations.workerId, workerIds)),
    db
      .select({
        workerId: workerImages.workerId,
        imageUrl: workerImages.imageUrl,
        caption: workerImages.caption,
      })
      .from(workerImages)
      .where(and(inArray(workerImages.workerId, workerIds), eq(workerImages.isApproved, true))),
  ]);

  const catMap = new Map<number, typeof catLinks>();
  for (const c of catLinks) {
    const arr = catMap.get(c.workerId) || [];
    arr.push(c);
    catMap.set(c.workerId, arr);
  }

  const locMap = new Map<number, typeof locLinks>();
  for (const l of locLinks) {
    const arr = locMap.get(l.workerId) || [];
    arr.push(l);
    locMap.set(l.workerId, arr);
  }

  const imgMap = new Map<number, typeof imgRows>();
  for (const img of imgRows) {
    const arr = imgMap.get(img.workerId) || [];
    arr.push(img);
    imgMap.set(img.workerId, arr);
  }

  const items = pageRows.map((w) => ({
    ...w,
    categories: catMap.get(w.id) || [],
    locations: locMap.get(w.id) || [],
    images: imgMap.get(w.id) || [],
  }));

  return { items, total, page, limit, totalPages };
}
