import { ShieldCheck, X } from 'lucide-react';
import type { CertificateRecord } from '../types/clearance';
import { ClearanceSlipPanel } from './ClearanceSlipPanel';

interface CertificateModalProps {
  certificate: CertificateRecord;
  onClose: () => void;
}

export function CertificateModal({ certificate, onClose }: CertificateModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-modal-title"
    >
      <div className="w-full max-w-5xl rounded-xl border border-slate-200 bg-[#F0F4F9] p-5 sm:p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-950 my-auto">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3 mb-4 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B3C7A] dark:text-white">
            <ShieldCheck className="h-4 w-4 text-[#1E8E5A]" />
            <span id="cert-modal-title">Verified MWU Student Clearance Slip</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close clearance slip modal"
            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ClearanceSlipPanel certificate={certificate} onBack={onClose} />
      </div>
    </div>
  );
}
