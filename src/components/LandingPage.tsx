import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Megaphone,
  Moon,
  Phone,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  INITIAL_ANNOUNCEMENTS,
  INITIAL_FAQS,
  MWU_OFFICES,
} from '../data/mockClearance';
import { MWU_COLLEGES_CATALOG, type DegreeLevel } from '../data/mwuAcademics';
import { QUERY_KEYS } from '../hooks/useClearanceQueries';
import { UI_COPY } from '../i18n/translations';
import { clearanceApi } from '../lib/api';
import type { CertificateRecord, Locale } from '../types/clearance';
import { MwuCrest } from './MwuCrest';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onGoLogin: () => void;
  onOpenDashboard?: () => void;
  isSignedIn: boolean;
  onPreviewCertificate: (cert: CertificateRecord) => void;
}

export function LandingPage({
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onGoLogin,
  onOpenDashboard,
  isSignedIn,
  onPreviewCertificate,
}: LandingPageProps) {
  const t = UI_COPY[locale];

  const [officeQuery, setOfficeQuery] = useState('');
  const [collegeQuery, setCollegeQuery] = useState('');
  const [degreeFilter, setDegreeFilter] = useState<'ALL' | DegreeLevel>('ALL');
  const [openFaqId, setOpenFaqId] = useState<string | null>(INITIAL_FAQS[0].id);

  const { data: announcements = INITIAL_ANNOUNCEMENTS } = useQuery({
    queryKey: QUERY_KEYS.announcements,
    queryFn: () => clearanceApi.getAnnouncements(),
    placeholderData: INITIAL_ANNOUNCEMENTS,
    staleTime: 30_000,
  });

  // Public certificate verification state
  const [serialInput, setSerialInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyChecked, setVerifyChecked] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedCert, setVerifiedCert] = useState<CertificateRecord | null>(null);

  const filteredOffices = MWU_OFFICES.filter((off) => {
    const q = officeQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      off.name[locale].toLowerCase().includes(q) ||
      off.name.en.toLowerCase().includes(q) ||
      off.building.toLowerCase().includes(q) ||
      off.email.toLowerCase().includes(q)
    );
  });

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialInput.trim()) return;
    setVerifying(true);
    setVerifyChecked(false);
    setVerifyError(null);
    try {
      const result = await clearanceApi.verifyCertificate(serialInput);
      setVerifiedCert(result);
      setVerifyChecked(true);
    } catch (err) {
      setVerifiedCert(null);
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to verify certificate right now.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-5 py-4">
          <a
            href="#top"
            className="flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 shadow-2xs">
              <img
                src="/assets/aistudio/mwu-header-logo_7bb16530.png"
                alt="Madda Walabu University — Devoted to Impact"
                className="h-8 sm:h-9 w-auto object-contain"
              />
            </span>
            <span className="hidden sm:inline-block border-l border-slate-200 pl-3 text-sm font-bold tracking-tight text-[#0B3C7A] dark:border-slate-700 dark:text-white">
              {t.brand}
            </span>
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#0B3C7A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navHowItWorks}
            </a>
            <a
              href="#offices"
              className="hover:text-[#0B3C7A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navOffices}
            </a>
            <a
              href="#announcements"
              className="hover:text-[#0B3C7A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navAnnouncements}
            </a>
            <a
              href="#faq"
              className="hover:text-[#0B3C7A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              {t.navFaq}
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={isSignedIn && onOpenDashboard ? onOpenDashboard : onGoLogin}
              className="rounded-lg bg-[#0B3C7A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#092f61] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B3C7A]"
            >
              {isSignedIn ? t.dashboardTitle.split(' ')[0] : t.loginBtn}
            </button>
          </div>
        </div>
      </header>

      {/* Utility Strip: Regional Identity + Language Switcher + Theme Toggle */}
      <div className="border-b border-slate-200/80 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-2">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <MwuCrest size={20} />
            <span>{t.universityName}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <PWAInstallButton />
            <div
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950"
              role="group"
              aria-label="Language selector"
            >
              <Globe className="ml-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {(['en', 'om', 'am'] as Locale[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLocale(code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    locale === code
                      ? 'bg-[#0B3C7A] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {code === 'en' ? 'English' : code === 'om' ? 'Afaan Oromoo' : 'አማርኛ'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-[1200px] px-5 pt-10 pb-12 sm:pt-14 sm:pb-16">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold text-[#1E8E5A]">
              Office of the Registrar · Digital Student Services
            </p>
            <h1 className="mt-2.5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white [text-wrap:balance]">
              {t.heroHeadline}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {t.heroSubhead}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={isSignedIn && onOpenDashboard ? onOpenDashboard : onGoLogin}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B3C7A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#092f61] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B3C7A]"
              >
                <span>{t.heroPrimaryCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#verify-certificate"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ShieldCheck className="h-4 w-4 text-[#1E8E5A]" />
                <span>{t.verifyButton}</span>
              </a>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>8 Clearance Units · 4 Stages</span>
              <span aria-hidden="true">·</span>
              <span>3G Low-Bandwidth Ready</span>
              <span aria-hidden="true">·</span>
              <span>Instant QR Verification</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm dark:border-slate-800">
              <img
                src="/assets/aistudio/sandt_bffa876b.webp"
                alt="Madda Walabu University Main Entrance Gate"
                className="h-56 sm:h-64 w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4">
                <div className="text-xs font-semibold text-white">
                  Madda Walabu University Main Gate · Bale Robe
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-sm dark:border-slate-800">
                <img
                  src="/assets/aistudio/a-public-university_16278ef2.jpg"
                  alt="Madda Walabu University Administration Building and Fountain"
                  className="h-32 sm:h-36 w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent p-3">
                  <div className="text-[11px] font-medium text-white">
                    Administration Building &amp; Student Plaza
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="rounded-lg border border-slate-100 bg-white p-1.5">
                  <img
                    src="/assets/aistudio/mwu-header-logo_7bb16530.png"
                    alt="Madda Walabu University — Devoted to Impact"
                    className="h-10 w-auto mx-auto object-contain"
                  />
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <div className="text-xs font-semibold text-[#0B3C7A] dark:text-white">
                    Devoted to Impact · Est. 1999 E.C.
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    8 Offices · 4 Clearance Stages
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Public Certificate Verification Strip */}
        <div
          id="verify-certificate"
          className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B3C7A] dark:text-white">
                <ShieldCheck className="h-4 w-4 text-[#1E8E5A]" />
                <span>{t.heroVerifyLabel}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Public verification with no login required. Try sample:{' '}
                <button
                  type="button"
                  onClick={() => setSerialInput('CS-2026-0148')}
                  className="font-mono font-semibold text-[#0B3C7A] underline underline-offset-2 dark:text-emerald-400"
                >
                  CS-2026-0148
                </button>
              </p>
            </div>

            <form
              onSubmit={handleVerifySubmit}
              className="flex w-full flex-col gap-2.5 sm:flex-row lg:w-auto"
            >
              <label htmlFor="verify-serial-input" className="sr-only">
                Certificate Serial Number
              </label>
              <input
                id="verify-serial-input"
                type="text"
                value={serialInput}
                onChange={(e) => {
                  setSerialInput(e.target.value);
                  if (verifyChecked) setVerifyChecked(false);
                }}
                placeholder={t.verifyPlaceholder}
                className="w-full sm:w-80 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={verifying || !serialInput.trim()}
                className="rounded-xl bg-[#1E8E5A] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#18764a] disabled:opacity-50 whitespace-nowrap"
              >
                {verifying ? 'Checking...' : t.verifyButton}
              </button>
            </form>
          </div>

          {/* Skeleton loader during verification */}
          {verifying && (
            <div className="mt-4 animate-pulse rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-2 h-3 w-72 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          )}

          {!verifying && verifyError && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <div className="text-sm font-semibold">Verification Error</div>
                <p className="mt-0.5">{verifyError}</p>
              </div>
            </div>
          )}

          {/* Verification Result */}
          {!verifying && verifyChecked && (
            <div className="mt-4">
              {verifiedCert && verifiedCert.status === 'Valid' ? (
                <div className="flex flex-col gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/30">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1E8E5A]" />
                    <div className="text-xs">
                      <div className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                        Valid MWU Clearance Certificate · {verifiedCert.serialNumber}
                      </div>
                      <div className="mt-1 text-emerald-800 dark:text-emerald-300">
                        <span className="font-semibold">{verifiedCert.studentName}</span> (
                        <span className="font-mono">{verifiedCert.studentId}</span>) ·{' '}
                        {verifiedCert.program} · Issued{' '}
                        {new Date(verifiedCert.issuedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewCertificate(verifiedCert)}
                    className="rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#0B3C7A] border border-emerald-300 shadow-sm hover:bg-emerald-50 whitespace-nowrap shrink-0 dark:bg-slate-900 dark:text-emerald-300 dark:border-emerald-800"
                  >
                    View Certificate
                  </button>
                </div>
              ) : verifiedCert && verifiedCert.status !== 'Valid' ? (
                <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <div className="text-sm font-semibold">
                      Certificate {verifiedCert.status} · {verifiedCert.serialNumber}
                    </div>
                    <p className="mt-0.5">
                      Holder: <span className="font-semibold">{verifiedCert.studentName}</span> ·{' '}
                      {verifiedCert.revocationReason || 'This certificate is no longer valid.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <div className="text-sm font-semibold">Certificate Not Found or Invalid</div>
                    <p className="mt-0.5">
                      No official clearance record matches serial{' '}
                      <span className="font-mono font-semibold">{serialInput.toUpperCase()}</span>.
                      Double-check the serial or contact the Office of the Registrar.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* How It Works (4 Steps) */}
      <section
        id="how-it-works"
        className="border-y border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-[1200px] px-5">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.howTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{t.howSubtitle}</p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {t.steps.map((step, idx) => (
              <div
                key={step.title}
                className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-5 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B3C7A] font-mono text-xs font-bold text-white tabular-nums">
                  0{idx + 1}
                </div>
                <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">
                  {step.title.replace(/^0\d\.\s*/, '')}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* University Offices Directory */}
      <section id="offices" className="mx-auto max-w-[1200px] px-5 py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.officesTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t.officesSubtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={officeQuery}
              onChange={(e) => setOfficeQuery(e.target.value)}
              placeholder="Search office or building..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {filteredOffices.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            No clearance offices match “{officeQuery}”.
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredOffices.map((off) => (
              <div
                key={off.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {off.name[locale]}
                  </h3>
                  <span className="font-mono text-[11px] font-medium text-[#0B3C7A] tabular-nums dark:text-[#E0A800]">
                    Stage {off.stageOrder}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{off.building}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{off.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="tabular-nums">{off.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">Target turnaround: {off.slaHours}h</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Academic Directory: All 9 Colleges / Schools & Programs */}
      <section className="mx-auto max-w-[1200px] px-5 pb-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-lg font-bold text-[#0B3C7A] dark:text-white">
                <GraduationCap className="h-5 w-5 text-[#1E8E5A]" />
                <h2>Madda Walabu University · Colleges, Schools &amp; Departments</h2>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                All 9 Colleges &amp; Schools across Undergraduate, Master&apos;s, and PhD programs
                supported by MWU Clearance.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                {(['ALL', 'Undergraduate', "Master's", 'PhD'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDegreeFilter(lvl)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                      degreeFilter === lvl
                        ? 'bg-[#0B3C7A] text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {lvl === 'ALL' ? 'All Levels' : lvl}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={collegeQuery}
                  onChange={(e) => setCollegeQuery(e.target.value)}
                  placeholder="Search college or department..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C7A] focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {MWU_COLLEGES_CATALOG.filter((col) => {
              const q = collegeQuery.trim().toLowerCase();
              const levelMatch =
                degreeFilter === 'ALL' ||
                (degreeFilter === 'Undergraduate' && col.undergraduate.length > 0) ||
                (degreeFilter === "Master's" && col.masters.length > 0) ||
                (degreeFilter === 'PhD' && col.phd.length > 0);
              if (!levelMatch) return false;
              if (!q) return true;
              const allDepts = [...col.undergraduate, ...col.masters, ...col.phd];
              return (
                col.name.toLowerCase().includes(q) ||
                allDepts.some((d) => d.toLowerCase().includes(q))
              );
            }).map((col) => (
              <div
                key={col.id}
                className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                    {col.id}. {col.name}
                  </h3>
                </div>

                <div className="mt-2.5 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                  {(degreeFilter === 'ALL' || degreeFilter === 'Undergraduate') &&
                    col.undergraduate.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Undergraduate ({col.undergraduate.length}):
                        </span>{' '}
                        <span>{col.undergraduate.join('; ')}</span>
                      </div>
                    )}
                  {(degreeFilter === 'ALL' || degreeFilter === "Master's") &&
                    col.masters.length > 0 && (
                      <div>
                        <span className="font-semibold text-[#1E8E5A]">
                          Master&apos;s ({col.masters.length}):
                        </span>{' '}
                        <span>{col.masters.join('; ')}</span>
                      </div>
                    )}
                  {(degreeFilter === 'ALL' || degreeFilter === 'PhD') && col.phd.length > 0 && (
                    <div>
                      <span className="font-semibold text-[#B45309] dark:text-[#E0A800]">
                        PhD ({col.phd.length}):
                      </span>{' '}
                      <span>{col.phd.join('; ')}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Announcements + FAQ Split */}
      <section
        id="announcements"
        className="border-t border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 lg:grid-cols-12">
          {/* Announcements */}
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Megaphone className="h-5 w-5 text-[#E0A800]" />
              <h2>{t.announcementsTitle}</h2>
            </div>

            <div className="mt-5 space-y-4">
              {announcements.map((ann) => (
                <article
                  key={ann.id}
                  className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ann.category} · {ann.date}
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {ann.title[locale]}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {ann.body[locale]}
                  </p>
                </article>
              ))}
            </div>
          </div>

          {/* FAQ Accordion */}
          <div id="faq" className="lg:col-span-7">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.faqTitle}</h2>
            <div className="mt-5 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-[#F5F7FA] dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950">
              {INITIAL_FAQS.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-100/70 dark:text-white dark:hover:bg-slate-900"
                    >
                      <span>{faq.question[locale]}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {faq.answer[locale]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 bg-[#F5F7FA] py-8 dark:border-slate-800 dark:bg-[#090D16]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-5 text-xs text-slate-500 sm:flex-row sm:items-center dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <MwuCrest size={28} />
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                MWU Clearance
              </span>{' '}
              · Madda Walabu University, Bale Robe, Oromia, Ethiopia
            </div>
          </div>
          <div className="flex items-center gap-4">
            <a href="#offices" className="hover:underline">
              Office Contacts
            </a>
            <a href="#verify-certificate" className="hover:underline">
              Verify Certificate
            </a>
            <button type="button" onClick={onGoLogin} className="hover:underline">
              Portal Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
