import { z } from 'zod';
import {
  DEMO_USERS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_CERTIFICATES,
  INITIAL_NOTIFICATIONS,
  INITIAL_REQUESTS,
  MWU_OFFICES,
} from '../data/mockClearance';
import { normalizeCollegeName } from '../data/mwuAcademics';
import type {
  AdminAnalyticsData,
  AnnouncementItem,
  AuditLogEntry,
  AuthUser,
  BulkStudentImportResult,
  CertificateRecord,
  ClearanceReason,
  ClearanceRequest,
  NotificationItem,
  ObligationItem,
  OfficeContact,
  OfficerQueueItem,
  ProgramType,
  StepStatus,
  UploadedDocument,
  UserDirectoryEntry,
  UserRole,
} from '../types/clearance';
import {
  auth,
  appendFirebaseAuditLog,
  createFirebaseClearanceRequest,
  fetchFirebaseNotifications,
  fetchFirebaseStudentRequests,
  markAllFirebaseNotificationsRead,
  resubmitFirebaseStep,
  signOutFirebase,
  verifyFirebaseCertificate,
} from './firebase';
import { supabase } from './supabase';

// ---------------------------------------------------------------------------
// Zod Runtime Response Validators
// ---------------------------------------------------------------------------

const UploadedDocumentSchema = z.object({
  id: z.string(),
  name: z.string(),
  sizeBytes: z.number(),
  mimeType: z.string(),
  uploadedAt: z.string(),
});

const ObligationItemSchema = z.object({
  id: z.string(),
  description: z.string(),
  recordedBy: z.string(),
  recordedAt: z.string(),
  settled: z.boolean(),
});

const ClearanceStepSchema = z.object({
  id: z.string(),
  officeId: z.string(),
  officeCode: z.string(),
  officeName: z.object({ en: z.string(), om: z.string(), am: z.string() }),
  stageOrder: z.number(),
  status: z.enum(['Pending', 'In Review', 'Approved', 'Rejected', 'Info Requested', 'Locked']),
  reviewerName: z.string().optional(),
  reviewerUserId: z.string().optional(),
  reviewedAt: z.string().optional(),
  comment: z.string().optional(),
  resubmittedNote: z.string().optional(),
  obligations: z.array(ObligationItemSchema).optional(),
  checklistChecked: z.array(z.boolean()).optional(),
});

const ClearanceRequestSchema = z.object({
  id: z.string(),
  requestNumber: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  college: z.string().optional(),
  department: z.string().optional(),
  reason: z.enum(['Graduation', 'Withdrawal', 'Transfer', 'Dismissal', 'Temporary Leave']),
  academicYear: z.string(),
  submittedAt: z.string(),
  updatedAt: z.string(),
  overallStatus: z.enum(['In Progress', 'Action Required', 'Completed']),
  steps: z.array(ClearanceStepSchema),
  documents: z.array(UploadedDocumentSchema),
  certificateSerial: z.string().optional(),
});

const CertificateRecordSchema = z.object({
  serialNumber: z.string(),
  requestNumber: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  program: z.string(),
  faculty: z.string(),
  reason: z.enum(['Graduation', 'Withdrawal', 'Transfer', 'Dismissal', 'Temporary Leave']),
  issuedAt: z.string(),
  issuedBy: z.string(),
  status: z.enum(['Valid', 'Revoked', 'Expired']),
  revocationReason: z.string().optional(),
  verificationHash: z.string(),
  verificationToken: z.string(),
});

const NotificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  message: z.string(),
  createdAt: z.string(),
  read: z.boolean(),
  requestId: z.string().optional(),
  channel: z.enum(['in-system', 'email', 'sms']).optional(),
});

// ---------------------------------------------------------------------------
// Local Store & Broadcast Channel (aligned to PDF 8-Unit / 4-Stage v2 keys)
// ---------------------------------------------------------------------------

const STORAGE_KEYS = {
  USER: 'mwu_scms_session_user_v2',
  REQUESTS: 'mwu_scms_requests_v2',
  NOTIFICATIONS: 'mwu_scms_notifications_v2',
  CERTIFICATES: 'mwu_scms_certificates_v2',
  AUDIT_LOGS: 'mwu_scms_audit_logs_v2',
  ANNOUNCEMENTS: 'mwu_scms_announcements_v2',
  USERS_DIR: 'mwu_scms_users_dir_v3',
  UNITS_CONFIG: 'mwu_scms_units_config_v2',
  CLEARANCE_TYPES: 'mwu_scms_clearance_types_v2',
};

const INITIAL_USERS_DIR: UserDirectoryEntry[] = DEMO_USERS.map((entry) => ({
  id: entry.user.id,
  username: entry.user.username,
  password: entry.password,
  fullName: entry.user.fullName,
  role: entry.user.role,
  departmentOrOffice:
    entry.user.role === 'STUDENT'
      ? entry.user.studentProfile?.department ?? 'Information Systems'
      : entry.user.officeName ?? 'University Administration',
  officeCode: entry.user.officeCode,
  college: entry.user.studentProfile?.faculty,
  yearOfStudy: entry.user.studentProfile?.yearOfStudy,
  phone: entry.user.studentProfile?.phone,
  email:
    entry.user.studentProfile?.email ??
    `${entry.user.username.toLowerCase().replace(/[^a-z0-9]/g, '.')}@mwu.edu.et`,
  status: 'Active',
}));

const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-1',
    actor: 'Ato Kebede T.',
    actorUserId: 'LIB-001',
    role: 'UNIT_OFFICER',
    action: 'CLEARANCE_STEP_APPROVED',
    entity: 'CL-2026-0148 (Library)',
    ipAddress: '10.14.21.12',
    timestamp: '2026-11-12T09:12:00Z',
    officeCode: 'LIBRARY',
    officeName: 'Library',
    requestNumber: 'CL-2026-0148',
    studentId: 'UGRR/50139/15',
    studentName: 'Aklilu Tibebu',
    decision: 'Approved',
    remark: 'No borrowed books',
  },
  {
    id: 'aud-2',
    actor: 'Ato Dawit M.',
    actorUserId: 'FIN-001',
    role: 'UNIT_OFFICER',
    action: 'CLEARANCE_STEP_REJECTED',
    entity: 'CL-2026-0148 (Finance)',
    ipAddress: '10.14.22.41',
    timestamp: '2026-11-11T15:40:00Z',
    officeCode: 'FINANCE',
    officeName: 'Finance',
    requestNumber: 'CL-2026-0148',
    studentId: 'UGRR/50139/15',
    studentName: 'Aklilu Tibebu',
    decision: 'Rejected',
    remark: 'Unpaid balance',
  },
  {
    id: 'aud-3',
    actor: 'W/ro Selam G.',
    actorUserId: 'REG-001',
    role: 'REGISTRAR',
    action: 'CLEARANCE_SLIP_ISSUED',
    entity: 'CS-2026-0148 (Hana Bekele)',
    ipAddress: '10.14.10.5',
    timestamp: '2026-11-20T14:20:00Z',
    officeCode: 'REGISTRAR',
    officeName: 'Registrar',
    requestNumber: 'CL-2026-0140',
    studentId: 'UGRR/50871/15',
    studentName: 'Hana Bekele',
    decision: 'Approved',
    remark: 'Final Registrar clearance slip issued',
  },
  {
    id: 'aud-4',
    actor: 'Aklilu Tibebu',
    actorUserId: 'UGRR/50139/15',
    role: 'STUDENT',
    action: 'AUTH_LOGIN_SUCCESS',
    entity: 'UGRR/50139/15',
    ipAddress: '10.14.20.88',
    timestamp: '2026-11-07T09:10:00Z',
  },
];

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

function isSchemaMissingOrOffline(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: string }).code ?? '');
  const message = String((err as { message?: string }).message ?? '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('Could not find the table') ||
    message.includes('Failed to fetch')
  );
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('mwu_scms_events');
      ch.postMessage({ type: 'DATA_UPDATED', key, ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore storage quota errors
  }
}

