import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BedDouble,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DollarSign,
  Download,
  Dumbbell,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  History,
  Landmark,
  ScrollText,
  Search,
  ShieldCheck,
  UserPlus,
  Utensils,
} from 'lucide-react';
import { INITIAL_FAQS, MWU_OFFICES } from '../data/mockClearance';
import { normalizeCollegeName } from '../data/mwuAcademics';
import { QUERY_KEYS, useOfficerQueueQuery } from '../hooks/useClearanceQueries';
import { UI_COPY } from '../i18n/translations';
import { clearanceApi } from '../lib/api';
import { generateCertificatePdf, triggerBlobDownload } from '../lib/certificatePdf';
import { phase4Api } from '../lib/phase4Api';
import type { AuthUser, CertificateRecord, Locale } from '../types/clearance';
import { ActivityLogPanel } from './ActivityLogPanel';
import { GlobalStaffSearchModal } from './GlobalStaffSearchModal';
import { MwuPortalShell, type PortalNavItem } from './MwuPortalShell';
import { OfficerUnitsWorkspace } from './OfficerUnitsWorkspace';
import { StatusBadge } from './StatusBadge';

interface OfficePortalDashboardProps {
  user: AuthUser;
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  onBackHome: () => void;
  onOpenCertificate?: (cert: CertificateRecord) => void;
}

interface OfficePersonaConfig {
  portalTitle: string;
  roleTitle: string;
  holdsNavLabel: string;
  holdsTitle: string;
  holdsSubtitle: string;
  rulesNavLabel: string;
  stageRule: string;
  icon: ReactNode;
  procedures: string[];
}

