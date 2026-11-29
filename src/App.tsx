import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Clock, WifiOff } from 'lucide-react';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { StudentDashboard } from './components/StudentDashboard';
import { QUERY_KEYS, useClearanceRealtimeSync } from './hooks/useClearanceQueries';
import { useInactivityLogout } from './hooks/useInactivityLogout';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { UI_COPY } from './i18n/translations';
import { clearanceApi } from './lib/api';
import {
  auth,
  provisionOrLoadFirebaseUser,
  subscribeFirebaseAuthState,
  subscribeFirebaseNotifications,
} from './lib/firebase';
import type { AuthUser, CertificateRecord, Locale } from './types/clearance';

// Route-level code splitting for mobile performance budget
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const OfficePortalDashboard = lazy(() =>
  import('./components/OfficePortalDashboard').then((m) => ({ default: m.OfficePortalDashboard }))
);
const CertificateModal = lazy(() =>
  import('./components/CertificateModal').then((m) => ({ default: m.CertificateModal }))
);

type ViewRoute = 'landing' | 'login' | 'dashboard';

function LazyFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F0F4F9] dark:bg-[#090D16]">
      <div className="h-8 w-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}

export default function App() {
  const queryClient = useQueryClient();
  const [locale, setLocale] = useState<Locale>('en');
  const [dark, setDark] = useState<boolean>(false);
  const [user, setUser] = useState<AuthUser | null>(() => clearanceApi.getStoredSession());
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [view, setView] = useState<ViewRoute>(() =>
    clearanceApi.getStoredSession() ? 'dashboard' : 'login'
  );
  const [certificateModal, setCertificateModal] = useState<CertificateRecord | null>(null);
  const isOnline = useOnlineStatus();

  useClearanceRealtimeSync(Boolean(user));

  useEffect(() => {
    const unsubscribe = subscribeFirebaseAuthState(async (fbUser) => {
      if (fbUser) {
        const existingStored = clearanceApi.getStoredSession();
        // Do not overwrite an active Admin-issued username/password session
        if (!existingStored || existingStored.id === fbUser.uid) {
          setFirebaseUid(fbUser.uid);
          try {
            const hydrated = await provisionOrLoadFirebaseUser(fbUser);
            clearanceApi.setStoredSession(hydrated);
            setUser(hydrated);
          } catch {
            // Handled via handleFirestoreError / ErrorBoundary logging
          }
        }
      } else {
        setFirebaseUid(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUid || !auth.currentUser || user?.id !== firebaseUid) {
      return;
    }
    const unsub = subscribeFirebaseNotifications(firebaseUid, (items) => {
      queryClient.setQueryData(QUERY_KEYS.notifications, items);
    });
    return () => unsub();
  }, [authReady, firebaseUid, user?.id, queryClient]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifySerial = params.get('verify');
    if (verifySerial) {
      clearanceApi
        .verifyCertificate(verifySerial)
        .then((cert) => {
          if (cert) setCertificateModal(cert);
        })
        .catch(() => undefined);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await clearanceApi.logout();
    queryClient.clear();
    setUser(null);
    setView('login');
  }, [queryClient]);

  const { showWarning, secondsLeft, staySignedIn } = useInactivityLogout({
    enabled: Boolean(user),
    onTimeout: handleLogout,
  });

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    setUser(loggedInUser);
    setView('dashboard');
  };

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>{UI_COPY[locale].offlineBanner}</span>
        </div>
      )}

      {showWarning && (
        <div
          role="alertdialog"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 shadow-xl dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        >
          <Clock className="h-4 w-4 shrink-0" />
          <span>Session expires in {secondsLeft}s due to inactivity.</span>
          <button
            type="button"
            onClick={staySignedIn}
            className="rounded-lg bg-[#0B3C7A] px-2.5 py-1 font-semibold text-white"
          >
            Stay Signed In
          </button>
        </div>
      )}

      {view === 'landing' && (
        <LandingPage
          locale={locale}
          onChangeLocale={setLocale}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onGoLogin={() => setView('login')}
          onOpenDashboard={() => setView('dashboard')}
          isSignedIn={Boolean(user)}
          onPreviewCertificate={(cert) => setCertificateModal(cert)}
        />
      )}

      {view === 'login' && (
        <LoginPage
          locale={locale}
          onChangeLocale={setLocale}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onBackHome={() => setView('landing')}
          onLoginSuccess={handleLoginSuccess}
        />
      )}

      {view === 'dashboard' && user && (
        <Suspense fallback={<LazyFallback />}>
          {user.role === 'STUDENT' && (
            <StudentDashboard
              user={
                user.studentProfile
                  ? user
                  : {
                      ...user,
                      studentProfile: {
                        studentId: user.username,
                        fullName: user.fullName,
                        email: `${user.username.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@mwu.edu.et`,
                        phone: '+251 911 00 00 00',
                        faculty: 'Computing',
                        department: 'Information Systems',
                        yearOfStudy: 4,
                        programType: 'Regular',
                        campus: 'Bale Robe Main Campus',
                        isDormResident: true,
                        isCafeUser: true,
                      },
                    }
              }
              locale={locale}
              onChangeLocale={setLocale}
              dark={dark}
              onToggleDark={() => setDark((d) => !d)}
              onLogout={handleLogout}
              onBackHome={() => setView('landing')}
              onOpenCertificate={(cert) => setCertificateModal(cert)}
            />
          )}

          {user.role === 'OFFICER' && (
            <OfficePortalDashboard
              key={user.id}
              user={user}
              locale={locale}
              onChangeLocale={setLocale}
              dark={dark}
              onToggleDark={() => setDark((d) => !d)}
              onLogout={handleLogout}
              onBackHome={() => setView('landing')}
              onOpenCertificate={(cert) => setCertificateModal(cert)}
            />
          )}

          {user.role === 'ADMIN' && (
            <AdminDashboard
              user={user}
              locale={locale}
              onChangeLocale={setLocale}
              dark={dark}
              onToggleDark={() => setDark((d) => !d)}
              onLogout={handleLogout}
              onBackHome={() => setView('landing')}
              onOpenCertificate={(cert) => setCertificateModal(cert)}
            />
          )}
        </Suspense>
      )}

      {certificateModal && (
        <Suspense fallback={null}>
          <CertificateModal
            certificate={certificateModal}
            onClose={() => setCertificateModal(null)}
          />
        </Suspense>
      )}
    </>
  );
}
