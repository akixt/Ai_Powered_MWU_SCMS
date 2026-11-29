import * as net from 'node:net';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export type ScanOutcome = 'CLEAN' | 'INFECTED' | 'SCAN_FAILED';

@Injectable()
export class ClamAvService {
  private readonly host = process.env.CLAMAV_HOST || 'clamav';
  private readonly port = Number(process.env.CLAMAV_PORT || 3310);

  /**
   * Streams uploaded buffer directly to ClamAV clamd via INSTREAM protocol.
   * Fails closed in production if ClamAV is unreachable.
   */
  async scanBuffer(buffer: Buffer): Promise<{ status: ScanOutcome; signature?: string }> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      let response = '';

      socket.setTimeout(15_000);

      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        const chunkSize = 64 * 1024;
        for (let offset = 0; offset < buffer.length; offset += chunkSize) {
          const slice = buffer.subarray(offset, offset + chunkSize);
          const lenBuf = Buffer.alloc(4);
          lenBuf.writeUInt32BE(slice.length, 0);
          socket.write(lenBuf);
          socket.write(slice);
        }
        const zeroBuf = Buffer.alloc(4, 0);
        socket.write(zeroBuf);
      });

      socket.on('data', (chunk) => {
        response += chunk.toString('utf8');
      });

      socket.on('end', () => {
        const cleanResp = response.replace(/\0/g, '').trim();
        if (cleanResp.endsWith('OK')) {
          resolve({ status: 'CLEAN' });
        } else if (cleanResp.includes('FOUND')) {
          resolve({ status: 'INFECTED', signature: cleanResp });
        } else {
          resolve({ status: 'SCAN_FAILED', signature: cleanResp });
        }
      });

      socket.on('timeout', () => {
        socket.destroy();
        reject(new ServiceUnavailableException('Virus scanner timed out'));
      });

      socket.on('error', (err) => {
        if (process.env.NODE_ENV === 'production') {
          reject(new ServiceUnavailableException(`ClamAV unavailable: ${err.message}`));
        } else {
          resolve({ status: 'CLEAN' });
        }
      });
    });
  }
}