const OFFICE_PERSONAS: Record<string, OfficePersonaConfig> = {
  LIBRARY: {
    portalTitle: 'Library Clearance Dashboard',
    roleTitle: 'Chief Librarian',
    holdsNavLabel: 'Borrowed Books & Fines',
    holdsTitle: 'Unreturned Books & Library Fines',
    holdsSubtitle:
      'Track and settle outstanding borrowed textbooks, library cards, and overdue fines before approving Library clearance.',
    rulesNavLabel: 'Library Rules & SOP',
    stageRule:
      'Stage 1 (Parallel Initial Gate): Library staff verify borrowed book circulation and overdue fines independently.',
    icon: <BookOpen className="h-4 w-4" />,
    procedures: [
      'Confirm zero active book loans under the student university ID in the library catalog.',
      'Collect the physical MWU Library ID card from graduating, withdrawing, or transferring students.',
      'Verify any overdue penalty receipts before clicking APPROVE.',
    ],
  },
  CAFETERIA: {
    portalTitle: 'Cafeteria Services Dashboard',
    roleTitle: 'Cafeteria Services Head',
    holdsNavLabel: 'Meal Cards & Balances',
    holdsTitle: 'Cafeteria Meal Card & Balance Holds',
    holdsSubtitle:
      'Manage unreturned meal cards, non-cafeteria fee settlements, and dining hall tableware damage claims.',
    rulesNavLabel: 'Cafeteria SOP & Rules',
    stageRule:
      'Stage 1 (Parallel Initial Gate): Cafeteria Office clears dining hall obligations independently.',
    icon: <Utensils className="h-4 w-4" />,
    procedures: [
      'Verify physical return of the student meal card or non-cafe enrollment status.',
      'Confirm zero unpaid cafeteria balance or catering penalties.',
      'Record any tableware or dining property obligation if clearance must be held.',
    ],
  },
  DORMITORY: {
    portalTitle: 'Student Dormitory Dashboard',
    roleTitle: 'Dormitory Warden',
    holdsNavLabel: 'Room Keys & Inspections',
    holdsTitle: 'Dormitory Key & Room Inspection Holds',
    holdsSubtitle:
      'Inspect room key handovers, mattress/locker condition, and dormitory block clearance status.',
    rulesNavLabel: 'Dormitory SOP & Rules',
    stageRule:
      'Stage 1 (Parallel Initial Gate): Dormitory Warden clears housing and key return independently.',
    icon: <BedDouble className="h-4 w-4" />,
    procedures: [
      'Collect the assigned dormitory room and locker keys from resident students.',
      'Complete physical room inspection for bed frame, mattress, glass, and electrical fixtures.',
      'Mark non-resident students as cleared after confirming housing records.',
    ],
  },
  PROPERTY_STORE: {
    portalTitle: 'Sports & Property Store Dashboard',
    roleTitle: 'Property Store Custodian',
    holdsNavLabel: 'Equipment & Asset Holds',
    holdsTitle: 'Issued Sports Gear & University Property Holds',
    holdsSubtitle:
      'Verify return of sports kits, musical instruments, uniforms, and general store university property.',
    rulesNavLabel: 'Property Store SOP',
    stageRule:
      'Stage 1 (Parallel Initial Gate): Sports & Property Store clears asset custody independently.',
    icon: <Dumbbell className="h-4 w-4" />,
    procedures: [
      'Cross-check student ID against issued sports equipment and campus property ledgers.',
      'Assess damage or replacement fees when university items are missing or damaged.',
      'Approve clearance once all store custody records show zero balance.',
    ],
  },
  FINANCE: {
    portalTitle: 'Finance & Cost-Sharing Dashboard',
    roleTitle: 'Finance & Cost-Sharing Officer',
    holdsNavLabel: 'Cost-Sharing & Fee Holds',
    holdsTitle: 'Unsettled Cost-Sharing & Tuition Obligations',
    holdsSubtitle:
      'Audit student cost-sharing agreements, tuition balances, cash advances, and bank payment receipts.',
    rulesNavLabel: 'Finance Policy & SOP',
    stageRule:
      'Stage 1 (Parallel Initial Gate): Finance clears financial and cost-sharing compliance independently.',
    icon: <DollarSign className="h-4 w-4" />,
    procedures: [
      'Verify signed cost-sharing agreement or full settlement receipt for tuition/accommodation.',
      'Confirm zero unsettled student cash advances, fines, or emergency loans.',
      'State exact ETB balance and receipt requirement in remarks whenever rejecting.',
    ],
  },
  DEPARTMENT: {
    portalTitle: 'Department Head Dashboard',
    roleTitle: 'Academic Department Head',
    holdsNavLabel: 'Lab & Thesis Holds',
    holdsTitle: 'Departmental Lab, Project & Academic Holds',
    holdsSubtitle:
      'Review Stage 2 departmental academic clearance, laboratory equipment return, and senior essay/thesis archiving.',
    rulesNavLabel: 'Department Clearance SOP',
    stageRule:
      'Stage 2 Academic Gate: Requests automatically unlock for the Department Head only after all 5 Stage 1 offices approve.',
    icon: <GraduationCap className="h-4 w-4" />,
    procedures: [
      'Ensure all 5 Stage 1 service offices (Library, Cafeteria, Dormitory, Property, Finance) are approved.',
      'Confirm return of departmental lab apparatus, kits, and studio equipment.',
      'Verify final-year thesis/project repository submission before Stage 2 approval.',
    ],
  },
  COLLEGE_DEAN: {
    portalTitle: 'College Dean Dashboard',
    roleTitle: 'College Dean',
    holdsNavLabel: 'Disciplinary & Academic Holds',
    holdsTitle: 'College-Level Disciplinary & Graduation Holds',
    holdsSubtitle:
      'Review Stage 3 college clearance, verify Department Head sign-off, and check student disciplinary standing.',
    rulesNavLabel: 'College Dean SOP',
    stageRule:
      'Stage 3 Executive Gate: Requests unlock for the College Dean only after Stage 2 (Department Head) approves.',
    icon: <Landmark className="h-4 w-4" />,
    procedures: [
      'Verify Department Head endorsement and college graduation/withdrawal roster alignment.',
      'Confirm zero pending academic integrity or student disciplinary committee holds.',
      'Approve Stage 3 to forward the student to the University Registrar for final certification.',
    ],
  },
  REGISTRAR: {
    portalTitle: 'University Registrar Dashboard',
    roleTitle: 'Office of the University Registrar',
    holdsNavLabel: 'Academic Record Holds',
    holdsTitle: 'Registrar Final Record & Grade Holds',
    holdsSubtitle:
      'Audit Stage 4 final grade completeness, archived admission files, and official QR Clearance Slip issuance.',
    rulesNavLabel: 'Registrar Final SOP',
    stageRule:
      'Stage 4 Final Certification Gate: Unlocks after College Dean approves. Registrar approval automatically issues the verifiable QR Clearance Slip.',
    icon: <Award className="h-4 w-4" />,
    procedures: [
      'Verify all academic grades, credit audits, and official admission documents are complete.',
      'Confirm Stages 1–3 are 100% Approved before granting final Registrar approval.',
      'Upon approval, verify and print/re-issue the digitally signed MWU Clearance Slip.',
    ],
  },
};

