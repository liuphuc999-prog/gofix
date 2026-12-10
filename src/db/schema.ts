import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  displayName: text('display_name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  module: text('module').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: integer('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('role_permissions_unique_idx').on(table.roleId, table.permissionId),
  ]
);

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email'),
    phone: text('phone'),
    fullName: text('full_name').notNull().default('Người dùng GOFIX'),
    avatarUrl: text('avatar_url'),
    passwordHash: text('password_hash'),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    isPhoneVerified: boolean('is_phone_verified').default(false).notNull(),
    privacyConsentAt: timestamp('privacy_consent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique_idx').on(table.email),
    uniqueIndex('users_phone_unique_idx').on(table.phone),
    index('users_role_idx').on(table.roleId),
  ]
);

export const otpVerifications = pgTable(
  'otp_verifications',
  {
    id: serial('id').primaryKey(),
    phone: text('phone').notNull(),
    purpose: text('purpose').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').default(0).notNull(),
    provider: text('provider').default('sms_adapter_v1').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('otp_phone_purpose_idx').on(table.phone, table.purpose)]
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    parentId: integer('parent_id'),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    iconName: text('icon_name').notNull().default('Wrench'),
    description: text('description').notNull().default(''),
    sortOrder: integer('sort_order').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    seoTitle: text('seo_title').notNull().default(''),
    seoDescription: text('seo_description').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('categories_sort_idx').on(table.sortOrder, table.isActive)]
);

export const locations = pgTable(
  'locations',
  {
    id: serial('id').primaryKey(),
    parentId: integer('parent_id'),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    level: text('level').notNull(), // 'province' | 'ward'
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
  },
  (table) => [
    index('locations_level_parent_idx').on(table.level, table.parentId),
  ]
);

export const workerProfiles = pgTable(
  'worker_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    slug: text('slug').notNull().unique(),
    displayName: text('display_name').notNull(),
    businessName: text('business_name').notNull().default(''),
    accountType: text('account_type').notNull().default('individual'), // 'individual' | 'business'
    bio: text('bio').notNull().default(''),
    yearsExperience: integer('years_experience').default(1).notNull(),
    contactPhone: text('contact_phone').notNull(),
    contactEmail: text('contact_email').notNull().default(''),
    contactAddress: text('contact_address').notNull().default(''),
    serviceLat: doublePrecision('service_lat').notNull(),
    serviceLng: doublePrecision('service_lng').notNull(),
    serviceRadiusKm: integer('service_radius_km').default(10).notNull(),
    googleBusinessUrl: text('google_business_url').notNull().default(''),
    websiteUrl: text('website_url').notNull().default(''),
    facebookUrl: text('facebook_url').notNull().default(''),
    zaloPhone: text('zalo_phone').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    coverUrl: text('cover_url').notNull().default(''),
    approvalStatus: text('approval_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'suspended'
    isVerified: boolean('is_verified').default(false).notNull(),
    isHidden: boolean('is_hidden').default(false).notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    completionPercent: integer('completion_percent').default(0).notNull(),
    avgRating: doublePrecision('avg_rating').default(0).notNull(),
    reviewCount: integer('review_count').default(0).notNull(),
    viewCount: integer('view_count').default(0).notNull(),
    callCount: integer('call_count').default(0).notNull(),
    approvedBy: integer('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at'),
    rejectionReason: text('rejection_reason').notNull().default(''),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('workers_approval_idx').on(table.approvalStatus, table.isHidden),
    index('workers_geo_idx').on(table.serviceLat, table.serviceLng),
    index('workers_rating_idx').on(table.avgRating),
  ]
);

export const workerCategories = pgTable(
  'worker_categories',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('worker_categories_unique_idx').on(table.workerId, table.categoryId),
    index('worker_categories_cat_idx').on(table.categoryId),
  ]
);

export const workerLocations = pgTable(
  'worker_locations',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    locationId: integer('location_id')
      .references(() => locations.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('worker_locations_unique_idx').on(table.workerId, table.locationId),
    index('worker_locations_loc_idx').on(table.locationId),
  ]
);

export const workerImages = pgTable(
  'worker_images',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    imageUrl: text('image_url').notNull(),
    caption: text('caption').notNull().default(''),
    sortOrder: integer('sort_order').default(0).notNull(),
    isApproved: boolean('is_approved').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('worker_images_worker_idx').on(table.workerId)]
);

