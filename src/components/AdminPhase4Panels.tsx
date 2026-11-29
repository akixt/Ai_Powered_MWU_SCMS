import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Printer,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Webhook,
} from 'lucide-react';
import { MWU_COLLEGE_NAMES } from '../data/mwuAcademics';
import { phase4Api } from '../lib/phase4Api';
import type {
  AccessReviewEntry,
  AdminAnalyticsData,
  AdminAnalyticsFilter,
  AuthUser,
  DataRetentionPolicy,
  ExportFormat,
  ExportJob,
  GovernanceApprovalRequest,
  IntegrationConfig,
  IntegrationId,
  ReportType,
  SisDiffRecord,
  SmsDeliveryLog,
  StudentFeeRecord,
} from '../types/clearance';

export function AdminAnalyticsPanel() {
  const [filter, setFilter] = useState<AdminAnalyticsFilter>({
    academicYear: '2025/2026',
    faculty: 'ALL',
    department: 'ALL',
    programType: 'ALL',
    reason: 'ALL',
    dateFrom: '2026-05-01',
    dateTo: '2026-06-30',
  });
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingMv, setRefreshingMv] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAnalyticsError(null);
    phase4Api
      .getFilteredAnalytics(filter)
      .then((res) => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setAnalyticsError(err instanceof Error ? err.message : 'Unable to load analytics.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [filter]);

  const handleRefreshMv = async () => {
    setRefreshingMv(true);
    setAnalyticsError(null);
    try {
      await phase4Api.refreshAnalyticsMaterializedView();
      const res = await phase4Api.getFilteredAnalytics(filter);
      setData(res);
    } catch (err) {
      setAnalyticsError(err instanceof Error ? err.message : 'Unable to refresh analytics.');
    } finally {
      setRefreshingMv(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
        {analyticsError ?? 'Unable to load analytics data.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Multi-Filter Bar + Pre-aggregated Materialized View Refresh */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <SlidersHorizontal className="h-4 w-4 text-[#0B3C7A] dark:text-[#E0A800]" />
            <span>Analytics Filters (Pre-Aggregated Materialized View)</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>Last aggregated: {new Date(data.lastAggregatedAt).toLocaleTimeString()}</span>
            <button
              type="button"
              onClick={handleRefreshMv}
              disabled={refreshingMv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-[#0B3C7A] hover:bg-slate-50 dark:border-slate-700 dark:text-emerald-400"
            >
              <RefreshCw className={`h-3 w-3 ${refreshingMv ? 'animate-spin' : ''}`} />
              <span>Refresh MV</span>
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <select
            aria-label="Academic Year"
            value={filter.academicYear}
            onChange={(e) => setFilter((f) => ({ ...f, academicYear: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="2025/2026">2025/2026</option>
            <option value="2024/2025">2024/2025</option>
          </select>

          <select
            aria-label="Faculty"
            value={filter.faculty}
            onChange={(e) => setFilter((f) => ({ ...f, faculty: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All Colleges / Schools</option>
            {MWU_COLLEGE_NAMES.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>

          <select
            aria-label="Program Type"
            value={filter.programType}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                programType: e.target.value as AdminAnalyticsFilter['programType'],
              }))
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All Programs</option>
            <option value="Regular">Regular</option>
            <option value="Extension">Extension</option>
            <option value="Summer">Summer</option>
          </select>

          <select
            aria-label="Clearance Reason"
            value={filter.reason}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                reason: e.target.value as AdminAnalyticsFilter['reason'],
              }))
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All Reasons</option>
            <option value="Graduation">Graduation</option>
            <option value="Withdrawal">Withdrawal</option>
            <option value="Transfer">Transfer</option>
          </select>

          <input
            type="date"
            aria-label="Date From"
            value={filter.dateFrom}
            onChange={(e) => setFilter((f) => ({ ...f, dateFrom: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          />

          <input
            type="date"
            aria-label="Date To"
            value={filter.dateTo}
            onChange={(e) => setFilter((f) => ({ ...f, dateTo: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Total Requests</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{data.totals.totalRequests}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Pending</div>
          <div className="mt-1 text-2xl font-bold text-[#0B3C7A] tabular-nums dark:text-white">
            {data.totals.pending}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Completed</div>
          <div className="mt-1 text-2xl font-bold text-[#1E8E5A] tabular-nums">
            {data.totals.completed}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Rejected / Flagged</div>
          <div className="mt-1 text-2xl font-bold text-red-600 tabular-nums">
            {data.totals.rejected}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Avg Completion</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {data.totals.avgTurnaroundHours}h
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] text-slate-500">Certificates Issued</div>
          <div className="mt-1 text-2xl font-bold text-[#B45309] tabular-nums dark:text-[#E0A800]">
            {data.totals.certificatesIssuedThisYear}
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Requests Over Time (Weekly Trend)</h2>
          <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <LineChart data={data.requestsOverTime}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="submitted" stroke="#0B3C7A" strokeWidth={2} />
                <Line type="monotone" dataKey="completed" stroke="#1E8E5A" strokeWidth={2} />
                <Line type="monotone" dataKey="rejected" stroke="#DC2626" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Bottleneck Ranking (Queue Depth by Office)</h2>
          <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart
                data={[...data.officePerformance].sort((a, b) => b.pendingCount - a.pendingCount)}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="office" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="pendingCount" fill="#E0A800" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Average Turnaround vs SLA (Hours)</h2>
          <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={data.officePerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="office" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="avgHours" fill="#0B3C7A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Per-Faculty Completion Rates (%)</h2>
          <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={data.facultyCompletionRates} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis dataKey="department" type="category" width={130} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="completionRatePct" fill="#1E8E5A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Peak-Day Heatmap + Rejections */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Peak-Day Submission Heatmap</h2>
          <p className="mt-1 text-xs text-slate-500">
            Student submission intensity across weekday windows.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-center text-xs">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-2 text-left font-medium">Day</th>
                  <th className="py-2 font-medium">Morning (08–11)</th>
                  <th className="py-2 font-medium">Midday (11–14)</th>
                  <th className="py-2 font-medium">Afternoon (14–17)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.peakDayHeatmap.map((row) => (
                  <tr key={row.day}>
                    <td className="py-2.5 text-left font-semibold">{row.day}</td>
                    {[row.morning, row.midday, row.afternoon].map((val, idx) => (
                      <td key={idx} className="p-1.5">
                        <span
                          className={`inline-block w-16 rounded-lg py-1 font-mono font-semibold tabular-nums ${
                            val >= 55
                              ? 'bg-[#0B3C7A] text-white'
                              : val >= 40
                              ? 'bg-[#0B3C7A]/20 text-[#0B3C7A] dark:text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {val}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Top Rejection Reasons</h2>
          <div className="mt-4 h-52 min-h-[208px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
              <BarChart data={data.rejectionsByReason} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="reason" type="category" width={150} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#DC2626" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Office Performance & SLA Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Office Performance &amp; SLA Breach Monitor</h2>
          <span className="text-xs font-semibold text-red-600">
            Bottleneck: {data.bottleneckOffice}
          </span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Office</th>
                <th className="py-2 pr-4 font-medium">Pending</th>
                <th className="py-2 pr-4 font-medium">Avg Response</th>
                <th className="py-2 pr-4 font-medium">SLA Target</th>
                <th className="py-2 pr-4 font-medium">SLA Breaches</th>
                <th className="py-2 font-medium">Approval Ratio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.officePerformance.map((off) => {
                const overSla = off.avgHours > off.slaHours;
                return (
                  <tr
                    key={off.officeCode}
                    className={overSla ? 'bg-red-50/70 dark:bg-red-950/25' : ''}
                  >
                    <td className="py-2.5 pr-4 font-semibold">
                      {off.office}
                      {overSla && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          OVER SLA
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{off.pendingCount}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{off.avgHours}h</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500">
                      {off.slaHours}h
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold tabular-nums text-red-600">
                      {off.slaBreaches}
                    </td>
                    <td className="py-2.5 font-mono tabular-nums text-[#1E8E5A]">
                      {off.approvalRatioPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminReportsPanel({ user }: { user: AuthUser }) {
  const [reportType, setReportType] = useState<ReportType>('graduation-list');
  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [printReportData, setPrintReportData] = useState<{
    title: string;
    scopeLabel: string;
    headers: string[];
    rows: string[][];
  } | null>(null);

  useEffect(() => {
    phase4Api.getExportJobs().then(setJobs).catch(() => undefined);
  }, []);

  const handleExport = async (format: ExportFormat) => {
    try {
      const { job, content, mimeType } = await phase4Api.generateScopedReport(
        reportType,
        format,
        user
      );
      setJobs((prev) => [job, ...prev]);
      setExportNotice(
        `Ready to download: ${job.fileName} (${job.rowCount} rows · logged in audit trail).`
      );

      if (format === 'pdf') {
        setPrintReportData(JSON.parse(content));
        window.setTimeout(() => window.print(), 200);
        return;
      }

      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = job.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportNotice(err instanceof Error ? err.message : 'Unable to export report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12 print:hidden">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold">Scoped Clearance Reports &amp; Exports</h2>
          <p className="mt-1 text-xs text-slate-500">
            Active scope: <span className="font-semibold">{phase4Api.getScopeLabel(user)}</span>
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Select Report Dataset
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportType)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="graduation-list">Graduation Clearance List</option>
                <option value="outstanding-per-office">Outstanding Students per Office</option>
                <option value="rejected-requests">Rejected Requests with Reasons</option>
                <option value="sla-breaches">Office SLA Breach Report</option>
                <option value="certificate-register">Issued Certificate Register</option>
                <option value="revoked-certificates">Revoked Certificates Register</option>
                <option value="audit-extract">Immutable Audit Log Extract</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B3C7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#092f61]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Printable Branded PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E8E5A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177247]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Export Excel (.xls)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV (Large Datasets)</span>
              </button>
            </div>

            {exportNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                {exportNotice}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold">Scheduled Weekly Executive Digest</h2>
          <p className="mt-1 text-xs text-slate-500">
            Automated Monday 07:30 EAT email summary sent to the Registrar &amp; College Deans.
          </p>
          <label className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
            <span className="font-medium">Enable Weekly Registrar &amp; Dean Digest</span>
            <input
              type="checkbox"
              checked={weeklyDigestEnabled}
              onChange={(e) => setWeeklyDigestEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0B3C7A]"
            />
          </label>

          <h3 className="mt-5 text-xs font-bold text-slate-700 dark:text-slate-300">
            Recent Background Export Jobs
          </h3>
          <div className="mt-2 space-y-2">
            {jobs.length === 0 ? (
              <p className="text-xs text-slate-400">No export jobs triggered yet.</p>
            ) : (
              jobs.slice(0, 4).map((j) => (
                <div
                  key={j.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-950"
                >
                  <span className="truncate font-mono">{j.fileName}</span>
                  <span className="font-semibold text-[#1E8E5A]">{j.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* University-Branded Printable Report Sheet */}
      {printReportData && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b-2 border-[#0B3C7A] pb-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0B3C7A]">
                Madda Walabu University · Office of the Registrar
              </div>
              <h3 className="text-base font-bold capitalize">
                {printReportData.title.replace(/-/g, ' ')}
              </h3>
            </div>
            <div className="text-right text-[11px] text-slate-500">
              <div>{printReportData.scopeLabel}</div>
              <div>Generated: {new Date().toLocaleString()}</div>
            </div>
          </div>

          <table className="mt-4 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300">
                {printReportData.headers.map((h) => (
                  <th key={h} className="py-2 pr-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {printReportData.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, ci) => (
                    <td key={ci} className="py-2 pr-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminIntegrationsPanel() {
  const [configs, setConfigs] = useState<IntegrationConfig[]>([]);
  const [diffs, setDiffs] = useState<SisDiffRecord[]>([]);
  const [fees, setFees] = useState<StudentFeeRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsDeliveryLog[]>([]);
  const [feeStudentId, setFeeStudentId] = useState('MWU/1420/14');
  const [feeAmount, setFeeAmount] = useState('450');
  const [feeDesc, setFeeDesc] = useState('Graduation Gown & Cost-Sharing Balance');
  const [webhookNotice, setWebhookNotice] = useState<string | null>(null);

  useEffect(() => {
    phase4Api.getIntegrations().then(setConfigs).catch(() => undefined);
    phase4Api.getSisDiffs().then(setDiffs).catch(() => undefined);
    phase4Api.getFeeBalances().then(setFees).catch(() => undefined);
    phase4Api.getSmsLogs().then(setSmsLogs).catch(() => undefined);
  }, []);

  const handleToggle = async (id: IntegrationId, enabled: boolean) => {
    try {
      setConfigs(await phase4Api.toggleIntegration(id, enabled));
    } catch (err) {
      setWebhookNotice(err instanceof Error ? err.message : 'Unable to toggle adapter.');
    }
  };

  const handleTest = async (id: IntegrationId) => {
    try {
      setConfigs(await phase4Api.testIntegration(id));
    } catch (err) {
      setWebhookNotice(err instanceof Error ? err.message : 'Connection test failed.');
    }
  };

  const handleDiff = async (id: string, approve: boolean) => {
    try {
      setDiffs(await phase4Api.resolveSisDiff(id, approve));
    } catch (err) {
      setWebhookNotice(err instanceof Error ? err.message : 'Unable to resolve SIS diff.');
    }
  };

  const handleRecordFee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const list = await phase4Api.recordFeeBalance(
        feeStudentId,
        feeStudentId === 'MWU/1420/14' ? 'Gemechu Kebede' : 'MWU Student',
        Number(feeAmount) || 0,
        feeDesc
      );
      setFees(list);
    } catch (err) {
      setWebhookNotice(err instanceof Error ? err.message : 'Unable to record fee balance.');
    }
  };

  const handleSimulateWebhook = async (studentId: string) => {
    try {
      const ref = `TB-2026-${Math.floor(100000 + Math.random() * 899999)}`;
      const list = await phase4Api.simulatePaymentWebhook(studentId, ref, true);
      setFees(list);
      setWebhookNotice(`Verified HMAC webhook ${ref} processed — Finance clearance auto-approved.`);
    } catch (err) {
      setWebhookNotice(err instanceof Error ? err.message : 'Unable to process payment webhook.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Adapter Settings Cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        {configs.map((cfg) => (
          <div
            key={cfg.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">{cfg.name}</h3>
                <p className="mt-1 text-xs text-slate-500">{cfg.description}</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={cfg.enabled}
                  onChange={(e) => handleToggle(cfg.id, e.target.checked)}
                  className="h-4 w-4 accent-[#0B3C7A]"
                />
                <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-[11px] dark:bg-slate-950">
              <div className="truncate font-mono text-slate-600 dark:text-slate-300">
                Endpoint: {cfg.endpointUrl}
              </div>
              <div className="flex items-center justify-between text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="h-3 w-3" />
                  {cfg.maskedKeyHint}
                </span>
                <span
                  className={
                    cfg.lastSyncStatus === 'Healthy' ? 'font-semibold text-[#1E8E5A]' : ''
                  }
                >
                  {cfg.lastSyncStatus}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-[11px] text-slate-400">Mode: {cfg.mode}</span>
              <button
                type="button"
                onClick={() => handleTest(cfg.id)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-[#0B3C7A] hover:bg-slate-50 dark:border-slate-700 dark:text-emerald-400"
              >
                Test Connection
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* SIS Conflict Diffs + Telebirr Payment Balance & Webhook */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">SIS Sync Conflict Review</h3>
          <p className="mt-1 text-xs text-slate-500">
            Approve or skip incoming REST changes before overwriting student profiles.
          </p>
          <div className="mt-4 space-y-3">
            {diffs.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {d.fullName} (<span className="font-mono">{d.studentId}</span>)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{d.field}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded bg-slate-100 p-2 dark:bg-slate-950">
                    Current: {d.currentValue}
                  </div>
                  <div className="rounded bg-sky-50 p-2 text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                    Incoming: {d.incomingValue}
                  </div>
                </div>
                {d.status === 'Pending' ? (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleDiff(d.id, true)}
                      className="rounded-lg bg-[#1E8E5A] px-3 py-1 font-semibold text-white"
                    >
                      Approve Change
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDiff(d.id, false)}
                      className="rounded-lg border border-slate-200 px-3 py-1 dark:border-slate-700"
                    >
                      Skip
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 text-[11px] font-semibold text-[#1E8E5A]">{d.status}</div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Webhook className="h-4 w-4 text-[#0B3C7A]" />
            <h3>Finance Ledger &amp; Telebirr / Bank Adapter</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Required from provider docs: Merchant App ID, Short Code, Fabric App Secret, and Webhook Public Key.
          </p>

          <form onSubmit={handleRecordFee} className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              value={feeStudentId}
              onChange={(e) => setFeeStudentId(e.target.value)}
              placeholder="Student ID"
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="number"
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
              placeholder="ETB"
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0B3C7A] px-3 py-2 font-semibold text-white"
            >
              Record Balance
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {fees.map((f) => (
              <div
                key={f.studentId}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="font-semibold">
                    {f.studentName} (<span className="font-mono">{f.studentId}</span>)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {f.balanceEtb} ETB · {f.description}
                  </div>
                </div>
                {f.status === 'Outstanding' ? (
                  <button
                    type="button"
                    onClick={() => handleSimulateWebhook(f.studentId)}
                    className="rounded-lg bg-[#1E8E5A] px-3 py-1.5 font-semibold text-white"
                  >
                    Verify Webhook
                  </button>
                ) : (
                  <span className="font-mono text-[11px] font-semibold text-[#1E8E5A]">
                    Paid ({f.paymentReference})
                  </span>
                )}
              </div>
            ))}
            {webhookNotice && (
              <p className="text-xs font-medium text-[#1E8E5A]">{webhookNotice}</p>
            )}
          </div>
        </div>
      </div>

      {/* SMS Delivery Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-bold">SMS Gateway Delivery Logs</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Recipient</th>
                <th className="py-2 pr-4 font-medium">Template</th>
                <th className="py-2 pr-4 font-medium">Provider</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 font-medium">Sent At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {smsLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-mono">{log.recipientMasked}</td>
                  <td className="py-2 pr-4">{log.template}</td>
                  <td className="py-2 pr-4">{log.provider}</td>
                  <td className="py-2 pr-4 font-semibold text-[#1E8E5A]">{log.status}</td>
                  <td className="py-2 text-slate-500">{new Date(log.sentAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminGovernancePanel({ user }: { user: AuthUser }) {
  const [approvals, setApprovals] = useState<GovernanceApprovalRequest[]>([]);
  const [reviewRows, setReviewRows] = useState<AccessReviewEntry[]>([]);
  const [retention, setRetention] = useState<DataRetentionPolicy | null>(null);
  const [govError, setGovError] = useState<string | null>(null);

  useEffect(() => {
    phase4Api.getGovernanceQueue().then(setApprovals).catch(() => undefined);
    phase4Api.getAccessReviewReport().then(setReviewRows).catch(() => undefined);
    phase4Api.getRetentionPolicy().then(setRetention).catch(() => undefined);
  }, []);

  const handleRequestAction = async () => {
    setGovError(null);
    try {
      const next = await phase4Api.createGovernanceRequest(
        'BULK_REVOKE_CERTS',
        'Bulk revoke 3 expired temporary-leave clearance certificates (2024 cohort)',
        user.fullName
      );
      setApprovals(next);
    } catch (err) {
      setGovError(err instanceof Error ? err.message : 'Unable to queue governance action.');
    }
  };

  const handleSecondApprove = async (id: string) => {
    setGovError(null);
    try {
      const next = await phase4Api.approveGovernanceRequest(id, 'Dr. Chaltu Tadesse (Registrar)');
      setApprovals(next);
    } catch (err) {
      setGovError(err instanceof Error ? err.message : 'Approval blocked.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Two-Person Rule & Data Retention */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 text-[#0B3C7A]" />
              <h2>Two-Person Approval Queue (Destructive Actions)</h2>
            </div>
            <button
              type="button"
              onClick={handleRequestAction}
              className="rounded-lg bg-[#0B3C7A] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Queue Action
            </button>
          </div>
          {govError && (
            <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{govError}</p>
          )}
          <div className="mt-4 space-y-3">
            {approvals.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="font-mono font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                    {item.actionType}
                  </div>
                  <div className="mt-0.5 font-medium">{item.summary}</div>
                  <div className="text-[11px] text-slate-500">
                    Requested by {item.requestedBy} · {item.status}
                  </div>
                </div>
                {item.status === 'Pending Second Approval' ? (
                  <button
                    type="button"
                    onClick={() => handleSecondApprove(item.id)}
                    className="rounded-lg bg-[#1E8E5A] px-3 py-1.5 font-semibold text-white"
                  >
                    Co-Sign &amp; Execute
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#1E8E5A]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Executed
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {retention && (
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Database className="h-4 w-4 text-[#1E8E5A]" />
              <h2>Data Retention &amp; Disaster Recovery</h2>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span>Archive completed requests after (years):</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={retention.archiveAfterYears}
                  onChange={async (e) => {
                    try {
                      const next = await phase4Api.updateRetentionPolicy(
                        Number(e.target.value) || 5,
                        retention.anonymizeAfterArchive
                      );
                      setRetention(next);
                    } catch (err) {
                      setGovError(err instanceof Error ? err.message : 'Unable to update policy.');
                    }
                  }}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center font-mono dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <label className="flex items-center justify-between">
                <span>Anonymize PII upon archive</span>
                <input
                  type="checkbox"
                  checked={retention.anonymizeAfterArchive}
                  onChange={async (e) => {
                    try {
                      const next = await phase4Api.updateRetentionPolicy(
                        retention.archiveAfterYears,
                        e.target.checked
                      );
                      setRetention(next);
                    } catch (err) {
                      setGovError(err instanceof Error ? err.message : 'Unable to update policy.');
                    }
                  }}
                  className="h-4 w-4 accent-[#0B3C7A]"
                />
              </label>
              <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                <div>Archived Records: {retention.archivedRecordsCount}</div>
                <div>DR Targets: RTO 30 min · RPO 15 min (WAL + daily encrypted pg_dump)</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setRetention(await phase4Api.runRetentionArchive());
                  } catch (err) {
                    setGovError(err instanceof Error ? err.message : 'Unable to run archive.');
                  }
                }}
                className="w-full rounded-xl border border-slate-300 py-2 font-semibold hover:bg-slate-50 dark:border-slate-700"
              >
                Run Archive &amp; Anonymization Job Now
              </button>
            </div>
          </div>
        )}
      </div>

      {/* RBAC Access Review Report */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-bold">
          <AlertTriangle className="h-4 w-4 text-[#E0A800]" />
          <h2>Role-Based Access Review Report</h2>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Account</th>
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 pr-4 font-medium">Scope</th>
                <th className="py-2 pr-4 font-medium">Last Login</th>
                <th className="py-2 pr-4 font-medium">Inactive</th>
                <th className="py-2 font-medium">2FA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reviewRows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-mono font-semibold">{r.username}</td>
                  <td className="py-2.5 pr-4">{r.fullName}</td>
                  <td className="py-2.5 pr-4">{r.role}</td>
                  <td className="py-2.5 pr-4 text-slate-500">{r.scope}</td>
                  <td className="py-2.5 pr-4 font-mono">
                    {new Date(r.lastLoginAt).toLocaleDateString()}
                  </td>
                  <td
                    className={`py-2.5 pr-4 font-mono ${
                      r.inactiveDays > 60 ? 'font-bold text-amber-600' : ''
                    }`}
                  >
                    {r.inactiveDays}d
                  </td>
                  <td className="py-2.5">{r.mfaEnabled ? 'Enabled' : 'Optional'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
