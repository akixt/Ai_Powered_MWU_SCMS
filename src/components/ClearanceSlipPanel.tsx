import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  Printer,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { MWU_OFFICES } from '../data/mockClearance';
import { clearanceApi } from '../lib/api';
import { generateCertificatePdf, triggerBlobDownload } from '../lib/certificatePdf';
import type { CertificateRecord, ClearanceRequest } from '../types/clearance';
import { MwuCrest } from './MwuCrest';

interface ClearanceSlipPanelProps {
  certificate: CertificateRecord;
  request?: ClearanceRequest | null;
  recipientEmail?: string;
  actorName?: string;
  onBack: () => void;
}

/**
 * Screen 07: Clearance Slip (Print Preview) — matches PDF Figure 9 layout.
 */
export function ClearanceSlipPanel({
  certificate,
  request,
  recipientEmail = 'student@mwu.edu.et',
  actorName = certificate.studentName,
  onBack,
}: ClearanceSlipPanelProps) {
  const [emailInput, setEmailInput] = useState(recipientEmail);
  const [emailSentMsg, setEmailSentMsg] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [printingSlip, setPrintingSlip] = useState(false);
  const [actionStatus, setActionStatus] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
    downloadUrl?: string;
    filename?: string;
  } | null>(null);

  useEffect(() => {
    setEmailInput(recipientEmail);
  }, [recipientEmail]);

  useEffect(() => {
    return () => {
      if (actionStatus?.downloadUrl) {
        URL.revokeObjectURL(actionStatus.downloadUrl);
      }
    };
  }, [actionStatus?.downloadUrl]);

  const verifyUrl = `${
    typeof window !== 'undefined' ? window.location.origin : 'https://clearance.mwu.edu.et'
  }/?verify=${encodeURIComponent(certificate.serialNumber)}`;

  const formattedDate = new Date(certificate.issuedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const rows = MWU_OFFICES.map((office) => {
    const step = request?.steps.find((s) => s.officeCode === office.code);
    const dateText = step?.reviewedAt
      ? new Date(step.reviewedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : formattedDate.split(' ').slice(0, 2).join(' ');
    const resolvedStatus =
      step?.status === 'Locked' ? 'Not Started' : step?.status ?? 'Approved';
    return {
      unit: office.name.en,
      officer: step?.reviewerName ?? office.sampleOfficer ?? 'Unit Officer',
      status: resolvedStatus,
      date: dateText,
    };
  });

  const handleDownloadPdf = async (autoPrint = false) => {
    setGeneratingPdf(true);
    try {
      if (actionStatus?.downloadUrl) {
        URL.revokeObjectURL(actionStatus.downloadUrl);
      }
      const pdf = await generateCertificatePdf({
        certificate,
        request,
        verifyUrl,
        autoPrint,
      });
      triggerBlobDownload(pdf.blobUrl, pdf.filename);
      setActionStatus({
        type: 'success',
        text: autoPrint
          ? `Preview frame blocked the print dialog, so a print-ready PDF (${pdf.filename}) was downloaded for you.`
          : `PDF downloaded (${pdf.filename}).`,
        downloadUrl: pdf.blobUrl,
        filename: pdf.filename,
      });
    } catch (err) {
      setActionStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to generate PDF certificate.',
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrintSlip = async () => {
    setPrintingSlip(true);
    try {
      const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
      let printBlocked = false;

      try {
        const started = performance.now();
        window.print();
        const elapsed = performance.now() - started;
        if (isEmbedded && elapsed < 80) {
          printBlocked = true;
        }
      } catch {
        printBlocked = true;
      }

      if (printBlocked) {
        await handleDownloadPdf(true);
      } else {
        setActionStatus({
          type: 'info',
          text: 'Print dialog opened. Choose your printer or Save as PDF.',
        });
      }
    } finally {
      setPrintingSlip(false);
    }
  };

  const handleEmailCopy = async () => {
    const targetEmail = emailInput.trim() || recipientEmail;
    setSendingEmail(true);
    setActionStatus(null);
    try {
      await clearanceApi.sendSlipEmailCopy(certificate.serialNumber, targetEmail, actorName);
      setEmailSentMsg(`Clearance Slip copy dispatched to ${targetEmail}.`);
    } catch (err) {
      setActionStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to email clearance slip copy.',
      });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
          Clearance Slip (Print Preview)
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Official Registrar clearance slip issued after all eight clearance units approve.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_250px] items-start">
        {/* Printable Clearance Slip Paper Sheet */}
        <div
          id="mwu-printable-certificate"
          className="rounded-xl border border-slate-300 bg-white p-6 sm:p-8 text-slate-900 shadow-xs"
        >
          {/* University Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#0B3C7A] pb-4">
            <div className="flex items-center gap-3.5">
              <MwuCrest size={52} className="shrink-0" />
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#0B3C7A]">
                  MADDA WALABU UNIVERSITY
                </h2>
                <div className="text-xs font-medium text-slate-600">
                  Office of the Registrar - Student Clearance Slip
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Slip No: {certificate.serialNumber} | Date: {formattedDate}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span
                className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold ${
                  certificate.status === 'Valid'
                    ? 'bg-[#1E8E5A] text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                {certificate.status === 'Valid' ? 'Cleared' : certificate.status}
              </span>
            </div>
          </div>

          {/* Student Details Box */}
          <div className="mt-5 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">Student Name:</span>
              <span className="font-semibold text-slate-900">{certificate.studentName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">University ID:</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {certificate.studentId}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">College:</span>
              <span className="font-semibold text-slate-900">{certificate.faculty}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">Department:</span>
              <span className="font-semibold text-slate-900">
                {request?.department ?? 'Information Systems'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">Clearance Type:</span>
              <span className="font-semibold text-slate-900">{certificate.reason}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-28 shrink-0">Academic Year:</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {request?.academicYear ?? '2026/2027'}
              </span>
            </div>
          </div>

          {/* 8-Unit Approvals Table */}
          <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0B3C7A] text-white">
                  <th className="px-3.5 py-2.5 font-semibold">Unit</th>
                  <th className="px-3.5 py-2.5 font-semibold">Officer</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {rows.map((row) => (
                  <tr key={row.unit}>
                    <td className="px-3.5 py-2 font-medium text-slate-900">{row.unit}</td>
                    <td className="px-3.5 py-2 text-slate-600">{row.officer}</td>
                    <td className="px-3.5 py-2">
                      <span
                        className={`inline-block rounded px-2.5 py-0.5 text-[10px] font-semibold text-white ${
                          row.status === 'Approved'
                            ? 'bg-[#1E8E5A]'
                            : row.status === 'Rejected'
                            ? 'bg-red-600'
                            : row.status === 'Pending' ||
                              row.status === 'In Review' ||
                              row.status === 'Info Requested'
                            ? 'bg-amber-600'
                            : 'bg-slate-500'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono text-slate-600 tabular-nums">
                      {row.date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* QR Code & Registrar Signature */}
          <div className="mt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-slate-300 bg-white p-2">
                <QRCodeSVG value={verifyUrl} size={74} level="M" />
              </div>
              <div className="text-[11px] text-slate-600">
                <div className="font-semibold text-slate-900">QR Verification Code</div>
                <div className="font-mono text-[10px] text-slate-500">
                  {certificate.serialNumber}
                </div>
                <div>Scan to verify authenticity</div>
              </div>
            </div>

            <div className="text-center sm:text-right">
              <div className="w-56 border-b border-dashed border-slate-500 pb-1 font-semibold italic text-[#0B3C7A] text-xs">
                {certificate.issuedBy}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Registrar Signature and Stamp
              </div>
            </div>
          </div>
        </div>

        {/* Right Actions Card */}
        <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5 dark:border-slate-800 dark:bg-slate-900 print:hidden">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Actions</h3>

          <button
            type="button"
            onClick={handlePrintSlip}
            disabled={printingSlip || generatingPdf}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B3C7A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#082d5e] disabled:opacity-60"
          >
            {printingSlip ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            <span>{printingSlip ? 'Preparing Print...' : 'Print Slip'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadPdf(false)}
            disabled={generatingPdf}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E8E5A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#177247] disabled:opacity-60"
          >
            {generatingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{generatingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>

          <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label
              htmlFor="slip-email-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
            >
              Recipient Email
            </label>
            <input
              id="slip-email-input"
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="student@mwu.edu.et"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="button"
              onClick={handleEmailCopy}
              disabled={sendingEmail}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E0A800] px-4 py-2.5 text-xs font-semibold text-[#08244D] hover:bg-[#c89600] disabled:opacity-60"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{sendingEmail ? 'Sending...' : 'Email Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          {actionStatus && (
            <div
              className={`mt-2 flex items-start gap-2 rounded-lg border p-2.5 text-[11px] ${
                actionStatus.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
              }`}
            >
              {actionStatus.type === 'error' ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-600" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#1E8E5A]" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="break-words">{actionStatus.text}</p>
                {actionStatus.downloadUrl && actionStatus.filename && (
                  <a
                    href={actionStatus.downloadUrl}
                    download={actionStatus.filename}
                    className="inline-block font-semibold text-[#0B3C7A] underline dark:text-emerald-300"
                  >
                    Click here if PDF did not save automatically
                  </a>
                )}
              </div>
            </div>
          )}

          {emailSentMsg && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#1E8E5A]" />
              <span className="break-words">{emailSentMsg}</span>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
