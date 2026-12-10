import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { otpVerifications } from '../db/schema.ts';
import { hashSecret, normalizePhone, verifySecret } from '../lib/security.ts';

export interface SmsSendResult {
  sent: boolean;
  provider: string;
  expiresInSeconds: number;
  previewHintCode?: string;
}

export interface SmsProviderAdapter {
  getProviderName(): string;
  sendOtp(phone: string, code: string, purpose: string): Promise<{ ok: boolean }>;
}

class VietnamSmsGatewayAdapter implements SmsProviderAdapter {
  private hasCredentials(): boolean {
    return Boolean(process.env.SMS_API_KEY?.trim() && process.env.SMS_SECRET_KEY?.trim());
  }

  getProviderName(): string {
    return this.hasCredentials() ? 'esms_production' : 'vietnam_sms_sandbox';
  }

  async sendOtp(phone: string, code: string, purpose: string): Promise<{ ok: boolean }> {
    const apiKey = process.env.SMS_API_KEY?.trim();
    const secretKey = process.env.SMS_SECRET_KEY?.trim();

    if (apiKey && secretKey) {
      const msg = `GOFIX: Ma xac thuc ${purpose} cua ban la ${code}. Hieu luc 5 phut.`;
      const endpoint =
        process.env.SMS_GATEWAY_URL?.trim() ||
        'https://rest.esms.vn/MainService.svc/json/SendMultipleMessage_V4_post_json/';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ApiKey: apiKey,
          SecretKey: secretKey,
          Content: msg,
          Phone: phone,
          SmsType: '2',
          Brandname: process.env.SMS_BRANDNAME || 'GOFIX',
        }),
      });
      if (!resp.ok) return { ok: false };
      const body = (await resp.json().catch(() => null)) as { CodeResult?: string } | null;
      if (body && body.CodeResult && body.CodeResult !== '100') {
        return { ok: false };
      }
      return { ok: true };
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMS_GATEWAY_UNCONFIGURED');
    }

    // Non-production sandbox preview fallback
    console.info(`[GOFIX SMS Sandbox] OTP issued for ${phone} (${purpose})`);
    return { ok: true };
  }
}

const activeSmsAdapter: SmsProviderAdapter = new VietnamSmsGatewayAdapter();

export async function issueOtpCode(rawPhone: string, purpose: string): Promise<SmsSendResult> {
  const isProd = process.env.NODE_ENV === 'production';
  const hasGateway = Boolean(process.env.SMS_API_KEY?.trim() && process.env.SMS_SECRET_KEY?.trim());

  if (isProd && !hasGateway) {
    throw new Error('SMS_GATEWAY_UNCONFIGURED');
  }

  const phone = normalizePhone(rawPhone);
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecret(code);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const provider = activeSmsAdapter.getProviderName();

  await db.insert(otpVerifications).values({
    phone,
    purpose,
    codeHash,
    attempts: 0,
    provider,
    expiresAt,
  });

  const delivery = await activeSmsAdapter.sendOtp(phone, code, purpose);
  if (!delivery.ok) {
    throw new Error('SMS_DELIVERY_FAILED');
  }

  // CRITICAL: Never leak OTP code in production responses
  const allowSandboxHint = !isProd && !hasGateway;

  return {
    sent: true,
    provider,
    expiresInSeconds: 300,
    ...(allowSandboxHint ? { previewHintCode: code } : {}),
  };
}

export async function verifyOtpCode(
  rawPhone: string,
  purpose: string,
  code: string
): Promise<{ valid: boolean; reason?: string }> {
  const phone = normalizePhone(rawPhone);
  const rows = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.phone, phone),
        eq(otpVerifications.purpose, purpose),
        isNull(otpVerifications.verifiedAt),
        gt(otpVerifications.expiresAt, new Date())
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (!rows.length) {
    return { valid: false, reason: 'Mã OTP đã hết hạn hoặc không tồn tại.' };
  }

  const record = rows[0];
  if (record.attempts >= 5) {
    return { valid: false, reason: 'Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.' };
  }

  const matched = verifySecret(code.trim(), record.codeHash);
  if (!matched) {
    await db
      .update(otpVerifications)
      .set({ attempts: record.attempts + 1 })
      .where(eq(otpVerifications.id, record.id));
    return { valid: false, reason: 'Mã OTP không chính xác.' };
  }

  await db
    .update(otpVerifications)
    .set({ verifiedAt: new Date() })
    .where(eq(otpVerifications.id, record.id));

  return { valid: true };
}
