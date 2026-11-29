import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  CheckCircle2,
  Clock,
  Download,
  History,
  Info,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { MWU_OFFICES } from '../data/mockClearance';
import { QUERY_KEYS } from '../hooks/useClearanceQueries';
import { clearanceApi } from '../lib/api';
import type { AuditLogEntry } from '../types/clearance';

interface ActivityLogPanelProps {
  /** When set, restricts the Activity Log strictly to that office's approvals & rejections. */
  lockedOfficeCode?: string;
  officeLabel?: string;
}

export function ActivityLogPanel({ lockedOfficeCode, officeLabel }: ActivityLogPanelProps) {
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | 'Approved' | 'Rejected' | 'Info Requested'>('ALL');
  const [officeFilter, setOfficeFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const {
    data: entries = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: QUERY_KEYS.activityLogs(lockedOfficeCode),
    queryFn: () => clearanceApi.getDecisionActivityLogs(lockedOfficeCode),
    staleTime: 10_000,
  });

  const stats = useMemo(() => {
    const approved = entries.filter((e) => e.decision === 'Approved').length;
    const rejected = entries.filter((e) => e.decision === 'Rejected').length;
    const infoRequested = entries.filter((e) => e.decision === 'Info Requested').length;
    return {
      total: entries.length,
      approved,
      rejected,
      infoRequested,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (decisionFilter !== 'ALL' && entry.decision !== decisionFilter) return false;
      if (!lockedOfficeCode && officeFilter !== 'ALL' && entry.officeCode !== officeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.actor.toLowerCase().includes(q) ||
        (entry.actorUserId ?? '').toLowerCase().includes(q) ||
        (entry.studentId ?? '').toLowerCase().includes(q) ||
        (entry.studentName ?? '').toLowerCase().includes(q) ||
        (entry.requestNumber ?? '').toLowerCase().includes(q) ||
        (entry.officeName ?? '').toLowerCase().includes(q) ||
        (entry.remark ?? '').toLowerCase().includes(q) ||
        entry.entity.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return sortOrder === 'desc' ? -diff : diff;
    });
  }, [entries, search, decisionFilter, officeFilter, lockedOfficeCode, sortOrder]);

  const handleExportCsv = () => {
    const headers = [
      'Timestamp',
      'Decision',
      'Reviewer Name',
      'Reviewer User ID',
      'Role',
      'Office',
      'Request Number',
      'Student ID',
      'Student Name',
      'Remark',
    ];
    const rows = filteredEntries.map((e) => [
      new Date(e.timestamp).toISOString(),
      e.decision ?? e.action,
      e.actor,
      e.actorUserId ?? '',
      e.role,
      e.officeName ?? e.officeCode ?? '',
      e.requestNumber ?? '',
      e.studentId ?? '',
      e.studentName ?? '',
      (e.remark ?? '').replace(/"/g, '""'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MWU-activity-log-${(lockedOfficeCode ?? 'all-offices').toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderDecisionBadge = (entry: AuditLogEntry) => {
    if (entry.decision === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#1E8E5A] dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          <span>Approved</span>
        </span>
      );
    }
    if (entry.decision === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/50 dark:text-red-300">
          <XCircle className="h-3 w-3" />
          <span>Rejected</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-[#0B3C7A] dark:bg-sky-950/50 dark:text-sky-300">
        <Info className="h-3 w-3" />
        <span>{entry.decision ?? 'Updated'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-[#0B3C7A] dark:text-[#E0A800]" />
              <h1 className="text-lg font-bold text-[#0B3C7A] dark:text-white">
                {officeLabel ? `${officeLabel} Activity Log` : 'Clearance Decision Activity Log'}
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Chronological record of every clearance approval, rejection, and information request
              with reviewer User IDs, student IDs, and exact timestamps.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3C7A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#082d5e] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[11px] text-slate-500">Total Decisions</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-[#0B3C7A] dark:text-white tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Approved</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-[#1E8E5A] tabular-nums">
              {stats.approved}
            </div>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 dark:border-red-900/50 dark:bg-red-950/20">
            <div className="text-[11px] text-red-700 dark:text-red-300">Rejected</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-red-600 tabular-nums">
              {stats.rejected}
            </div>
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
            <div className="text-[11px] text-sky-700 dark:text-sky-300">Info Requested</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-[#0B3C7A] dark:text-sky-300 tabular-nums">
              {stats.infoRequested}
            </div>
          </div>
        </div>

        {/* Search & Chronological Filter Toolbar */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-12">
          <div className={`relative ${lockedOfficeCode ? 'sm:col-span-6' : 'sm:col-span-4'}`}>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user ID, reviewer, student ID, request #..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by decision"
              value={decisionFilter}
              onChange={(e) =>
                setDecisionFilter(
                  e.target.value as 'ALL' | 'Approved' | 'Rejected' | 'Info Requested'
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="ALL">Decision: All</option>
              <option value="Approved">Approved Only</option>
              <option value="Rejected">Rejected Only</option>
              <option value="Info Requested">Info Requested</option>
            </select>
          </div>

          {!lockedOfficeCode && (
            <div className="sm:col-span-3">
              <select
                aria-label="Filter by office"
                value={officeFilter}
                onChange={(e) => setOfficeFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="ALL">All 8 Offices</option>
                {MWU_OFFICES.map((off) => (
                  <option key={off.code} value={off.code}>
                    {off.name.en}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={lockedOfficeCode ? 'sm:col-span-3' : 'sm:col-span-2'}>
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-[#0B3C7A] dark:text-[#E0A800]" />
              <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chronological Activity Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No clearance approval or rejection history matches your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0B3C7A] text-white">
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Timestamp</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Decision</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Approved / Rejected By (User ID)
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Office / Unit</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Student &amp; Request (ID)
                  </th>
                  <th className="px-4 py-3 font-semibold">Remark / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                        <span>
                          {new Date(entry.timestamp).toLocaleString('en-GB', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">{renderDecisionBadge(entry)}</td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        <UserCheck className="h-3.5 w-3.5 text-[#0B3C7A] dark:text-[#E0A800] shrink-0" />
                        <span>{entry.actor}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B3C7A] dark:bg-slate-800 dark:text-sky-300">
                          ID: {entry.actorUserId ?? 'SYSTEM'}
                        </span>
                        <span className="text-[10px] text-slate-500">{entry.role}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {entry.officeName ?? entry.officeCode ?? 'Clearance Unit'}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {entry.studentName ?? entry.entity}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {entry.studentId ? `ID: ${entry.studentId}` : ''}
                        {entry.studentId && entry.requestNumber ? ' · ' : ''}
                        {entry.requestNumber ?? ''}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs">
                      {entry.remark || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