// IndexedDB helper for large student directories (21,000+ MWU students without localStorage 5MB quota crash)
const IDB_NAME = 'mwu_scms_idb_v1';
const IDB_STORE = 'kv';
let usersDirCache: UserDirectoryEntry[] | null = null;

function openUsersDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function loadUsersDir(): Promise<UserDirectoryEntry[]> {
  if (usersDirCache) return usersDirCache;

  const db = await openUsersDb();
  if (db) {
    const stored = await new Promise<UserDirectoryEntry[] | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const getReq = store.get(STORAGE_KEYS.USERS_DIR);
        getReq.onsuccess = () => resolve((getReq.result as UserDirectoryEntry[]) ?? null);
        getReq.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (stored && Array.isArray(stored) && stored.length > 0) {
      usersDirCache = stored;
      return stored;
    }
  }

  const fromLocal = readJson<UserDirectoryEntry[]>(STORAGE_KEYS.USERS_DIR, INITIAL_USERS_DIR);
  usersDirCache = fromLocal;
  return fromLocal;
}

async function saveUsersDir(list: UserDirectoryEntry[]): Promise<void> {
  usersDirCache = list;
  const db = await openUsersDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(list, STORAGE_KEYS.USERS_DIR);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  if (list.length <= 1500) {
    writeJson(STORAGE_KEYS.USERS_DIR, list);
  }
}

