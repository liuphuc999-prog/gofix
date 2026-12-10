import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { roles, settings, users } from '../db/schema.ts';
import { hashSecret, rateLimit, setSessionCookie, signSessionToken } from '../lib/security.ts';

const router = Router();

async function getInstallerState() {
  const [lockRows, superAdmins] = await Promise.all([
    db.select().from(settings).where(eq(settings.key, 'installer_locked')).limit(1),
    db
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(roles.name, 'super_admin'))
      .limit(1),
  ]);

  const isLocked = lockRows[0]?.value === 'true' || superAdmins.length > 0;
  return { isLocked, hasSuperAdmin: superAdmins.length > 0 };
}

function checkInstallToken(req: Request): { ok: boolean; status?: number; error?: string } {
  const expected = process.env.INSTALL_TOKEN?.trim() || '';
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && expected.length < 12) {
    return {
      ok: false,
      status: 403,
      error:
        'Trình cài đặt web bị vô hiệu hóa trên môi trường production khi chưa đặt INSTALL_TOKEN (>= 12 ký tự). Hãy chạy lệnh npm run db:seed.',
    };
  }

  if (expected.length > 0) {
    const provided = String(req.headers['x-install-token'] || req.body?.installToken || '').trim();
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return {
        ok: false,
        status: 403,
        error: 'Mã INSTALL_TOKEN không hợp lệ hoặc bị thiếu.',
      };
    }
  }

  return { ok: true };
}

router.get('/status', async (_req, res) => {
  try {
    const state = await getInstallerState();
    if (state.isLocked) {
      // Do not expose table counts or runtime versions once locked
      return res.json({ ok: true, isLocked: true });
    }

    const expectedToken = process.env.INSTALL_TOKEN?.trim() || '';
    const isProd = process.env.NODE_ENV === 'production';
    return res.json({
      ok: true,
      isLocked: false,
      requiresInstallToken: isProd || expectedToken.length > 0,
      installDisabledInProdWithoutToken: isProd && expectedToken.length < 12,
    });
  } catch (err) {
    console.error('Installer status error:', err);
    return res.status(500).json({ ok: false, error: 'Không thể kiểm tra trạng thái hệ thống.' });
  }
});

router.post('/check-db', rateLimit(15, 60_000), async (req, res) => {
  try {
    const state = await getInstallerState();
    if (state.isLocked) {
      return res.status(403).json({ error: 'Trình cài đặt đã được khóa bảo mật.' });
    }
    const tokenCheck = checkInstallToken(req);
    if (!tokenCheck.ok) {
      return res.status(tokenCheck.status || 403).json({ error: tokenCheck.error });
    }

    const tableCounts = await db.execute(
      sql`SELECT COUNT(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'`
    );
    const tables = Number((tableCounts.rows[0] as { tables?: number } | undefined)?.tables || 0);
    return res.json({
      ok: true,
      tables,
      runtime: {
        nodeVersion: process.version,
        databaseEngine: 'PostgreSQL',
        timezone: 'Asia/Ho_Chi_Minh',
      },
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Kết nối PostgreSQL thất bại.' });
  }
});

router.post('/run', rateLimit(5, 60_000), async (req, res) => {
  try {
    const state = await getInstallerState();
    if (state.isLocked) {
      return res.status(403).json({
        error: 'Trình cài đặt đã được khóa vĩnh viễn sau khi thiết lập quản trị viên.',
      });
    }

    const tokenCheck = checkInstallToken(req);
    if (!tokenCheck.ok) {
      return res.status(tokenCheck.status || 403).json({ error: tokenCheck.error });
    }

    const siteName = String(req.body?.siteName || 'GOFIX – Tìm Thợ Nhanh').trim();
    const supportEmail = String(req.body?.supportEmail || 'hotro@gofix.vn').trim();
    const timezone = String(req.body?.timezone || 'Asia/Ho_Chi_Minh').trim();

    const adminName = String(req.body?.adminName || '').trim();
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    const adminPassword = String(req.body?.adminPassword || '');

    if (!adminName || !adminEmail.includes('@') || adminPassword.length < 8) {
      return res.status(400).json({
        error: 'Họ tên, email quản trị hợp lệ và mật khẩu tối thiểu 8 ký tự là bắt buộc.',
      });
    }

    const [superRole] = await db.select().from(roles).where(eq(roles.name, 'super_admin')).limit(1);
    if (!superRole) {
      return res.status(500).json({ error: 'Chưa có dữ liệu vai trò super_admin. Vui lòng chạy npm run db:seed.' });
    }

    const createdAdmin = await db.transaction(async (tx) => {
      // Re-check inside transaction to avoid race conditions
      const existingAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.roleId, superRole.id))
        .limit(1);
      if (existingAdmins.length > 0) {
        throw new Error('ALREADY_LOCKED');
      }

      // CRITICAL: Never overwrite or escalate an existing user account
      const existingEmail = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, adminEmail))
        .limit(1);
      if (existingEmail.length > 0) {
        throw new Error('EMAIL_EXISTS');
      }

      await tx
        .update(settings)
        .set({ value: siteName, updatedAt: new Date() })
        .where(eq(settings.key, 'site_name'));
      await tx
        .update(settings)
        .set({ value: supportEmail, updatedAt: new Date() })
        .where(eq(settings.key, 'support_email'));
      await tx
        .update(settings)
        .set({ value: timezone, updatedAt: new Date() })
        .where(eq(settings.key, 'timezone'));

      const passwordHash = hashSecret(adminPassword);
      const [inserted] = await tx
        .insert(users)
        .values({
          uid: `gf_admin_${crypto.randomUUID()}`,
          email: adminEmail,
          fullName: adminName,
          passwordHash,
          roleId: superRole.id,
          isActive: true,
          isPhoneVerified: true,
          privacyConsentAt: new Date(),
        })
        .returning();

      await tx
        .insert(settings)
        .values({
          key: 'installer_locked',
          value: 'true',
          groupName: 'system',
          isPublic: false,
        })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: 'true', updatedAt: new Date() },
        });

      return inserted;
    });

    const token = signSessionToken({
      userId: createdAdmin.id,
      uid: createdAdmin.uid,
      role: 'super_admin',
    });
    setSessionCookie(req, res, token);

    return res.status(201).json({
      ok: true,
      admin: {
        id: createdAdmin.id,
        fullName: createdAdmin.fullName,
        email: createdAdmin.email,
        role: 'super_admin',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ALREADY_LOCKED') {
      return res.status(403).json({ error: 'Trình cài đặt đã được khóa.' });
    }
    if (msg === 'EMAIL_EXISTS') {
      return res.status(409).json({
        error: 'Email này đã tồn tại trong hệ thống. Không thể ghi đè tài khoản hiện có.',
      });
    }
    console.error('Installer run error:', err);
    return res.status(500).json({ error: 'Cài đặt thất bại. Vui lòng thử lại.' });
  }
});

export default router;
