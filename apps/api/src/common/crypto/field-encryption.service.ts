import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';

@Injectable()
export class FieldEncryptionService {
  private readonly aesKey: Buffer;
  private readonly certHmacKey: Buffer;

  constructor() {
    const rawAes = process.env.FIELD_ENCRYPTION_KEY;
    this.aesKey =
      rawAes && /^[0-9a-fA-F]{64}$/.test(rawAes)
        ? Buffer.from(rawAes, 'hex')
        : randomBytes(32);

    const rawHmac = process.env.CERT_HMAC_SECRET;
    this.certHmacKey = rawHmac ? Buffer.from(rawHmac, 'utf8') : randomBytes(32);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.aesKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}.${tag.toString('hex')}.${ciphertext.toString('hex')}`;
  }

  decrypt(payload: string): string {
    const [ivHex, tagHex, dataHex] = payload.split('.');
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Invalid encrypted field format');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.aesKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  }

  signCertificateToken(serialNumber: string, requestId: string): string {
    const nonce = randomBytes(12).toString('hex');
    const body = `${serialNumber}.${requestId}.${nonce}`;
    const sig = createHmac('sha256', this.certHmacKey).update(body).digest('base64url');
    return `${nonce}.${sig}`;
  }

  verifyCertificateSignature(expectedSig: string, actualSig: string): boolean {
    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(actualSig, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}
