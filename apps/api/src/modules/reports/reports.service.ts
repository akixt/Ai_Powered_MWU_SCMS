import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Cron } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface ReportRequesterScope {
  userId: string;
  role: 'SUPER_ADMIN' | 'REGISTRAR' | 'COLLEGE_DEAN' | 'DEPARTMENT_HEAD' | 'CLEARANCE_OFFICER';
  facultyId?: string;
  departmentId?: string;
  officeId?: string;
  ipAddress: string;
}

export type BackendReportType =
  | 'graduation-list'
  | 'outstanding-per-office'
  | 'rejected-requests'
  | 'sla-breaches'
  | 'certificate-register'
  | 'revoked-certificates'
  | 'audit-extract';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @InjectQueue('reports') private readonly reportsQueue: Queue
  ) {}

  /**
   * Enforces strict institutional data scope:
   * Dean -> college only, Dept Head -> department only, Officer -> office only.
   */
  private buildScopeWhere(scope: ReportRequesterScope) {
    if (scope.role === 'SUPER_ADMIN' || scope.role === 'REGISTRAR') {
      return {};
    }
    if (scope.role === 'COLLEGE_DEAN') {
      if (!scope.facultyId) throw new ForbiddenException('College scope missing.');
      return { student: { facultyId: scope.facultyId } };
    }
    if (scope.role === 'DEPARTMENT_HEAD') {
      if (!scope.departmentId) throw new ForbiddenException('Department scope missing.');
      return { student: { departmentId: scope.departmentId } };
    }
    if (scope.role === 'CLEARANCE_OFFICER') {
      if (!scope.officeId) throw new ForbiddenException('Office scope missing.');
      return { steps: { some: { officeId: scope.officeId } } };
    }
    throw new ForbiddenException('Unauthorized report scope.');
  }

  async queueReportExport(
    reportType: BackendReportType,
    format: 'pdf' | 'xlsx' | 'csv',
    scope: ReportRequesterScope
  ) {
    this.buildScopeWhere(scope);

    const job = await this.reportsQueue.add(
      'generate-report',
      { reportType, format, scope },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 } }
    );

    await this.prisma.auditLog.create({
      data: {
        actorUserId: scope.userId,
        action: 'REPORT_EXPORT_REQUESTED',
        entityType: 'Report',
        entityId: `${reportType}:${format}`,
        ipAddress: scope.ipAddress,
        metadata: { jobId: job.id, role: scope.role },
      },
    });

    return { jobId: job.id, status: 'QUEUED' };
  }

  async renderBrandedPdfBuffer(title: string, headers: string[], rows: string[][]): Promise<Buffer> {
    return new Promise((resolve) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      doc.fillColor('#0B3C7A').fontSize(14).text('MADDA WALABU UNIVERSITY');
      doc.fillColor('#1E8E5A').fontSize(10).text('Office of the Registrar · Official Clearance Report');
      doc.moveDown(0.5);
      doc.fillColor('#111827').fontSize(12).text(title);
      doc.fontSize(8).fillColor('#6B7280').text(`Generated: ${new Date().toISOString()}`);
      doc.moveDown();

      doc.fontSize(9).fillColor('#0B3C7A').text(headers.join('  |  '));
      doc.moveDown(0.3);
      doc.fillColor('#111827').fontSize(8);
      for (const row of rows.slice(0, 250)) {
        doc.text(row.join('  |  '));
      }
      doc.end();
    });
  }

  @Cron('0 7 * * 1') // Mondays at 07:00 EAT
  async sendWeeklyExecutiveDigest(): Promise<void> {
    const recipients = await this.prisma.user.findMany({
      where: { role: { in: ['REGISTRAR', 'COLLEGE_DEAN'] }, isActive: true },
      select: { id: true, email: true, fullName: true },
    });

    for (const r of recipients) {
      await this.notifications.notifyUser({
        userId: r.id,
        email: r.email,
        locale: 'en',
        title: 'Weekly MWU Clearance Executive Summary',
        body: `Dear ${r.fullName}, your weekly college/university clearance SLA summary is ready in the Reports console.`,
      });
    }
  }
}
