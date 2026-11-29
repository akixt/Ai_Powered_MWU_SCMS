import { PaymentWebhookProcessor, TelebirrStubPaymentAdapter } from '../../apps/api/src/modules/integrations/adapters';
import { GovernanceService } from '../../apps/api/src/modules/governance/governance.service';
import { ReportsService } from '../../apps/api/src/modules/reports/reports.service';

describe('Phase 4 Security Regression Suite (IDOR, Privilege Escalation, Webhook Tampering)', () => {
  it('blocks College Dean from exporting reports without matching college scope (IDOR defense)', async () => {
    const reports = new ReportsService({} as never, {} as never, { add: jest.fn() } as never);
    await expect(
      reports.queueReportExport('graduation-list', 'csv', {
        userId: 'dean-1',
        role: 'COLLEGE_DEAN',
        facultyId: undefined,
        ipAddress: '10.14.20.1',
      })
    ).rejects.toThrow();
  });

  it('rejects self-approval under the Two-Person Rule for destructive governance operations', async () => {
    const gov = new GovernanceService({} as never);
    await expect(
      gov.approveTwoPersonAction({
        requestedByUserId: 'admin-1',
        approverUserId: 'admin-1',
        actionType: 'BULK_REVOKE_CERTS',
      })
    ).rejects.toThrow(/Two-person rule violation/);

    const ok = await gov.approveTwoPersonAction({
      requestedByUserId: 'admin-1',
      approverUserId: 'registrar-2',
      actionType: 'BULK_REVOKE_CERTS',
    });
    expect(ok.authorized).toBe(true);
  });

  it('rejects forged payment webhook signatures before touching Finance step', async () => {
    const processor = new PaymentWebhookProcessor(new TelebirrStubPaymentAdapter());
    await expect(
      processor.handleWebhook({
        rawBody: '{"studentId":"MWU/1420/14","amountEtb":450}',
        signatureHeader: 'forged-hex-signature',
        idempotencyKey: 'evt-forged',
        webhookSecret: 'real-secret',
        studentId: 'MWU/1420/14',
        amountEtb: 450,
        autoApproveFinance: true,
      })
    ).rejects.toThrow(/Invalid payment webhook signature/);
  });
});
