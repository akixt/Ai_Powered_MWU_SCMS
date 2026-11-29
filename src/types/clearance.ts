export type Locale = 'en' | 'om' | 'am';

export type UserRole = 'STUDENT' | 'OFFICER' | 'ADMIN';

export type StepStatus =
  | 'Pending'
  | 'In Review'
  | 'Approved'
  | 'Rejected'
  | 'Info Requested'
  | 'Locked';

export type ClearanceReason =
  | 'Graduation'
  | 'Withdrawal'
  | 'Transfer'
  | 'Dismissal'
  | 'Temporary Leave';

export type ProgramType = 'Regular' | 'Extension' | 'Summer';

export interface StudentProfile {
  studentId: string;
  fullName: string;
  email: string;
  phone: string;
  faculty: string;
  department: string;
  yearOfStudy: number;
  programType: ProgramType;
  campus: string;
  isDormResident: boolean;
  isCafeUser: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  officeCode?: string;
  officeName?: string;
  studentProfile?: StudentProfile;
}

export interface OfficeContact {
  id: string;
  code: string;
  name: Record<Locale, string>;
  building: string;
  email: string;
  phone: string;
  slaHours: number;
  stageOrder: number;
  sampleOfficer?: string;
  checklistItems?: string[];
  active?: boolean;
}

export interface UploadedDocument {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
}

export interface ObligationItem {
  id: string;
  description: string;
  recordedBy: string;
  recordedAt: string;
  settled: boolean;
}

export interface ClearanceStep {
  id: string;
  officeId: string;
  officeCode: string;
  officeName: Record<Locale, string>;
  stageOrder: number;
  status: StepStatus;
  reviewerName?: string;
  reviewerUserId?: string;
  reviewedAt?: string;
  comment?: string;
  resubmittedNote?: string;
  obligations?: ObligationItem[];
  checklistChecked?: boolean[];
}

export interface ClearanceRequest {
  id: string;
  requestNumber: string;
  studentId: string;
  studentName: string;
  college?: string;
  department?: string;
  reason: ClearanceReason;
  academicYear: string;
  submittedAt: string;
  updatedAt: string;
  overallStatus: 'In Progress' | 'Action Required' | 'Completed';
  steps: ClearanceStep[];
  documents: UploadedDocument[];
  certificateSerial?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  requestId?: string;
  channel?: 'in-system' | 'email' | 'sms';
}

export interface AnnouncementItem {
  id: string;
  title: Record<Locale, string>;
  body: Record<Locale, string>;
  date: string;
  category: string;
}

export interface FaqItem {
  id: string;
  question: Record<Locale, string>;
  answer: Record<Locale, string>;
}

export interface CertificateRecord {
  serialNumber: string;
  requestNumber: string;
  studentId: string;
  studentName: string;
  program: string;
  faculty: string;
  reason: ClearanceReason;
  issuedAt: string;
  issuedBy: string;
  status: 'Valid' | 'Revoked' | 'Expired';
  revocationReason?: string;
  verificationHash: string;
  verificationToken: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  actorUserId?: string;
  role: string;
  action: string;
  entity: string;
  ipAddress: string;
  timestamp: string;
  officeCode?: string;
  officeName?: string;
  requestNumber?: string;
  studentId?: string;
  studentName?: string;
  decision?: 'Approved' | 'Rejected' | 'Info Requested' | 'In Review' | 'Pending';
  remark?: string;
}

export interface OfficerQueueItem {
  requestId: string;
  requestNumber: string;
  studentId: string;
  studentName: string;
  college?: string;
  department?: string;
  reason: ClearanceReason;
  submittedAt: string;
  step: ClearanceStep;
  documents: UploadedDocument[];
}

export interface UserDirectoryEntry {
  id: string;
  username: string;
  password?: string;
  fullName: string;
  role: UserRole;
  departmentOrOffice: string;
  officeCode?: string;
  college?: string;
  yearOfStudy?: number;
  programType?: ProgramType;
  phone?: string;
  email?: string;
  status: 'Active' | 'Pending' | 'Deactivated';
}

export interface BulkStudentImportResult {
  importedCount: number;
  updatedCount: number;
  skippedDuplicates: number;
  totalProcessed: number;
  sampleGenerated: Array<{
    studentId: string;
    fullName: string;
    email: string;
    password: string;
    department: string;
  }>;
}

export interface AdminAnalyticsFilter {
  academicYear: string;
  faculty: string;
  department: string;
  programType: 'ALL' | ProgramType;
  reason: 'ALL' | ClearanceReason;
  dateFrom: string;
  dateTo: string;
}

