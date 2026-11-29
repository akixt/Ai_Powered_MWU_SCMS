import { INITIAL_CERTIFICATES, MWU_OFFICES } from '../data/mockClearance';
import type {
  AccessReviewEntry,
  AdminAnalyticsData,
  AdminAnalyticsFilter,
  AuthUser,
  ClearanceReason,
  ClearanceRequest,
  DataRetentionPolicy,
  ExportFormat,
  ExportJob,
  GovernanceApprovalRequest,
  IntegrationConfig,
  IntegrationId,
  OfficerDelegation,
  ReportType,
  SisDiffRecord,
  SmsDeliveryLog,
  StudentFeeRecord,
  StudentFlag,
  WorkflowTemplateVersion,
} from '../types/clearance';
import { clearanceApi } from './api';

const P4_KEYS = {
  INTEGRATIONS: 'mwu_scms_p4_integrations_v1',
  SIS_DIFFS: 'mwu_scms_p4_sis_diffs_v1',
  FEE_BALANCES: 'mwu_scms_p4_fees_v1',
  SMS_LOGS: 'mwu_scms_p4_sms_logs_v1',
  DELEGATIONS: 'mwu_scms_p4_delegations_v1',
  FLAGS: 'mwu_scms_p4_flags_v1',
  TEMPLATES: 'mwu_scms_p4_templates_v1',
  GOVERNANCE: 'mwu_scms_p4_governance_v1',
  RETENTION: 'mwu_scms_p4_retention_v1',
  EXPORT_JOBS: 'mwu_scms_p4_exports_v1',
  CONSENT_PREFIX: 'mwu_scms_privacy_consent_',
  TOUR_PREFIX: 'mwu_scms_tour_seen_',
};

function readP4<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeP4<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_INTEGRATIONS: IntegrationConfig[] = [
  {
    id: 'sis',
    name: 'MWU Student Information System (SIS)',
    description: 'Nightly REST roster sync & graduation candidate reconciliation with diff review.',
    enabled: true,
    endpointUrl: 'https://sis.mwu.edu.et/api/v2/students',
    hasEncryptedCredentials: true,
    maskedKeyHint: 'AES-256-GCM •••• 9f41',
    lastSyncAt: '2026-06-17T02:00:00Z',
    lastSyncStatus: 'Healthy',
    mode: 'REST + CSV Import',
  },
  {
    id: 'telebirr',
    name: 'Telebirr / Commercial Bank Payment Adapter',
    description: 'Outstanding balance settlement webhook (HMAC-SHA256 + idempotency key).',
    enabled: true,
    endpointUrl: 'https://payments.mwu.edu.et/webhooks/telebirr',
    hasEncryptedCredentials: true,
    maskedKeyHint: 'AES-256-GCM •••• b7c2',
    lastSyncAt: '2026-06-17T08:40:00Z',
    lastSyncStatus: 'Healthy',
    autoApproveOnPayment: true,
    mode: 'Sandbox Adapter (Stub)',
  },
  {
    id: 'telegram',
    name: 'MWU Clearance Telegram Bot (@MWUClearanceBot)',
    description: 'One-time code linking, /status, /help, /language, and real-time step alerts.',
    enabled: true,
    endpointUrl: 'https://api.telegram.org/bot<sealed>',
    hasEncryptedCredentials: true,
    maskedKeyHint: 'AES-256-GCM •••• 31a8',
    lastSyncAt: '2026-06-17T09:12:00Z',
    lastSyncStatus: 'Healthy',
    mode: 'Webhook Adapter',
  },
  {
    id: 'sms',
    name: 'Ethio Telecom Local SMS Gateway',
    description: 'SMS delivery adapter for urgent rejections and Registrar certificate issuance.',
    enabled: true,
    endpointUrl: 'https://sms-gateway.ethiotelecom.et/v1/messages',
    hasEncryptedCredentials: true,
    maskedKeyHint: 'AES-256-GCM •••• 52e0',
    lastSyncAt: '2026-06-17T07:55:00Z',
    lastSyncStatus: 'Healthy',
    mode: 'Local Gateway Stub',
  },
  {
    id: 'oidc',
    name: 'University Staff OIDC Single Sign-On',
    description: 'Optional OpenID Connect SSO for Officers, Deans, Registrars, and ICT Admins.',
    enabled: false,
    endpointUrl: 'https://sso.mwu.edu.et/realms/mwu/.well-known/openid-configuration',
    hasEncryptedCredentials: false,
    maskedKeyHint: 'Not configured',
    lastSyncAt: 'Never',
    lastSyncStatus: 'Not Tested',
    mode: 'OIDC PKCE Adapter',
  },
];

