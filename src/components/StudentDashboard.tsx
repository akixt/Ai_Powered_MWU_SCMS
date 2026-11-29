import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  Printer,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { INITIAL_FAQS, MWU_OFFICES } from '../data/mockClearance';
import {
  getDepartmentsForCollege,
  MWU_COLLEGES_CATALOG,
  MWU_COLLEGE_NAMES,
  normalizeCollegeName,
} from '../data/mwuAcademics';
import {
  QUERY_KEYS,
  useCreateRequestMutation,
  useNotificationsQuery,
  useResubmitStepMutation,
  useStudentRequests,
} from '../hooks/useClearanceQueries';
import { UI_COPY } from '../i18n/translations';
import { clearanceApi } from '../lib/api';
import type {
  AuthUser,
  CertificateRecord,
  ClearanceReason,
  ClearanceRequest,
  ClearanceStep,
  Locale,
  UploadedDocument,
} from '../types/clearance';
import { ClearanceSlipPanel } from './ClearanceSlipPanel';
import { MwuPortalShell, type PortalNavItem } from './MwuPortalShell';
import { StatusBadge } from './StatusBadge';

type StudentSection =
  | 'dashboard'
  | 'new-request'
  | 'status'
  | 'documents'
  | 'notifications'
  | 'help';

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const DRAFT_KEY = 'mwu_scms_request_draft_v2';

interface StudentDashboardProps {
  user: AuthUser;
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  onBackHome: () => void;
  onOpenCertificate: (cert: CertificateRecord) => void;
}