export interface AdminAnalyticsData {
  totals: {
    totalRequests: number;
    pending: number;
    completed: number;
    rejected: number;
    actionRequired: number;
    avgTurnaroundHours: number;
    certificatesIssuedThisYear: number;
  };
  requestsOverTime: Array<{
    week: string;
    submitted: number;
    completed: number;
    rejected: number;
  }>;
  officePerformance: Array<{
    office: string;
    officeCode: string;
    avgHours: number;
    slaHours: number;
    pendingCount: number;
    slaBreaches: number;
    approvalRatioPct: number;
  }>;
  rejectionsByReason: Array<{
    reason: string;
    count: number;
  }>;
  facultyCompletionRates: Array<{
    faculty: string;
    department: string;
    completionRatePct: number;
    totalStudents: number;
  }>;
  peakDayHeatmap: Array<{
    day: string;
    morning: number;
    midday: number;
    afternoon: number;
  }>;
  bottleneckOffice: string;
  lastAggregatedAt: string;
}

export type ReportType =
  | 'graduation-list'
  | 'outstanding-per-office'
  | 'rejected-requests'
  | 'sla-breaches'
  | 'certificate-register'
  | 'revoked-certificates'
  | 'audit-extract';

export type ExportFormat = 'pdf' | 'xlsx' | 'csv';

export interface ExportJob {
  id: string;
  reportType: ReportType;
  format: ExportFormat;
  scopeLabel: string;
  status: 'Ready' | 'Processing';
  rowCount: number;
  createdAt: string;
  fileName: string;
}

export type IntegrationId = 'sis' | 'telebirr' | 'telegram' | 'sms' | 'oidc';

export interface IntegrationConfig {
  id: IntegrationId;
  name: string;
  description: string;
  enabled: boolean;
  endpointUrl: string;
  hasEncryptedCredentials: boolean;
  maskedKeyHint: string;
  lastSyncAt: string;
  lastSyncStatus: 'Healthy' | 'Warning' | 'Not Tested';
  autoApproveOnPayment?: boolean;
  mode: string;
}

export interface SisDiffRecord {
  id: string;
  studentId: string;
  fullName: string;
  field: 'department' | 'programType' | 'graduationEligible' | 'isDormResident';
  currentValue: string;
  incomingValue: string;
  status: 'Pending' | 'Approved' | 'Skipped';
}

export interface StudentFeeRecord {
  studentId: string;
  studentName: string;
  balanceEtb: number;
  description: string;
  status: 'Outstanding' | 'Paid';
  paymentReference?: string;
  updatedAt: string;
}

export interface SmsDeliveryLog {
  id: string;
  recipientMasked: string;
  template: string;
  provider: string;
  status: 'Delivered' | 'Queued';
  sentAt: string;
}

export interface OfficerDelegation {
  id: string;
  officerUsername: string;
  officerName: string;
  delegateUsername: string;
  delegateName: string;
  officeCode: string;
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface StudentFlag {
  id: string;
  studentId: string;
  studentName: string;
  reason: string;
  flaggedBy: string;
  active: boolean;
  createdAt: string;
}

export type ConditionalStepRule = 'NONE' | 'DORM_RESIDENT' | 'CAFE_USER' | 'BORROWED_PROPERTY';

export interface WorkflowTemplateStep {
  code: string;
  name: string;
  stage: number;
  conditionalRule: ConditionalStepRule;
}

export interface WorkflowTemplateVersion {
  id: string;
  reason: ClearanceReason;
  version: number;
  active: boolean;
  expiryDays: number;
  createdAt: string;
  createdBy: string;
  steps: WorkflowTemplateStep[];
}

export interface GovernanceApprovalRequest {
  id: string;
  actionType: 'BULK_REVOKE_CERTS' | 'DELETE_INACTIVE_USERS' | 'RETENTION_PURGE';
  summary: string;
  requestedBy: string;
  requestedAt: string;
  status: 'Pending Second Approval' | 'Approved & Executed' | 'Rejected';
  approvedBy?: string;
  approvedAt?: string;
}

export interface AccessReviewEntry {
  id: string;
  username: string;
  fullName: string;
  role: string;
  scope: string;
  lastLoginAt: string;
  inactiveDays: number;
  mfaEnabled: boolean;
}

export interface DataRetentionPolicy {
  archiveAfterYears: number;
  anonymizeAfterArchive: boolean;
  lastRunAt: string;
  archivedRecordsCount: number;
}

