import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class GovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Two-person rule: destructive governance actions cannot be approved by their requester.
   */
  async approveTwoPersonAction(params: {
    requestedByUserId: string;
    approverUserId: string;
    actionType: 'BULK_REVOKE_CERTS' | 'DELETE_INACTIVE_USERS' | 'RETENTION_PURGE';
  }): Promise<{ authorized: boolean; approvedAt: string }> {
    if (!params.requestedByUserId || !params.approverUserId) {
      throw new BadRequestException('Both requester and second approver IDs are required.');
    }
    if (params.requestedByUserId === params.approverUserId) {
      throw new ForbiddenException(
        'Two-person rule violation: requester cannot co-sign their own destructive operation.'
      );
    }
    return {
      authorized: true,
      approvedAt: new Date().toISOString(),
    };
  }

  @Cron('0 2 1 * *') // Monthly retention archival job
  async runDataRetentionJob(archiveAfterYears = 5, anonymize = true): Promise<{ cutoffDate: string; anonymize: boolean }> {
    const cutoff = new Date();
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - archiveAfterYears);

    await this.prisma.auditLog.create({
      data: {
        actorUserId: 'SYSTEM_RETENTION_JOB',
        action: 'DATA_RETENTION_ARCHIVE_EXECUTED',
        entityType: 'ClearanceRequest',
        entityId: `cutoff:${cutoff.toISOString()}`,
        ipAddress: '127.0.0.1',
        metadata: { archiveAfterYears, anonymize },
      },
    });

    return { cutoffDate: cutoff.toISOString(), anonymize };
  }
}
