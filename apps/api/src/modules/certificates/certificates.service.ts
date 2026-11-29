import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { PrismaService } from '../../prisma/prisma.service';
import { FieldEncryptionService } from '../../common/crypto/field-encryption.service';

export interface PublicVerificationResponse {
  serialNumber: string;
  studentName: string;
  program: string;
  issueDate: string;
  status: 'VALID' | 'REVOKED' | 'EXPIRED';
  revocationReason?: string;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: FieldEncryptionService,
    @InjectQueue('certificates') private readonly certQueue: Queue
  ) {}

  /**
   * Enforces server-side: only Registrar can issue, and ONLY when every non-skipped step is APPROVED.
   */
  async issueCertificate(requestId: string, registrarUserId: string, ipAddress: string) {
    const request = await this.prisma.clearanceRequest.findUnique({
      where: { id: requestId },
      include: {
        student: { include: { user: true, faculty: true, department: true } },
        clearanceType: true,
        academicYear: true,
        steps: { include: { office: true }, orderBy: { stageOrder: 'asc' } },
        certificate: true,
      },
    });

    if (!request || request.deletedAt) {
      throw new NotFoundException('Clearance request not found.');
    }

    if (request.certificate) {
      return request.certificate;
    }

    const unapproved = request.steps.filter(
      (s) => s.status !== 'APPROVED' && s.status !== 'SKIPPED'
    );
    if (unapproved.length > 0) {
      throw new BadRequestException(
        `Cannot issue certificate: ${unapproved.length} office step(s) are not yet approved.`
      );
    }

    const year = new Date().getUTCFullYear();
    const count = await this.prisma.certificate.count();
    const serialNumber = `MWU-CLR-${year}-${String(count + 1).padStart(6, '0')}`;
    const verificationToken = this.cryptoService.signCertificateToken(serialNumber, request.id);

    const cert = await this.prisma.$transaction(async (tx) => {
      const created = await tx.certificate.create({
        data: {
          clearanceRequestId: request.id,
          serialNumber,
          verificationToken,
          digitalSignature: verificationToken,
          pdfStorageKey: `certificates/${year}/${serialNumber}.pdf`,
          issuedByUserId: registrarUserId,
          status: 'VALID',
        },
      });

      await tx.clearanceRequest.update({
        where: { id: request.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: registrarUserId,
          actorRole: 'REGISTRAR',
          action: 'CERTIFICATE_ISSUED',
          entityType: 'Certificate',
          entityId: created.id,
          ipAddress,
          afterState: { serialNumber, requestId: request.id },
        },
      });

      return created;
    });

    // Enqueue async PDF + QR generation and student notification
    await this.certQueue.add(
      'generate-pdf',
      { certificateId: cert.id },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 } }
    );

    return cert;
  }

  /**
   * Generates tamper-evident PDF with QR verification URL and computes SHA-256 digest.
   */
  async renderAndStorePdf(certificateId: string): Promise<{ pdfBuffer: Buffer; sha256: string }> {
    const cert = await this.prisma.certificate.findUniqueOrThrow({
      where: { id: certificateId },
      include: {
        issuedBy: true,
        clearanceRequest: {
          include: {
            student: { include: { user: true, faculty: true, department: true } },
            clearanceType: true,
            academicYear: true,
            steps: { include: { office: true }, orderBy: { stageOrder: 'asc' } },
          },
        },
      },
    });

    const appUrl = process.env.APP_URL || 'https://clearance.mwu.edu.et';
    const verifyUrl = `${appUrl}/verify/${encodeURIComponent(cert.verificationToken)}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 });

    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const req = cert.clearanceRequest;
      const stu = req.student;

      doc.fontSize(16).fillColor('#0B3C7A').text('MADDA WALABU UNIVERSITY', { align: 'center' });
      doc.fontSize(10).fillColor('#475569').text('Bale Robe, Oromia, Ethiopia · Office of the University Registrar', { align: 'center' });
      doc.moveDown(0.8);
      doc.fontSize(14).fillColor('#0F172A').text('OFFICIAL STUDENT CLEARANCE CERTIFICATE', { align: 'center' });
      doc.moveDown(1);

      doc.fontSize(10).text(`Serial Number: ${cert.serialNumber}`);
      doc.text(`Student Full Name: ${stu.user.fullName}`);
      doc.text(`Student ID: ${stu.studentIdNo}`);
      doc.text(`Faculty / College: ${stu.faculty.nameEn}`);
      doc.text(`Department: ${stu.department.nameEn}`);
      doc.text(`Program Type: ${stu.programType}`);
      doc.text(`Clearance Reason: ${req.clearanceType.nameEn}`);
      doc.text(`Academic Year: ${req.academicYear.code}`);
      doc.text(`Issued Date: ${cert.issuedAt.toISOString().slice(0, 10)}`);
      doc.moveDown(1);

      doc.fontSize(11).fillColor('#0B3C7A').text('Cleared University Offices:');
      doc.moveDown(0.4);
      for (const step of req.steps) {
        if (step.status === 'SKIPPED') continue;
        const dateStr = step.reviewedAt ? step.reviewedAt.toISOString().slice(0, 10) : '—';
        doc.fontSize(9.5).fillColor('#0F172A').text(`• ${step.office.nameEn}: APPROVED (${dateStr})`);
      }

      doc.moveDown(1.2);
      doc.fontSize(10).text(`Authorized Signatory: ${cert.issuedBy.fullName}`);
      doc.image(Buffer.from(qrDataUrl.split(',')[1], 'base64'), doc.page.width - 150, doc.y - 45, { width: 92 });
      doc.fontSize(8).fillColor('#64748B').text(`Verify online: ${verifyUrl}`);
      doc.end();
    });

    const sha256 = createHash('sha256').update(pdfBuffer).digest('hex');

    await this.prisma.certificate.update({
      where: { id: cert.id },
      data: { digitalSignature: `sha256:${sha256}` },
    });

    return { pdfBuffer, sha256 };
  }

  /**
   * Public unauthenticated verification endpoint returning ONLY minimal fields.
   */
  async verifyPublicToken(tokenOrSerial: string): Promise<PublicVerificationResponse> {
    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [{ verificationToken: tokenOrSerial }, { serialNumber: tokenOrSerial }],
      },
      include: {
        clearanceRequest: {
          include: {
            student: { include: { user: true, department: true } },
          },
        },
      },
    });

    if (!cert) {
      throw new NotFoundException('Certificate not found.');
    }

    await this.prisma.certificate.update({
      where: { id: cert.id },
      data: { verificationCount: { increment: 1 }, lastVerifiedAt: new Date() },
    });

    const stu = cert.clearanceRequest.student;
    return {
      serialNumber: cert.serialNumber,
      studentName: stu.user.fullName,
      program: `${stu.department.nameEn} (${stu.programType})`,
      issueDate: cert.issuedAt.toISOString(),
      status: cert.status,
      ...(cert.status === 'REVOKED' && cert.revocationReason
        ? { revocationReason: cert.revocationReason }
        : {}),
    };
  }

  async revokeCertificate(
    serialNumber: string,
    reason: string,
    actorUserId: string,
    actorRole: string,
    ipAddress: string
  ) {
    if (!reason.trim()) {
      throw new BadRequestException('A revocation reason is mandatory.');
    }

    const updated = await this.prisma.certificate.update({
      where: { serialNumber },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedByUserId: actorUserId,
        revocationReason: reason.trim(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        actorRole,
        action: 'CERTIFICATE_REVOKED',
        entityType: 'Certificate',
        entityId: updated.id,
        ipAddress,
        afterState: { serialNumber, reason: reason.trim() },
      },
    });

    return updated;
  }

  async recordDownloadOrReissue(
    certificateId: string,
    userId: string,
    role: string,
    action: 'CERTIFICATE_DOWNLOADED' | 'CERTIFICATE_REISSUED',
    ipAddress: string
  ) {
    const cert = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
      include: { clearanceRequest: { include: { student: true } } },
    });
    if (!cert) throw new NotFoundException('Certificate not found.');

    if (role === 'STUDENT' && cert.clearanceRequest.student.userId !== userId) {
      throw new ForbiddenException('You may only download your own certificate.');
    }

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        actorRole: role,
        action,
        entityType: 'Certificate',
        entityId: cert.id,
        ipAddress,
      },
    });

    if (action === 'CERTIFICATE_REISSUED') {
      await this.certQueue.add('generate-pdf', { certificateId: cert.id });
    }

    return cert;
  }
}
