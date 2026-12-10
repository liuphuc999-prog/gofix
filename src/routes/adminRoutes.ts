import { Router } from 'express';
import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  adminLogs,
  categories,
  contentPages,
  locations,
  notifications,
  paymentTransactions,
  permissions,
  promoCodes,
  reports,
  reviewReports,
  reviews,
  roles,
  seoMetadata,
  settings,
  subscriptionPlans,
  subscriptions,
  systemBackups,
  systemReleases,
  users,
  workerCategories,
  workerImages,
  workerLocations,
  workerProfiles,
} from '../db/schema.ts';
import { slugifyVietnamese } from '../lib/security.ts';
import { requireAuth, requirePermission, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { sweepExpiredSubscriptions } from '../services/searchService.ts';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['moderator', 'admin', 'super_admin']));

async function logAdminAction(
  adminUserId: number,
  action: string,
  targetType: string,
  targetId: string | number,
  details: string
) {
  await db.insert(adminLogs).values({
    adminUserId,
    action,
    targetType,
    targetId: String(targetId),
    details,
  });
}

router.get('/overview', async (_req, res) => {
  try {
    const [
      customerCount,
      workerCount,
      activeWorkerCount,
      pendingWorkerCount,
      activeSubCount,
      expiredSubCount,
      pendingPaymentCount,
      monthlyRevenue,
      engagementSums,
      recentLogs,
    ] = await Promise.all([
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(roles.name, 'customer')),
      db.select({ c: sql<number>`COUNT(*)::int` }).from(workerProfiles),
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(workerProfiles)
        .where(and(eq(workerProfiles.approvalStatus, 'approved'), eq(workerProfiles.isHidden, false))),
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(workerProfiles)
        .where(eq(workerProfiles.approvalStatus, 'pending')),
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(subscriptions)
        .where(and(eq(subscriptions.status, 'active'), gt(subscriptions.expiresAt, new Date()))),
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(subscriptions)
        .where(eq(subscriptions.status, 'expired')),
      db
        .select({ c: sql<number>`COUNT(*)::int` })
        .from(paymentTransactions)
        .where(eq(paymentTransactions.status, 'pending')),
      db
        .select({ total: sql<number>`COALESCE(SUM(${paymentTransactions.finalAmountVnd}), 0)::int` })
        .from(paymentTransactions)
        .where(
          and(
            eq(paymentTransactions.status, 'completed'),
            sql`${paymentTransactions.confirmedAt} >= date_trunc('month', NOW())`
          )
        ),
      db
        .select({
          views: sql<number>`COALESCE(SUM(${workerProfiles.viewCount}), 0)::int`,
          calls: sql<number>`COALESCE(SUM(${workerProfiles.callCount}), 0)::int`,
        })
        .from(workerProfiles),
      db
        .select({
          id: adminLogs.id,
          action: adminLogs.action,
          targetType: adminLogs.targetType,
          targetId: adminLogs.targetId,
          details: adminLogs.details,
          createdAt: adminLogs.createdAt,
          adminName: users.fullName,
        })
        .from(adminLogs)
        .innerJoin(users, eq(adminLogs.adminUserId, users.id))
        .orderBy(desc(adminLogs.createdAt))
        .limit(20),
    ]);

    res.json({
      stats: {
        totalCustomers: customerCount[0]?.c || 0,
        totalWorkers: workerCount[0]?.c || 0,
        activeWorkers: activeWorkerCount[0]?.c || 0,
        pendingWorkers: pendingWorkerCount[0]?.c || 0,
        activeSubscriptions: activeSubCount[0]?.c || 0,
        expiredSubscriptions: expiredSubCount[0]?.c || 0,
        pendingPayments: pendingPaymentCount[0]?.c || 0,
        monthlyRevenueVnd: monthlyRevenue[0]?.total || 0,
        totalViews: engagementSums[0]?.views || 0,
        totalCalls: engagementSums[0]?.calls || 0,
      },
      recentLogs,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Không thể tải thống kê tổng quan.' });
  }
});

router.get('/workers', async (_req, res) => {
  try {
    const rows = await db
      .select({
        worker: workerProfiles,
        userEmail: users.email,
        userPhone: users.phone,
        userActive: users.isActive,
      })
      .from(workerProfiles)
      .innerJoin(users, eq(workerProfiles.userId, users.id))
      .orderBy(desc(workerProfiles.createdAt));

    const subs = await db.select().from(subscriptions).orderBy(desc(subscriptions.expiresAt));
    const subMap = new Map<number, typeof subs[0]>();
    for (const s of subs) {
      if (!subMap.has(s.workerId)) subMap.set(s.workerId, s);
    }

    res.json({
      workers: rows.map((r) => ({
        ...r.worker,
        userEmail: r.userEmail,
        userPhone: r.userPhone,
        userActive: r.userActive,
        subscription: subMap.get(r.worker.id) || null,
      })),
    });
  } catch (err) {
    console.error('Admin workers error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách đối tác thợ.' });
  }
});

