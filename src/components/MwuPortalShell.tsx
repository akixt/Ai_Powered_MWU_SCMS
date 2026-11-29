import { useState, type ReactNode } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { Locale } from '../types/clearance';
import { MwuCrest } from './MwuCrest';

export interface PortalNavItem {
  id: string;
  label: string;
  badge?: string | number;
  icon?: ReactNode;
}

interface MwuPortalShellProps {
  userLabel: string;
  navItems: PortalNavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  onBackHome: () => void;
  headerExtra?: ReactNode;
  children: ReactNode;
}

/**
 * Shared MWU Portal layout matching PDF Screens 02–16:
 * - Deep blue header (#0B3C7A) with MWU Crest and gold accent line (#E0A800)
 * - Dark navy sidebar (#08244D) with clear active state and mobile drawer support
 */
export function MwuPortalShell({
  userLabel,
  navItems,
  activeNavId,
  onSelectNav,
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onLogout,
  onBackHome,
  headerExtra,
  children,
}: MwuPortalShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#08244D] text-slate-100">
      <nav aria-label="Portal Navigation" className="p-3 space-y-1">
        {navItems.map((item) => {
          const active = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#124991] text-white shadow-xs ring-1 ring-[#E0A800]/60'
                  : 'text-slate-200/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="rounded bg-[#E0A800] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#08244D] tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-300/80">
        MWU, Robe, Bale, Ethiopia
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F4F9] text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      {/* Top Bar (PDF Header + Gold Accent Line) */}
      <header className="sticky top-0 z-30 border-b-4 border-[#E0A800] bg-[#0B3C7A] text-white shadow-sm print:hidden">
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden rounded-lg p-1.5 text-white hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-3 text-left min-w-0"
            >
              <MwuCrest size={38} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold leading-tight tracking-tight truncate">
                  Madda Walabu University
                </div>
                <div className="text-[11px] text-sky-100/90 leading-tight truncate">
                  Student Clearance Management System
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerExtra}

            <div className="hidden sm:flex items-center gap-0.5 rounded-lg bg-[#08244D] p-0.5 border border-white/15">
              {(['en', 'om', 'am'] as Locale[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLocale(code)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    locale === code
                      ? 'bg-[#E0A800] text-[#08244D]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#08244D] border border-white/15 text-slate-200 hover:text-white"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden md:flex items-center rounded-lg bg-[#08244D] border border-white/15 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap">
              {userLabel}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#E0A800] hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Body Grid: Persistent Dark Blue Sidebar + Main Viewport */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-56 shrink-0 border-r border-slate-800/40 print:hidden">
          <div className="sticky top-[62px] h-[calc(100vh-62px)] overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        {/* Mobile/Tablet Slide-Over Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-50 w-64 max-w-[80vw] h-full shadow-xl">
              {sidebarContent}
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7">
          <div className="mx-auto max-w-[1160px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