export function StudentDashboard({
  user,
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onLogout,
  onBackHome,
}: StudentDashboardProps) {
  const t = UI_COPY[locale];
  const profile = user.studentProfile!;
  const qc = useQueryClient();

  const { data: requests = [], isLoading } = useStudentRequests(profile.studentId);
  const { data: notifications = [] } = useNotificationsQuery();
  const createMutation = useCreateRequestMutation(profile.studentId);
  const resubmitMutation = useResubmitStepMutation(profile.studentId);

  const [section, setSection] = useState<StudentSection>('dashboard');
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [inspectStep, setInspectStep] = useState<ClearanceStep | null>(null);
  const [resolvingStep, setResolvingStep] = useState<{
    request: ClearanceRequest;
    step: ClearanceStep;
  } | null>(null);

  // Screen 03: Request Form state
  const [formFullName, setFormFullName] = useState(profile.fullName);
  const [formStudentId, setFormStudentId] = useState(profile.studentId);
  const [formAcademicYear, setFormAcademicYear] = useState('2026/2027');
  const [formCollege, setFormCollege] = useState(normalizeCollegeName(profile.faculty));
  const [formDepartment, setFormDepartment] = useState(profile.department || 'Information Systems');
  const [formYearOfStudy, setFormYearOfStudy] = useState(`Year ${profile.yearOfStudy}`);
  const [formReason, setFormReason] = useState<ClearanceReason>('Graduation');
  const [formPhone, setFormPhone] = useState(profile.phone || '+251 911 22 33 44');
  const [formEmail, setFormEmail] = useState(profile.email || 'aklilu.tibebu@mwu.edu.et');
  const [formNotes, setFormNotes] = useState('');
  const [formConfirmed, setFormConfirmed] = useState(true);
  const [stagedDocs, setStagedDocs] = useState<UploadedDocument[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);
  const idInputRef = useRef<HTMLInputElement>(null);
  const letterInputRef = useRef<HTMLInputElement>(null);

  // Resubmit / Resolve rejected step state
  const [resubmitNote, setResubmitNote] = useState('');
  const [resubmitFile, setResubmitFile] = useState<UploadedDocument | undefined>(undefined);

  // Screen 07: Printable Clearance Slip
  const [slipCert, setSlipCert] = useState<CertificateRecord | null>(null);
  const [slipLoading, setSlipLoading] = useState(false);

  // Help FAQ accordion state
  const [openFaqId, setOpenFaqId] = useState<string | null>(INITIAL_FAQS[0].id);

  const configurableTypes = useMemo(() => clearanceApi.getConfigurableClearanceTypes(), []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.notes) setFormNotes(parsed.notes);
        if (parsed.reason) setFormReason(parsed.reason);
      }
    } catch {
      // ignore
    }
  }, []);

  const activeRequest = useMemo(
    () => requests.find((r) => r.id === selectedRequestId) ?? requests[0] ?? null,
    [requests, selectedRequestId]
  );

  const completedRequest = useMemo(
    () =>
      activeRequest?.overallStatus === 'Completed'
        ? activeRequest
        : requests.find((r) => r.overallStatus === 'Completed') ?? null,
    [activeRequest, requests]
  );

  // Automatically load Clearance Slip certificate whenever entering Documents or when completedRequest changes
  useEffect(() => {
    let active = true;
    const targetReq = completedRequest;
    if (!targetReq) {
      setSlipCert(null);
      return;
    }
    setSlipLoading(true);
    const serial =
      targetReq.certificateSerial ?? `CS-2026-${targetReq.requestNumber.slice(-4)}`;
    clearanceApi
      .verifyCertificate(serial)
      .then((found) => {
        if (!active) return;
        if (found) {
          setSlipCert(found);
        } else {
          setSlipCert({
            serialNumber: serial,
            requestNumber: targetReq.requestNumber,
            studentId: targetReq.studentId,
            studentName: targetReq.studentName,
            program: `B.Sc. in ${targetReq.department ?? profile.department} (${profile.programType})`,
            faculty: normalizeCollegeName(targetReq.college ?? profile.faculty),
            reason: targetReq.reason,
            issuedAt: targetReq.updatedAt,
            issuedBy: 'W/ro Selam G., Office of the Registrar',
            status: 'Valid',
            verificationHash: 'sha256:verified-mwu-registrar',
            verificationToken: `hmac-${serial.toLowerCase()}`,
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setSlipCert(null);
      })
      .finally(() => {
        if (active) setSlipLoading(false);
      });
    return () => {
      active = false;
    };
  }, [completedRequest, profile.department, profile.faculty, profile.programType]);

  const metrics = useMemo(() => {
    const steps = activeRequest?.steps ?? [];
    const total = steps.length || 8;
    const approved = steps.filter((s) => s.status === 'Approved').length;
    const locked = steps.filter((s) => s.status === 'Locked').length;
    const rejected = steps.filter(
      (s) => s.status === 'Rejected' || s.status === 'Info Requested'
    ).length;
    const pct = total > 0 ? Math.round((approved / total) * 100) : 0;
    const clearedNames = steps.filter((s) => s.status === 'Approved').map((s) => s.officeName.en);
    const actionNames = steps
      .filter((s) => s.status === 'Rejected' || s.status === 'Info Requested')
      .map((s) => s.officeName.en);
    return { total, approved, locked, rejected, pct, clearedNames, actionNames };
  }, [activeRequest]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'new-request', label: 'New Clearance Request', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'status', label: 'Clearance Status', icon: <Clock className="h-4 w-4" /> },
    { id: 'documents', label: 'Documents', icon: <FileText className="h-4 w-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      badge: unreadCount > 0 ? unreadCount : undefined,
      icon: <Bell className="h-4 w-4" />,
    },
    { id: 'help', label: 'Help and Support', icon: <HelpCircle className="h-4 w-4" /> },
  ];

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    const accepted: UploadedDocument[] = [];
    const list = Array.from(files);

    try {
      for (let i = 0; i < list.length; i += 1) {
        const f = list[i];
        if (!ALLOWED_MIME_TYPES.includes(f.type)) {
          setUploadError(`Unsupported format "${f.name}". Only PDF, JPG, and PNG are allowed.`);
          continue;
        }
        if (f.size > MAX_FILE_BYTES) {
          setUploadError(`"${f.name}" exceeds the 5 MB limit.`);
          continue;
        }
        setUploadProgress(Math.round(((i + 0.5) / list.length) * 100));
        const doc = await clearanceApi.uploadDocument(f, profile.studentId);
        accepted.push(doc);
        setUploadProgress(Math.round(((i + 1) / list.length) * 100));
      }

      if (accepted.length > 0) {
        setStagedDocs((prev) => [...prev, ...accepted]);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process selected file.');
    } finally {
      window.setTimeout(() => setUploadProgress(null), 250);
    }
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ reason: formReason, notes: formNotes, savedAt: new Date().toISOString() })
      );
      setFormFeedback('Draft saved locally. You can complete and submit anytime.');
    } catch {
      setFormFeedback('Draft could not be saved.');
    }
  };

  const handleSubmitNewRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    if (!formConfirmed) {
      setFormFeedback('Please confirm that your submitted details and documents are accurate.');
      return;
    }

    try {
      const created = await createMutation.mutateAsync({
        studentId: formStudentId.trim() || profile.studentId,
        studentName: formFullName.trim() || profile.fullName,
        college: formCollege,
        department: formDepartment,
        academicYear: formAcademicYear,
        reason: formReason,
        notes: formNotes.trim() || undefined,
        documents: stagedDocs,
      });
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setSelectedRequestId(created.id);
      setStagedDocs([]);
      setFormNotes('');
      setFormFeedback(null);
      setSection('status');
    } catch (err) {
      setFormFeedback(
        err instanceof Error ? err.message : 'Unable to submit clearance request.'
      );
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingStep || !resubmitNote.trim()) return;
    setUploadError(null);
    try {
      const updated = await resubmitMutation.mutateAsync({
        requestId: resolvingStep.request.id,
        stepId: resolvingStep.step.id,
        note: resubmitNote.trim(),
        attachment: resubmitFile,
      });
      setSelectedRequestId(updated.id);
      setResolvingStep(null);
      setResubmitNote('');
      setResubmitFile(undefined);
      setSection('status');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to submit step resolution.'
      );
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const updated = await clearanceApi.markAllNotificationsRead();
      qc.setQueryData(QUERY_KEYS.notifications, updated);
    } catch {
      // ignore transient notification sync errors
    }
  };

  const firstName = profile.fullName.split(' ')[0];

  return (
    <MwuPortalShell
      userLabel={`${profile.fullName} (${profile.studentId})`}
      navItems={navItems}
      activeNavId={section}
      onSelectNav={(id) => {
        setResolvingStep(null);
        setSection(id as StudentSection);
      }}
      locale={locale}
      onChangeLocale={onChangeLocale}
      dark={dark}
      onToggleDark={onToggleDark}
      onLogout={onLogout}
      onBackHome={onBackHome}
    >
      {/* SCREEN 02: STUDENT DASHBOARD */}
      {section === 'dashboard' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B3C7A] dark:text-white">
                {t.dashboardTitle}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Welcome, {firstName}! Here is the summary of your clearance request
                {activeRequest ? ` (${activeRequest.requestNumber})` : ''}.
              </p>
            </div>
            {requests.length > 1 && (
              <select
                aria-label="Select active clearance request"
                value={activeRequest?.id ?? ''}
                onChange={(e) => setSelectedRequestId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requestNumber} · {r.reason} ({r.overallStatus})
                  </option>
                ))}
              </select>
            )}
          </div>

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-24 animate-pulse rounded-xl bg-white dark:bg-slate-900" />
              ))}
            </div>
          ) : (
            <>
              {/* 4 Summary Cards (PDF Screen 02) */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#0B3C7A] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Overall Status
                  </div>
                  <div
                    className={`mt-1.5 text-lg font-bold ${
                      activeRequest?.overallStatus === 'Completed'
                        ? 'text-[#1E8E5A]'
                        : activeRequest?.overallStatus === 'Action Required'
                        ? 'text-red-600'
                        : 'text-[#0B3C7A] dark:text-sky-300'
                    }`}
                  >
                    {activeRequest?.overallStatus ?? 'Not Submitted'}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#1E8E5A] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Units Approved
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#1E8E5A] tabular-nums">
                    {metrics.approved} / {metrics.total}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 border-t-4 border-t-slate-500 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Locked Units
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-slate-700 tabular-nums dark:text-slate-200">
                    {metrics.locked}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 border-t-4 border-t-red-600 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Rejected Units
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-red-600 tabular-nums">
                    {metrics.rejected}
                  </div>
                </div>
              </div>

              {/* Clearance Progress Bar Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Clearance Progress
                  </h2>
                  <span className="font-mono text-sm font-bold text-[#1E8E5A] tabular-nums">
                    {metrics.pct}%
                  </span>
                </div>
                <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#1E8E5A] transition-all duration-500"
                    style={{ width: `${metrics.pct}%` }}
                  />
                </div>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                  {activeRequest ? (
                    <>
                      Cleared:{' '}
                      <span className="font-medium">
                        {metrics.clearedNames.length > 0 ? metrics.clearedNames.join(', ') : 'None yet'}
                      </span>
                      {metrics.actionNames.length > 0 && (
                        <>
                          {' '}
                          · Waiting for you:{' '}
                          <span className="font-semibold text-red-600">
                            {metrics.actionNames.join(', ')}
                          </span>
                        </>
                      )}{' '}
                      · Locked:{' '}
                      <span className="font-medium">{metrics.locked} unit(s)</span> (Stage 2-4)
                    </>
                  ) : (
                    'No active clearance request found. Click Submit New Request to start.'
                  )}
                </p>
              </div>

              {/* Bottom 2-Column Split: Recent Notifications + Quick Actions */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                    <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                      {t.notificationsTitle}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('notifications')}
                      className="text-xs font-semibold text-[#0B3C7A] hover:underline dark:text-sky-400"
                    >
                      View all
                    </button>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {notifications.slice(0, 4).map((n) => {
                      const isReject = n.title.toLowerCase().includes('reject');
                      const isApprove =
                        n.title.toLowerCase().includes('cleared') ||
                        n.title.toLowerCase().includes('approved');
                      return (
                        <div
                          key={n.id}
                          className={`rounded-lg border border-slate-100 border-l-4 p-3 text-xs dark:border-slate-800 ${
                            isReject
                              ? 'border-l-red-600 bg-red-50/50 dark:bg-red-950/20'
                              : isApprove
                              ? 'border-l-[#1E8E5A] bg-emerald-50/50 dark:bg-emerald-950/20'
                              : 'border-l-[#0B3C7A] bg-slate-50 dark:bg-slate-950'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {n.title}
                            </span>
                            {n.channel && (
                              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-500 border border-slate-200 dark:border-slate-700 dark:bg-slate-900">
                                {n.channel}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                            {n.message}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="border-b border-slate-100 pb-3 text-sm font-bold text-[#0B3C7A] dark:border-slate-800 dark:text-white">
                    Quick Actions
                  </h2>
                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setSection('new-request')}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B3C7A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#082d5e]"
                    >
                      <PlusCircle className="h-4 w-4" />
                      <span>Submit New Request</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('status')}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E8E5A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#177247]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Track My Clearance</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('new-request')}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <UploadCloud className="h-4 w-4 text-[#0B3C7A] dark:text-[#E0A800]" />
                      <span>Upload Documents</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('documents')}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E0A800] px-4 py-2.5 text-xs font-bold text-[#08244D] hover:bg-[#c89600]"
                    >
                      <Printer className="h-4 w-4" />
                      <span>
                        Print Clearance Slip{' '}
                        {completedRequest ? '(Ready)' : `(${metrics.approved}/8)`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SCREEN 03: CLEARANCE REQUEST FORM (or Resolve Rejected Unit Flow) */}
      {section === 'new-request' && (
        <div className="space-y-5">
          {resolvingStep ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h1 className="text-lg font-bold text-red-700 dark:text-red-400">
                    Resolve Rejected Unit: {resolvingStep.step.officeName[locale]}
                  </h1>
                  <p className="text-xs text-slate-500">
                    Request #{resolvingStep.request.requestNumber} · Approved units remain preserved.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setResolvingStep(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                >
                  Back to Status
                </button>
              </div>

              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
                <div className="font-bold">Officer Remark ({resolvingStep.step.reviewerName})</div>
                <p className="mt-1">{resolvingStep.step.comment}</p>
                {resolvingStep.step.obligations && resolvingStep.step.obligations.length > 0 && (
                  <ul className="mt-2 list-disc pl-4 space-y-1">
                    {resolvingStep.step.obligations.map((o) => (
                      <li key={o.id}>
                        {o.description} ({o.settled ? 'Settled' : 'Unsettled'})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={handleResolveSubmit} className="mt-5 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200">
                    Resolution Note / Payment Reference *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={resubmitNote}
                    onChange={(e) => setResubmitNote(e.target.value)}
                    placeholder="Explain how the obligation was settled (e.g., Paid 2,400 ETB receipt #TB-99812)..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200">
                    Supporting Proof (Receipt / Clearance Letter — PDF, JPG, PNG · Max 5 MB)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        if (!ALLOWED_MIME_TYPES.includes(f.type) || f.size > MAX_FILE_BYTES) {
                          setUploadError('Only PDF/JPG/PNG up to 5 MB is allowed.');
                          return;
                        }
                        try {
                          setUploadError(null);
                          const doc = await clearanceApi.uploadDocument(f, profile.studentId);
                          setResubmitFile(doc);
                        } catch (err) {
                          setUploadError(
                            err instanceof Error ? err.message : 'Unable to upload attachment.'
                          );
                        }
                      }
                    }}
                    className="mt-1.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#0B3C7A] file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white"
                  />
                  {uploadError && (
                    <div className="mt-1.5 text-red-600 dark:text-red-400 font-medium">
                      {uploadError}
                    </div>
                  )}
                  {resubmitFile && (
                    <div className="mt-1.5 text-[#1E8E5A] font-medium">
                      Attached: {resubmitFile.name}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setResolvingStep(null)}
                    className="rounded-lg bg-slate-200 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resubmitMutation.isPending || !resubmitNote.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E8E5A] px-5 py-2 font-bold text-white hover:bg-[#177247] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {resubmitMutation.isPending
                        ? 'Submitting...'
                        : `Resubmit to ${resolvingStep.step.officeName.en}`}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
                  Clearance Request Form
                </h1>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Fill in all required details to start your clearance across all 8 MWU units.
                </p>
              </div>

              <form onSubmit={handleSubmitNewRequest} className="mt-5 space-y-5 text-xs">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formFullName}
                      onChange={(e) => setFormFullName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      University ID
                    </label>
                    <input
                      type="text"
                      required
                      value={formStudentId}
                      onChange={(e) => setFormStudentId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Academic Year
                    </label>
                    <select
                      value={formAcademicYear}
                      onChange={(e) => setFormAcademicYear(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="2026/2027">2026/2027</option>
                      <option value="2025/2026">2025/2026</option>
                      <option value="2024/2025">2024/2025</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      College / School
                    </label>
                    <select
                      value={formCollege}
                      onChange={(e) => {
                        const nextCollege = e.target.value;
                        setFormCollege(nextCollege);
                        const validDepts = getDepartmentsForCollege(nextCollege);
                        if (validDepts.length > 0 && !validDepts.includes(formDepartment)) {
                          setFormDepartment(validDepts[0]);
                        }
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {MWU_COLLEGE_NAMES.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Department / Program
                    </label>
                    <select
                      value={formDepartment}
                      onChange={(e) => setFormDepartment(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {(() => {
                        const colEntry = MWU_COLLEGES_CATALOG.find((c) => c.name === formCollege);
                        if (!colEntry) {
                          return getDepartmentsForCollege(formCollege).map((dep) => (
                            <option key={dep} value={dep}>
                              {dep}
                            </option>
                          ));
                        }
                        return (
                          <>
                            {colEntry.undergraduate.length > 0 && (
                              <optgroup label="Undergraduate">
                                {colEntry.undergraduate.map((dep) => (
                                  <option key={`ug-${dep}`} value={dep}>
                                    {dep}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {colEntry.masters.length > 0 && (
                              <optgroup label="Master's">
                                {colEntry.masters.map((dep) => (
                                  <option key={`ms-${dep}`} value={dep}>
                                    {dep} (Master&apos;s)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {colEntry.phd.length > 0 && (
                              <optgroup label="PhD">
                                {colEntry.phd.map((dep) => (
                                  <option key={`phd-${dep}`} value={dep}>
                                    {dep} (PhD)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        );
                      })()}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Year of Study
                    </label>
                    <select
                      value={formYearOfStudy}
                      onChange={(e) => setFormYearOfStudy(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="Year 1">Year 1</option>
                      <option value="Year 2">Year 2</option>
                      <option value="Year 3">Year 3</option>
                      <option value="Year 4">Year 4 (Graduating)</option>
                      <option value="Year 5">Year 5</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Clearance Type
                    </label>
                    <select
                      value={formReason}
                      onChange={(e) => setFormReason(e.target.value as ClearanceReason)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {configurableTypes.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300">
                      Reason / Additional Notes
                    </label>
                    <textarea
                      rows={3}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Optional context for unit officers (e.g., Graduating class cost-sharing receipt attached)..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Two Upload Zones matching PDF Screen 03 */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    Supporting Documents (PDF, JPG, PNG · Max 5 MB)
                  </label>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => idInputRef.current?.click()}
                      className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-[#0B3C7A] dark:border-slate-700 dark:bg-slate-950"
                    >
                      <UploadCloud className="h-6 w-6 text-[#0B3C7A] dark:text-[#E0A800]" />
                      <span className="mt-1.5 font-semibold text-slate-800 dark:text-slate-200">
                        Upload Student ID Copy
                      </span>
                      <span className="text-[11px] text-slate-400">PDF, JPG, PNG (Max 5 MB)</span>
                      <input
                        ref={idInputRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFilesSelected(e.target.files)}
                        className="hidden"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => letterInputRef.current?.click()}
                      className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-[#0B3C7A] dark:border-slate-700 dark:bg-slate-950"
                    >
                      <UploadCloud className="h-6 w-6 text-[#1E8E5A]" />
                      <span className="mt-1.5 font-semibold text-slate-800 dark:text-slate-200">
                        Upload Clearance Support Letter
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Receipt / Transfer / Withdrawal letter
                      </span>
                      <input
                        ref={letterInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFilesSelected(e.target.files)}
                        className="hidden"
                      />
                    </button>
                  </div>

                  {uploadProgress !== null && (
                    <div className="mt-2">
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span>Uploading supporting document...</span>
                        <span className="font-mono tabular-nums">{uploadProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full bg-[#1E8E5A] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {uploadError && (
                    <p className="mt-2 flex items-center gap-1.5 text-red-600">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>{uploadError}</span>
                    </p>
                  )}

                  {stagedDocs.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5">
                      {stagedDocs.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950"
                        >
                          <span className="font-medium truncate">{doc.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setStagedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                            }
                            aria-label={`Remove ${doc.name}`}
                            className="text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formConfirmed}
                    onChange={(e) => setFormConfirmed(e.target.checked)}
                    className="h-4 w-4 accent-[#0B3C7A]"
                  />
                  <span className="text-slate-700 dark:text-slate-200">
                    I confirm that all information and attached documents are accurate and authentic.
                  </span>
                </label>

                {formFeedback && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                    {formFeedback}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('dashboard')}
                    className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white hover:bg-red-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="rounded-lg bg-[#1E8E5A] px-5 py-2 font-bold text-white hover:bg-[#177247] disabled:opacity-60"
                  >
                    {createMutation.isPending ? 'Submitting...' : 'SUBMIT REQUEST'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* SCREEN 04: CLEARANCE STATUS TRACKING */}
      {section === 'status' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
                {t.stepperTitle}
              </h1>
              {activeRequest && (
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  Request #{activeRequest.requestNumber} | Type: {activeRequest.reason} | Submitted:{' '}
                  {new Date(activeRequest.submittedAt).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              )}
            </div>

            {requests.length > 1 && (
              <select
                aria-label="Select request to track"
                value={activeRequest?.id ?? ''}
                onChange={(e) => setSelectedRequestId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requestNumber} · {r.overallStatus}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeRequest ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              No clearance request submitted yet.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden dark:border-slate-800 dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#0B3C7A] text-white">
                      <th className="px-4 py-3 font-semibold">Clearance Unit</th>
                      <th className="px-4 py-3 font-semibold">Responsible Officer</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Remark</th>
                      <th className="px-4 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeRequest.steps.map((step) => {
                      const needsResolve =
                        step.status === 'Rejected' || step.status === 'Info Requested';
                      return (
                        <tr
                          key={step.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {step.officeName[locale]}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              Stage {step.stageOrder}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {step.reviewerName ?? 'Assigned Officer'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              status={step.status}
                              label={t.statuses[step.status]}
                            />
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs">
                            <div>{step.comment || '—'}</div>
                            {step.obligations && step.obligations.length > 0 && (
                              <div className="mt-0.5 text-[10px] font-semibold text-red-600">
                                {step.obligations.filter((o) => !o.settled).length} obligation(s)
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {needsResolve ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setResolvingStep({ request: activeRequest, step });
                                  setResubmitNote('');
                                  setResubmitFile(undefined);
                                  setSection('new-request');
                                }}
                                className="rounded-md bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
                              >
                                Resolve
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setInspectStep(step)}
                                className="rounded-md bg-[#0B3C7A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#082d5e]"
                              >
                                View
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-white">
                    4-Stage Order:
                  </span>{' '}
                  Stage 1 (5 parallel units) → Stage 2 (Department Head) → Stage 3 (College Dean) →
                  Stage 4 (Registrar)
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={activeRequest.overallStatus !== 'Completed'}
                    onClick={() => setSection('documents')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E8E5A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#177247] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed dark:disabled:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Download Slip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('help')}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Contact Officer
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SCREEN 07: DOCUMENTS & PRINTABLE CLEARANCE SLIP */}
      {section === 'documents' && (
        <div className="space-y-6">
          {slipLoading ? (
            <div className="h-80 animate-pulse rounded-xl bg-white dark:bg-slate-900" />
          ) : slipCert ? (
            <ClearanceSlipPanel
              certificate={slipCert}
              request={completedRequest}
              recipientEmail={profile.email}
              actorName={profile.fullName}
              onBack={() => setSection('dashboard')}
            />
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-2 text-sm font-bold">
                <ShieldCheck className="h-5 w-5 text-[#E0A800]" />
                <span>Clearance Slip Unlocks After All 8 Units Approve</span>
              </div>
              <p className="mt-1.5">
                Current request progress: {metrics.approved} of {metrics.total} clearance units
                approved. Resolve any rejected unit and complete Stage 1–4 approvals to unlock your
                printable QR-verified Clearance Slip.
              </p>
              <button
                type="button"
                onClick={() => setSection('status')}
                className="mt-3 rounded-lg bg-[#0B3C7A] px-4 py-2 text-xs font-bold text-white"
              >
                Track Clearance Status
              </button>
            </div>
          )}

          {/* Attached Student Documents Card */}
          {activeRequest && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:hidden">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Uploaded Supporting Documents ({activeRequest.documents.length})
              </h2>
              {activeRequest.documents.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No documents attached to request {activeRequest.requestNumber}.
                </p>
              ) : (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {activeRequest.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 text-[#0B3C7A] shrink-0" />
                        <span className="truncate font-medium">{doc.name}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* NOTIFICATIONS TAB */}
      {section === 'notifications' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h1 className="text-lg font-bold text-[#0B3C7A] dark:text-white">Notifications</h1>
              <p className="text-xs text-slate-500">
                Real-time in-system, email, and SMS clearance alerts.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="rounded-lg bg-[#0B3C7A] px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t.markAllRead}
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">{t.emptyNotifications}</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3.5 text-xs ${
                    n.read
                      ? 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                      : 'border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* HELP AND SUPPORT TAB */}
      {section === 'help' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-lg font-bold text-[#0B3C7A] dark:text-white">
              MWU Clearance Unit Contacts
            </h1>
            <p className="text-xs text-slate-500">
              Contact the appropriate clearance unit officer if you have questions about an
              obligation.
            </p>
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {MWU_OFFICES.map((off) => (
                <div
                  key={off.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {off.name[locale]}
                    </span>
                    <span className="rounded bg-[#0B3C7A] px-1.5 py-0.5 font-mono text-[10px] text-white">
                      Stage {off.stageOrder}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="h-3 w-3 text-slate-400" />
                      <span>{off.sampleOfficer}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      <span>{off.building}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail className="h-3 w-3 text-slate-400" />
                      <span className="truncate">{off.email}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-slate-400" />
                      <span className="font-mono">{off.phone}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.faqTitle}</h2>
            <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {INITIAL_FAQS.map((faq) => {
                const open = openFaqId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(open ? null : faq.id)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold"
                    >
                      <span>{faq.question[locale]}</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <div className="px-4 pb-3 text-xs text-slate-600 dark:text-slate-300">
                        {faq.answer[locale]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Unit Details Modal (when clicking View on Screen 04) */}
      {inspectStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-[#0B3C7A] dark:text-white">
                  {inspectStep.officeName[locale]}
                </h2>
                <div className="text-[11px] text-slate-500">
                  Stage {inspectStep.stageOrder} · Officer: {inspectStep.reviewerName ?? 'Unit Officer'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectStep(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Status:</span>
                <StatusBadge status={inspectStep.status} label={t.statuses[inspectStep.status]} />
              </div>

              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
                <div className="font-semibold text-slate-700 dark:text-slate-200">Officer Remark</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {inspectStep.comment || 'No remarks recorded yet.'}
                </p>
              </div>

              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Unit Verification Checklist
                </div>
                <ul className="mt-1.5 space-y-1">
                  {(
                    MWU_OFFICES.find((o) => o.code === inspectStep.officeCode)?.checklistItems ?? []
                  ).map((item, idx) => {
                    const checked =
                      inspectStep.status === 'Approved' ||
                      Boolean(inspectStep.checklistChecked?.[idx]);
                    return (
                      <li key={item} className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            checked ? 'text-[#1E8E5A]' : 'text-slate-300'
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {inspectStep.obligations && inspectStep.obligations.length > 0 && (
                <div>
                  <div className="font-semibold text-red-600">Recorded Obligations</div>
                  <ul className="mt-1 space-y-1">
                    {inspectStep.obligations.map((obl) => (
                      <li
                        key={obl.id}
                        className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-900"
                      >
                        {obl.description} — {obl.settled ? 'Settled' : 'Unsettled'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectStep(null)}
                className="rounded-lg bg-[#0B3C7A] px-4 py-2 text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </MwuPortalShell>
  );
}