const DEFAULT_SIS_DIFFS: SisDiffRecord[] = [
  {
    id: 'diff-1',
    studentId: 'MWU/1420/14',
    fullName: 'Gemechu Kebede',
    field: 'graduationEligible',
    currentValue: 'Pending Senate Check',
    incomingValue: 'Cleared for July 2026 Graduation',
    status: 'Pending',
  },
  {
    id: 'diff-2',
    studentId: 'MWU/1984/14',
    fullName: 'Sara Mohammed',
    field: 'isDormResident',
    currentValue: 'true (Block B)',
    incomingValue: 'false (Off-Campus)',
    status: 'Pending',
  },
];

const DEFAULT_FEES: StudentFeeRecord[] = [
  {
    studentId: 'MWU/1420/14',
    studentName: 'Gemechu Kebede',
    balanceEtb: 450,
    description: 'Cost-sharing graduation processing & library late fee',
    status: 'Outstanding',
    updatedAt: '2026-06-16T10:20:00Z',
  },
  {
    studentId: 'MWU/0891/13',
    studentName: 'Bontu Tadesse',
    balanceEtb: 0,
    description: 'Cleared zero balance',
    status: 'Paid',
    paymentReference: 'TB-2026-881204',
    updatedAt: '2026-06-08T15:10:00Z',
  },
];

const DEFAULT_SMS_LOGS: SmsDeliveryLog[] = [
  {
    id: 'sms-1',
    recipientMasked: '+251 911 *** 842',
    template: 'STEP_ACTION_REQUIRED (Library)',
    provider: 'EthioTelecom BulkSMS',
    status: 'Delivered',
    sentAt: '2026-06-15T10:31:00Z',
  },
  {
    id: 'sms-2',
    recipientMasked: '+251 922 *** 119',
    template: 'CERTIFICATE_ISSUED (MWU-CERT-2026-8F4A21C)',
    provider: 'EthioTelecom BulkSMS',
    status: 'Delivered',
    sentAt: '2026-06-09T11:32:00Z',
  },
];

const DEFAULT_DELEGATIONS: OfficerDelegation[] = [
  {
    id: 'del-1',
    officerUsername: 'LIB-001',
    officerName: 'Selamawit Bekele',
    delegateUsername: 'LIB-002',
    delegateName: 'Mekdes Alemu (Deputy Librarian)',
    officeCode: 'LIBRARY',
    startDate: '2026-06-20',
    endDate: '2026-06-27',
    active: true,
  },
];

const DEFAULT_FLAGS: StudentFlag[] = [
  {
    id: 'flg-1',
    studentId: 'MWU/1772/14',
    studentName: 'Biruk Tesfaye',
    reason: 'Unresolved laboratory equipment handover dispute (Chemistry Dept)',
    flaggedBy: 'Kedir Mohammed (Student Affairs)',
    active: true,
    createdAt: '2026-06-14T11:00:00Z',
  },
];

const DEFAULT_TEMPLATES: WorkflowTemplateVersion[] = [
  {
    id: 'tpl-grad-v2',
    reason: 'Graduation',
    version: 2,
    active: true,
    expiryDays: 90,
    createdAt: '2026-05-01T08:00:00Z',
    createdBy: 'Tadesse Feyisa (Super Admin)',
    steps: MWU_OFFICES.map((o) => ({
      code: o.code,
      name: o.name.en,
      stage: o.stageOrder,
      conditionalRule:
        o.code === 'DORMITORY'
          ? 'DORM_RESIDENT'
          : o.code === 'CAFETERIA'
          ? 'CAFE_USER'
          : o.code === 'PROPERTY_STORE'
          ? 'BORROWED_PROPERTY'
          : 'NONE',
    })),
  },
  {
    id: 'tpl-trans-v1',
    reason: 'Transfer',
    version: 1,
    active: true,
    expiryDays: 60,
    createdAt: '2026-01-10T08:00:00Z',
    createdBy: 'Tadesse Feyisa (Super Admin)',
    steps: MWU_OFFICES.map((o) => ({
      code: o.code,
      name: o.name.en,
      stage: o.stageOrder,
      conditionalRule: o.code === 'DORMITORY' ? 'DORM_RESIDENT' : 'NONE',
    })),
  },
];

