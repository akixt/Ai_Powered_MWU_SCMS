import { useEffect, useRef, useState } from 'react';
import { Award, FileText, Search, X } from 'lucide-react';
import { phase4Api } from '../lib/phase4Api';
import type { CertificateRecord, ClearanceRequest } from '../types/clearance';

interface GlobalStaffSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectCertificate?: (cert: CertificateRecord) => void;
}

export function GlobalStaffSearchModal({
  open,
  onClose,
  onSelectCertificate,
}: GlobalStaffSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<{
    requests: ClearanceRequest[];
    certificates: CertificateRecord[];
  }>({ requests: [], certificates: [] });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setSearchError(null);
    phase4Api
      .globalStaffSearch(query)
      .then((res) => {
        if (active) {
          setResults(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setResults({ requests: [], certificates: [] });
          setSearchError(err instanceof Error ? err.message : 'Search failed.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [query, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Global Staff Search"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search student ID, name, request #, or certificate serial..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-4 text-xs">
          {!query.trim() ? (
            <div className="py-8 text-center text-slate-500">
              Type a Student ID (e.g. <span className="font-mono">MWU/1420/14</span>) or name to search across requests and certificates.
            </div>
          ) : loading ? (
            <div className="space-y-2">
              <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : searchError ? (
            <div className="py-8 text-center text-red-600 dark:text-red-400">
              {searchError}
            </div>
          ) : results.requests.length === 0 && results.certificates.length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              No student clearance requests or certificates match “{query}”.
            </div>
          ) : (
            <div className="space-y-4">
              {results.requests.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Clearance Requests
                  </div>
                  <div className="space-y-2">
                    {results.requests.map((req) => {
                      const approved = req.steps.filter((s) => s.status === 'Approved').length;
                      return (
                        <div
                          key={req.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-2.5">
                            <FileText className="h-4 w-4 text-[#0B3C7A] dark:text-[#E0A800]" />
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {req.studentName}{' '}
                                <span className="font-mono font-normal text-slate-500">
                                  ({req.studentId})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {req.requestNumber} · {req.reason} · {approved}/{req.steps.length} cleared
                              </div>
                            </div>
                          </div>
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium dark:bg-slate-800">
                            {req.overallStatus}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.certificates.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Certificates
                  </div>
                  <div className="space-y-2">
                    {results.certificates.map((cert) => (
                      <div
                        key={cert.serialNumber}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2.5">
                          <Award className="h-4 w-4 text-[#1E8E5A]" />
                          <div>
                            <div className="font-mono font-semibold text-slate-900 dark:text-white">
                              {cert.serialNumber}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {cert.studentName} · {cert.program} · {cert.status}
                            </div>
                          </div>
                        </div>
                        {onSelectCertificate && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCertificate(cert);
                              onClose();
                            }}
                            className="rounded-lg bg-[#0B3C7A] px-3 py-1.5 font-semibold text-white hover:bg-[#092f61]"
                          >
                            Preview
                          </button>
                        )}
                      </div>
                    ))}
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
