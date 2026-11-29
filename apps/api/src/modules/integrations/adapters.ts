import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';

/**
 * ============================================================================
 * Phase 4 External System Adapters & Integration Guide
 * ============================================================================
 *
 * TELEBIRR / COMMERCIAL BANK INTEGRATION FIELD GUIDE
 * Do NOT guess provider payload formats; obtain these exact fields from your
 * official Telebirr Merchant Agreement & Ethio Telecom / Bank API Kit:
 *  1. TELEBIRR_APP_ID          - Merchant Fabric App ID
 *  2. TELEBIRR_APP_SECRET      - Fabric App Secret (stored encrypted via AES-256-GCM)
 *  3. TELEBIRR_MERCHANT_CODE   - University Short Code / Merchant ID
 *  4. TELEBIRR_PRIVATE_KEY     - RSA-SHA256 signing key for checkout order creation
 *  5. TELEBIRR_WEBHOOK_PUBKEY  - Provider public key / HMAC secret for callback verification
 *  6. TELEBIRR_NOTIFY_URL      - Public HTTPS callback URL (/api/v1/webhooks/payments/telebirr)
 */

export interface SisStudentDto {
  studentId: string;
  fullName: string;
  departmentCode: string;
  programType: 'REGULAR' | 'EXTENSION' | 'SUMMER';
  isDormResident: boolean;
  graduationEligible: boolean;
}

export interface SisAdapter {
  fetchStudents(academicYear: string): Promise<SisStudentDto[]>;
  fetchGraduationCandidates(academicYear: string): Promise<SisStudentDto[]>;
}

export interface PaymentCheckoutRequest {
  studentId: string;
  amountEtb: number;
  orderReference: string;
  returnUrl: string;
}

export interface PaymentGatewayAdapter {
  createCheckoutSession(req: PaymentCheckoutRequest): Promise<{ checkoutUrl: string; providerRef: string }>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean;
}

export interface SmsGatewayAdapter {
  sendSms(phoneE164: string, message: string): Promise<{ messageId: string; status: 'DELIVERED' | 'QUEUED' }>;
}

export interface OidcStaffAdapter {
  exchangeAuthCode(code: string, codeVerifier: string): Promise<{ email: string; staffId: string; role: string }>;
}

@Injectable()
export class StubSisRestAdapter implements SisAdapter {
  async fetchStudents(_academicYear: string): Promise<SisStudentDto[]> {
    return [
      {
        studentId: 'MWU/1420/14',
        fullName: 'Gemechu Kebede',
        departmentCode: 'CS',
        programType: 'REGULAR',
        isDormResident: true,
        graduationEligible: true,
      },
    ];
  }

  async fetchGraduationCandidates(academicYear: string): Promise<SisStudentDto[]> {
    const all = await this.fetchStudents(academicYear);
    return all.filter((s) => s.graduationEligible);
  }
}

@Injectable()
export class TelebirrStubPaymentAdapter implements PaymentGatewayAdapter {
  async createCheckoutSession(req: PaymentCheckoutRequest) {
    if (req.amountEtb <= 0) throw new BadRequestException('Amount must be positive.');
    return {
      checkoutUrl: `https://sandbox.ethiotelecom.et/telebirr/pay?ref=${encodeURIComponent(req.orderReference)}`,
      providerRef: `TB-${Date.now()}`,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
    if (!signatureHeader || !secret) return false;
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}

@Injectable()
export class EthioTelecomStubSmsAdapter implements SmsGatewayAdapter {
  async sendSms(phoneE164: string, _message: string) {
    if (!phoneE164.startsWith('+251')) {
      throw new BadRequestException('Phone must use Ethiopian E.164 format (+251...).');
    }
    return { messageId: `SMS-${Date.now()}`, status: 'DELIVERED' as const };
  }
}

@Injectable()
export class PaymentWebhookProcessor {
  private readonly processedKeys = new Set<string>();

  constructor(private readonly gateway: TelebirrStubPaymentAdapter) {}

  async handleWebhook(params: {
    rawBody: string;
    signatureHeader: string;
    idempotencyKey: string;
    webhookSecret: string;
    studentId: string;
    amountEtb: number;
    autoApproveFinance: boolean;
  }): Promise<{ accepted: boolean; duplicate: boolean; financeAutoApproved: boolean }> {
    const valid = this.gateway.verifyWebhookSignature(
      params.rawBody,
      params.signatureHeader,
      params.webhookSecret
    );
    if (!valid) {
      throw new UnauthorizedException('Invalid payment webhook signature.');
    }

    if (this.processedKeys.has(params.idempotencyKey)) {
      return { accepted: true, duplicate: true, financeAutoApproved: false };
    }
    this.processedKeys.add(params.idempotencyKey);

    return {
      accepted: true,
      duplicate: false,
      financeAutoApproved: params.autoApproveFinance && params.amountEtb > 0,
    };
  }
}

@Injectable()
export class TelegramBotService {
  private readonly linkCodes = new Map<string, { studentId: string; expiresAt: number }>();

  issueOneTimeCode(studentId: string): string {
    const code = `MWU-${Math.floor(100000 + Math.random() * 899999)}`;
    this.linkCodes.set(code, { studentId, expiresAt: Date.now() + 10 * 60 * 1000 });
    return code;
  }

  handleCommand(command: string, studentProgressSummary?: string): string {
    const normalized = command.trim().toLowerCase();
    if (normalized.startsWith('/status')) {
      // Never include PII or sensitive financial/disciplinary remarks in chat push messages
      return `${studentProgressSummary ?? 'Progress synced'}. View full details safely in the MWU Clearance web portal.`;
    }
    if (normalized.startsWith('/language')) {
      return 'Language updated. Available options: /language en | /language om | /language am';
    }
    return 'MWU Clearance Bot commands: /status, /language, /help';
  }
}
