import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  MessageSquarePlus,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { MWU_OFFICES } from '../data/mockClearance';
import { MWU_COLLEGE_NAMES, normalizeCollegeName } from '../data/mwuAcademics';
import {
  QUERY_KEYS,
  useOfficerDecisionMutation,
  useOfficerQueueQuery,
} from '../hooks/useClearanceQueries';
import { UI_COPY } from '../i18n/translations';
import { clearanceApi } from '../lib/api';
import type {
  AuthUser,
  Locale,
  OfficerQueueItem,
  StepStatus,
} from '../types/clearance';
import { StatusBadge } from './StatusBadge';

interface OfficerUnitsWorkspaceProps {
  user: AuthUser;
  locale: Locale;
  activeUnitCode: 'ALL' | string;
  onSelectUnit: (unitCode: 'ALL' | string) => void;
  lockedToSingleUnit?: boolean;
}

const COLLEGES_FILTER = ['All colleges', ...MWU_COLLEGE_NAMES];

const OFFICE_REMARK_PRESETS: Record<
  string,
  { approve: string[]; hold: string[] }
> = {
  LIBRARY: {
    approve: ['No borrowed books; Library ID cleared', 'Overdue fine settled & book returned'],
    hold: ['Unreturned library textbook — return at circulation desk', 'Library ID card not surrendered'],
  },
  CAFETERIA: {
    approve: ['Meal card returned; zero dining balance', 'Non-cafe student status verified'],
    hold: ['Unreturned cafeteria meal card', 'Unsettled dining hall tableware balance'],
  },
  DORMITORY: {
    approve: ['Room & locker keys returned; inspection passed', 'Non-resident housing verified'],
    hold: ['Dormitory room key not yet handed over', 'Pending room fixture inspection'],
  },
  PROPERTY_STORE: {
    approve: ['No university property or sports gear outstanding', 'Issued equipment returned intact'],
    hold: ['Issued sports/laboratory gear still unreturned', 'Pending property damage assessment'],
  },
  FINANCE: {
    approve: ['Cost-sharing & tuition balance zero', 'Bank settlement receipt verified'],
    hold: ['Unsettled cost-sharing balance — settle at Finance', 'Missing bank payment receipt copy'],
  },
  DEPARTMENT: {
    approve: ['Departmental lab & thesis repository cleared', 'All academic materials returned'],
    hold: ['Final-year thesis/project copy not archived', 'Department lab apparatus pending return'],
  },
  COLLEGE_DEAN: {
    approve: ['College graduation roster & standing cleared', 'Zero disciplinary holds'],
    hold: ['Pending College Academic Committee review', 'Departmental clearance verification needed'],
  },
  REGISTRAR: {
    approve: ['Final grades & admission file verified; slip issued', 'Registrar final audit complete'],
    hold: ['Incomplete academic grade record', 'Missing official admission file verification'],
  },
};

function getSlaBadgeMeta(submittedAt: string, slaHours: number, status: StepStatus) {
  if (status === 'Approved') {
    return { label: 'Completed', level: 'done' as const, hoursElapsed: 0 };
  }
  if (status === 'Locked') {
    return { label: 'Waiting Prior Stage', level: 'locked' as const, hoursElapsed: 0 };
  }
  const elapsed = Math.max(
    1,
    Math.round((Date.now() - new Date(submittedAt).getTime()) / (1000 * 60 * 60))
  );
  const ratio = elapsed / Math.max(1, slaHours);
  if (ratio > 1) {
    return {
      label: `+${elapsed - slaHours}h SLA overdue`,
      level: 'breached' as const,
      hoursElapsed: elapsed,
    };
  }
  if (ratio >= 0.7) {
    return {
      label: `${Math.max(1, slaHours - elapsed)}h left (Due soon)`,
      level: 'warn' as const,
      hoursElapsed: elapsed,
    };
  }
  return {
    label: `${Math.max(1, slaHours - elapsed)}h SLA left`,
    level: 'ok' as const,
    hoursElapsed: elapsed,
  };
}