export const subscriptionPlans = pgTable('subscription_plans', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  priceVnd: integer('price_vnd').notNull(),
  durationDays: integer('duration_days').notNull().default(30),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const promoCodes = pgTable('promo_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountPercent: integer('discount_percent').default(0).notNull(),
  discountAmountVnd: integer('discount_amount_vnd').default(0).notNull(),
  maxUses: integer('max_uses').default(100).notNull(),
  usedCount: integer('used_count').default(0).notNull(),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    status: text('status').notNull().default('active'), // 'active' | 'expired' | 'suspended' | 'cancelled'
    activatedAt: timestamp('activated_at').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    autoRemindSent: boolean('auto_remind_sent').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('subscriptions_worker_status_idx').on(table.workerId, table.status, table.expiresAt),
  ]
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    transactionCode: text('transaction_code').notNull().unique(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    promoCodeId: integer('promo_code_id').references(() => promoCodes.id),
    amountVnd: integer('amount_vnd').notNull(),
    discountVnd: integer('discount_vnd').default(0).notNull(),
    finalAmountVnd: integer('final_amount_vnd').notNull(),
    gateway: text('gateway').notNull().default('vietqr_bank'),
    bankName: text('bank_name').notNull(),
    bankAccountNumber: text('bank_account_number').notNull(),
    bankAccountName: text('bank_account_name').notNull(),
    transferContent: text('transfer_content').notNull(),
    receiptUrl: text('receipt_url').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'completed' | 'rejected' | 'refunded'
    confirmedBy: integer('confirmed_by').references(() => users.id),
    confirmedAt: timestamp('confirmed_at'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_worker_status_idx').on(table.workerId, table.status),
  ]
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull().default(''),
    comment: text('comment').notNull(),
    status: text('status').notNull().default('published'), // 'published' | 'hidden' | 'flagged'
    workerReply: text('worker_reply').notNull().default(''),
    workerRepliedAt: timestamp('worker_replied_at'),
    moderatedBy: integer('moderated_by').references(() => users.id),
    moderationNote: text('moderation_note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('reviews_worker_status_idx').on(table.workerId, table.status),
    index('reviews_customer_idx').on(table.customerId),
  ]
);

export const reviewReports = pgTable('review_reports', {
  id: serial('id').primaryKey(),
  reviewId: integer('review_id')
    .references(() => reviews.id, { onDelete: 'cascade' })
    .notNull(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'resolved' | 'dismissed'
  resolvedBy: integer('resolved_by').references(() => users.id),
  resolvedNote: text('resolved_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  workerId: integer('worker_id')
    .references(() => workerProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  status: text('status').notNull().default('pending'), // 'pending' | 'investigating' | 'resolved' | 'dismissed'
  resolvedBy: integer('resolved_by').references(() => users.id),
  resolvedNote: text('resolved_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('favorites_customer_worker_idx').on(table.customerId, table.workerId),
  ]
);

export const callLogs = pgTable(
  'call_logs',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    callerUserId: integer('caller_user_id').references(() => users.id, { onDelete: 'set null' }),
    callerIpHash: text('caller_ip_hash').notNull().default(''),
    source: text('source').notNull().default('profile_page'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('call_logs_worker_idx').on(table.workerId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    type: text('type').notNull().default('system'),
    isRead: boolean('is_read').default(false).notNull(),
    linkUrl: text('link_url').notNull().default('/'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead)]
);

export const adminLogs = pgTable(
  'admin_logs',
  {
    id: serial('id').primaryKey(),
    adminUserId: integer('admin_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull().default(''),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('admin_logs_created_idx').on(table.createdAt)]
);

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  groupName: text('group_name').notNull().default('general'),
  isPublic: boolean('is_public').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contentPages = pgTable('content_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  isPublished: boolean('is_published').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const seoMetadata = pgTable('seo_metadata', {
  id: serial('id').primaryKey(),
  path: text('path').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  ogTitle: text('og_title').notNull().default(''),
  ogDescription: text('og_description').notNull().default(''),
  canonicalUrl: text('canonical_url').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const systemBackups = pgTable('system_backups', {
  id: serial('id').primaryKey(),
  version: text('version').notNull(),
  backupType: text('backup_type').notNull().default('manual'),
  recordCountsSummary: text('record_counts_summary').notNull().default(''),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemReleases = pgTable('system_releases', {
  id: serial('id').primaryKey(),
  version: text('version').notNull().unique(),
  title: text('title').notNull(),
  changelog: text('changelog').notNull(),
  affectedModules: text('affected_modules').notNull(),
  migrationNotes: text('migration_notes').notNull().default(''),
  status: text('status').notNull().default('available'), // 'available' | 'installed' | 'rolled_back'
  installedAt: timestamp('installed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