router.post('/workers/:id/status', requirePermission('workers.approve'), async (req: AuthRequest, res) => {
  try {
    const workerId = Number(req.params.id);
    if (!Number.isInteger(workerId) || workerId <= 0) {
      return res.status(400).json({ error: 'Mã hồ sơ thợ không hợp lệ.' });
    }

    const approvalStatus = req.body?.approvalStatus;
    const isVerified = typeof req.body?.isVerified === 'boolean' ? req.body.isVerified : undefined;
    const isHidden = typeof req.body?.isHidden === 'boolean' ? req.body.isHidden : undefined;
    const rejectionReason = String(req.body?.rejectionReason || '').trim();

    const [worker] = await db.select().from(workerProfiles).where(eq(workerProfiles.id, workerId)).limit(1);
    if (!worker) return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });

    const updates: Partial<typeof workerProfiles.$inferInsert> = { updatedAt: new Date() };
    if (['pending', 'approved', 'rejected', 'suspended'].includes(approvalStatus)) {
      updates.approvalStatus = approvalStatus;
      if (approvalStatus === 'approved') {
        updates.approvedBy = req.authUser!.id;
        updates.approvedAt = new Date();
        updates.rejectionReason = '';
      } else if (approvalStatus === 'rejected' || approvalStatus === 'suspended') {
        updates.rejectionReason = rejectionReason;
      }
    }
    if (typeof isVerified === 'boolean') updates.isVerified = isVerified;
    if (typeof isHidden === 'boolean') updates.isHidden = isHidden;

    const [saved] = await db
      .update(workerProfiles)
      .set(updates)
      .where(eq(workerProfiles.id, workerId))
      .returning();

    await logAdminAction(
      req.authUser!.id,
      'UPDATE_WORKER_STATUS',
      'worker_profile',
      workerId,
      `Trạng thái: ${saved.approvalStatus}, Xác minh: ${saved.isVerified}, Ẩn: ${saved.isHidden}`
    );

    await db.insert(notifications).values({
      userId: worker.userId,
      title:
        saved.approvalStatus === 'approved'
          ? 'Hồ sơ thợ của bạn đã được phê duyệt'
          : `Cập nhật trạng thái hồ sơ: ${saved.approvalStatus}`,
      body:
        saved.approvalStatus === 'approved'
          ? 'Hồ sơ đã đạt điều kiện duyệt. Hãy đảm bảo gói thành viên GOFIX BASIC còn hiệu lực để hiển thị công khai.'
          : rejectionReason || 'Vui lòng kiểm tra lại thông tin hồ sơ trong bảng điều khiển đối tác.',
      type: 'approval',
      linkUrl: '/worker-dashboard',
    });

    res.json({ ok: true, worker: saved });
  } catch (err) {
    console.error('Worker status error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái hồ sơ thợ.' });
  }
});

router.get('/users', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        isPhoneVerified: users.isPhoneVerified,
        createdAt: users.createdAt,
        roleId: roles.id,
        roleName: roles.name,
        roleDisplayName: roles.displayName,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .orderBy(desc(users.createdAt));

    const allRoles = await db.select().from(roles).orderBy(asc(roles.id));
    res.json({ users: rows, roles: allRoles });
  } catch {
    res.status(500).json({ error: 'Không thể tải danh sách người dùng.' });
  }
});

router.post('/users/:id/toggle-active', requirePermission('workers.suspend'), async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Mã tài khoản không hợp lệ.' });
    }
    if (targetId === req.authUser!.id) {
      return res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập.' });
    }

    const [targetRow] = await db
      .select({ user: users, roleName: roles.name })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, targetId))
      .limit(1);

    if (!targetRow) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

    // Protect super_admin accounts from privilege lockout by lower admins
    if (targetRow.roleName === 'super_admin') {
      if (req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Không thể khóa hoặc thay đổi trạng thái tài khoản Super Admin.' });
      }
      if (targetRow.user.isActive) {
        return res.status(400).json({
          error: 'Vui lòng hạ quyền Super Admin trước khi tạm khóa tài khoản này.',
        });
      }
    }

    const [updated] = await db
      .update(users)
      .set({ isActive: !targetRow.user.isActive, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    await logAdminAction(
      req.authUser!.id,
      updated.isActive ? 'UNLOCK_USER' : 'LOCK_USER',
      'user',
      targetId,
      `${updated.fullName} -> ${updated.isActive ? 'Mở khóa' : 'Khóa'}`
    );

    res.json({ ok: true, user: updated });
  } catch {
    res.status(500).json({ error: 'Không thể thay đổi trạng thái người dùng.' });
  }
});

