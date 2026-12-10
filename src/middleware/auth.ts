import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { parseCookies, SESSION_COOKIE_NAME, verifySessionToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { permissions, rolePermissions, roles, users } from '../db/schema.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  roleDisplayName: string;
  isActive: boolean;
  isPhoneVerified: boolean;
  permissions: string[];
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function loadUserByUidOrId(lookup: { uid?: string; id?: number }): Promise<AuthenticatedUser | null> {
  const rows = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      phone: users.phone,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
      isActive: users.isActive,
      isPhoneVerified: users.isPhoneVerified,
      roleId: users.roleId,
      roleName: roles.name,
      roleDisplayName: roles.displayName,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(lookup.id ? eq(users.id, lookup.id) : eq(users.uid, lookup.uid!))
    .limit(1);

  if (!rows.length) return null;
  const row = rows[0];

  const permRows = await db
    .select({ code: permissions.code })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, row.roleId));

  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    phone: row.phone,
    fullName: row.fullName,
    avatarUrl: row.avatarUrl,
    role: row.roleName,
    roleDisplayName: row.roleDisplayName,
    isActive: row.isActive,
    isPhoneVerified: row.isPhoneVerified,
    permissions: permRows.map((p) => p.code),
  };
}

function isCookieCsrfSafe(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const requestedWith = String(req.headers['x-requested-with'] || '');
  if (requestedWith === 'GOFIX-App') {
    return true;
  }
  const origin = String(req.headers.origin || '');
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === expectedHost) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

async function resolveAuthFromRequest(
  req: Request
): Promise<{ user: AuthenticatedUser | null; csrfFailed?: boolean }> {
  const authHeader = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      fromCookie = true;
    }
  }

  if (!token) return { user: null };

  if (fromCookie && !isCookieCsrfSafe(req)) {
    return { user: null, csrfFailed: true };
  }

  // 1. Check GOFIX server-signed token
  if (token.startsWith('gf.')) {
    const payload = verifySessionToken(token);
    if (!payload) return { user: null };
    return { user: await loadUserByUidOrId({ id: payload.userId }) };
  }

  // 2. Verify Firebase ID Token (Google Sign-In)
  const decoded = await adminAuth.verifyIdToken(token);
  let user = await loadUserByUidOrId({ uid: decoded.uid });
  if (!user) {
    const roleRows = await db.select().from(roles).where(eq(roles.name, 'customer')).limit(1);
    const defaultRoleId = roleRows[0]?.id;
    if (!defaultRoleId) return { user: null };

    await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: decoded.email ? decoded.email.toLowerCase() : null,
        fullName: decoded.name || decoded.email?.split('@')[0] || 'Thành viên GOFIX',
        avatarUrl: decoded.picture || null,
        roleId: defaultRoleId,
        isActive: true,
        isPhoneVerified: false,
        privacyConsentAt: new Date(),
      })
      .onConflictDoNothing({ target: users.uid });

    user = await loadUserByUidOrId({ uid: decoded.uid });
  }
  return { user };
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const { user, csrfFailed } = await resolveAuthFromRequest(req);
    if (!csrfFailed && user && user.isActive) {
      req.authUser = user;
    }
  } catch {
    // Public routes gracefully proceed without authUser if token is expired or absent
  }
  next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { user, csrfFailed } = await resolveAuthFromRequest(req);
    if (csrfFailed) {
      return res.status(403).json({ error: 'Yêu cầu không hợp lệ (kiểm tra CSRF thất bại).' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'Tài khoản của bạn đang bị tạm khóa.' });
    }
    req.authUser = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Chưa xác thực.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập chức năng này.' });
    }
    return next();
  };
}

export function requirePermission(permissionCode: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Chưa xác thực.' });
    }
    if (req.authUser.role === 'super_admin' || req.authUser.permissions.includes(permissionCode)) {
      return next();
    }
    return res.status(403).json({ error: `Thiếu quyền hạn: ${permissionCode}` });
  };
}
