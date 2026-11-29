import { useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import type { UserRole } from '../types/clearance';

interface OnboardingTourModalProps {
  open: boolean;
  role: UserRole;
  onClose: () => void;
}

const TOUR_STEPS: Record<UserRole, Array<{ title: string; body: string }>> = {
  STUDENT: [
    {
      title: '1. Auto-Filled Academic Profile & Conditional Steps',
      body: 'Your Student ID, Faculty, Department, and Dormitory/Cafeteria eligibility auto-populate from SIS so irrelevant desks are skipped automatically.',
    },
    {
      title: '2. Track All 10 Offices in Real Time',
      body: 'Stage 1 offices (Library, Dormitory, Cafeteria, Property, ICT, Student Affairs) review concurrently. Subsequent stages unlock immediately once Stage 1 clears.',
    },
    {
      title: '3. Resolve Rejections & Outstanding Fees Online',
      body: 'Use "Respond & Resubmit" on any flagged office step to upload proof or settle Finance balances directly via Telebirr/Bank payment verification.',
    },
    {
      title: '4. Telegram Alerts & QR Certificate',
      body: 'Link your Telegram code for instant /status alerts. After Registrar sign-off, download your tamper-evident QR certificate.',
    },
  ],
  OFFICER: [
    {
      title: '1. Scoped Office Queue & Global Search (Ctrl+K)',
      body: 'You only see requests awaiting your assigned office. Press Ctrl+K (or Cmd+K) anytime to look up any student by ID or name.',
    },
    {
      title: '2. Zero-Flag Bulk Approval Safeguard',
      body: 'Select multiple Pending items for bulk approval. The system blocks bulk approval if any selected student carries an active flag or dispute.',
    },
    {
      title: '3. Mandatory Reasons & Delegation',
      body: 'Rejections and info requests require a clear reason so students know how to resolve issues. Going on leave? Delegate approvals to a deputy for a set date range.',
    },
  ],
  ADMIN: [
    {
      title: '1. Materialized Analytics & SLA Monitoring',
      body: 'Filter KPIs, bottleneck rankings, and peak-day heatmaps by academic year, faculty, department, or program type. Offices exceeding SLA are highlighted automatically.',
    },
    {
      title: '2. Scoped Reports, Adapters & Two-Person Rule',
      body: 'Export branded PDF, Excel, or CSV reports, manage SIS/Telebirr/Telegram/SMS/OIDC adapters, and enforce dual-admin approval for destructive governance actions.',
    },
  ],
};

export function OnboardingTourModal({ open, role, onClose }: OnboardingTourModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  if (!open) return null;

  const steps = TOUR_STEPS[role] ?? TOUR_STEPS.STUDENT;
  const current = steps[stepIndex] ?? steps[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B3C7A] dark:text-[#E0A800]">
            <Compass className="h-4 w-4" />
            <h2 id="onboarding-tour-title">Quick Onboarding Tour</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip onboarding tour"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="text-[11px] font-mono text-slate-500">
            Step {stepIndex + 1} of {steps.length}
          </div>
          <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
            {current.title}
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {current.body}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          {stepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => i + 1)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B3C7A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#092f61]"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#1E8E5A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#177247]"
            >
              Finish Tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