router.post('/users/:id/role', requirePermission('roles.manage'), async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const roleName = String(req.body?.roleName || '');
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Mã người dùng không hợp lệ.' });
    }
    if (targetId === req.authUser!.id) {
      return res.status(400).json({ error: 'Không thể tự thay đổi vai trò của chính bạn.' });
    }

    const [targetRow] = await db
      .select({ user: users, currentRole: roles.name })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, targetId))
      .limit(1);
    if (!targetRow) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    }

    const [newRole] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
    if (!newRole) return res.status(400).json({ error: 'Vai trò không tồn tại.' });

    // Strict Super Admin escalation guard: only super_admin can assign or alter super_admin
    if (
      (roleName === 'super_admin' || targetRow.currentRole === 'super_admin') &&
      req.authUser!.role !== 'super_admin'
    ) {
      return res.status(403).json({
        error: 'Chỉ Super Admin mới có quyền cấp hoặc thay đổi vai trò Super Admin.',
      });
    }

    await db.update(users).set({ roleId: newRole.id, updatedAt: new Date() }).where(eq(users.id, targetId));
    await logAdminAction(req.authUser!.id, 'CHANGE_USER_ROLE', 'user', targetId, `Vai trò mới: ${roleName}`);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể phân quyền tài khoản.' });
  }
});

router.get('/payments', async (_req, res) => {
  try {
    const rows = await db
      .select({
        payment: paymentTransactions,
        workerName: workerProfiles.displayName,
        workerPhone: workerProfiles.contactPhone,
        planName: subscriptionPlans.name,
        planDays: subscriptionPlans.durationDays,
      })
      .from(paymentTransactions)
      .innerJoin(workerProfiles, eq(paymentTransactions.workerId, workerProfiles.id))
      .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
      .orderBy(desc(paymentTransactions.createdAt))
      .limit(100);

    res.json({
      payments: rows.map((r) => ({
        ...r.payment,
        workerName: r.workerName,
        workerPhone: r.workerPhone,
        planName: r.planName,
        planDays: r.planDays,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Không thể tải danh sách giao dịch.' });
  }
});

// Atomic transactional payment confirmation preventing double confirmation
router.post('/payments/:id/confirm', requirePermission('payments.confirm'), async (req: AuthRequest, res) => {
  try {
    const txnId = Number(req.params.id);
    if (!Number.isInteger(txnId) || txnId <= 0) {
      return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
    }
    const note = String(req.body?.note || '').trim();

    const result = await db.transaction(async (tx) => {
      const [txn] = await tx
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.id, txnId))
        .limit(1);

      if (!txn) throw new Error('NOT_FOUND');
      if (txn.status !== 'pending') throw new Error('ALREADY_PROCESSED');

      const [plan] = await tx
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.id, txn.planId))
        .limit(1);

      const durationDays = plan?.durationDays || 30;

      const [updatedTxn] = await tx
        .update(paymentTransactions)
        .set({
          status: 'completed',
          confirmedBy: req.authUser!.id,
          confirmedAt: new Date(),
          note: note || txn.note || 'Đã đối soát nhận tiền chuyển khoản.',
          updatedAt: new Date(),
        })
        .where(and(eq(paymentTransactions.id, txnId), eq(paymentTransactions.status, 'pending')))
        .returning();

      if (!updatedTxn) throw new Error('ALREADY_PROCESSED');

      // NOTE: promoCodes.usedCount was already reserved atomically at payment creation.

      const [existingSub] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.workerId, txn.workerId))
        .orderBy(desc(subscriptions.expiresAt))
        .limit(1);

      const now = new Date();
      const baseDate =
        existingSub && existingSub.status === 'active' && new Date(existingSub.expiresAt) > now
          ? new Date(existingSub.expiresAt)
          : now;
      const newExpiresAt = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000);

      if (existingSub) {
        await tx
          .update(subscriptions)
          .set({
            planId: txn.planId,
            status: 'active',
            activatedAt: now,
            expiresAt: newExpiresAt,
            autoRemindSent: false,
            updatedAt: now,
          })
          .where(eq(subscriptions.id, existingSub.id));
      } else {
        await tx.insert(subscriptions).values({
          workerId: txn.workerId,
          planId: txn.planId,
          status: 'active',
          activatedAt: now,
          expiresAt: newExpiresAt,
        });
      }

      const [worker] = await tx
        .select({ userId: workerProfiles.userId })
        .from(workerProfiles)
        .where(eq(workerProfiles.id, txn.workerId))
        .limit(1);

      if (worker) {
        await tx.insert(notifications).values({
          userId: worker.userId,
          title: `Gói thành viên đã được kích hoạt (${txn.transactionCode})`,
          body: `Thanh toán ${txn.finalAmountVnd.toLocaleString('vi-VN')} VNĐ đã được xác nhận. Gói có hiệu lực đến ${newExpiresAt.toLocaleDateString('vi-VN')}.`,
          type: 'subscription',
          linkUrl: '/worker-dashboard',
        });
      }

      await tx.insert(adminLogs).values({
        adminUserId: req.authUser!.id,
        action: 'CONFIRM_PAYMENT',
        targetType: 'payment_transaction',
        targetId: String(txnId),
        details: `Xác nhận ${txn.transactionCode} (${txn.finalAmountVnd} VNĐ), kích hoạt ${durationDays} ngày.`,
      });

      return updatedTxn;
    });

    return res.json({ ok: true, transaction: result });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') return res.status(404).json({ error: 'Không tìm thấy giao dịch.' });
    if (msg === 'ALREADY_PROCESSED') {
      return res.status(409).json({ error: 'Giao dịch này đã được xử lý trước đó, không thể xác nhận lại.' });
    }
    console.error('Confirm payment error:', err);
    return res.status(500).json({ error: 'Lỗi xử lý xác nhận giao dịch.' });
  }
});