export function generateSixDigitPassword(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function generateInstitutionalEmail(studentId: string): string {
  const cleanId = studentId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${cleanId || 'student'}@mwu.edu.et`;
}

function officeNameFor(officeCode: string) {
  const found = MWU_OFFICES.find((o) => o.code === officeCode);
  return found?.name ?? { en: officeCode, om: officeCode, am: officeCode };
}

function mapSupabaseRequestRow(
  row: Record<string, unknown>,
  stepsRows: Array<Record<string, unknown>>,
  docsRows: Array<Record<string, unknown>>
): ClearanceRequest {
  return ClearanceRequestSchema.parse({
    id: String(row.id),
    requestNumber: String(row.request_number),
    studentId: String(row.student_id),
    studentName: String(row.student_name),
    reason: row.reason as ClearanceReason,
    academicYear: String(row.academic_year ?? '2026/2027'),
    submittedAt: String(row.submitted_at),
    updatedAt: String(row.updated_at),
    overallStatus: row.overall_status as ClearanceRequest['overallStatus'],
    certificateSerial: row.certificate_serial ? String(row.certificate_serial) : undefined,
    steps: stepsRows
      .sort((a, b) => Number(a.stage_order) - Number(b.stage_order))
      .map((s) => ({
        id: String(s.id),
        officeId: String(s.office_id),
        officeCode: String(s.office_code),
        officeName: officeNameFor(String(s.office_code)),
        stageOrder: Number(s.stage_order),
        status: s.status as StepStatus,
        reviewerName: s.reviewer_name ? String(s.reviewer_name) : undefined,
        reviewedAt: s.reviewed_at ? String(s.reviewed_at) : undefined,
        comment: s.comment ? String(s.comment) : undefined,
        resubmittedNote: s.resubmitted_note ? String(s.resubmitted_note) : undefined,
      })),
    documents: docsRows.map((d) => ({
      id: String(d.id),
      name: String(d.name),
      sizeBytes: Number(d.size_bytes),
      mimeType: String(d.mime_type),
      uploadedAt: String(d.uploaded_at),
    })),
  });
}

function mapSupabaseCertRow(row: Record<string, unknown>): CertificateRecord {
  return CertificateRecordSchema.parse({
    serialNumber: String(row.serial_number),
    requestNumber: String(row.request_number),
    studentId: String(row.student_id),
    studentName: String(row.student_name),
    program: String(row.program),
    faculty: String(row.faculty),
    reason: row.reason as ClearanceReason,
    issuedAt: String(row.issued_at),
    issuedBy: String(row.issued_by),
    status: row.status as CertificateRecord['status'],
    revocationReason: row.revocation_reason ? String(row.revocation_reason) : undefined,
    verificationHash: String(row.verification_hash),
    verificationToken: String(row.verification_token),
  });
}

function normalizeLocalCertificates(): CertificateRecord[] {
  const raw = readJson<Array<Partial<CertificateRecord>>>(
    STORAGE_KEYS.CERTIFICATES,
    INITIAL_CERTIFICATES
  );
  return raw.map((c) => ({
    serialNumber: c.serialNumber ?? '',
    requestNumber: c.requestNumber ?? '',
    studentId: c.studentId ?? '',
    studentName: c.studentName ?? '',
    program: c.program ?? '',
    faculty: c.faculty ?? '',
    reason: c.reason ?? 'Graduation',
    issuedAt: c.issuedAt ?? new Date().toISOString(),
    issuedBy: c.issuedBy ?? 'Office of the Registrar',
    status: c.status ?? 'Valid',
    revocationReason: c.revocationReason,
    verificationHash: c.verificationHash ?? 'sha256:verified',
    verificationToken:
      c.verificationToken ?? `hmac-${(c.serialNumber ?? 'cert').toLowerCase()}`,
  }));
}

const OFFICE_DEFAULT_USER_IDS: Record<string, string> = {
  LIBRARY: 'LIB-001',
  CAFETERIA: 'CAFE-001',
  DORMITORY: 'DORM-001',
  PROPERTY_STORE: 'PROP-001',
  FINANCE: 'FIN-001',
  DEPARTMENT: 'DEPT-001',
  COLLEGE_DEAN: 'DEAN-001',
  REGISTRAR: 'REG-001',
};

function resolveActorUserId(
  officeCode?: string,
  actorName?: string,
  explicitUserId?: string
): string {
  if (explicitUserId?.trim()) return explicitUserId.trim();
  const normalizedName = (actorName ?? '').replace(/\s*\(Admin\)\s*$/i, '').trim().toLowerCase();
  if (normalizedName) {
    const matchDemo = DEMO_USERS.find(
      (d) => d.user.fullName.toLowerCase() === normalizedName
    );
    if (matchDemo) return matchDemo.user.username;
    const storedUsers = readJson<UserDirectoryEntry[]>(STORAGE_KEYS.USERS_DIR, []);
    const matchStored = storedUsers.find((u) => u.fullName.toLowerCase() === normalizedName);
    if (matchStored) return matchStored.username;
  }
  if (officeCode && OFFICE_DEFAULT_USER_IDS[officeCode]) {
    return OFFICE_DEFAULT_USER_IDS[officeCode];
  }
  return officeCode ? `${officeCode}-001` : 'SYSTEM';
}

async function appendAudit(
  actor: string,
  role: string,
  action: string,
  entity: string,
  meta?: Partial<AuditLogEntry>
) {
  if (auth.currentUser) {
    await appendFirebaseAuditLog({ actor, role, action, entity });
    return;
  }

  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actor,
    role,
    action,
    entity,
    ipAddress: '10.14.20.88',
    timestamp: new Date().toISOString(),
    ...meta,
  };

  if (supabase) {
    const { error } = await supabase.from('audit_logs').insert({
      id: entry.id,
      actor: entry.actor,
      role: entry.role,
      action: entry.action,
      entity: entry.entity,
      ip_address: entry.ipAddress,
      created_at: entry.timestamp,
    });
    if (!error) return;
  }

  const logs = readJson<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  writeJson(STORAGE_KEYS.AUDIT_LOGS, [entry, ...logs]);
}

function pushLocalNotification(
  title: string,
  message: string,
  requestId?: string,
  channel: NotificationItem['channel'] = 'in-system'
) {
  const list = readJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
  const next: NotificationItem = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    message,
    createdAt: new Date().toISOString(),
    read: false,
    requestId,
    channel,
  };
  writeJson(STORAGE_KEYS.NOTIFICATIONS, [next, ...list]);
}

export interface CreateRequestPayload {
  studentId: string;
  studentName: string;
  college?: string;
  department?: string;
  academicYear?: string;
  reason: ClearanceReason;
  notes?: string;
  documents: UploadedDocument[];
}

export interface ResubmitStepPayload {
  requestId: string;
  stepId: string;
  note: string;
  attachment?: UploadedDocument;
}

export interface OfficerDecisionPayload {
  requestId: string;
  stepId: string;
  decision: 'Approved' | 'Rejected' | 'Info Requested' | 'In Review' | 'Pending';
  reason?: string;
  reviewerName: string;
  reviewerUserId?: string;
  reviewerRole?: UserRole;
  checklistChecked?: boolean[];
  adminOverride?: boolean;
}

function buildAuthUserFromDirectory(entry: UserDirectoryEntry): AuthUser {
  const demoMatch = DEMO_USERS.find(
    (d) => d.user.username.toUpperCase() === entry.username.toUpperCase()
  );
  if (demoMatch) {
    return {
      ...demoMatch.user,
      id: entry.id,
      username: entry.username,
      fullName: entry.fullName,
      role: entry.role,
      officeCode: entry.role === 'OFFICER' ? entry.officeCode ?? demoMatch.user.officeCode : undefined,
      officeName:
        entry.role === 'OFFICER'
          ? MWU_OFFICES.find((o) => o.code === (entry.officeCode ?? demoMatch.user.officeCode))
              ?.name.en ?? entry.departmentOrOffice
          : entry.departmentOrOffice,
      studentProfile:
        entry.role === 'STUDENT' && demoMatch.user.studentProfile
          ? {
              ...demoMatch.user.studentProfile,
              studentId: entry.username,
              fullName: entry.fullName,
              email: entry.email ?? demoMatch.user.studentProfile.email,
              phone: entry.phone ?? demoMatch.user.studentProfile.phone,
              faculty: normalizeCollegeName(entry.college ?? demoMatch.user.studentProfile.faculty),
              department: entry.departmentOrOffice || demoMatch.user.studentProfile.department,
              yearOfStudy: entry.yearOfStudy ?? demoMatch.user.studentProfile.yearOfStudy,
            }
          : undefined,
    };
  }

  if (entry.role === 'STUDENT') {
    return {
      id: entry.id,
      username: entry.username,
      fullName: entry.fullName,
      role: 'STUDENT',
      studentProfile: {
        studentId: entry.username,
        fullName: entry.fullName,
        email: entry.email ?? generateInstitutionalEmail(entry.username),
        phone: entry.phone ?? '+251 911 00 00 00',
        faculty: normalizeCollegeName(entry.college),
        department: entry.departmentOrOffice || 'Information Systems',
        yearOfStudy: entry.yearOfStudy ?? 4,
        programType: entry.programType ?? 'Regular',
        campus: 'Bale Robe Main Campus',
        isDormResident: true,
        isCafeUser: true,
      },
    };
  }

  const office = MWU_OFFICES.find((o) => o.code === entry.officeCode);
  return {
    id: entry.id,
    username: entry.username,
    fullName: entry.fullName,
    role: entry.role,
    officeCode: entry.role === 'OFFICER' ? entry.officeCode : undefined,
    officeName:
      entry.role === 'OFFICER'
        ? office?.name.en ?? entry.departmentOrOffice
        : entry.departmentOrOffice || 'System Administration',
  };
}

export const clearanceApi = {
  getStoredSession(): AuthUser | null {
    return readJson<AuthUser | null>(STORAGE_KEYS.USER, null);
  },

  setStoredSession(user: AuthUser): void {
    writeJson(STORAGE_KEYS.USER, user);
  },

  async login(
    username: string,
    password: string,
    expectedRole?: UserRole,
    expectedOfficeCode?: string
  ): Promise<AuthUser> {
    await delay(120);
    const normalized = username.trim().toUpperCase();
    const dir = await loadUsersDir();
    const entry = dir.find((u) => u.username.toUpperCase() === normalized);

    if (!entry || (entry.password ?? '') !== password) {
      throw new Error(
        'Invalid username or password. Ask the System Administrator to create or reset your credentials.'
      );
    }
    if (entry.status === 'Deactivated') {
      throw new Error('Account is deactivated. Contact the System Administrator.');
    }
    if (expectedRole && entry.role !== expectedRole) {
      throw new Error(
        `This username is registered under ${entry.role}, not ${expectedRole}.`
      );
    }
    if (
      expectedRole === 'OFFICER' &&
      expectedOfficeCode &&
      expectedOfficeCode !== 'ALL' &&
      entry.officeCode !== expectedOfficeCode
    ) {
      const assignedOffice =
        MWU_OFFICES.find((o) => o.code === entry.officeCode)?.name.en ?? entry.departmentOrOffice;
      throw new Error(`This staff ID belongs to ${assignedOffice}, not the selected office.`);
    }

    // Ensure any cached Firebase Auth session does not split student/audit reads from Admin-issued directory sessions
    if (auth.currentUser) {
      await signOutFirebase().catch(() => undefined);
    }

    const enriched = buildAuthUserFromDirectory(entry);
    writeJson(STORAGE_KEYS.USER, enriched);
    await appendAudit(enriched.fullName, enriched.role, 'AUTH_LOGIN_SUCCESS', enriched.username);
    return enriched;
  },

  async logout(): Promise<void> {
    await delay(50);
    await signOutFirebase();
    try {
      localStorage.removeItem(STORAGE_KEYS.USER);
    } catch {
      // ignore
    }
  },

  async resetPasswordWithCredentials(payload: {
    username: string;
    email: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<{ username: string; email: string; fullName: string }> {
    await delay(140);
    const normalizedId = payload.username.trim().toUpperCase();
    const normalizedEmail = payload.email.trim().toLowerCase();
    if (!normalizedId || !normalizedEmail || !payload.currentPassword || !payload.newPassword) {
      throw new Error('All fields are required to change your password.');
    }
    if (payload.newPassword.length < 6) {
      throw new Error('New secret password must be at least 6 characters.');
    }
    if (payload.newPassword === payload.currentPassword) {
      throw new Error('Choose a new password different from your initial/generated password.');
    }

    const dir = await loadUsersDir();
    const idx = dir.findIndex((u) => u.username.toUpperCase() === normalizedId);
    if (idx === -1) {
      throw new Error('No account found for that Username / Student ID.');
    }
    const target = dir[idx];
    if (target.status === 'Deactivated') {
      throw new Error('Account is deactivated. Contact the System Administrator.');
    }
    const expectedEmail = (target.email ?? generateInstitutionalEmail(target.username))
      .trim()
      .toLowerCase();
    if (expectedEmail !== normalizedEmail) {
      throw new Error('The email entered does not match the generated MWU email on record.');
    }
    if ((target.password ?? '') !== payload.currentPassword) {
      throw new Error('Current / generated password is incorrect.');
    }

    const nextDir = [...dir];
    nextDir[idx] = { ...target, password: payload.newPassword };
    await saveUsersDir(nextDir);
    await appendAudit(
      target.fullName,
      target.role,
      'AUTH_PASSWORD_CHANGED',
      `${target.username} (${expectedEmail})`
    );
    return {
      username: target.username,
      email: expectedEmail,
      fullName: target.fullName,
    };
  },

  getConfigurableUnits(): OfficeContact[] {
    return readJson<OfficeContact[]>(STORAGE_KEYS.UNITS_CONFIG, MWU_OFFICES);
  },

  async saveConfigurableUnits(units: OfficeContact[], actorName: string): Promise<OfficeContact[]> {
    writeJson(STORAGE_KEYS.UNITS_CONFIG, units);
    await appendAudit(
      actorName,
      'ADMIN',
      'CLEARANCE_UNITS_CONFIGURED',
      `${units.filter((u) => u.active !== false).length} active units`
    );
    return units;
  },

  getConfigurableClearanceTypes(): ClearanceReason[] {
    return readJson<ClearanceReason[]>(STORAGE_KEYS.CLEARANCE_TYPES, [
      'Graduation',
      'Withdrawal',
      'Dismissal',
      'Transfer',
    ]);
  },

  async saveConfigurableClearanceTypes(
    types: ClearanceReason[],
    actorName: string
  ): Promise<ClearanceReason[]> {
    writeJson(STORAGE_KEYS.CLEARANCE_TYPES, types);
    await appendAudit(actorName, 'ADMIN', 'CLEARANCE_TYPES_UPDATED', types.join(', '));
    return types;
  },

  async getStudentRequests(studentId: string): Promise<ClearanceRequest[]> {
    if (auth.currentUser) {
      const fbRequests = await fetchFirebaseStudentRequests(auth.currentUser.uid);
      return z.array(ClearanceRequestSchema).parse(fbRequests);
    }

    if (supabase) {
      const { data: reqRows, error } = await supabase
        .from('clearance_requests')
        .select('*')
        .ilike('student_id', studentId)
        .order('submitted_at', { ascending: false });

      if (!error && reqRows && reqRows.length > 0) {
        const ids = reqRows.map((r) => r.id);
        const [{ data: stepRows }, { data: docRows }] = await Promise.all([
          supabase.from('clearance_steps').select('*').in('request_id', ids),
          supabase.from('clearance_documents').select('*').in('request_id', ids),
        ]);

        return reqRows.map((r) =>
          mapSupabaseRequestRow(
            r,
            (stepRows ?? []).filter((s) => s.request_id === r.id),
            (docRows ?? []).filter((d) => d.request_id === r.id)
          )
        );
      }
      if (error && !isSchemaMissingOrOffline(error)) {
        throw new Error(error.message);
      }
    }

    await delay(100);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    const filtered = all
      .filter((r) => r.studentId.toUpperCase() === studentId.toUpperCase())
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    return z.array(ClearanceRequestSchema).parse(filtered);
  },

  async getAllRequests(): Promise<ClearanceRequest[]> {
    await delay(100);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    return z.array(ClearanceRequestSchema).parse(all);
  },

  async uploadDocument(file: File, studentId: string): Promise<UploadedDocument> {
    const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const safeStudent = studentId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${safeStudent}/${id}_${safeName}`;

    if (supabase) {
      try {
        await supabase.storage
          .from('clearance-documents')
          .upload(storagePath, file, { contentType: file.type, upsert: false });
      } catch {
        // Fallback cleanly to local metadata
      }
    }

    return UploadedDocumentSchema.parse({
      id,
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'application/pdf',
      uploadedAt: new Date().toISOString(),
    });
  },

  async createClearanceRequest(payload: CreateRequestPayload): Promise<ClearanceRequest> {
    const now = new Date().toISOString();
    const id = `req-${Date.now()}`;
    const seq = String(Math.floor(150 + (Date.now() % 850))).padStart(4, '0');
    const requestNumber = `CL-2026-${seq}`;

    if (auth.currentUser) {
      const created = await createFirebaseClearanceRequest({
        uid: auth.currentUser.uid,
        studentId: payload.studentId,
        studentName: payload.studentName,
        reason: payload.reason,
        notes: payload.notes,
      });
      return ClearanceRequestSchema.parse({
        ...created,
        college: payload.college,
        department: payload.department,
        academicYear: payload.academicYear || '2026/2027',
        documents: payload.documents,
      });
    }

    const activeUnits = this.getConfigurableUnits()
      .filter((u) => u.active !== false)
      .sort((a, b) => a.stageOrder - b.stageOrder);
    const minStage = activeUnits[0]?.stageOrder ?? 1;

    const stepsData = activeUnits.map((off) => ({
      id: `stp-${Date.now()}-${off.id}`,
      officeId: off.id,
      officeCode: off.code,
      officeName: off.name,
      stageOrder: off.stageOrder,
      status: (off.stageOrder === minStage ? 'Pending' : 'Locked') as StepStatus,
      reviewerName: off.sampleOfficer ?? `${off.name.en} Officer`,
      comment:
        off.stageOrder === minStage
          ? payload.notes
            ? `Submitted with note: "${payload.notes}"`
            : 'Pending unit officer review.'
          : `Opens after Stage ${off.stageOrder - 1}`,
      checklistChecked: (off.checklistItems ?? []).map(() => false),
      obligations: [],
    }));

    const newRequest: ClearanceRequest = {
      id,
      requestNumber,
      studentId: payload.studentId,
      studentName: payload.studentName,
      college: normalizeCollegeName(payload.college),
      department: payload.department ?? 'Information Systems',
      reason: payload.reason,
      academicYear: payload.academicYear || '2026/2027',
      submittedAt: now,
      updatedAt: now,
      overallStatus: 'In Progress',
      documents: payload.documents,
      steps: stepsData,
    };

    await delay(140);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    const validated = ClearanceRequestSchema.parse(newRequest);
    writeJson(STORAGE_KEYS.REQUESTS, [validated, ...all]);
    pushLocalNotification(
      `Clearance request ${requestNumber} submitted`,
      `${payload.reason} request routed to Stage ${minStage} units for parallel review.`,
      id,
      'email'
    );
    await appendAudit(payload.studentName, 'STUDENT', 'CLEARANCE_REQUEST_SUBMITTED', requestNumber);
    return validated;
  },

  async resubmitStep(payload: ResubmitStepPayload): Promise<ClearanceRequest> {
    const now = new Date().toISOString();

    if (auth.currentUser) {
      const updated = await resubmitFirebaseStep({
        uid: auth.currentUser.uid,
        requestId: payload.requestId,
        stepId: payload.stepId,
        note: payload.note,
      });
      return ClearanceRequestSchema.parse({
        ...updated,
        documents: payload.attachment ? [payload.attachment, ...updated.documents] : updated.documents,
      });
    }

    await delay(140);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    let updatedReq: ClearanceRequest | null = null;

    const nextList = all.map((req) => {
      if (req.id !== payload.requestId) return req;
      const nextSteps = req.steps.map((step) => {
        if (step.id !== payload.stepId) return step;
        return {
          ...step,
          status: 'Pending' as const,
          resubmittedNote: payload.note,
          comment: `Resubmitted by student: "${payload.note}"`,
          reviewedAt: now,
        };
      });

      const hasActionRequired = nextSteps.some(
        (s) => s.status === 'Rejected' || s.status === 'Info Requested'
      );

      updatedReq = {
        ...req,
        updatedAt: now,
        overallStatus: hasActionRequired ? 'Action Required' : 'In Progress',
        documents: payload.attachment ? [payload.attachment, ...req.documents] : req.documents,
        steps: nextSteps,
      };
      return updatedReq;
    });

    if (!updatedReq) throw new Error('Clearance request not found.');
    writeJson(STORAGE_KEYS.REQUESTS, nextList);
    pushLocalNotification(
      `Resubmission received for ${(updatedReq as ClearanceRequest).requestNumber}`,
      `Student resolved issue and returned step to Pending status.`,
      payload.requestId,
      'in-system'
    );
    await appendAudit(
      (updatedReq as ClearanceRequest).studentName,
      'STUDENT',
      'CLEARANCE_STEP_RESUBMITTED',
      (updatedReq as ClearanceRequest).requestNumber
    );
    return ClearanceRequestSchema.parse(updatedReq);
  },

  async getOfficerQueue(officeCode?: string): Promise<OfficerQueueItem[]> {
    await delay(100);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    const items: OfficerQueueItem[] = [];

    for (const req of all) {
      for (const step of req.steps) {
        if (officeCode && step.officeCode !== officeCode) continue;
        // Include 'Locked' (Not Started) so Stage 2-4 screens (Screens 13, 14, 16) clearly show locked rows and enforce sequence
        items.push({
          requestId: req.id,
          requestNumber: req.requestNumber,
          studentId: req.studentId,
          studentName: req.studentName,
          college: normalizeCollegeName(req.college),
          department: req.department ?? 'Information Systems',
          reason: req.reason,
          submittedAt: req.submittedAt,
          step,
          documents: req.documents,
        });
      }
    }
    return items;
  },

  async addStepObligation(
    requestId: string,
    stepId: string,
    description: string,
    actorName: string
  ): Promise<ClearanceRequest> {
    if (!description.trim()) throw new Error('Obligation description is required.');
    const now = new Date().toISOString();
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    let updatedReq: ClearanceRequest | null = null;

    const nextList = all.map((req) => {
      if (req.id !== requestId) return req;
      const nextSteps = req.steps.map((s) => {
        if (s.id !== stepId) return s;
        if (s.status === 'Locked') {
          throw new Error('Cannot modify obligations while unit stage is Not Started (Locked).');
        }
        const obl: ObligationItem = {
          id: `obl-${Date.now()}`,
          description: description.trim(),
          recordedBy: actorName,
          recordedAt: now,
          settled: false,
        };
        return {
          ...s,
          obligations: [...(s.obligations ?? []), obl],
        };
      });
      updatedReq = { ...req, updatedAt: now, steps: nextSteps };
      return updatedReq;
    });

    if (!updatedReq) throw new Error('Request not found.');
    writeJson(STORAGE_KEYS.REQUESTS, nextList);
    await appendAudit(actorName, 'UNIT_OFFICER', 'OBLIGATION_RECORDED', `${requestId}: ${description.trim()}`);
    return ClearanceRequestSchema.parse(updatedReq);
  },

  async settleStepObligation(
    requestId: string,
    stepId: string,
    obligationId: string,
    actorName: string
  ): Promise<ClearanceRequest> {
    const now = new Date().toISOString();
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    let updatedReq: ClearanceRequest | null = null;

    const nextList = all.map((req) => {
      if (req.id !== requestId) return req;
      const nextSteps = req.steps.map((s) => {
        if (s.id !== stepId) return s;
        return {
          ...s,
          obligations: (s.obligations ?? []).map((o) =>
            o.id === obligationId ? { ...o, settled: !o.settled } : o
          ),
        };
      });
      updatedReq = { ...req, updatedAt: now, steps: nextSteps };
      return updatedReq;
    });

    if (!updatedReq) throw new Error('Request not found.');
    writeJson(STORAGE_KEYS.REQUESTS, nextList);
    await appendAudit(actorName, 'UNIT_OFFICER', 'OBLIGATION_UPDATED', obligationId);
    return ClearanceRequestSchema.parse(updatedReq);
  },

  async decideOfficerStep(payload: OfficerDecisionPayload): Promise<ClearanceRequest> {
    if (
      (payload.decision === 'Rejected' || payload.decision === 'Info Requested') &&
      !payload.reason?.trim()
    ) {
      throw new Error('A clear reason is mandatory when rejecting or requesting more information.');
    }

    const now = new Date().toISOString();
    await delay(120);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    let updatedReq: ClearanceRequest | null = null;
    let decidedUnitName = '';
    let decidedUnitCode = '';
    let resolvedActorId = payload.reviewerUserId;
    let decidedRemark = payload.reason?.trim() ?? '';

    const nextList = all.map((req) => {
      if (req.id !== payload.requestId) return req;
      const targetStep = req.steps.find((s) => s.id === payload.stepId);
      if (!targetStep) return req;

      // Integrity Non-Functional Requirement: cannot approve/change out of defined 4-stage sequence unless Admin overrides
      if (targetStep.status === 'Locked' && !payload.adminOverride) {
        throw new Error(
          `Integrity Rule: ${targetStep.officeName.en} cannot be modified until Stage ${targetStep.stageOrder - 1} is fully approved.`
        );
      }

      decidedUnitName = targetStep.officeName.en;
      decidedUnitCode = targetStep.officeCode;
      resolvedActorId = resolveActorUserId(
        targetStep.officeCode,
        payload.reviewerName,
        payload.reviewerUserId
      );
      decidedRemark =
        payload.reason?.trim() ||
        (payload.decision === 'Approved'
          ? 'Cleared'
          : payload.decision === 'In Review'
          ? 'Under officer verification.'
          : payload.decision === 'Pending'
          ? 'Reopened for review by System Administrator.'
          : targetStep.comment ?? '');

      let nextSteps = req.steps.map((s) => {
        if (s.id !== payload.stepId) return s;
        return {
          ...s,
          status: payload.decision as StepStatus,
          reviewerName: payload.reviewerName,
          reviewerUserId: resolvedActorId,
          reviewedAt: now,
          checklistChecked: payload.checklistChecked ?? s.checklistChecked,
          comment: decidedRemark || s.comment,
        };
      });

      const currentStageSteps = nextSteps.filter((s) => s.stageOrder === targetStep.stageOrder);
      if (currentStageSteps.every((s) => s.status === 'Approved')) {
        const nextStage = targetStep.stageOrder + 1;
        nextSteps = nextSteps.map((s) =>
          s.stageOrder === nextStage && s.status === 'Locked'
            ? { ...s, status: 'Pending', comment: 'Pending officer review.' }
            : s
        );
      }

      const allApproved = nextSteps.every((s) => s.status === 'Approved');
      const hasAction = nextSteps.some(
        (s) => s.status === 'Rejected' || s.status === 'Info Requested'
      );

      let certificateSerial = req.certificateSerial;
      if (allApproved && !certificateSerial) {
        certificateSerial = `CS-2026-${req.requestNumber.slice(-4)}`;
        const certs = normalizeLocalCertificates();
        if (!certs.some((c) => c.serialNumber === certificateSerial)) {
          const newCert: CertificateRecord = {
            serialNumber: certificateSerial,
            requestNumber: req.requestNumber,
            studentId: req.studentId,
            studentName: req.studentName,
            program: `B.Sc. in ${req.department ?? 'Information Systems'} (Regular)`,
            faculty: normalizeCollegeName(req.college),
            reason: req.reason,
            issuedAt: now,
            issuedBy: `${payload.reviewerName}, Office of the Registrar`,
            status: 'Valid',
            verificationHash: `sha256:${Math.random().toString(16).slice(2, 14)}...9a4f`,
            verificationToken: `hmac-${certificateSerial.toLowerCase()}`,
          };
          writeJson(STORAGE_KEYS.CERTIFICATES, [newCert, ...certs]);
        }
      }

      updatedReq = {
        ...req,
        updatedAt: now,
        certificateSerial,
        overallStatus: allApproved
          ? 'Completed'
          : hasAction
          ? 'Action Required'
          : 'In Progress',
        steps: nextSteps,
      };
      return updatedReq;
    });

    if (!updatedReq) throw new Error('Request not found.');
    writeJson(STORAGE_KEYS.REQUESTS, nextList);

    const finalized = updatedReq as ClearanceRequest;
    pushLocalNotification(
      `${decidedUnitName}: ${payload.decision}`,
      payload.decision === 'Approved'
        ? `${payload.reviewerName} approved ${finalized.requestNumber}.${
            finalized.overallStatus === 'Completed'
              ? ` Clearance Slip ${finalized.certificateSerial} is ready to print!`
              : ''
          }`
        : `${payload.reviewerName} set status to ${payload.decision}: "${payload.reason}"`,
      finalized.id,
      payload.decision === 'Rejected' ? 'sms' : 'email'
    );

    await appendAudit(
      payload.reviewerName,
      payload.adminOverride || payload.reviewerRole === 'ADMIN' ? 'ADMIN' : 'UNIT_OFFICER',
      `CLEARANCE_STEP_${payload.decision.toUpperCase().replace(/\s+/g, '_')}`,
      `${finalized.requestNumber} (${decidedUnitName})`,
      {
        actorUserId: resolvedActorId,
        officeCode: decidedUnitCode,
        officeName: decidedUnitName,
        requestNumber: finalized.requestNumber,
        studentId: finalized.studentId,
        studentName: finalized.studentName,
        decision: payload.decision,
        remark: decidedRemark,
      }
    );

    return ClearanceRequestSchema.parse(finalized);
  },

  async bulkApproveSteps(
    targets: Array<{ requestId: string; stepId: string }>,
    reviewerName: string,
    reviewerUserId?: string,
    reviewerRole?: UserRole,
    reason?: string,
    adminOverride?: boolean
  ): Promise<number> {
    return this.bulkDecideSteps(
      targets,
      'Approved',
      reason?.trim() || 'Cleared',
      reviewerName,
      reviewerUserId,
      reviewerRole,
      adminOverride
    );
  },

  async bulkDecideSteps(
    targets: Array<{ requestId: string; stepId: string }>,
    decision: 'Approved' | 'Rejected' | 'Info Requested' | 'In Review',
    reason: string,
    reviewerName: string,
    reviewerUserId?: string,
    reviewerRole?: UserRole,
    adminOverride?: boolean
  ): Promise<number> {
    if ((decision === 'Rejected' || decision === 'Info Requested') && !reason.trim()) {
      throw new Error('A batch remark is mandatory when rejecting or requesting more info.');
    }
    let count = 0;
    for (const item of targets) {
      await this.decideOfficerStep({
        requestId: item.requestId,
        stepId: item.stepId,
        decision,
        reason: reason.trim() || (decision === 'Approved' ? 'Cleared' : 'Under officer verification.'),
        reviewerName,
        reviewerUserId,
        reviewerRole,
        checklistChecked: decision === 'Approved' ? [true, true, true] : undefined,
        adminOverride,
      });
      count += 1;
    }
    return count;
  },

  async sendEscalationReminder(
    targets: Array<{
      requestId: string;
      requestNumber: string;
      studentName: string;
      officeName?: string;
    }>,
    actorName: string,
    actorUserId?: string
  ): Promise<number> {
    await delay(100);
    for (const t of targets) {
      pushLocalNotification(
        `SLA Reminder: ${t.requestNumber}`,
        `Admin (${actorName}) dispatched a priority clearance reminder for ${t.studentName}${
          t.officeName ? ` (${t.officeName})` : ''
        }.`,
        t.requestId,
        'in-system'
      );
    }
    if (targets.length > 0) {
      await appendAudit(
        actorName,
        'ADMIN',
        'SLA_REMINDER_DISPATCHED',
        `${targets.length} request(s): ${targets
          .slice(0, 3)
          .map((t) => t.requestNumber)
          .join(', ')}`,
        { actorUserId: actorUserId ?? 'ADMIN-001' }
      );
    }
    return targets.length;
  },

  async getNotifications(): Promise<NotificationItem[]> {
    if (auth.currentUser) {
      const list = await fetchFirebaseNotifications(auth.currentUser.uid);
      return z.array(NotificationSchema).parse(list);
    }

    await delay(70);
    const list = readJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    return z.array(NotificationSchema).parse(list);
  },

  async markAllNotificationsRead(): Promise<NotificationItem[]> {
    if (auth.currentUser) {
      return markAllFirebaseNotificationsRead(auth.currentUser.uid);
    }
    const list = readJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const updated = list.map((n) => ({ ...n, read: true }));
    writeJson(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  },

  async verifyCertificate(serialOrToken: string): Promise<CertificateRecord | null> {
    const clean = serialOrToken.trim();
    if (!clean) return null;

    try {
      const fbCert = await verifyFirebaseCertificate(clean);
      if (fbCert) {
        return CertificateRecordSchema.parse(fbCert);
      }
    } catch {
      // Fall back cleanly to local registrar certificates
    }

    await delay(100);
    const upper = clean.toUpperCase();
    const certs = normalizeLocalCertificates();
    const match =
      certs.find(
        (c) =>
          c.serialNumber.toUpperCase() === upper ||
          c.verificationToken.toUpperCase() === upper ||
          c.requestNumber.toUpperCase() === upper
      ) ?? null;
    return match ? CertificateRecordSchema.parse(match) : null;
  },

  async getAllCertificates(): Promise<CertificateRecord[]> {
    await delay(90);
    return z.array(CertificateRecordSchema).parse(normalizeLocalCertificates());
  },

  async sendSlipEmailCopy(serialNumber: string, recipientEmail: string, actorName: string) {
    await delay(120);
    pushLocalNotification(
      `Clearance Slip ${serialNumber} emailed`,
      `PDF copy dispatched to ${recipientEmail}.`,
      undefined,
      'email'
    );
    await appendAudit(actorName, 'STUDENT', 'CLEARANCE_SLIP_EMAILED', `${serialNumber} -> ${recipientEmail}`);
  },

  async revokeCertificate(
    serialNumber: string,
    reason: string,
    actorName: string
  ): Promise<CertificateRecord> {
    await delay(120);
    const certs = normalizeLocalCertificates();
    let updatedCert: CertificateRecord | null = null;
    const next = certs.map((c) => {
      if (c.serialNumber !== serialNumber) return c;
      updatedCert = {
        ...c,
        status: 'Revoked',
        revocationReason: reason.trim() || 'Revoked by Registrar Office.',
      };
      return updatedCert;
    });
    if (!updatedCert) throw new Error('Certificate not found.');
    writeJson(STORAGE_KEYS.CERTIFICATES, next);
    await appendAudit(actorName, 'ADMIN', 'CERTIFICATE_REVOKED', serialNumber);
    return CertificateRecordSchema.parse(updatedCert);
  },

  async reinstateCertificate(
    serialNumber: string,
    actorName: string
  ): Promise<CertificateRecord> {
    await delay(120);
    const certs = normalizeLocalCertificates();
    let updatedCert: CertificateRecord | null = null;
    const next = certs.map((c) => {
      if (c.serialNumber !== serialNumber) return c;
      updatedCert = {
        ...c,
        status: 'Valid',
        revocationReason: undefined,
      };
      return updatedCert;
    });
    if (!updatedCert) throw new Error('Certificate not found.');
    writeJson(STORAGE_KEYS.CERTIFICATES, next);
    await appendAudit(actorName, 'ADMIN', 'CERTIFICATE_REINSTATED', serialNumber);
    return CertificateRecordSchema.parse(updatedCert);
  },

  async getCertificateBySerial(serial: string): Promise<CertificateRecord | null> {
    return this.verifyCertificate(serial);
  },

  async getAdminAnalytics(): Promise<AdminAnalyticsData> {
    await delay(100);
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    const pendingLive = all.filter((r) => r.overallStatus === 'In Progress').length;
    const completedLive = all.filter((r) => r.overallStatus === 'Completed').length;
    const actionLive = all.filter((r) => r.overallStatus === 'Action Required').length;

    // Matches PDF Screen 06 baseline + reflects live updates
    const completed = 762 + completedLive;
    const pending = 465 + pendingLive;
    const rejected = 50 + actionLive;

    return {
      totals: {
        totalRequests: completed + pending + rejected,
        pending,
        completed,
        rejected,
        actionRequired: actionLive,
        avgTurnaroundHours: 11.2,
        certificatesIssuedThisYear: completed,
      },
      requestsOverTime: [
        { week: 'Jun', submitted: 140, completed: 118, rejected: 6 },
        { week: 'Jul', submitted: 220, completed: 175, rejected: 9 },
        { week: 'Aug', submitted: 170, completed: 132, rejected: 7 },
        { week: 'Sep', submitted: 120, completed: 96, rejected: 5 },
        { week: 'Oct', submitted: 345, completed: 245, rejected: 14 },
        { week: 'Nov', submitted: 289, completed: 198, rejected: 11 },
      ],
      officePerformance: [
        { office: 'Library', officeCode: 'LIBRARY', avgHours: 7, slaHours: 24, pendingCount: 12, slaBreaches: 0, approvalRatioPct: 95 },
        { office: 'Cafeteria', officeCode: 'CAFETERIA', avgHours: 5, slaHours: 24, pendingCount: 9, slaBreaches: 0, approvalRatioPct: 98 },
        { office: 'Dormitory', officeCode: 'DORMITORY', avgHours: 8, slaHours: 24, pendingCount: 15, slaBreaches: 0, approvalRatioPct: 96 },
        { office: 'Sports & Prop', officeCode: 'PROPERTY_STORE', avgHours: 9, slaHours: 24, pendingCount: 6, slaBreaches: 0, approvalRatioPct: 94 },
        { office: 'Finance', officeCode: 'FINANCE', avgHours: 16, slaHours: 48, pendingCount: 27, slaBreaches: 3, approvalRatioPct: 82 },
        { office: 'Dept Head', officeCode: 'DEPARTMENT', avgHours: 12, slaHours: 48, pendingCount: 21, slaBreaches: 1, approvalRatioPct: 91 },
        { office: 'Dean', officeCode: 'COLLEGE_DEAN', avgHours: 13, slaHours: 48, pendingCount: 18, slaBreaches: 1, approvalRatioPct: 93 },
        { office: 'Registrar', officeCode: 'REGISTRAR', avgHours: 11, slaHours: 48, pendingCount: 33, slaBreaches: 0, approvalRatioPct: 97 },
      ],
      rejectionsByReason: [
        { reason: 'Unpaid Cost-Sharing Balance', count: 29 },
        { reason: 'Unreturned Library Book', count: 14 },
        { reason: 'Dormitory Key / Inspection', count: 5 },
        { reason: 'Lab / Project Material Pending', count: 4 },
      ],
      facultyCompletionRates: [
        { faculty: 'Agriculture and Natural Resources', department: 'Natural Resource Management', completionRatePct: 88, totalStudents: 245 },
        { faculty: 'Engineering', department: 'Civil Engineering', completionRatePct: 81, totalStudents: 368 },
        { faculty: 'Computing', department: 'Information Systems', completionRatePct: 89, totalStudents: 312 },
        { faculty: 'Natural and Computational Sciences', department: 'Biology', completionRatePct: 86, totalStudents: 220 },
        { faculty: 'Medicine and Health Sciences', department: 'Public Health', completionRatePct: 91, totalStudents: 295 },
        { faculty: 'Social Sciences and Humanities', department: 'English Language and Literature', completionRatePct: 87, totalStudents: 260 },
        { faculty: 'Business and Economics', department: 'Accounting and Finance', completionRatePct: 92, totalStudents: 284 },
        { faculty: 'Education and Behavioural Studies', department: 'Psychology', completionRatePct: 90, totalStudents: 190 },
        { faculty: 'School of Law', department: 'Law', completionRatePct: 94, totalStudents: 145 },
      ],
      peakDayHeatmap: [
        { day: 'Mon', morning: 38, midday: 52, afternoon: 29 },
        { day: 'Tue', morning: 44, midday: 61, afternoon: 34 },
        { day: 'Wed', morning: 32, midday: 47, afternoon: 26 },
        { day: 'Thu', morning: 49, midday: 68, afternoon: 41 },
        { day: 'Fri', morning: 28, midday: 35, afternoon: 19 },
      ],
      bottleneckOffice: 'Finance (16h avg · 27 pending)',
      lastAggregatedAt: new Date().toISOString(),
    };
  },

  async getAuditLogs(): Promise<AuditLogEntry[]> {
    await delay(80);
    return readJson<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  },

  async getDecisionActivityLogs(officeCode?: string): Promise<AuditLogEntry[]> {
    await delay(70);
    const rawAudit = readJson<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
    const requests = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);

    const decisionActions = new Set([
      'CLEARANCE_STEP_APPROVED',
      'CLEARANCE_STEP_REJECTED',
      'CLEARANCE_STEP_INFO_REQUESTED',
      'CLEARANCE_SLIP_ISSUED',
    ]);

    const normalizedFromAudit: AuditLogEntry[] = rawAudit
      .filter((log) => decisionActions.has(log.action) || Boolean(log.decision))
      .map((log) => {
        const inferredDecision: AuditLogEntry['decision'] =
          log.decision ??
          (log.action.includes('REJECTED')
            ? 'Rejected'
            : log.action.includes('INFO_REQUESTED')
            ? 'Info Requested'
            : 'Approved');

        const reqNum =
          log.requestNumber ??
          (log.entity.match(/CL-\d{4}-\d+/)?.[0] ?? undefined);
        const matchedReq = reqNum
          ? requests.find((r) => r.requestNumber === reqNum)
          : undefined;
        const unitMatch = log.officeCode
          ? MWU_OFFICES.find((o) => o.code === log.officeCode)
          : MWU_OFFICES.find((o) =>
              log.entity.toLowerCase().includes(o.name.en.toLowerCase())
            );
        const resolvedOfficeCode = log.officeCode ?? unitMatch?.code;

        return {
          ...log,
          actorUserId: resolveActorUserId(resolvedOfficeCode, log.actor, log.actorUserId),
          officeCode: resolvedOfficeCode,
          officeName: log.officeName ?? unitMatch?.name.en,
          requestNumber: reqNum ?? matchedReq?.requestNumber,
          studentId: log.studentId ?? matchedReq?.studentId,
          studentName: log.studentName ?? matchedReq?.studentName,
          decision: inferredDecision,
        };
      });

    // Deduplicate against reviewed steps stored in clearance requests so historical seed decisions also show up
    const seenKeys = new Set(
      normalizedFromAudit.map(
        (e) =>
          `${e.requestNumber ?? ''}|${e.officeCode ?? ''}|${e.decision ?? ''}|${e.timestamp.slice(0, 16)}`
      )
    );

    const synthesizedFromRequests: AuditLogEntry[] = [];
    for (const req of requests) {
      for (const step of req.steps) {
        if (
          !step.reviewedAt ||
          (step.status !== 'Approved' &&
            step.status !== 'Rejected' &&
            step.status !== 'Info Requested')
        ) {
          continue;
        }
        const key = `${req.requestNumber}|${step.officeCode}|${step.status}|${step.reviewedAt.slice(0, 16)}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const actorName = step.reviewerName ?? `${step.officeName.en} Officer`;
        synthesizedFromRequests.push({
          id: `act-${req.id}-${step.id}`,
          actor: actorName,
          actorUserId: resolveActorUserId(step.officeCode, actorName, step.reviewerUserId),
          role: step.officeCode === 'REGISTRAR' ? 'REGISTRAR' : 'UNIT_OFFICER',
          action: `CLEARANCE_STEP_${step.status.toUpperCase().replace(/\s+/g, '_')}`,
          entity: `${req.requestNumber} (${step.officeName.en})`,
          ipAddress: '10.14.20.88',
          timestamp: step.reviewedAt,
          officeCode: step.officeCode,
          officeName: step.officeName.en,
          requestNumber: req.requestNumber,
          studentId: req.studentId,
          studentName: req.studentName,
          decision: step.status,
          remark: step.comment,
        });
      }
    }

    const merged = [...normalizedFromAudit, ...synthesizedFromRequests]
      .filter((entry) => !officeCode || entry.officeCode === officeCode)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return merged;
  },

  async getAnnouncements(): Promise<AnnouncementItem[]> {
    await delay(80);
    return readJson<AnnouncementItem[]>(STORAGE_KEYS.ANNOUNCEMENTS, INITIAL_ANNOUNCEMENTS);
  },

  async addAnnouncement(
    titleEn: string,
    bodyEn: string,
    category: string,
    actorName: string
  ): Promise<AnnouncementItem[]> {
    const dateLabel = new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    const created: AnnouncementItem = {
      id: `ann-${Date.now()}`,
      title: { en: titleEn, om: titleEn, am: titleEn },
      body: { en: bodyEn, om: bodyEn, am: bodyEn },
      date: dateLabel,
      category: category || 'Registrar Notice',
    };

    const list = readJson<AnnouncementItem[]>(STORAGE_KEYS.ANNOUNCEMENTS, INITIAL_ANNOUNCEMENTS);
    const next = [created, ...list];
    writeJson(STORAGE_KEYS.ANNOUNCEMENTS, next);
    await appendAudit(actorName, 'ADMIN', 'ANNOUNCEMENT_PUBLISHED', titleEn);
    return next;
  },

  async getUsersDirectory(): Promise<UserDirectoryEntry[]> {
    const dir = await loadUsersDir();
    return dir;
  },

  async addUserAccount(
    entry: Omit<UserDirectoryEntry, 'id'>,
    actorName: string
  ): Promise<UserDirectoryEntry[]> {
    const list = await loadUsersDir();
    const created: UserDirectoryEntry = {
      ...entry,
      email: entry.email || generateInstitutionalEmail(entry.username),
      password: entry.password || generateSixDigitPassword(),
      id: `usr-${Date.now()}`,
    };
    const next = [created, ...list];
    await saveUsersDir(next);
    await appendAudit(actorName, 'ADMIN', 'USER_ACCOUNT_CREATED', `${created.fullName} (${created.role})`);
    return next;
  },

  async updateUserAccount(
    id: string,
    patch: Partial<UserDirectoryEntry>,
    actorName: string
  ): Promise<UserDirectoryEntry[]> {
    const list = await loadUsersDir();
    const next = list.map((u) => (u.id === id ? { ...u, ...patch } : u));
    await saveUsersDir(next);
    await appendAudit(actorName, 'ADMIN', 'USER_ACCOUNT_UPDATED', id);
    return next;
  },

  async deleteUserAccount(id: string, actorName: string): Promise<UserDirectoryEntry[]> {
    const list = await loadUsersDir();
    const target = list.find((u) => u.id === id);
    const next = list.filter((u) => u.id !== id);
    await saveUsersDir(next);
    await appendAudit(actorName, 'ADMIN', 'USER_ACCOUNT_DELETED', target?.fullName ?? id);
    return next;
  },

  async deleteRequest(requestId: string, actorName: string): Promise<ClearanceRequest[]> {
    const all = readJson<ClearanceRequest[]>(STORAGE_KEYS.REQUESTS, INITIAL_REQUESTS);
    const target = all.find((r) => r.id === requestId);
    const next = all.filter((r) => r.id !== requestId);
    writeJson(STORAGE_KEYS.REQUESTS, next);
    await appendAudit(actorName, 'ADMIN', 'CLEARANCE_REQUEST_DELETED', target?.requestNumber ?? requestId);
    return next;
  },

  async importStudentsBulk(
    rows: Array<{
      studentId: string;
      fullName: string;
      college?: string;
      department?: string;
      yearOfStudy?: number;
      programType?: ProgramType;
      phone?: string;
      email?: string;
      password?: string;
    }>,
    actorName: string,
    overwriteExisting = false
  ): Promise<BulkStudentImportResult> {
    const existing = await loadUsersDir();
    const byUsername = new Map<string, UserDirectoryEntry>();
    for (const u of existing) {
      byUsername.set(u.username.trim().toUpperCase(), u);
    }

    let importedCount = 0;
    let updatedCount = 0;
    let skippedDuplicates = 0;
    const seenInBatch = new Set<string>();
    const newlyCreatedOrUpdated: UserDirectoryEntry[] = [];
    const sampleGenerated: BulkStudentImportResult['sampleGenerated'] = [];
    const ts = Date.now();

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const studentId = String(r.studentId ?? '').trim();
      const fullName = String(r.fullName ?? '').trim();
      if (!studentId || !fullName) continue;

      const key = studentId.toUpperCase();
      if (seenInBatch.has(key)) {
        skippedDuplicates += 1;
        continue;
      }
      seenInBatch.add(key);

      const generatedEmail = r.email?.trim() || generateInstitutionalEmail(studentId);
      const generatedPassword = r.password?.trim() || generateSixDigitPassword();
      const existingEntry = byUsername.get(key);

      if (existingEntry) {
        if (!overwriteExisting) {
          skippedDuplicates += 1;
          continue;
        }
        const updatedEntry: UserDirectoryEntry = {
          ...existingEntry,
          fullName,
          college: normalizeCollegeName(r.college?.trim() || existingEntry.college),
          departmentOrOffice:
            r.department?.trim() || existingEntry.departmentOrOffice || 'Information Systems',
          yearOfStudy: r.yearOfStudy ?? existingEntry.yearOfStudy ?? 4,
          programType: r.programType ?? existingEntry.programType ?? 'Regular',
          phone: r.phone?.trim() || existingEntry.phone,
          email: existingEntry.email || generatedEmail,
          password: existingEntry.password || generatedPassword,
          status: 'Active',
        };
        byUsername.set(key, updatedEntry);
        updatedCount += 1;
        if (sampleGenerated.length < 8) {
          sampleGenerated.push({
            studentId: updatedEntry.username,
            fullName: updatedEntry.fullName,
            email: updatedEntry.email ?? generatedEmail,
            password: updatedEntry.password ?? generatedPassword,
            department: updatedEntry.departmentOrOffice,
          });
        }
        continue;
      }

      const created: UserDirectoryEntry = {
        id: `stu-${ts}-${i}`,
        username: studentId,
        password: generatedPassword,
        fullName,
        role: 'STUDENT',
        college: normalizeCollegeName(r.college?.trim()),
        departmentOrOffice: r.department?.trim() || 'Information Systems',
        yearOfStudy: r.yearOfStudy && Number.isFinite(r.yearOfStudy) ? r.yearOfStudy : 4,
        programType: r.programType ?? 'Regular',
        phone: r.phone?.trim() || '+251 911 00 00 00',
        email: generatedEmail,
        status: 'Active',
      };
      byUsername.set(key, created);
      newlyCreatedOrUpdated.push(created);
      importedCount += 1;

      if (sampleGenerated.length < 8) {
        sampleGenerated.push({
          studentId: created.username,
          fullName: created.fullName,
          email: created.email ?? generatedEmail,
          password: created.password ?? generatedPassword,
          department: created.departmentOrOffice,
        });
      }
    }

    const existingNonUpdated = existing.map((u) => byUsername.get(u.username.trim().toUpperCase()) ?? u);
    const combined = [...newlyCreatedOrUpdated, ...existingNonUpdated];
    await saveUsersDir(combined);

    if (importedCount > 0 || updatedCount > 0) {
      await appendAudit(
        actorName,
        'ADMIN',
        'STUDENTS_EXCEL_IMPORTED',
        `Imported ${importedCount}, updated ${updatedCount}, skipped ${skippedDuplicates} duplicates`
      );
    }

    return {
      importedCount,
      updatedCount,
      skippedDuplicates,
      totalProcessed: rows.length,
      sampleGenerated,
    };
  },

  async importStudentsCsv(csvText: string, actorName: string): Promise<BulkStudentImportResult> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsedRows: Array<{
      studentId: string;
      fullName: string;
      college?: string;
      department?: string;
      password?: string;
      email?: string;
    }> = [];

    for (const line of lines) {
      if (line.toLowerCase().startsWith('student_id')) continue;
      const parts = line.split(',').map((s) => s.trim());
      const [studentId, fullName, colOrDept, maybeDeptOrPwd] = parts;
      if (!studentId || !fullName) continue;
      parsedRows.push({
        studentId,
        fullName,
        department: colOrDept || 'Information Systems',
        password: maybeDeptOrPwd || undefined,
      });
    }

    return this.importStudentsBulk(parsedRows, actorName, false);
  },
};
