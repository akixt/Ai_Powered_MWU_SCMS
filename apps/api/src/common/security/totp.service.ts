import { createHmac, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

@Injectable()
export class TotpService {
  generateSecret(): string {
    const bytes = randomBytes(20);
    let bits = '';
    for (const b of bytes) bits += b.toString(2).padStart(8, '0');
    let secret = '';
    for (let i = 0; i + 5 <= bits.length; i += 5) {
      secret += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
    }
    return secret;
  }

  verifyCode(secretBase32: string, code: string, windowSteps = 1): boolean {
    if (!/^\d{6}$/.test(code)) return false;
    const nowStep = Math.floor(Date.now() / 30_000);
    for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
      if (this.hotp(secretBase32, nowStep + offset) === code) {
        return true;
      }
    }
    return false;
  }

  assertStaffTwoFactor(secretBase32: string | null, code?: string): void {
    if (!secretBase32) return;
    if (!code || !this.verifyCode(secretBase32, code)) {
      throw new UnauthorizedException('Invalid or missing 2FA verification code.');
    }
  }

  private hotp(secretBase32: string, counter: number): string {
    const key = this.base32ToBuffer(secretBase32);
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter));
    const hmac = createHmac('sha1', key).update(msg).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binCode =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(binCode % 1_000_000).padStart(6, '0');
  }

  private base32ToBuffer(str: string): Buffer {
    const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = '';
    for (const ch of clean) {
      bits += BASE32_ALPHABET.indexOf(ch).toString(2).padStart(5, '0');
    }
    const bytes: number[] = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      bytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    return Buffer.from(bytes);
  }
}