router.post('/payments/:id/reject', requirePermission('payments.confirm'), async (req: AuthRequest, res) => {
  try {
    const txnId = Number(req.params.id);
    if (!Number.isInteger(txnId) || txnId <= 0) {
      return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
    }
    const note = String(req.body?.note || 'Chưa nhận được khoản chuyển hợp lệ.').trim();

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(paymentTransactions)
        .set({
          status: 'rejected',
          confirmedBy: req.authUser!.id,
          confirmedAt: new Date(),
          note,
          updatedAt: new Date(),
        })
        .where(and(eq(paymentTransactions.id, txnId), eq(paymentTransactions.status, 'pending')))
        .returning();

      if (!row) return null;

      if (row.promoCodeId) {
        await tx
          .update(promoCodes)
          .set({ usedCount: sql`GREATEST(0, ${promoCodes.usedCount} - 1)` })
          .where(eq(promoCodes.id, row.promoCodeId));
      }

      return row;
    });

    if (!updated) return res.status(409).json({ error: 'Giao dịch không ở trạng thái chờ xác nhận.' });
    await logAdminAction(req.authUser!.id, 'REJECT_PAYMENT', 'payment_transaction', txnId, note);
    res.json({ ok: true, transaction: updated });
  } catch {
    res.status(500).json({ error: 'Không thể từ chối giao dịch.' });
  }
});

router.post('/payments/:id/refund', requirePermission('payments.confirm'), async (req: AuthRequest, res) => {
  try {
    const txnId = Number(req.params.id);
    if (!Number.isInteger(txnId) || txnId <= 0) {
      return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
    }
    const note = String(req.body?.note || 'Hoàn tiền & thu hồi thời hạn gói theo yêu cầu Admin.').trim();

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(paymentTransactions)
        .set({ status: 'refunded', note, updatedAt: new Date() })
        .where(and(eq(paymentTransactions.id, txnId), eq(paymentTransactions.status, 'completed')))
        .returning();

      if (!row) return null;

      if (row.promoCodeId) {
        await tx
          .update(promoCodes)
          .set({ usedCount: sql`GREATEST(0, ${promoCodes.usedCount} - 1)` })
          .where(eq(promoCodes.id, row.promoCodeId));
      }

      // Revoke / adjust worker's subscription when payment is refunded
      const [plan] = await tx
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.id, row.planId))
        .limit(1);
      const durationDays = plan?.durationDays || 30;

      const [existingSub] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.workerId, row.workerId))
        .orderBy(desc(subscriptions.expiresAt))
        .limit(1);

      if (existingSub && existingSub.status === 'active') {
        const now = new Date();
        const adjusted = new Date(new Date(existingSub.expiresAt).getTime() - durationDays * 24 * 60 * 60 * 1000);
        const stillValid = adjusted > now;
        await tx
          .update(subscriptions)
          .set({
            status: stillValid ? 'active' : 'cancelled',
            expiresAt: stillValid ? adjusted : now,
            updatedAt: now,
          })
          .where(eq(subscriptions.id, existingSub.id));
      }

      const [worker] = await tx
        .select({ userId: workerProfiles.userId })
        .from(workerProfiles)
        .where(eq(workerProfiles.id, row.workerId))
        .limit(1);

      if (worker) {
        await tx.insert(notifications).values({
          userId: worker.userId,
          title: `Giao dịch ${row.transactionCode} đã được hoàn tiền`,
          body: 'Giao dịch đã chuyển sang trạng thái hoàn tiền và thời hạn gói thành viên tương ứng đã được thu hồi.',
          type: 'payment',
          linkUrl: '/worker-dashboard',
        });
      }

      return row;
    });

    if (!updated) return res.status(409).json({ error: 'Chỉ hoàn tiền được giao dịch đã hoàn tất.' });
    await logAdminAction(req.authUser!.id, 'REFUND_PAYMENT', 'payment_transaction', txnId, note);
    res.json({ ok: true, transaction: updated });
  } catch {
    res.status(500).json({ error: 'Không thể hoàn tiền giao dịch.' });
  }
});