type OfficeTab = 'queue' | 'holds' | 'activity' | 'insights' | 'slips' | 'rules' | 'help';

export function OfficePortalDashboard({
  user,
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onLogout,
  onBackHome,
  onOpenCertificate,
}: OfficePortalDashboardProps) {
  const t = UI_COPY[locale];
  const qc = useQueryClient();
  const officeCode = user.officeCode ?? 'LIBRARY';

  const unitConfig = useMemo(
    () =>
      clearanceApi.getConfigurableUnits().find((u) => u.code === officeCode) ??
      MWU_OFFICES.find((u) => u.code === officeCode) ??
      MWU_OFFICES[0],
    [officeCode]
  );

  const persona = OFFICE_PERSONAS[officeCode] ?? {
    portalTitle: `${unitConfig.name[locale]} Dashboard`,
    roleTitle: `${unitConfig.name[locale]} Office`,
    holdsNavLabel: 'Outstanding Obligations',
    holdsTitle: `${unitConfig.name[locale]} Obligations & Holds`,
    holdsSubtitle: `Manage pending obligations and clearance holds strictly for ${unitConfig.name[locale]}.`,
    rulesNavLabel: 'Office Rules & SOP',
    stageRule: `Stage ${unitConfig.stageOrder} Clearance Gate`,
    icon: <ClipboardCheck className="h-4 w-4" />,
    procedures: unitConfig.checklistItems ?? [],
  };

  const [activeTab, setActiveTab] = useState<OfficeTab>('queue');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  // Acting Officer / Out-of-Office Delegation state (scoped to this office)
  const [delName, setDelName] = useState('');
  const [delUsername, setDelUsername] = useState('');
  const [delStart, setDelStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [delEnd, setDelEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [delFeedback, setDelFeedback] = useState<string | null>(null);
  const [officeActionError, setOfficeActionError] = useState<string | null>(null);

  // Registrar slips search & PDF download state
  const [slipQuery, setSlipQuery] = useState('');
  const [downloadingSlipSerial, setDownloadingSlipSerial] = useState<string | null>(null);

  const { data: fullQueue = [] } = useOfficerQueueQuery(undefined);
  const { data: certificates = [] } = useQuery({
    queryKey: QUERY_KEYS.certificates,
    queryFn: () => clearanceApi.getAllCertificates(),
    enabled: officeCode === 'REGISTRAR',
  });
  const { data: allDelegations = [] } = useQuery({
    queryKey: ['officeDelegations', officeCode],
    queryFn: () => phase4Api.getDelegations(),
  });

  const myDelegations = useMemo(
    () => allDelegations.filter((d) => d.officeCode === officeCode),
    [allDelegations, officeCode]
  );

  // Strictly scoped ONLY to this office's own requests
  const myOfficeItems = useMemo(
    () => fullQueue.filter((item) => item.step.officeCode === officeCode),
    [fullQueue, officeCode]
  );

  const stats = useMemo(() => {
    const pending = myOfficeItems.filter(
      (i) => i.step.status === 'Pending' || i.step.status === 'In Review'
    ).length;
    const actionNeeded = myOfficeItems.filter(
      (i) => i.step.status === 'Rejected' || i.step.status === 'Info Requested'
    ).length;
    const approved = myOfficeItems.filter((i) => i.step.status === 'Approved').length;
    const locked = myOfficeItems.filter((i) => i.step.status === 'Locked').length;
    return { pending, actionNeeded, approved, locked };
  }, [myOfficeItems]);

  const officeInsights = useMemo(() => {
    const slaMs = unitConfig.slaHours * 3600000;
    const nowMs = Date.now();
    let overdueCount = 0;
    let slaMeasured = 0;
    let slaMet = 0;

    const reasonCounts: Record<string, number> = {};
    const collegeCounts: Record<string, number> = {};

    for (const item of myOfficeItems) {
      reasonCounts[item.reason] = (reasonCounts[item.reason] ?? 0) + 1;
      const col = normalizeCollegeName(item.college);
      collegeCounts[col] = (collegeCounts[col] ?? 0) + 1;

      if (item.step.status === 'Locked') continue;
      const startMs = new Date(item.submittedAt).getTime();
      if (Number.isNaN(startMs)) continue;

      if (item.step.status === 'Pending' || item.step.status === 'In Review') {
        slaMeasured += 1;
        if (nowMs - startMs > slaMs) {
          overdueCount += 1;
        } else {
          slaMet += 1;
        }
      } else if (item.step.status === 'Approved') {
        slaMeasured += 1;
        const endMs = item.step.reviewedAt ? new Date(item.step.reviewedAt).getTime() : nowMs;
        if (endMs - startMs <= slaMs) {
          slaMet += 1;
        }
      }
    }

    const decided = stats.approved + stats.actionNeeded;
    const approvalRatePct = decided > 0 ? Math.round((stats.approved / decided) * 100) : 100;
    const slaCompliancePct = slaMeasured > 0 ? Math.round((slaMet / slaMeasured) * 100) : 100;

    const byReason = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]);
    const byCollege = Object.entries(collegeCounts).sort((a, b) => b[1] - a[1]);

    return {
      approvalRatePct,
      slaCompliancePct,
      overdueCount,
      byReason,
      byCollege,
    };
  }, [myOfficeItems, stats, unitConfig.slaHours]);

  const filteredCertificates = useMemo(() => {
    const q = slipQuery.trim().toLowerCase();
    if (!q) return certificates;
    return certificates.filter(
      (c) =>
        c.serialNumber.toLowerCase().includes(q) ||
        c.studentName.toLowerCase().includes(q) ||
        c.studentId.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q)
    );
  }, [certificates, slipQuery]);

  const itemsWithHolds = useMemo(
    () =>
      myOfficeItems.filter(
        (i) =>
          (i.step.obligations && i.step.obligations.length > 0) ||
          i.step.status === 'Rejected' ||
          i.step.status === 'Info Requested'
      ),
    [myOfficeItems]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navItems: PortalNavItem[] = [
    {
      id: 'queue',
      label: `${unitConfig.name[locale]} Queue`,
      badge: stats.pending + stats.actionNeeded > 0 ? stats.pending + stats.actionNeeded : undefined,
      icon: persona.icon,
    },
    {
      id: 'holds',
      label: persona.holdsNavLabel,
      badge: itemsWithHolds.length > 0 ? itemsWithHolds.length : undefined,
      icon: <AlertTriangle className="h-4 w-4" />,
    },
    {
      id: 'activity',
      label: 'Activity Log',
      icon: <History className="h-4 w-4" />,
    },
    {
      id: 'insights',
      label: 'Insights & Delegation',
      icon: <BarChart3 className="h-4 w-4" />,
    },
    ...(officeCode === 'REGISTRAR'
      ? [
          {
            id: 'slips',
            label: 'Issued Clearance Slips',
            badge: certificates.length > 0 ? certificates.length : undefined,
            icon: <FileCheck2 className="h-4 w-4" />,
          } satisfies PortalNavItem,
        ]
      : []),
    {
      id: 'rules',
      label: persona.rulesNavLabel,
      icon: <ScrollText className="h-4 w-4" />,
    },
    {
      id: 'help',
      label: 'Help & Support',
      icon: <HelpCircle className="h-4 w-4" />,
    },
  ];

  const handleSettleObligation = async (
    requestId: string,
    stepId: string,
    obligationId: string
  ) => {
    setOfficeActionError(null);
    try {
      await clearanceApi.settleStepObligation(requestId, stepId, obligationId, user.fullName);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) });
    } catch (err) {
      setOfficeActionError(err instanceof Error ? err.message : 'Unable to update obligation.');
    }
  };

  const handleCreateDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delName.trim() || !delUsername.trim()) return;
    setOfficeActionError(null);
    try {
      await phase4Api.createDelegation({
        officerUsername: user.username,
        officerName: user.fullName,
        delegateUsername: delUsername.trim().toUpperCase(),
        delegateName: delName.trim(),
        officeCode,
        startDate: delStart,
        endDate: delEnd,
      });
      setDelName('');
      setDelUsername('');
      setDelFeedback(
        `Acting authority delegated for ${unitConfig.name[locale]} (${delStart} → ${delEnd}).`
      );
      qc.invalidateQueries({ queryKey: ['officeDelegations', officeCode] });
    } catch (err) {
      setOfficeActionError(err instanceof Error ? err.message : 'Unable to create delegation.');
    }
  };

  const handleRevokeDelegation = async (id: string) => {
    setOfficeActionError(null);
    try {
      await phase4Api.revokeDelegation(id);
      setDelFeedback('Delegation revoked.');
      qc.invalidateQueries({ queryKey: ['officeDelegations', officeCode] });
    } catch (err) {
      setOfficeActionError(err instanceof Error ? err.message : 'Unable to revoke delegation.');
    }
  };

  const handleDownloadSlipPdf = async (cert: CertificateRecord) => {
    setDownloadingSlipSerial(cert.serialNumber);
    setOfficeActionError(null);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mwu.edu.et';
      const verifyUrl = `${origin}/?verify=${encodeURIComponent(cert.serialNumber)}`;
      const { blobUrl, filename } = await generateCertificatePdf({
        certificate: cert,
        verifyUrl,
      });
      triggerBlobDownload(blobUrl, filename);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      setOfficeActionError(err instanceof Error ? err.message : 'Unable to generate slip PDF.');
    } finally {
      setDownloadingSlipSerial(null);
    }
  };

  return (
    <>
      <MwuPortalShell
        userLabel={`${user.fullName} · ${persona.roleTitle}`}
        navItems={navItems}
        activeNavId={activeTab}
        onSelectNav={(id) => setActiveTab(id as OfficeTab)}
        locale={locale}
        onChangeLocale={onChangeLocale}
        dark={dark}
        onToggleDark={onToggleDark}
        onLogout={onLogout}
        onBackHome={onBackHome}
        headerExtra={
          <button
            type="button"
            onClick={() => setGlobalSearchOpen(true)}
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-[#08244D] border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:text-white"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Lookup</span>
            <kbd className="rounded bg-white/10 px-1 font-mono text-[10px]">Ctrl+K</kbd>
          </button>
        }
      >
        {/* Dedicated Office Identity Banner + Office-Only KPI Strip */}
        <div className="mb-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 border-l-4 border-l-[#E0A800] bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0B3C7A] text-white">
                  {persona.icon}
                </span>
                <h1 className="text-lg sm:text-xl font-bold text-[#0B3C7A] dark:text-white">
                  {persona.portalTitle}
                </h1>
                <span className="rounded bg-[#0B3C7A] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  Stage {unitConfig.stageOrder}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {persona.roleTitle} · {unitConfig.building} · Target SLA: {unitConfig.slaHours}h
              </p>
            </div>
            <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Independent Office Workspace ({unitConfig.name[locale]} Only)
            </div>
          </div>

          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#E0A800] bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500">Awaiting Review</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#B45309] dark:text-[#E0A800] tabular-nums">
                {stats.pending}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 border-t-4 border-t-red-600 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500">Rejected / Holds</div>
              <div className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
                {stats.actionNeeded}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#1E8E5A] bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500">Approved by Office</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#1E8E5A] tabular-nums">
                {stats.approved}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#0B3C7A] bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500">Waiting Prior Stage</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0B3C7A] dark:text-white tabular-nums">
                {stats.locked}
              </div>
            </div>
          </div>
          {officeActionError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
            >
              {officeActionError}
            </div>
          )}
        </div>

        {/* Tab 1: Dedicated Single-Office Clearance Queue */}
        {activeTab === 'queue' && (
          <OfficerUnitsWorkspace
            user={user}
            locale={locale}
            activeUnitCode={officeCode}
            onSelectUnit={() => {}}
            lockedToSingleUnit
          />
        )}

        {/* Tab 2: Office-Specific Holds & Obligations Ledger */}
        {activeTab === 'holds' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-[#0B3C7A] dark:text-white">
              {persona.holdsTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{persona.holdsSubtitle}</p>

            {itemsWithHolds.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
                No active holds or unsettled obligations for {unitConfig.name[locale]}.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {itemsWithHolds.map((item) => (
                  <div
                    key={item.step.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {item.studentName}
                        </span>{' '}
                        <span className="font-mono text-slate-500">
                          ({item.studentId} · {item.requestNumber})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          status={item.step.status}
                          label={t.statuses[item.step.status]}
                        />
                        <button
                          type="button"
                          onClick={() => setActiveTab('queue')}
                          className="rounded bg-[#0B3C7A] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Review in Queue
                        </button>
                      </div>
                    </div>

                    {item.step.comment && (
                      <p className="mt-2 text-slate-600 dark:text-slate-300">
                        Note: {item.step.comment}
                      </p>
                    )}

                    {item.step.obligations && item.step.obligations.length > 0 && (
                      <ul className="mt-2.5 space-y-1.5">
                        {item.step.obligations.map((obl) => (
                          <li
                            key={obl.id}
                            className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <span
                              className={
                                obl.settled
                                  ? 'line-through text-slate-400'
                                  : 'font-medium text-red-700 dark:text-red-300'
                              }
                            >
                              {obl.description}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleSettleObligation(item.requestId, item.step.id, obl.id)
                              }
                              className="font-semibold text-[#0B3C7A] hover:underline dark:text-sky-400"
                            >
                              {obl.settled ? 'Reopen Hold' : 'Mark Settled'}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Office Chronological Activity Log */}
        {activeTab === 'activity' && (
          <ActivityLogPanel
            lockedOfficeCode={officeCode}
            officeLabel={unitConfig.name[locale]}
          />
        )}

        {/* Tab 3.5: Office Insights, SLA Analytics & Acting Delegation */}
        {activeTab === 'insights' && (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">Office Approval Rate</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#1E8E5A] tabular-nums">
                  {officeInsights.approvalRatePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {stats.approved} approved / {stats.actionNeeded} holds
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">SLA Compliance</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#0B3C7A] dark:text-white tabular-nums">
                  {officeInsights.slaCompliancePct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Target turnaround: {unitConfig.slaHours}h
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">SLA Overdue Queue</div>
                <div
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    officeInsights.overdueCount > 0 ? 'text-red-600' : 'text-[#1E8E5A]'
                  }`}
                >
                  {officeInsights.overdueCount}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Pending beyond {unitConfig.slaHours}h SLA
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">Active Delegations</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#B45309] dark:text-[#E0A800] tabular-nums">
                  {myDelegations.filter((d) => d.active).length}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Scoped to {unitConfig.name[locale]}
                </div>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Requests by Clearance Reason
                </h2>
                <div className="mt-3 space-y-2.5 text-xs">
                  {officeInsights.byReason.length === 0 ? (
                    <p className="text-slate-500">No requests recorded for this office yet.</p>
                  ) : (
                    officeInsights.byReason.map(([reason, count]) => {
                      const pct = Math.round((count / Math.max(1, myOfficeItems.length)) * 100);
                      return (
                        <div key={reason}>
                          <div className="flex justify-between font-medium">
                            <span>{reason}</span>
                            <span className="font-mono font-bold">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-2 rounded-full bg-[#0B3C7A] dark:bg-[#E0A800]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Workload by MWU College / School
                </h2>
                <div className="mt-3 space-y-2.5 text-xs">
                  {officeInsights.byCollege.length === 0 ? (
                    <p className="text-slate-500">No college workload data yet.</p>
                  ) : (
                    officeInsights.byCollege.map(([collegeName, count]) => {
                      const pct = Math.round((count / Math.max(1, myOfficeItems.length)) * 100);
                      return (
                        <div key={collegeName}>
                          <div className="flex justify-between font-medium">
                            <span className="truncate pr-2">{collegeName}</span>
                            <span className="font-mono font-bold shrink-0">{count}</span>
                          </div>
                          <div className="mt-1 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-2 rounded-full bg-[#1E8E5A]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Office-Scoped Acting Officer / Out-of-Office Delegation */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#0B3C7A] dark:text-[#E0A800]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                      Acting Officer / Out-of-Office Delegation
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Assign a temporary backup officer within {unitConfig.name[locale]} during
                      leave or academic field travel.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleCreateDelegation} className="mt-4 grid gap-3 sm:grid-cols-5 text-xs">
                <input
                  type="text"
                  required
                  value={delName}
                  onChange={(e) => setDelName(e.target.value)}
                  placeholder="Acting officer full name..."
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  value={delUsername}
                  onChange={(e) => setDelUsername(e.target.value)}
                  placeholder="Staff ID (e.g. LIB-002)"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="date"
                  value={delStart}
                  onChange={(e) => setDelStart(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={delEnd}
                    onChange={(e) => setDelEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1E8E5A] px-3 py-2 font-bold text-white hover:bg-[#177247]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Assign</span>
                  </button>
                </div>
              </form>

              {delFeedback && (
                <p className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#1E8E5A] dark:bg-emerald-950/30">
                  {delFeedback}
                </p>
              )}

              <div className="mt-4 space-y-2 text-xs">
                {myDelegations.length === 0 ? (
                  <p className="text-slate-500">
                    No acting delegations configured for {unitConfig.name[locale]}.
                  </p>
                ) : (
                  myDelegations.map((del) => (
                    <div
                      key={del.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {del.delegateName}
                        </span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({del.delegateUsername})
                        </span>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          <span>
                            {del.startDate} → {del.endDate} · Delegated by {del.officerName}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                            del.active ? 'bg-[#1E8E5A]' : 'bg-slate-500'
                          }`}
                        >
                          {del.active ? 'Active' : 'Revoked'}
                        </span>
                        {del.active && (
                          <button
                            type="button"
                            onClick={() => handleRevokeDelegation(del.id)}
                            className="rounded border border-red-300 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4 (Registrar Only): Issued QR Clearance Slips */}
        {activeTab === 'slips' && officeCode === 'REGISTRAR' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-[#0B3C7A] dark:text-white">
                  Issued Official Clearance Slips
                </h2>
                <p className="text-xs text-slate-500">
                  Final digital clearance slips generated after Stage 4 Registrar approval.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={slipQuery}
                  onChange={(e) => setSlipQuery(e.target.value)}
                  placeholder="Search serial, student ID or name..."
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <span className="rounded bg-[#1E8E5A] px-2.5 py-1 font-mono text-[11px] font-bold text-white">
                  {filteredCertificates.length} Issued
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredCertificates.map((cert) => (
                <div
                  key={cert.serialNumber}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <div>
                    <div className="font-mono font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                      {cert.serialNumber}
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {cert.studentName} ({cert.studentId})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {cert.reason} · Status: {cert.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingSlipSerial === cert.serialNumber}
                      onClick={() => handleDownloadSlipPdf(cert)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E8E5A] px-2.5 py-1.5 font-bold text-white hover:bg-[#177247] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {downloadingSlipSerial === cert.serialNumber ? 'PDF...' : 'Download PDF'}
                      </span>
                    </button>
                    {onOpenCertificate && (
                      <button
                        type="button"
                        onClick={() => onOpenCertificate(cert)}
                        className="rounded-lg bg-[#0B3C7A] px-3 py-1.5 font-bold text-white hover:bg-[#082d5e]"
                      >
                        Open / Print
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Office-Specific Workflow Rules & Checklist SOP */}
        {activeTab === 'rules' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-[#0B3C7A] dark:text-white">
                <ShieldCheck className="h-5 w-5 text-[#1E8E5A]" />
                <h2 className="text-base font-bold">{persona.rulesNavLabel}</h2>
              </div>
              <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                {persona.stageRule}
              </p>

              <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                Office Verification Procedures
              </h3>
              <ul className="mt-2 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {persona.procedures.map((proc) => (
                  <li key={proc} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E8E5A]" />
                    <span>{proc}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-[#0B3C7A] dark:text-white">
                <Building2 className="h-5 w-5 text-[#E0A800]" />
                <h2 className="text-base font-bold">Office Profile &amp; Mandatory Checklist</h2>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <dt className="text-slate-500">Office Name</dt>
                  <dd className="font-semibold">{unitConfig.name[locale]}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <dt className="text-slate-500">Location</dt>
                  <dd className="font-semibold">{unitConfig.building}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <dt className="text-slate-500">Official Email</dt>
                  <dd className="font-mono">{unitConfig.email}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <dt className="text-slate-500">SLA Target</dt>
                  <dd className="font-mono font-bold">{unitConfig.slaHours} Hours</dd>
                </div>
              </dl>

              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  Digital Sign-Off Checklist Items
                </div>
                <ul className="mt-2 list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
                  {(unitConfig.checklistItems ?? []).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Help & Support */}
        {activeTab === 'help' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#0B3C7A] dark:text-[#E0A800]" />
              <h2 className="text-lg font-bold text-[#0B3C7A] dark:text-white">
                {unitConfig.name[locale]} Help &amp; Guidelines
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Your account operates strictly within {unitConfig.name[locale]} ({persona.roleTitle}).
              For account, password, or cross-office administrative overrides, contact the System
              Administrator.
            </p>
            <div className="mt-5 space-y-3">
              {INITIAL_FAQS.map((faq) => (
                <div
                  key={faq.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {faq.question[locale]}
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{faq.answer[locale]}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </MwuPortalShell>

      <GlobalStaffSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectCertificate={onOpenCertificate}
      />
    </>
  );
}
