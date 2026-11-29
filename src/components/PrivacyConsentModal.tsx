import { ShieldCheck } from 'lucide-react';

interface PrivacyConsentModalProps {
  open: boolean;
  fullName: string;
  onAccept: () => void;
}

export function PrivacyConsentModal({ open, fullName, onAccept }: PrivacyConsentModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-consent-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 text-[#0B3C7A] dark:text-[#E0A800]">
          <ShieldCheck className="h-5 w-5" />
          <h2 id="privacy-consent-title" className="text-base font-bold text-slate-900 dark:text-white">
            Madda Walabu University · Data Protection &amp; Privacy Notice
          </h2>
        </div>

        <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            Welcome, <span className="font-semibold text-slate-900 dark:text-white">{fullName}</span>.
            Before continuing, please review how MWU-SCMS processes your institutional records:
          </p>
          <ul className="list-disc space-y-1.5 pl-4">
            <li>
              <strong>Purpose Limitation:</strong> Academic, dormitory, library, and cost-sharing
              clearance data is processed strictly for official MWU graduation, withdrawal, or transfer
              verification.
            </li>
            <li>
              <strong>Role-Scoped Access &amp; Auditability:</strong> Reviewing officers only access
              records within their assigned office or faculty. All views, exports, and approvals are
              recorded in an append-only audit log.
            </li>
            <li>
              <strong>Retention &amp; Anonymization:</strong> Completed clearance records are retained
              for the university archival period (default 5 years) and anonymized thereafter, while QR
              verification exposes only minimal public status fields.
            </li>
          </ul>
        </div>

        <div className="mt-6 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onAccept}
            className="rounded-xl bg-[#0B3C7A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#092f61]"
          >
            Acknowledge &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