router.post('/subscriptions/:workerId/extend', requirePermission('subscriptions.manage'), async (req: AuthRequest, res) => {
  try {
    const workerId = Number(req.params.workerId);
    const days = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
    const reason = String(req.body?.reason || 'Gia hạn thủ công bởi Admin').trim();

    const [worker] = await db.select({ id: workerProfiles.id }).from(workerProfiles).where(eq(workerProfiles.id, workerId)).limit(1);
    if (!worker) return res.status(404).json({ error: 'Không tìm thấy hồ sơ thợ.' });

    const [plan] = await db.select().from(subscriptionPlans).limit(1);
    if (!plan) return res.status(500).json({ error: 'Chưa có gói thành viên.' });

    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.workerId, workerId))
      .orderBy(desc(subscriptions.expiresAt))
      .limit(1);

    const now = new Date();
    const base = existing && existing.status === 'active' && new Date(existing.expiresAt) > now ? new Date(existing.expiresAt) : now;
    const expiresAt = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

    if (existing) {
      await db
        .update(subscriptions)
        .set({ status: 'active', expiresAt, activatedAt: now, updatedAt: now })
        .where(eq(subscriptions.id, existing.id));
    } else {
      await db.insert(subscriptions).values({
        workerId,
        planId: plan.id,
        status: 'active',
        activatedAt: now,
        expiresAt,
      });
    }

    await logAdminAction(req.authUser!.id, 'MANUAL_EXTEND_SUBSCRIPTION', 'worker_profile', workerId, `+${days} ngày: ${reason}`);
    res.json({ ok: true, expiresAt });
  } catch {
    res.status(500).json({ error: 'Không thể gia hạn gói.' });
  }
});

router.post('/subscriptions/sweep-expired', requirePermission('subscriptions.manage'), async (req: AuthRequest, res) => {
  try {
    const count = await sweepExpiredSubscriptions();
    await logAdminAction(req.authUser!.id, 'SWEEP_EXPIRED_SUBSCRIPTIONS', 'system', 'cron', `Đã ẩn ${count} gói hết hạn.`);
    res.json({ ok: true, expiredCount: count });
  } catch {
    res.status(500).json({ error: 'Không thể chạy quét hết hạn.' });
  }
});

router.post('/categories', requirePermission('categories.manage'), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const iconName = String(req.body?.iconName || 'Wrench').trim();
    const description = String(req.body?.description || '').trim();
    const sortOrder = Number(req.body?.sortOrder) || 0;
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    if (!name) return res.status(400).json({ error: 'Tên ngành nghề là bắt buộc.' });

    const slug = slugifyVietnamese(name);
    const [created] = await db
      .insert(categories)
      .values({
        name,
        slug,
        iconName,
        description,
        sortOrder,
        parentId,
        seoTitle: `${name} | GOFIX`,
        seoDescription: description || `Tìm thợ ${name} uy tín gần nhà trên GOFIX.`,
      })
      .returning();

    await logAdminAction(req.authUser!.id, 'CREATE_CATEGORY', 'category', created.id, name);
    res.status(201).json({ ok: true, category: created });
  } catch {
    res.status(500).json({ error: 'Không thể tạo ngành nghề (trùng slug hoặc lỗi dữ liệu).' });
  }
});