export function OfficerUnitsWorkspace({
  user,
  locale,
  activeUnitCode,
  onSelectUnit,
  lockedToSingleUnit = false,
}: OfficerUnitsWorkspaceProps) {
  const t = UI_COPY[locale];
  const qc = useQueryClient();

  const configurableUnits = useMemo(() => clearanceApi.getConfigurableUnits(), []);
  const { data: fullQueue = [], isLoading, isError, refetch } = useOfficerQueueQuery(undefined);
  const decisionMutation = useOfficerDecisionMutation(undefined);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StepStatus>('ALL');
  const [collegeFilter, setCollegeFilter] = useState('All colleges');
  const [quickChip, setQuickChip] = useState<'ALL' | 'ACTIONABLE' | 'SLA_RISK' | 'CLEARED'>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'SLA_PRIORITY' | 'STUDENT_NAME'>('NEWEST');

  const [selectedStepId, setSelectedStepId] = useState<string>('');
  const [checkedStepIds, setCheckedStepIds] = useState<string[]>([]);
  const [batchRemark, setBatchRemark] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);

  const [remark, setRemark] = useState('');
  const [remarkError, setRemarkError] = useState<string | null>(null);
  const [checklistState, setChecklistState] = useState<boolean[]>([false, false, false]);
  const [newObligation, setNewObligation] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const selectedUnit = useMemo(
    () =>
      activeUnitCode === 'ALL'
        ? null
        : configurableUnits.find((u) => u.code === activeUnitCode) ?? MWU_OFFICES[0],
    [activeUnitCode, configurableUnits]
  );

  // RBAC check: Admin can act on any unit; Unit Officer can act only on their assigned unit
  const canActOnSelectedUnit = useMemo(() => {
    if (!selectedUnit) return false;
    if (user.role === 'ADMIN') return true;
    return !user.officeCode || user.officeCode === selectedUnit.code;
  }, [selectedUnit, user.officeCode, user.role]);

  const isAdminUser = user.role === 'ADMIN';

  const unitQueue = useMemo(() => {
    if (!selectedUnit) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = fullQueue.filter((item) => {
      if (item.step.officeCode !== selectedUnit.code) return false;
      const matchesStatus = statusFilter === 'ALL' || item.step.status === statusFilter;
      const matchesCollege =
        collegeFilter === 'All colleges' ||
        normalizeCollegeName(item.college) === collegeFilter;
      const matchesSearch =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.studentId.toLowerCase().includes(q) ||
        item.requestNumber.toLowerCase().includes(q) ||
        (item.department ?? '').toLowerCase().includes(q);
      if (!matchesStatus || !matchesCollege || !matchesSearch) return false;

      if (quickChip === 'ACTIONABLE') {
        return (
          item.step.status === 'Pending' ||
          item.step.status === 'In Review' ||
          item.step.status === 'Info Requested' ||
          item.step.status === 'Rejected'
        );
      }
      if (quickChip === 'CLEARED') {
        return item.step.status === 'Approved';
      }
      if (quickChip === 'SLA_RISK') {
        const sla = getSlaBadgeMeta(item.submittedAt, selectedUnit.slaHours, item.step.status);
        return sla.level === 'breached' || sla.level === 'warn';
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'STUDENT_NAME') {
        return a.studentName.localeCompare(b.studentName);
      }
      if (sortBy === 'SLA_PRIORITY') {
        return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
      }
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
  }, [fullQueue, selectedUnit, statusFilter, collegeFilter, searchQuery, quickChip, sortBy]);

  const eligibleBatchItems = useMemo(
    () => unitQueue.filter((i) => isAdminUser || i.step.status !== 'Locked'),
    [unitQueue, isAdminUser]
  );

  const selectedItem: OfficerQueueItem | null = useMemo(() => {
    if (unitQueue.length === 0) return null;
    return unitQueue.find((i) => i.step.id === selectedStepId) ?? unitQueue[0];
  }, [unitQueue, selectedStepId]);

  useEffect(() => {
    setCheckedStepIds([]);
  }, [activeUnitCode]);

  useEffect(() => {
    if (!selectedItem || !selectedUnit) return;
    const defaultLen = selectedUnit.checklistItems?.length ?? 3;
    if (selectedItem.step.status === 'Approved') {
      setChecklistState(Array(defaultLen).fill(true));
    } else if (
      selectedItem.step.checklistChecked &&
      selectedItem.step.checklistChecked.length === defaultLen
    ) {
      setChecklistState(selectedItem.step.checklistChecked);
    } else {
      setChecklistState(Array(defaultLen).fill(false));
    }
    setRemark(selectedItem.step.comment ?? '');
    setRemarkError(null);
  }, [selectedItem?.step.id, selectedItem?.step.status, selectedUnit]);

  const handleDecision = async (
    decision: 'Approved' | 'Rejected' | 'Info Requested' | 'In Review',
    adminOverride = false
  ) => {
    if (!selectedItem || !canActOnSelectedUnit) return;
    if ((decision === 'Rejected' || decision === 'Info Requested') && !remark.trim()) {
      setRemarkError('Remark is mandatory when rejecting or requesting more information.');
      return;
    }
    setRemarkError(null);
    setActionMsg(null);
    try {
      await decisionMutation.mutateAsync({
        requestId: selectedItem.requestId,
        stepId: selectedItem.step.id,
        decision,
        reason: remark.trim(),
        reviewerName: user.fullName,
        reviewerUserId: user.username,
        reviewerRole: user.role,
        checklistChecked: checklistState,
        adminOverride,
      });
      setActionMsg(
        `${selectedItem.studentName} marked as ${decision}${adminOverride ? ' (Admin Override)' : ''}.`
      );
    } catch (err) {
      setRemarkError(err instanceof Error ? err.message : 'Unable to save decision.');
    }
  };

  const handleBatchDecision = async (
    decision: 'Approved' | 'Rejected' | 'Info Requested' | 'In Review'
  ) => {
    if (!canActOnSelectedUnit || checkedStepIds.length === 0) return;
    if ((decision === 'Rejected' || decision === 'Info Requested') && !batchRemark.trim()) {
      setRemarkError('Enter a batch remark above before batch rejecting or requesting info.');
      return;
    }
    setRemarkError(null);
    setActionMsg(null);
    setBatchBusy(true);
    try {
      const targets = unitQueue
        .filter((item) => checkedStepIds.includes(item.step.id))
        .map((item) => ({ requestId: item.requestId, stepId: item.step.id }));

      const count = await clearanceApi.bulkDecideSteps(
        targets,
        decision,
        batchRemark.trim() ||
          (decision === 'Approved' ? 'Cleared via batch verification' : 'Under batch review'),
        user.fullName,
        user.username,
        user.role,
        isAdminUser
      );

      setCheckedStepIds([]);
      setBatchRemark('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs }),
        qc.invalidateQueries({ queryKey: ['activityLogs'] }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.adminAnalytics }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.certificates }),
      ]);
      setActionMsg(`Batch ${decision}: updated ${count} student clearance record(s).`);
    } catch (err) {
      setRemarkError(err instanceof Error ? err.message : 'Batch action failed.');
    } finally {
      setBatchBusy(false);
    }
  };

  const toggleRowCheck = (stepId: string) => {
    setCheckedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  };

  const toggleSelectAllEligible = () => {
    if (eligibleBatchItems.length === 0) return;
    const allIds = eligibleBatchItems.map((i) => i.step.id);
    const allSelected = allIds.every((id) => checkedStepIds.includes(id));
    setCheckedStepIds(allSelected ? [] : allIds);
  };

  const handleAddObligation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !newObligation.trim() || !canActOnSelectedUnit) return;
    setRemarkError(null);
    try {
      await clearanceApi.addStepObligation(
        selectedItem.requestId,
        selectedItem.step.id,
        newObligation.trim(),
        user.fullName
      );
      setNewObligation('');
      qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) });
    } catch (err) {
      setRemarkError(err instanceof Error ? err.message : 'Unable to record obligation.');
    }
  };

  const handleToggleObligation = async (obligationId: string) => {
    if (!selectedItem || !canActOnSelectedUnit) return;
    setRemarkError(null);
    try {
      await clearanceApi.settleStepObligation(
        selectedItem.requestId,
        selectedItem.step.id,
        obligationId,
        user.fullName
      );
      qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) });
    } catch (err) {
      setRemarkError(err instanceof Error ? err.message : 'Unable to update obligation.');
    }
  };

  const handleExportCsv = () => {
    if (!selectedUnit) return;
    const headers = ['Request #', 'Student Name', 'University ID', 'College', 'Department', 'Status', 'Remark'];
    const rows = unitQueue.map((i) => [
      i.requestNumber,
      i.studentName,
      i.studentId,
      normalizeCollegeName(i.college),
      i.department ?? '',
      i.step.status === 'Locked' ? 'Not Started' : i.step.status,
      (i.step.comment ?? '').replace(/"/g, '""'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MWU-${selectedUnit.code.toLowerCase()}-clearance-list.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (!selectedUnit) return;
    const rows = unitQueue.map((i) => ({
      Request_No: i.requestNumber,
      Student_Name: i.studentName,
      Student_ID: i.studentId,
      College: normalizeCollegeName(i.college),
      Department: i.department ?? '',
      Clearance_Type: i.reason,
      Status: i.step.status === 'Locked' ? 'Not Started' : i.step.status,
      Reviewer: i.step.reviewerName ?? '',
      Remark: i.step.comment ?? '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, selectedUnit.code.slice(0, 30));
    XLSX.writeFile(wb, `MWU-${selectedUnit.code.toLowerCase()}-clearance-list.xlsx`);
  };

  // SCREEN 08: ALL CLEARANCE UNITS OVERVIEW GRID
  if (activeUnitCode === 'ALL' || !selectedUnit) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
              All Clearance Units
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a clearance unit to inspect requests, checklists, SLA risks, obligations, and batch actions.
            </p>
          </div>
          {user.officeCode && (
            <button
              type="button"
              onClick={() => onSelectUnit(user.officeCode!)}
              className="rounded-lg bg-[#0B3C7A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#082d5e]"
            >
              Open My Unit ({user.officeName})
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {configurableUnits
            .filter((u) => u.active !== false)
            .map((unit) => {
              const items = fullQueue.filter((i) => i.step.officeCode === unit.code);
              const waiting = items.filter(
                (i) =>
                  i.step.status === 'Pending' ||
                  i.step.status === 'In Review' ||
                  i.step.status === 'Rejected' ||
                  i.step.status === 'Info Requested'
              ).length;
              const slaBreached = items.filter((i) => {
                const sla = getSlaBadgeMeta(i.submittedAt, unit.slaHours, i.step.status);
                return sla.level === 'breached';
              }).length;
              const lockedCount = items.filter((i) => i.step.status === 'Locked').length;
              const approvedCount = items.filter((i) => i.step.status === 'Approved').length;
              const isAssigned = user.role === 'ADMIN' || user.officeCode === unit.code;

              return (
                <div
                  key={unit.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 border-t-4 border-t-[#0B3C7A] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        {unit.name[locale]}
                      </h2>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0B3C7A] dark:bg-slate-800 dark:text-[#E0A800]">
                        Stage {unit.stageOrder}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Officer: {unit.sampleOfficer ?? 'Assigned Officer'}
                    </p>

                    <div className="mt-4 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Waiting Requests:</span>
                      <span className="font-mono font-bold text-[#0B3C7A] dark:text-[#E0A800] tabular-nums">
                        {waiting}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Approved / Not Started:</span>
                      <span className="font-mono tabular-nums">
                        {approvedCount} / {lockedCount}
                      </span>
                    </div>
                    {slaBreached > 0 && (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                        <Clock className="h-3 w-3" />
                        <span>{slaBreached} SLA overdue</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectUnit(unit.code)}
                    className={`mt-4 w-full rounded-lg py-2 text-xs font-bold text-white transition-colors ${
                      isAssigned
                        ? 'bg-[#0B3C7A] hover:bg-[#082d5e]'
                        : 'bg-slate-600 hover:bg-slate-700'
                    }`}
                  >
                    Open {isAssigned ? '' : '(View)'}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    );
  }

  // SCREENS 05 & 09-16: SPECIFIC CLEARANCE UNIT QUEUE & DETAILS
  const isLockedStep = selectedItem?.step.status === 'Locked';
  const inputsDisabled = !canActOnSelectedUnit || (isLockedStep && !isAdminUser);
  const presets = OFFICE_REMARK_PRESETS[selectedUnit.code] ?? {
    approve: ['Cleared with zero obligations'],
    hold: ['Action required — contact office'],
  };

  return (
    <div className="space-y-4">
      {/* Unit Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!lockedToSingleUnit && (
            <button
              type="button"
              onClick={() => onSelectUnit('ALL')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Units</span>
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
                {selectedUnit.name[locale]} Clearance Queue
              </h1>
              <span className="rounded bg-[#0B3C7A] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                Stage {selectedUnit.stageOrder}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Officer in charge: {selectedUnit.sampleOfficer ?? 'Assigned Unit Officer'} · Target SLA:{' '}
              {selectedUnit.slaHours}h
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B3C7A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E8E5A]" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3C7A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#082d5e]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* RBAC Read-Only Banner when viewing another unit */}
      {!canActOnSelectedUnit && (
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#E0A800]" />
          <span>
            <strong>View-only mode:</strong> You are signed in as {user.officeName} Officer. Per
            MWU access rules, an officer cannot approve or reject for another unit.
          </span>
        </div>
      )}

      {/* Search, Quick SLA Chips & Filter Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                ['ALL', 'All Records'],
                ['ACTIONABLE', 'Actionable Queue'],
                ['SLA_RISK', 'SLA Due / Overdue'],
                ['CLEARED', 'Cleared'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQuickChip(key)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  quickChip === key
                    ? 'bg-[#0B3C7A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[11px] text-slate-500">Sort:</span>
            <select
              aria-label="Sort queue"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'NEWEST' | 'SLA_PRIORITY' | 'STUDENT_NAME')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="NEWEST">Newest First</option>
              <option value="SLA_PRIORITY">SLA Priority (Oldest First)</option>
              <option value="STUDENT_NAME">Student Name (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, student ID, or department..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | StepStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Status: All</option>
              <option value="Pending">Pending</option>
              <option value="In Review">In Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Info Requested">Info Requested</option>
              <option value="Locked">Not Started</option>
            </select>
          </div>

          <div className="sm:col-span-4">
            <select
              aria-label="Filter by college"
              value={collegeFilter}
              onChange={(e) => setCollegeFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {COLLEGES_FILTER.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Batch Action Bar (Visible when >= 1 rows checked) */}
      {canActOnSelectedUnit && checkedStepIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0B3C7A]/30 bg-sky-50/90 px-4 py-3 text-xs shadow-xs dark:border-sky-800 dark:bg-sky-950/40">
          <div className="flex items-center gap-2 font-bold text-[#0B3C7A] dark:text-sky-200">
            <CheckCheck className="h-4 w-4 text-[#1E8E5A]" />
            <span>{checkedStepIds.length} request(s) selected for batch processing</span>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <input
              type="text"
              value={batchRemark}
              onChange={(e) => setBatchRemark(e.target.value)}
              placeholder="Optional batch remark (required for Reject)..."
              className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => handleBatchDecision('Approved')}
              className="rounded-lg bg-[#1E8E5A] px-3 py-1.5 font-bold text-white hover:bg-[#177247] disabled:opacity-50"
            >
              {batchBusy ? 'Processing...' : 'Batch Approve'}
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => handleBatchDecision('In Review')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Mark In Review
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => handleBatchDecision('Rejected')}
              className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Batch Reject
            </button>
            <button
              type="button"
              onClick={() => setCheckedStepIds([])}
              aria-label="Clear batch selection"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split View: Left Student Queue Table + Right Request Details Panel */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {isLoading ? (
            <div className="p-6 space-y-2.5">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-8 text-center text-xs text-red-600">
              Unable to load unit queue.{' '}
              <button type="button" onClick={() => refetch()} className="underline font-bold">
                Retry
              </button>
            </div>
          ) : unitQueue.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No student requests match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#0B3C7A] text-white">
                    {canActOnSelectedUnit && (
                      <th className="w-9 px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all eligible rows"
                          checked={
                            eligibleBatchItems.length > 0 &&
                            eligibleBatchItems.every((i) => checkedStepIds.includes(i.step.id))
                          }
                          onChange={toggleSelectAllEligible}
                          className="h-3.5 w-3.5 accent-[#E0A800]"
                        />
                      </th>
                    )}
                    <th className="px-3.5 py-3 font-semibold">Student</th>
                    <th className="px-3.5 py-3 font-semibold">Department</th>
                    <th className="px-3.5 py-3 font-semibold">SLA Timer</th>
                    <th className="px-3.5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unitQueue.map((item) => {
                    const active = selectedItem?.step.id === item.step.id;
                    const eligibleForBatch = isAdminUser || item.step.status !== 'Locked';
                    const isChecked = checkedStepIds.includes(item.step.id);
                    const sla = getSlaBadgeMeta(
                      item.submittedAt,
                      selectedUnit.slaHours,
                      item.step.status
                    );

                    return (
                      <tr
                        key={item.step.id}
                        onClick={() => setSelectedStepId(item.step.id)}
                        className={`cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-50 dark:bg-sky-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        {canActOnSelectedUnit && (
                          <td
                            className="px-3 py-3"
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <input
                              type="checkbox"
                              disabled={!eligibleForBatch}
                              checked={isChecked}
                              onChange={() => toggleRowCheck(item.step.id)}
                              aria-label={`Select ${item.studentName}`}
                              className="h-3.5 w-3.5 accent-[#0B3C7A] disabled:opacity-30"
                            />
                          </td>
                        )}
                        <td className="px-3.5 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.studentName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.studentId} · {item.requestNumber}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-slate-600 dark:text-slate-300">
                          <div>{item.department ?? 'Information Systems'}</div>
                          <div className="text-[10px] text-slate-400">
                            {normalizeCollegeName(item.college)}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {sla.level === 'breached' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 dark:bg-red-950/50 dark:text-red-300">
                              <Clock className="h-2.5 w-2.5" />
                              {sla.label}
                            </span>
                          ) : sla.level === 'warn' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              <Clock className="h-2.5 w-2.5" />
                              {sla.label}
                            </span>
                          ) : sla.level === 'ok' ? (
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                              {sla.label}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">{sla.label}</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <StatusBadge
                            status={item.step.status}
                            label={t.statuses[item.step.status]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Request Details Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {!selectedItem ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Select a student request on the left to review details.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                    Request Details
                  </h2>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white">
                    {selectedItem.studentName}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {selectedItem.studentId} · {selectedItem.department}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {normalizeCollegeName(selectedItem.college)} · {selectedItem.reason}
                  </div>
                </div>
                <StatusBadge
                  status={selectedItem.step.status}
                  label={t.statuses[selectedItem.step.status]}
                />
              </div>

              {/* Documents */}
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Documents ({selectedItem.documents.length})
                </div>
                {selectedItem.documents.length === 0 ? (
                  <p className="mt-1 text-[11px] text-slate-400">No attachments provided.</p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedItem.documents.map((doc) => (
                      <span
                        key={doc.id}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-800 dark:bg-slate-950"
                      >
                        <FileText className="h-3 w-3 text-[#0B3C7A]" />
                        <span>{doc.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Unit Checklist */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedUnit.name.en} Checklist
                </div>
                <div className="mt-2 space-y-1.5">
                  {(selectedUnit.checklistItems ?? []).map((item, idx) => (
                    <label
                      key={item}
                      className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={inputsDisabled}
                        checked={Boolean(checklistState[idx])}
                        onChange={(e) => {
                          const next = [...checklistState];
                          next[idx] = e.target.checked;
                          setChecklistState(next);
                        }}
                        className="h-3.5 w-3.5 accent-[#1E8E5A]"
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Obligations Record & Settlement */}
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Outstanding Obligations
                </div>
                {selectedItem.step.obligations && selectedItem.step.obligations.length > 0 ? (
                  <ul className="mt-1.5 space-y-1.5">
                    {selectedItem.step.obligations.map((obl) => (
                      <li
                        key={obl.id}
                        className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-950"
                      >
                        <span className={obl.settled ? 'line-through text-slate-400' : 'text-red-700 dark:text-red-300'}>
                          {obl.description}
                        </span>
                        {canActOnSelectedUnit && (
                          <button
                            type="button"
                            onClick={() => handleToggleObligation(obl.id)}
                            className="shrink-0 font-semibold text-[#0B3C7A] hover:underline dark:text-sky-400"
                          >
                            {obl.settled ? 'Reopen' : 'Mark Settled'}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">No recorded obligations.</p>
                )}

                {canActOnSelectedUnit && (!isLockedStep || isAdminUser) && (
                  <form onSubmit={handleAddObligation} className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newObligation}
                      onChange={(e) => setNewObligation(e.target.value)}
                      placeholder="Record unreturned book, fee, or key..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Quick Canned Remark Presets + Officer Remark */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-200">
                    Officer Remark (mandatory for Reject / More Info)
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <Sparkles className="h-3 w-3 text-[#E0A800]" />
                    Quick Presets
                  </span>
                </div>

                {!inputsDisabled && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {presets.approve.map((msg) => (
                      <button
                        key={msg}
                        type="button"
                        onClick={() => {
                          setRemark(msg);
                          setChecklistState(
                            Array(selectedUnit.checklistItems?.length ?? 3).fill(true)
                          );
                        }}
                        className="rounded border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[10px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
                      >
                        + {msg}
                      </button>
                    ))}
                    {presets.hold.map((msg) => (
                      <button
                        key={msg}
                        type="button"
                        onClick={() => setRemark(msg)}
                        className="rounded border border-red-200 bg-red-50/70 px-2 py-0.5 text-[10px] font-medium text-red-800 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
                      >
                        ! {msg}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  rows={2}
                  disabled={inputsDisabled}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Enter approval note or rejection reason..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                {remarkError && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{remarkError}</span>
                  </p>
                )}
                {actionMsg && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#1E8E5A]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{actionMsg}</span>
                  </p>
                )}
              </div>

              {/* Stage Lock or Action Buttons */}
              {isLockedStep ? (
                <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-start gap-2 rounded-lg border border-slate-300 bg-slate-100 p-2.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Locked:</strong> This request opens for unit officers only after Stage{' '}
                      {selectedUnit.stageOrder - 1} is fully approved.
                      {isAdminUser && ' As System Administrator, you can override this lock below.'}
                    </span>
                  </div>
                  {isAdminUser ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={decisionMutation.isPending}
                        onClick={() => handleDecision('Approved', true)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E8E5A] py-2 font-bold text-white hover:bg-[#177247]"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Admin Override: Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={decisionMutation.isPending}
                        onClick={() => handleDecision('Rejected', true)}
                        className="rounded-lg bg-red-600 py-2 font-bold text-white hover:bg-red-700"
                      >
                        Admin Override: Reject
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled
                        className="rounded-lg bg-slate-300 py-2 font-bold text-slate-500 cursor-not-allowed dark:bg-slate-800"
                      >
                        APPROVE (locked)
                      </button>
                      <button
                        type="button"
                        disabled
                        className="rounded-lg bg-slate-300 py-2 font-bold text-slate-500 cursor-not-allowed dark:bg-slate-800"
                      >
                        REJECT (locked)
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!canActOnSelectedUnit || decisionMutation.isPending}
                      onClick={() => handleDecision('Approved')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E8E5A] py-2 font-bold text-white hover:bg-[#177247] disabled:bg-slate-300 disabled:text-slate-500"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>APPROVE</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canActOnSelectedUnit || decisionMutation.isPending}
                      onClick={() => handleDecision('Rejected')}
                      className="rounded-lg bg-red-600 py-2 font-bold text-white hover:bg-red-700 disabled:bg-slate-300 disabled:text-slate-500"
                    >
                      REJECT
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!canActOnSelectedUnit || decisionMutation.isPending}
                      onClick={() => handleDecision('Info Requested')}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0B3C7A] py-2 text-[11px] font-bold text-white hover:bg-[#082d5e] disabled:bg-slate-300 disabled:text-slate-500"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>Request More Info</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canActOnSelectedUnit || decisionMutation.isPending}
                      onClick={() => handleDecision('In Review')}
                      className="rounded-lg border border-slate-300 bg-white py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      Mark In Review
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
