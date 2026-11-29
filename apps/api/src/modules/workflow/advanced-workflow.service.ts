import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';

export interface StepConditionalContext {
  isDormResident: boolean;
  isCafeUser: boolean;
  hasBorrowedProperty: boolean;
}

export interface BulkCandidate {
  requestId: string;
  stepId: string;
  studentId: string;
  hasActiveFlag: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED' | 'LOCKED' | 'SKIPPED';
}

export interface DelegationRule {
  officerUserId: string;
  delegateUserId: string;
  officeCode: string;
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface WorkflowTemplateInput {
  id: string;
  reason: string;
  version: number;
  expiryDays: number;
  steps: Array<{
    officeCode: string;
    stageOrder: number;
    conditionalRule: 'NONE' | 'DORM_RESIDENT' | 'CAFE_USER' | 'BORROWED_PROPERTY';
  }>;
}

@Injectable()
export class AdvancedWorkflowService {
  /**
   * Evaluates conditional steps (e.g., non-resident students automatically skip Dormitory).
   */
  evaluateInitialStepStatus(
    stageOrder: number,
    rule: 'NONE' | 'DORM_RESIDENT' | 'CAFE_USER' | 'BORROWED_PROPERTY',
    ctx: StepConditionalContext
  ): 'PENDING' | 'LOCKED' | 'SKIPPED' {
    if (rule === 'DORM_RESIDENT' && !ctx.isDormResident) return 'SKIPPED';
    if (rule === 'CAFE_USER' && !ctx.isCafeUser) return 'SKIPPED';
    if (rule === 'BORROWED_PROPERTY' && !ctx.hasBorrowedProperty) return 'SKIPPED';
    return stageOrder === 1 ? 'PENDING' : 'LOCKED';
  }

  /**
   * Resolves whether an acting deputy holds an active delegation within date bounds.
   */
  canActOnOfficeStep(
    actingUserId: string,
    assignedOfficeCode: string,
    directOfficeCode: string | undefined,
    delegations: DelegationRule[],
    todayIso: string
  ): boolean {
    if (directOfficeCode === assignedOfficeCode) return true;
    const today = todayIso.slice(0, 10);
    return delegations.some(
      (d) =>
        d.active &&
        d.delegateUserId === actingUserId &&
        d.officeCode === assignedOfficeCode &&
        d.startDate <= today &&
        d.endDate >= today
    );
  }

  /**
   * Safeguarded bulk approve: rejects any candidate carrying an active flag or non-Pending state.
   */
  filterSafeBulkApproveTargets(candidates: BulkCandidate[]): {
    approvedIds: string[];
    skippedFlaggedStudentIds: string[];
  } {
    const approvedIds: string[] = [];
    const skippedFlaggedStudentIds: string[] = [];

    for (const c of candidates) {
      if (c.status !== 'PENDING') continue;
      if (c.hasActiveFlag) {
        skippedFlaggedStudentIds.push(c.studentId);
        continue;
      }
      approvedIds.push(c.stepId);
    }

    return { approvedIds, skippedFlaggedStudentIds };
  }

  /**
   * Blocks Registrar final approval if Student Affairs has an active blacklist/flag on the student.
   */
  assertRegistrarUnblocked(activeFlagsCount: number): void {
    if (activeFlagsCount > 0) {
      throw new ForbiddenException(
        'Registrar final clearance is blocked by an active Student Affairs flag.'
      );
    }
  }

  /**
   * Evaluates expiry & readmission re-clearance rule.
   */
  isClearanceExpired(issuedAtIso: string, expiryDays: number, nowIso: string): boolean {
    const issued = new Date(issuedAtIso).getTime();
    const now = new Date(nowIso).getTime();
    if (Number.isNaN(issued) || Number.isNaN(now)) {
      throw new BadRequestException('Invalid date format.');
    }
    return now - issued > expiryDays * 24 * 60 * 60 * 1000;
  }

  /**
   * Clones a workflow template into an incremented immutable version.
   */
  cloneTemplateVersion(source: WorkflowTemplateInput): WorkflowTemplateInput {
    return {
      ...source,
      id: `${source.reason.toLowerCase()}-v${source.version + 1}`,
      version: source.version + 1,
      steps: source.steps.map((s) => ({ ...s })),
    };
  }
}