router.delete('/categories/:id', requirePermission('categories.manage'), async (req: AuthRequest, res) => {
  try {
    const catId = Number(req.params.id);
    const linked = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(workerCategories)
      .where(eq(workerCategories.categoryId, catId));

    if ((linked[0]?.c || 0) > 0) {
      return res.status(409).json({ error: 'Không thể xóa ngành nghề đang có hồ sơ thợ liên kết.' });
    }

    await db.delete(categories).where(eq(categories.id, catId));
    await logAdminAction(req.authUser!.id, 'DELETE_CATEGORY', 'category', catId, 'Xóa ngành nghề');
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể xóa ngành nghề.' });
  }
});

router.post('/locations', requirePermission('locations.manage'), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const level = req.body?.level === 'ward' ? 'ward' : 'province';
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    const latitude = Number(req.body?.latitude) || 10.7769;
    const longitude = Number(req.body?.longitude) || 106.7009;
    if (!name) return res.status(400).json({ error: 'Tên địa giới là bắt buộc.' });

    const slug = slugifyVietnamese(name);
    const [created] = await db
      .insert(locations)
      .values({ name, slug, level, parentId, latitude, longitude })
      .returning();

    await logAdminAction(req.authUser!.id, 'CREATE_LOCATION', 'location', created.id, `${name} (${level})`);
    res.status(201).json({ ok: true, location: created });
  } catch {
    res.status(500).json({ error: 'Không thể thêm khu vực.' });
  }
});

router.get('/promo-codes', async (_req, res) => {
  const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
  res.json({ promoCodes: rows });
});

router.post('/promo-codes', requirePermission('subscriptions.manage'), async (req: AuthRequest, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const discountPercent = Math.max(0, Math.min(100, Number(req.body?.discountPercent) || 0));
    const discountAmountVnd = Math.max(0, Number(req.body?.discountAmountVnd) || 0);
    const maxUses = Math.max(1, Number(req.body?.maxUses) || 50);
    if (!code) return res.status(400).json({ error: 'Mã khuyến mãi là bắt buộc.' });

    const [created] = await db
      .insert(promoCodes)
      .values({ code, discountPercent, discountAmountVnd, maxUses, isActive: true })
      .returning();
    await logAdminAction(req.authUser!.id, 'CREATE_PROMO', 'promo_code', created.id, code);
    res.status(201).json({ ok: true, promoCode: created });
  } catch {
    res.status(500).json({ error: 'Không thể tạo mã khuyến mãi.' });
  }
});

router.put('/plans/:id', requirePermission('subscriptions.manage'), async (req: AuthRequest, res) => {
  try {
    const planId = Number(req.params.id);
    const priceVnd = Math.max(0, Number(req.body?.priceVnd) || 100000);
    const durationDays = Math.max(1, Number(req.body?.durationDays) || 30);
    const [updated] = await db
      .update(subscriptionPlans)
      .set({ priceVnd, durationDays })
      .where(eq(subscriptionPlans.id, planId))
      .returning();
    await logAdminAction(req.authUser!.id, 'UPDATE_PLAN', 'subscription_plan', planId, `${priceVnd}đ / ${durationDays} ngày`);
    res.json({ ok: true, plan: updated });
  } catch {
    res.status(500).json({ error: 'Không thể cập nhật gói thành viên.' });
  }
});

router.get('/reviews', async (_req, res) => {
  try {
    const [allReviews, repReviews, workerReports] = await Promise.all([
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          status: reviews.status,
          moderationNote: reviews.moderationNote,
          createdAt: reviews.createdAt,
          workerName: workerProfiles.displayName,
          customerName: users.fullName,
        })
        .from(reviews)
        .innerJoin(workerProfiles, eq(reviews.workerId, workerProfiles.id))
        .innerJoin(users, eq(reviews.customerId, users.id))
        .orderBy(desc(reviews.createdAt))
        .limit(50),
      db
        .select()
        .from(reviewReports)
        .orderBy(desc(reviewReports.createdAt))
        .limit(50),
      db
        .select({
          report: reports,
          workerName: workerProfiles.displayName,
        })
        .from(reports)
        .innerJoin(workerProfiles, eq(reports.workerId, workerProfiles.id))
        .orderBy(desc(reports.createdAt))
        .limit(50),
    ]);

    res.json({
      reviews: allReviews,
      reviewReports: repReviews,
      workerReports: workerReports.map((r) => ({ ...r.report, workerName: r.workerName })),
    });
  } catch {
    res.status(500).json({ error: 'Không thể tải danh sách đánh giá & báo cáo.' });
  }
});

