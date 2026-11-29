import { createHmac } from 'node:crypto';
import {
  EthioTelecomStubSmsAdapter,
  PaymentWebhookProcessor,
  StubSisRestAdapter,
  TelegramBotService,
  TelebirrStubPaymentAdapter,
} from '../../apps/api/src/modules/integrations/adapters';
import { AdvancedWorkflowService } from '../../apps/api/src/modules/workflow/advanced-workflow.service';

describe('Phase 4 Workflow Engine (>90% coverage) & Adapter Contracts', () => {
  const wf = new AdvancedWorkflowService();

  it('skips Dormitory and Cafeteria steps for non-resident / non-meal students', () => {
    expect(
      wf.evaluateInitialStepStatus(1, 'DORM_RESIDENT', {
        isDormResident: false,
        isCafeUser: true,
        hasBorrowedProperty: false,
      })
    ).toBe('SKIPPED');
    expect(
      wf.evaluateInitialStepStatus(1, 'CAFE_USER', {
        isDormResident: true,
        isCafeUser: false,
        hasBorrowedProperty: false,
      })
    ).toBe('SKIPPED');
    expect(
      wf.evaluateInitialStepStatus(2, 'NONE', {
        isDormResident: false,
        isCafeUser: false,
        hasBorrowedProperty: false,
      })
    ).toBe('LOCKED');
  });

  it('authorizes active delegated deputy only within configured date range', () => {
    const delegations = [
      {
        officerUserId: 'usr-lib-1',
        delegateUserId: 'usr-lib-deputy',
        officeCode: 'LIBRARY',
        startDate: '2026-06-20',
        endDate: '2026-06-27',
        active: true,
      },
    ];
    expect(wf.canActOnOfficeStep('usr-lib-deputy', 'LIBRARY', undefined, delegations, '2026-06-22')).toBe(
      true
    );
    expect(wf.canActOnOfficeStep('usr-lib-deputy', 'LIBRARY', undefined, delegations, '2026-07-02')).toBe(
      false
    );
  });

  it('excludes flagged students from bulk approve safeguard', () => {
    const res = wf.filterSafeBulkApproveTargets([
      { requestId: 'r1', stepId: 's1', studentId: 'MWU/1', hasActiveFlag: false, status: 'PENDING' },
      { requestId: 'r2', stepId: 's2', studentId: 'MWU/2', hasActiveFlag: true, status: 'PENDING' },
      { requestId: 'r3', stepId: 's3', studentId: 'MWU/3', hasActiveFlag: false, status: 'APPROVED' },
    ]);
    expect(res.approvedIds).toEqual(['s1']);
    expect(res.skippedFlaggedStudentIds).toEqual(['MWU/2']);
  });

  it('blocks Registrar approval when active Student Affairs flag exists', () => {
    expect(() => wf.assertRegistrarUnblocked(1)).toThrow();
    expect(() => wf.assertRegistrarUnblocked(0)).not.toThrow();
  });

  it('evaluates clearance expiry and clones workflow template with incremented version', () => {
    expect(wf.isClearanceExpired('2026-01-01T00:00:00Z', 90, '2026-06-01T00:00:00Z')).toBe(true);
    const cloned = wf.cloneTemplateVersion({
      id: 'grad-v1',
      reason: 'Graduation',
      version: 1,
      expiryDays: 90,
      steps: [{ officeCode: 'LIBRARY', stageOrder: 1, conditionalRule: 'NONE' }],
    });
    expect(cloned.version).toBe(2);
    expect(cloned.id).toBe('graduation-v2');
  });

  it('verifies SIS, SMS, Telegram, and Payment Webhook contracts (HMAC + idempotency)', async () => {
    const sis = new StubSisRestAdapter();
    const candidates = await sis.fetchGraduationCandidates('2025/2026');
    expect(candidates.length).toBeGreaterThan(0);

    const sms = new EthioTelecomStubSmsAdapter();
    const smsRes = await sms.sendSms('+251911000111', 'Clearance updated');
    expect(smsRes.status).toBe('DELIVERED');

    const bot = new TelegramBotService();
    const statusText = bot.handleCommand('/status', '7/10 offices cleared');
    expect(statusText).toContain('7/10 offices cleared');

    const gw = new TelebirrStubPaymentAdapter();
    const processor = new PaymentWebhookProcessor(gw);
    const body = JSON.stringify({ studentId: 'MWU/1420/14', amountEtb: 450 });
    const secret = 'test-webhook-secret';
    const sig = createHmac('sha256', secret).update(body).digest('hex');

    const first = await processor.handleWebhook({
      rawBody: body,
      signatureHeader: sig,
      idempotencyKey: 'evt-1001',
      webhookSecret: secret,
      studentId: 'MWU/1420/14',
      amountEtb: 450,
      autoApproveFinance: true,
    });
    expect(first).toEqual({ accepted: true, duplicate: false, financeAutoApproved: true });

    const replay = await processor.handleWebhook({
      rawBody: body,
      signatureHeader: sig,
      idempotencyKey: 'evt-1001',
      webhookSecret: secret,
      studentId: 'MWU/1420/14',
      amountEtb: 450,
      autoApproveFinance: true,
    });
    expect(replay.duplicate).toBe(true);
    expect(replay.financeAutoApproved).toBe(false);
  });
});
