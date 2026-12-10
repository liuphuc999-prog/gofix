import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { settings } from '../db/schema.ts';

export interface BankTransferConfig {
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bankBin: string;
}

export interface PaymentIntentResult {
  gateway: string;
  transactionCode: string;
  transferContent: string;
  amountVnd: number;
  bankConfig: BankTransferConfig;
  qrDataUrl: string;
  emvPayload: string;
}

export interface PaymentGatewayAdapter {
  code: string;
  createPaymentIntent(params: {
    transactionCode: string;
    amountVnd: number;
    transferContent: string;
    bankConfig: BankTransferConfig;
  }): Promise<PaymentIntentResult>;
}

function tlv(id: string, value: string): string {
  const len = String(Buffer.byteLength(value, 'utf8')).padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  const buf = Buffer.from(input, 'utf8');
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Builds a spec-compliant VietQR / EMVCo (NAPAS IBFT 247) QR payload
 * compatible with all Vietnamese banking mobile applications.
 */
export function buildVietQrEmvPayload(params: {
  bankBin: string;
  accountNumber: string;
  amountVnd: number;
  transferContent: string;
}): string {
  const cleanBin = params.bankBin.replace(/\D/g, '').slice(0, 8);
  const cleanAcc = params.accountNumber.replace(/\s+/g, '').slice(0, 19);
  const cleanContent = params.transferContent
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .slice(0, 50);

  const bankAndAcc = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const merchantAccountInfo =
    tlv('00', 'A000000727') + tlv('01', bankAndAcc) + tlv('02', 'QRIBFTTA');

  const additionalData = cleanContent ? tlv('08', cleanContent) : '';

  const payloadWithoutCrc =
    tlv('00', '01') +
    tlv('01', params.amountVnd > 0 ? '12' : '11') +
    tlv('38', merchantAccountInfo) +
    tlv('53', '704') +
    (params.amountVnd > 0 ? tlv('54', String(Math.round(params.amountVnd))) : '') +
    tlv('58', 'VN') +
    (additionalData ? tlv('62', additionalData) : '') +
    '6304';

  const crc = crc16CcittFalse(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}

class VietQrEmvAdapter implements PaymentGatewayAdapter {
  code = 'vietqr_bank';

  async createPaymentIntent(params: {
    transactionCode: string;
    amountVnd: number;
    transferContent: string;
    bankConfig: BankTransferConfig;
  }): Promise<PaymentIntentResult> {
    if (params.amountVnd <= 0) {
      return {
        gateway: 'promo_zero_vnd',
        transactionCode: params.transactionCode,
        transferContent: params.transferContent,
        amountVnd: 0,
        bankConfig: params.bankConfig,
        qrDataUrl: '',
        emvPayload: '',
      };
    }

    const emvPayload = buildVietQrEmvPayload({
      bankBin: params.bankConfig.bankBin,
      accountNumber: params.bankConfig.bankAccountNumber,
      amountVnd: params.amountVnd,
      transferContent: params.transferContent,
    });

    const qrDataUrl = await QRCode.toDataURL(emvPayload, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F291E', light: '#FFFFFF' },
    });

    return {
      gateway: this.code,
      transactionCode: params.transactionCode,
      transferContent: params.transferContent,
      amountVnd: params.amountVnd,
      bankConfig: params.bankConfig,
      qrDataUrl,
      emvPayload,
    };
  }
}

export async function getBankTransferConfig(): Promise<BankTransferConfig> {
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.groupName, 'payment'));

  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));
  const bankName = map.get('bank_name') || '';
  const bankAccountNumber = map.get('bank_account_number') || '';
  const bankAccountName = map.get('bank_account_name') || '';
  const bankBin = map.get('bank_bin') || '';

  if (
    !bankName ||
    !bankAccountNumber ||
    !bankAccountName ||
    !/^\d{6,8}$/.test(bankBin) ||
    bankAccountNumber === '090123456789'
  ) {
    throw new Error('BANK_NOT_CONFIGURED');
  }

  return {
    bankName,
    bankAccountNumber,
    bankAccountName,
    bankBin,
  };
}

export function generateUniqueTransactionCode(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `GF${datePart}${randPart}`;
}

export const vietQrAdapter: PaymentGatewayAdapter = new VietQrEmvAdapter();