router.post('/reviews/:id/moderate', requirePermission('reviews.moderate'), async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      return res.status(400).json({ error: 'Mã đánh giá không hợp lệ.' });
    }
    const status = ['published', 'hidden', 'flagged', 'pending'].includes(req.body?.status)
      ? req.body.status
      : 'hidden';
    const note = String(req.body?.note || '').trim();

    const [updated] = await db
      .update(reviews)
      .set({ status, moderatedBy: req.authUser!.id, moderationNote: note, updatedAt: new Date() })
      .where(eq(reviews.id, reviewId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Không tìm thấy đánh giá.' });
    }

    const stats = await db
      .select({
        avg: sql<number>`COALESCE(ROUND(AVG(${reviews.rating})::numeric, 1), 0)::float`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(and(eq(reviews.workerId, updated.workerId), eq(reviews.status, 'published')));
    await db
      .update(workerProfiles)
      .set({ avgRating: stats[0]?.avg || 0, reviewCount: stats[0]?.cnt || 0 })
      .where(eq(workerProfiles.id, updated.workerId));

    await logAdminAction(req.authUser!.id, 'MODERATE_REVIEW', 'review', reviewId, `${status}: ${note}`);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể kiểm duyệt đánh giá.' });
  }
});

router.post('/reports/:id/resolve', requirePermission('reviews.moderate'), async (req: AuthRequest, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ error: 'Mã báo cáo không hợp lệ.' });
    }
    const status = ['resolved', 'dismissed', 'investigating'].includes(req.body?.status) ? req.body.status : 'resolved';
    const note = String(req.body?.note || '').trim();
    const [updated] = await db
      .update(reports)
      .set({ status, resolvedBy: req.authUser!.id, resolvedNote: note })
      .where(eq(reports.id, reportId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    }
    await logAdminAction(req.authUser!.id, 'RESOLVE_REPORT', 'report', reportId, `${status}: ${note}`);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể cập nhật báo cáo.' });
  }
});

router.get('/settings', requirePermission('settings.manage'), async (_req, res) => {
  const [allSettings, pages, seo] = await Promise.all([
    db.select().from(settings).orderBy(asc(settings.groupName), asc(settings.key)),
    db.select().from(contentPages).orderBy(asc(contentPages.id)),
    db.select().from(seoMetadata).orderBy(asc(seoMetadata.path)),
  ]);
  res.json({ settings: allSettings, pages, seo });
});

router.put('/settings', requirePermission('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const updates = req.body?.settings as Record<string, string>;
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Dữ liệu cấu hình không hợp lệ.' });
    }
    for (const [key, value] of Object.entries(updates)) {
      if (key === 'installer_locked' || key === 'app_version') continue;
      await db
        .update(settings)
        .set({ value: String(value), updatedAt: new Date() })
        .where(eq(settings.key, key));
    }
    await logAdminAction(req.authUser!.id, 'UPDATE_SETTINGS', 'settings', 'system', 'Cập nhật cấu hình hệ thống');
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Không thể lưu cấu hình.' });
  }
});

router.put('/content-pages/:id', requirePermission('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) return res.status(400).json({ error: 'Tiêu đề và nội dung không được trống.' });

    const [updated] = await db
      .update(contentPages)
      .set({ title, body, updatedAt: new Date() })
      .where(eq(contentPages.id, id))
      .returning();
    await logAdminAction(req.authUser!.id, 'UPDATE_CONTENT_PAGE', 'content_page', id, title);
    res.json({ ok: true, page: updated });
  } catch {
    res.status(500).json({ error: 'Không thể cập nhật trang nội dung.' });
  }
});

router.get('/system-ops', requirePermission('system.backup'), async (_req, res) => {
  const [backups, releases, verRow] = await Promise.all([
    db.select().from(systemBackups).orderBy(desc(systemBackups.createdAt)).limit(20),
    db.select().from(systemReleases).orderBy(desc(systemReleases.createdAt)),
    db.select().from(settings).where(eq(settings.key, 'app_version')).limit(1),
  ]);
  res.json({
    currentVersion: verRow[0]?.value || '1.0.0',
    backups,
    releases,
  });
});