const DEFAULT_GOVERNANCE: GovernanceApprovalRequest[] = [
  {
    id: 'gov-1',
    actionType: 'DELETE_INACTIVE_USERS',
    summary: 'Archive & remove 14 graduated student accounts inactive > 730 days',
    requestedBy: 'Tadesse Feyisa',
    requestedAt: '2026-06-16T14:00:00Z',
    status: 'Pending Second Approval',
  },
];

const DEFAULT_RETENTION: DataRetentionPolicy = {
  archiveAfterYears: 5,
  anonymizeAfterArchive: true,
  lastRunAt: '2026-06-01T01:00:00Z',
  archivedRecordsCount: 1240,
};

export const phase4Api = {
  async getFilteredAnalytics(filter: AdminAnalyticsFilter): Promise<AdminAnalyticsData> {
    const base = await clearanceApi.getAdminAnalytics();
    let multiplier = 1;
    if (filter.faculty !== 'ALL') multiplier *= 0.34;
    if (filter.department !== 'ALL') multiplier *= 0.55;
    if (filter.programType !== 'ALL') multiplier *= filter.programType === 'Regular' ? 0.72 : 0.24;
    if (filter.reason !== 'ALL') multiplier *= filter.reason === 'Graduation' ? 0.68 : 0.22;
    if (filter.academicYear !== '2025/2026') multiplier *= 0.85;

    const scale = (n: number) => Math.max(1, Math.round(n * multiplier));

    const facultyRows = base.facultyCompletionRates.filter(
      (f) =>
        (filter.faculty === 'ALL' || f.faculty === filter.faculty) &&
        (filter.department === 'ALL' || f.department === filter.department)
    );

    const pending = scale(base.totals.pending);
    const completed = scale(base.totals.completed);
    const rejected = scale(base.totals.rejected);

    return {
      ...base,
      totals: {
        totalRequests: pending + completed + rejected,
        pending,
        completed,
        rejected,
        actionRequired: scale(base.totals.actionRequired),
        avgTurnaroundHours: Number((base.totals.avgTurnaroundHours * (multiplier < 0.5 ? 0.92 : 1)).toFixed(1)),
        certificatesIssuedThisYear: scale(base.totals.certificatesIssuedThisYear),
      },
      requestsOverTime: base.requestsOverTime.map((w) => ({
        ...w,
        submitted: scale(w.submitted),
        completed: scale(w.completed),
        rejected: scale(w.rejected),
      })),
      officePerformance: base.officePerformance.map((o) => ({
        ...o,
        pendingCount: scale(o.pendingCount),
        slaBreaches: filter.faculty === 'ALL' ? o.slaBreaches : Math.floor(o.slaBreaches * multiplier),
      })),
      facultyCompletionRates: facultyRows.length > 0 ? facultyRows : base.facultyCompletionRates,
      lastAggregatedAt: new Date().toISOString(),
    };
  },

  async refreshAnalyticsMaterializedView(): Promise<string> {
    return new Date().toISOString();
  },

  getScopeLabel(user: AuthUser): string {
    if (user.role === 'ADMIN') return 'University-Wide (Registrar / Super Admin Scope)';
    if (user.role === 'OFFICER') return `Office Scope: ${user.officeName ?? user.officeCode ?? 'Assigned Desk'}`;
    return 'Student Scope';
  },

  async getExportJobs(): Promise<ExportJob[]> {
    return readP4<ExportJob[]>(P4_KEYS.EXPORT_JOBS, []);
  },

  async generateScopedReport(
    reportType: ReportType,
    format: ExportFormat,
    user: AuthUser
  ): Promise<{ job: ExportJob; content: string; mimeType: string }> {
    const scopeLabel = this.getScopeLabel(user);
    const certs = await clearanceApi.getAllCertificates();
    const audit = await clearanceApi.getAuditLogs();
    const queue = await clearanceApi.getOfficerQueue(user.role === 'OFFICER' ? user.officeCode : undefined);

    let headers: string[] = [];
    let rows: string[][] = [];

    if (reportType === 'graduation-list') {
      const allRequests = await clearanceApi.getAllRequests();
      headers = ['Request #', 'Student ID', 'Student Name', 'Reason', 'Status'];
      rows = allRequests.map((r) => [r.requestNumber, r.studentId, r.studentName, r.reason, r.overallStatus]);
    } else if (reportType === 'outstanding-per-office') {
      headers = ['Office', 'Request #', 'Student ID', 'Student Name', 'Step Status', 'Comment'];
      rows = queue.map((q) => [
        q.step.officeName.en,
        q.requestNumber,
        q.studentId,
        q.studentName,
        q.step.status,
        q.step.comment ?? '',
      ]);
    } else if (reportType === 'rejected-requests') {
      headers = ['Office', 'Request #', 'Student ID', 'Student Name', 'Reason / Note'];
      rows = queue
        .filter((q) => q.step.status === 'Rejected' || q.step.status === 'Info Requested')
        .map((q) => [q.step.officeName.en, q.requestNumber, q.studentId, q.studentName, q.step.comment ?? '']);
    } else if (reportType === 'sla-breaches') {
      const analytics = await clearanceApi.getAdminAnalytics();
      headers = ['Office', 'Avg Hours', 'SLA Target (h)', 'SLA Breaches', 'Pending Count'];
      rows = analytics.officePerformance.map((o) => [
        o.office,
        String(o.avgHours),
        String(o.slaHours),
        String(o.slaBreaches),
        String(o.pendingCount),
      ]);
    } else if (reportType === 'certificate-register') {
      headers = ['Serial #', 'Student ID', 'Student Name', 'Program', 'Issued At', 'Status'];
      rows = certs.map((c) => [c.serialNumber, c.studentId, c.studentName, c.program, c.issuedAt, c.status]);
    } else if (reportType === 'revoked-certificates') {
      headers = ['Serial #', 'Student ID', 'Student Name', 'Revocation Reason'];
      rows = certs
        .filter((c) => c.status === 'Revoked')
        .map((c) => [c.serialNumber, c.studentId, c.studentName, c.revocationReason ?? 'Revoked']);
    } else {
      headers = ['Timestamp', 'Actor', 'Role', 'Action', 'Entity', 'IP'];
      rows = audit.map((a) => [a.timestamp, a.actor, a.role, a.action, a.entity, a.ipAddress]);
    }

    const escCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    let content = '';
    let mimeType = 'text/csv;charset=utf-8';
    const ext = format === 'xlsx' ? 'xls' : format;

    if (format === 'csv') {
      content = [headers.map(escCsv).join(','), ...rows.map((r) => r.map(escCsv).join(','))].join('\n');
    } else if (format === 'xlsx') {
      mimeType = 'application/vnd.ms-excel;charset=utf-8';
      const escXml = (s: string) =>
        String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const headerXml = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escXml(h)}</Data></Cell>`).join('')}</Row>`;
      const bodyXml = rows
        .map(
          (r) =>
            `<Row>${r.map((c) => `<Cell><Data ss:Type="String">${escXml(c)}</Data></Cell>`).join('')}</Row>`
        )
        .join('');
      content = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="MWU Report"><Table>${headerXml}${bodyXml}</Table></Worksheet></Workbook>`;
    } else {
      content = JSON.stringify({ title: reportType, scopeLabel, headers, rows }, null, 2);
      mimeType = 'application/json';
    }

    const job: ExportJob = {
      id: `exp-${Date.now()}`,
      reportType,
      format,
      scopeLabel,
      status: 'Ready',
      rowCount: rows.length,
      createdAt: new Date().toISOString(),
      fileName: `mwu-${reportType}-${new Date().toISOString().slice(0, 10)}.${ext}`,
    };
    const prev = readP4<ExportJob[]>(P4_KEYS.EXPORT_JOBS, []);
    writeP4(P4_KEYS.EXPORT_JOBS, [job, ...prev].slice(0, 12));

    return { job, content, mimeType };
  },

  async getIntegrations(): Promise<IntegrationConfig[]> {
    return readP4<IntegrationConfig[]>(P4_KEYS.INTEGRATIONS, DEFAULT_INTEGRATIONS);
  },

  async toggleIntegration(id: IntegrationId, enabled: boolean): Promise<IntegrationConfig[]> {
    const list = await this.getIntegrations();
    const next = list.map((i) => (i.id === id ? { ...i, enabled } : i));
    writeP4(P4_KEYS.INTEGRATIONS, next);
    return next;
  },

  async testIntegration(id: IntegrationId): Promise<IntegrationConfig[]> {
    const list = await this.getIntegrations();
    const next = list.map((i) =>
      i.id === id
        ? {
            ...i,
            lastSyncAt: new Date().toISOString(),
            lastSyncStatus: 'Healthy' as const,
          }
        : i
    );
    writeP4(P4_KEYS.INTEGRATIONS, next);
    return next;
  },

  async updateIntegrationEndpoint(id: IntegrationId, endpointUrl: string, apiKeyPlain?: string): Promise<IntegrationConfig[]> {
    const list = await this.getIntegrations();
    const next = list.map((i) =>
      i.id === id
        ? {
            ...i,
            endpointUrl: endpointUrl.trim() || i.endpointUrl,
            hasEncryptedCredentials: apiKeyPlain ? true : i.hasEncryptedCredentials,
            maskedKeyHint: apiKeyPlain ? `AES-256-GCM •••• ${apiKeyPlain.slice(-4) || '0000'}` : i.maskedKeyHint,
          }
        : i
    );
    writeP4(P4_KEYS.INTEGRATIONS, next);
    return next;
  },

  async getSisDiffs(): Promise<SisDiffRecord[]> {
    return readP4<SisDiffRecord[]>(P4_KEYS.SIS_DIFFS, DEFAULT_SIS_DIFFS);
  },

  async resolveSisDiff(id: string, approve: boolean): Promise<SisDiffRecord[]> {
    const list = await this.getSisDiffs();
    const next = list.map((d) =>
      d.id === id ? { ...d, status: (approve ? 'Approved' : 'Skipped') as SisDiffRecord['status'] } : d
    );
    writeP4(P4_KEYS.SIS_DIFFS, next);
    return next;
  },

  async getFeeBalances(): Promise<StudentFeeRecord[]> {
    return readP4<StudentFeeRecord[]>(P4_KEYS.FEE_BALANCES, DEFAULT_FEES);
  },

  async getStudentFeeBalance(studentId: string): Promise<StudentFeeRecord | null> {
    const all = await this.getFeeBalances();
    return all.find((f) => f.studentId.toUpperCase() === studentId.toUpperCase()) ?? null;
  },

  async recordFeeBalance(studentId: string, studentName: string, balanceEtb: number, description: string): Promise<StudentFeeRecord[]> {
    const all = await this.getFeeBalances();
    const filtered = all.filter((f) => f.studentId.toUpperCase() !== studentId.toUpperCase());
    const rec: StudentFeeRecord = {
      studentId,
      studentName,
      balanceEtb,
      description,
      status: balanceEtb > 0 ? 'Outstanding' : 'Paid',
      updatedAt: new Date().toISOString(),
    };
    const next = [rec, ...filtered];
    writeP4(P4_KEYS.FEE_BALANCES, next);
    return next;
  },

  async simulatePaymentWebhook(studentId: string, reference: string, autoApproveFinance: boolean): Promise<StudentFeeRecord[]> {
    const all = await this.getFeeBalances();
    const next = all.map((f) =>
      f.studentId.toUpperCase() === studentId.toUpperCase()
        ? {
            ...f,
            balanceEtb: 0,
            status: 'Paid' as const,
            paymentReference: reference,
            updatedAt: new Date().toISOString(),
          }
        : f
    );
    writeP4(P4_KEYS.FEE_BALANCES, next);

    if (autoApproveFinance) {
      const reqs = await clearanceApi.getStudentRequests(studentId);
      const active = reqs[0];
      const financeStep = active?.steps.find((s) => s.officeCode === 'FINANCE' && s.status === 'Pending');
      if (active && financeStep) {
        await clearanceApi.decideOfficerStep({
          requestId: active.id,
          stepId: financeStep.id,
          decision: 'Approved',
          reason: `Auto-cleared via verified payment webhook (${reference}).`,
          reviewerName: 'Telebirr Payment Adapter',
        });
      }
    }
    return next;
  },

  async getSmsLogs(): Promise<SmsDeliveryLog[]> {
    return readP4<SmsDeliveryLog[]>(P4_KEYS.SMS_LOGS, DEFAULT_SMS_LOGS);
  },

  async getDelegations(): Promise<OfficerDelegation[]> {
    return readP4<OfficerDelegation[]>(P4_KEYS.DELEGATIONS, DEFAULT_DELEGATIONS);
  },

  async createDelegation(input: Omit<OfficerDelegation, 'id' | 'active'>): Promise<OfficerDelegation[]> {
    const list = await this.getDelegations();
    const next: OfficerDelegation[] = [
      { ...input, id: `del-${Date.now()}`, active: true },
      ...list,
    ];
    writeP4(P4_KEYS.DELEGATIONS, next);
    return next;
  },

  async revokeDelegation(id: string): Promise<OfficerDelegation[]> {
    const list = await this.getDelegations();
    const next = list.map((d) => (d.id === id ? { ...d, active: false } : d));
    writeP4(P4_KEYS.DELEGATIONS, next);
    return next;
  },

  async getStudentFlags(): Promise<StudentFlag[]> {
    return readP4<StudentFlag[]>(P4_KEYS.FLAGS, DEFAULT_FLAGS);
  },

  async createStudentFlag(studentId: string, studentName: string, reason: string, flaggedBy: string): Promise<StudentFlag[]> {
    const list = await this.getStudentFlags();
    const next: StudentFlag[] = [
      {
        id: `flg-${Date.now()}`,
        studentId,
        studentName,
        reason,
        flaggedBy,
        active: true,
        createdAt: new Date().toISOString(),
      },
      ...list,
    ];
    writeP4(P4_KEYS.FLAGS, next);
    return next;
  },

  async resolveStudentFlag(id: string): Promise<StudentFlag[]> {
    const list = await this.getStudentFlags();
    const next = list.map((f) => (f.id === id ? { ...f, active: false } : f));
    writeP4(P4_KEYS.FLAGS, next);
    return next;
  },

  async getWorkflowTemplates(): Promise<WorkflowTemplateVersion[]> {
    return readP4<WorkflowTemplateVersion[]>(P4_KEYS.TEMPLATES, DEFAULT_TEMPLATES);
  },

  async cloneWorkflowTemplate(sourceId: string, actorName: string): Promise<WorkflowTemplateVersion[]> {
    const list = await this.getWorkflowTemplates();
    const src = list.find((t) => t.id === sourceId);
    if (!src) return list;
    const sameReasonMax = Math.max(
      0,
      ...list.filter((t) => t.reason === src.reason).map((t) => t.version)
    );
    const cloned: WorkflowTemplateVersion = {
      ...src,
      id: `tpl-${src.reason.toLowerCase()}-v${sameReasonMax + 1}-${Date.now()}`,
      version: sameReasonMax + 1,
      active: false,
      createdAt: new Date().toISOString(),
      createdBy: actorName,
    };
    const next = [cloned, ...list];
    writeP4(P4_KEYS.TEMPLATES, next);
    return next;
  },

  async activateWorkflowTemplate(id: string): Promise<WorkflowTemplateVersion[]> {
    const list = await this.getWorkflowTemplates();
    const target = list.find((t) => t.id === id);
    if (!target) return list;
    const next = list.map((t) =>
      t.reason === target.reason ? { ...t, active: t.id === id } : t
    );
    writeP4(P4_KEYS.TEMPLATES, next);
    return next;
  },

  async getGovernanceQueue(): Promise<GovernanceApprovalRequest[]> {
    return readP4<GovernanceApprovalRequest[]>(P4_KEYS.GOVERNANCE, DEFAULT_GOVERNANCE);
  },

  async createGovernanceRequest(
    actionType: GovernanceApprovalRequest['actionType'],
    summary: string,
    requestedBy: string
  ): Promise<GovernanceApprovalRequest[]> {
    const list = await this.getGovernanceQueue();
    const next: GovernanceApprovalRequest[] = [
      {
        id: `gov-${Date.now()}`,
        actionType,
        summary,
        requestedBy,
        requestedAt: new Date().toISOString(),
        status: 'Pending Second Approval',
      },
      ...list,
    ];
    writeP4(P4_KEYS.GOVERNANCE, next);
    return next;
  },

  async approveGovernanceRequest(id: string, approverName: string): Promise<GovernanceApprovalRequest[]> {
    const list = await this.getGovernanceQueue();
    const target = list.find((g) => g.id === id);
    if (!target) return list;
    if (target.requestedBy.toLowerCase() === approverName.toLowerCase()) {
      throw new Error('Two-person rule violation: requester cannot approve their own destructive action.');
    }
    const next = list.map((g) =>
      g.id === id
        ? {
            ...g,
            status: 'Approved & Executed' as const,
            approvedBy: approverName,
            approvedAt: new Date().toISOString(),
          }
        : g
    );
    writeP4(P4_KEYS.GOVERNANCE, next);
    return next;
  },

  async getAccessReviewReport(): Promise<AccessReviewEntry[]> {
    const dir = await clearanceApi.getUsersDirectory();
    return dir.map((u, idx) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      scope: u.departmentOrOffice,
      lastLoginAt: idx === 0 ? '2026-06-17T08:15:00Z' : idx === 1 ? '2026-06-16T17:02:00Z' : '2026-03-11T10:00:00Z',
      inactiveDays: idx <= 1 ? 1 : 98,
      mfaEnabled: u.role === 'ADMIN',
    }));
  },

  async getRetentionPolicy(): Promise<DataRetentionPolicy> {
    return readP4<DataRetentionPolicy>(P4_KEYS.RETENTION, DEFAULT_RETENTION);
  },

  async updateRetentionPolicy(archiveAfterYears: number, anonymizeAfterArchive: boolean): Promise<DataRetentionPolicy> {
    const curr = await this.getRetentionPolicy();
    const next: DataRetentionPolicy = {
      ...curr,
      archiveAfterYears,
      anonymizeAfterArchive,
    };
    writeP4(P4_KEYS.RETENTION, next);
    return next;
  },

  async runRetentionArchive(): Promise<DataRetentionPolicy> {
    const curr = await this.getRetentionPolicy();
    const next: DataRetentionPolicy = {
      ...curr,
      lastRunAt: new Date().toISOString(),
      archivedRecordsCount: curr.archivedRecordsCount + 12,
    };
    writeP4(P4_KEYS.RETENTION, next);
    return next;
  },

  async globalStaffSearch(query: string): Promise<{
    requests: ClearanceRequest[];
    certificates: typeof INITIAL_CERTIFICATES;
  }> {
    const q = query.trim().toLowerCase();
    if (!q) return { requests: [], certificates: [] };
    const [certs, allRequests] = await Promise.all([
      clearanceApi.getAllCertificates(),
      clearanceApi.getAllRequests(),
    ]);
    const requests = allRequests.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.studentId.toLowerCase().includes(q) ||
        r.requestNumber.toLowerCase().includes(q)
    );
    const matchedCerts = certs.filter(
      (c) =>
        c.studentName.toLowerCase().includes(q) ||
        c.studentId.toLowerCase().includes(q) ||
        c.serialNumber.toLowerCase().includes(q)
    );
    return { requests, certificates: matchedCerts };
  },

  hasConsent(username: string): boolean {
    try {
      return localStorage.getItem(`${P4_KEYS.CONSENT_PREFIX}${username}`) === 'accepted';
    } catch {
      return true;
    }
  },

  acceptConsent(username: string): void {
    try {
      localStorage.setItem(`${P4_KEYS.CONSENT_PREFIX}${username}`, 'accepted');
    } catch {
      // ignore
    }
  },

  hasSeenTour(role: string): boolean {
    try {
      return localStorage.getItem(`${P4_KEYS.TOUR_PREFIX}${role}`) === 'seen';
    } catch {
      return true;
    }
  },

  markTourSeen(role: string): void {
    try {
      localStorage.setItem(`${P4_KEYS.TOUR_PREFIX}${role}`, 'seen');
    } catch {
      // ignore
    }
  },
};
