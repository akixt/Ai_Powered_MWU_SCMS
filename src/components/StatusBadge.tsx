import { AlertCircle, CheckCircle2, Clock, Info, Lock } from 'lucide-react';
import type { StepStatus } from '../types/clearance';

interface StatusBadgeProps {
  status: StepStatus;
  label: string;
}

const STYLES: Record<StepStatus, string> = {
  Pending:
    'bg-amber-500 text-white border-amber-500 dark:bg-amber-600 dark:border-amber-500',
  'In Review':
    'bg-[#0B3C7A] text-white border-[#0B3C7A] dark:bg-sky-700 dark:border-sky-600',
  Approved:
    'bg-[#1E8E5A] text-white border-[#1E8E5A] dark:bg-emerald-700 dark:border-emerald-600',
  Rejected:
    'bg-red-600 text-white border-red-600 dark:bg-red-700 dark:border-red-600',
  'Info Requested':
    'bg-sky-600 text-white border-sky-600 dark:bg-sky-700 dark:border-sky-600',
  Locked:
    'bg-slate-600 text-white border-slate-600 dark:bg-slate-700 dark:border-slate-600',
};

const ICONS: Record<StepStatus, typeof Clock> = {
  Pending: Clock,
  'In Review': Info,
  Approved: CheckCircle2,
  Rejected: AlertCircle,
  'Info Requested': Info,
  Locked: Lock,
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const Icon = ICONS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${STYLES[status]}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