// Inventory snapshot log (use /backups/export or pg_dump for full DB backup)
router.post('/backups/create', requirePermission('system.backup'), async (req: AuthRequest, res) => {
  try {
    const [uCnt, wCnt, pCnt, rCnt, verRow] = await Promise.all([
      db.select({ c: sql<number>`COUNT(*)::int` }).from(users),
      db.select({ c: sql<number>`COUNT(*)::int` }).from(workerProfiles),
      db.select({ c: sql<number>`COUNT(*)::int` }).from(paymentTransactions),
      db.select({ c: sql<number>`COUNT(*)::int` }).from(reviews),
      db.select().from(settings).where(eq(settings.key, 'app_version')).limit(1),
    ]);

    const summary = `Kiểm kê bản ghi: users=${uCnt[0]?.c || 0}, workers=${wCnt[0]?.c || 0}, payments=${pCnt[0]?.c || 0}, reviews=${rCnt[0]?.c || 0}`;
    const [backup] = await db
      .insert(systemBackups)
      .values({
        version: verRow[0]?.value || '1.0.0',
        backupType: 'inventory_snapshot',
        recordCountsSummary: summary,
        createdBy: req.authUser!.id,
      })
      .returning();

    await logAdminAction(req.authUser!.id, 'CREATE_INVENTORY_SNAPSHOT', 'system_backup', backup.id, summary);
    res.status(201).json({ ok: true, backup });
  } catch {
    res.status(500).json({ error: 'Không thể ghi nhận kiểm kê dữ liệu.' });
  }
});

// Complete logical JSON backup export (excludes sensitive password hashes)
router.get('/backups/export', requirePermission('system.backup'), async (req: AuthRequest, res) => {
  try {
    const [
      rolesList,
      permsList,
      safeUsers,
      cats,
      locs,
      plans,
      promos,
      workersList,
      workerCats,
      workerLocs,
      workerImgs,
      subs,
      txns,
      allReviews,
      allReports,
      allSettings,
      allPages,
    ] = await Promise.all([
      db.select().from(roles),
      db.select().from(permissions),
      db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          phone: users.phone,
          fullName: users.fullName,
          roleId: users.roleId,
          isActive: users.isActive,
          isPhoneVerified: users.isPhoneVerified,
          createdAt: users.createdAt,
        })
        .from(users),
      db.select().from(categories),
      db.select().from(locations),
      db.select().from(subscriptionPlans),
      db.select().from(promoCodes),
      db.select().from(workerProfiles),
      db.select().from(workerCategories),
      db.select().from(workerLocations),
      db.select().from(workerImages),
      db.select().from(subscriptions),
      db.select().from(paymentTransactions),
      db.select().from(reviews),
      db.select().from(reports),
      db.select().from(settings),
      db.select().from(contentPages),
    ]);

    await logAdminAction(req.authUser!.id, 'EXPORT_BACKUP', 'system_backup', 'json', 'Xuất toàn bộ snapshot JSON');
    res.json({
      exportedAt: new Date().toISOString(),
      roles: rolesList,
      permissions: permsList,
      users: safeUsers,
      categories: cats,
      locations: locs,
      subscriptionPlans: plans,
      promoCodes: promos,
      workerProfiles: workersList,
      workerCategories: workerCats,
      workerLocations: workerLocs,
      workerImages: workerImgs,
      subscriptions: subs,
      paymentTransactions: txns,
      reviews: allReviews,
      reports: allReports,
      settings: allSettings,
      contentPages: allPages,
    });
  } catch {
    res.status(500).json({ error: 'Không thể xuất dữ liệu sao lưu.' });
  }
});

router.post('/updates/:version/apply', requirePermission('system.update'), async (req: AuthRequest, res) => {
  try {
    const version = String(req.params.version || '').trim();
    const [release] = await db
      .select()
      .from(systemReleases)
      .where(eq(systemReleases.version, version))
      .limit(1);

    if (!release) return res.status(404).json({ error: 'Không tìm thấy bản ghi phát hành.' });
    if (release.status === 'installed') {
      return res.status(400).json({ error: 'Phiên bản này đã được đánh dấu triển khai.' });
    }

    await db.transaction(async (tx) => {
      await tx.insert(systemBackups).values({
        version,
        backupType: 'release_checkpoint',
        recordCountsSummary: `Ghi nhận mốc phát hành v${version}`,
        createdBy: req.authUser!.id,
      });
      await tx
        .update(systemReleases)
        .set({ status: 'installed', installedAt: new Date() })
        .where(eq(systemReleases.id, release.id));
      await tx
        .update(settings)
        .set({ value: version, updatedAt: new Date() })
        .where(eq(settings.key, 'app_version'));
      await tx.insert(adminLogs).values({
        adminUserId: req.authUser!.id,
        action: 'MARK_RELEASE_INSTALLED',
        targetType: 'system_release',
        targetId: version,
        details: `Đánh dấu đã triển khai phiên bản v${version}`,
      });
    });

    res.json({ ok: true, version });
  } catch {
    res.status(500).json({ error: 'Không thể cập nhật trạng thái phiên bản.' });
  }
});

export default router;
