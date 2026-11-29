import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { MWU_OFFICES } from '../data/mockClearance';
import { UI_COPY } from '../i18n/translations';
import { clearanceApi } from '../lib/api';
import type { AuthUser, Locale, UserRole } from '../types/clearance';
import { MwuCrest } from './MwuCrest';

const loginSchema = z.object({
  portalTarget: z.string().min(1),
  username: z.string().trim().min(3, 'Enter your Username / University ID'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean().optional(),
});

const changePasswordSchema = z
  .object({
    username: z.string().trim().min(3, 'Enter your Username / Student ID'),
    email: z.string().trim().email('Enter your generated MWU email (e.g. id@mwu.edu.et)'),
    currentPassword: z.string().min(6, 'Enter your generated 6-digit or current password'),
    newPassword: z.string().min(6, 'New secret password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm your new secret password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  });

type LoginFormValues = z.infer<typeof loginSchema>;
type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

interface LoginPageProps {
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onBackHome: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

const OFFICE_DEMO_IDS: Record<string, string> = {
  LIBRARY: 'LIB-001',
  CAFETERIA: 'CAFE-001',
  DORMITORY: 'DORM-001',
  PROPERTY_STORE: 'PROP-001',
  FINANCE: 'FIN-001',
  DEPARTMENT: 'DEPT-001',
  COLLEGE_DEAN: 'DEAN-001',
  REGISTRAR: 'REG-001',
};

export function LoginPage({
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onBackHome,
  onLoginSuccess,
}: LoginPageProps) {
  const t = UI_COPY[locale];
  const [authError, setAuthError] = useState<string | null>(null);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<{
    username: string;
    email: string;
    fullName: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      portalTarget: 'STUDENT',
      username: '',
      password: '',
      rememberMe: true,
    },
  });

  const resetForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      username: '',
      email: '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmitLogin = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      let role: UserRole = 'STUDENT';
      let officeCode: string | undefined;

      if (values.portalTarget === 'ADMIN') {
        role = 'ADMIN';
      } else if (values.portalTarget.startsWith('OFFICE:')) {
        role = 'OFFICER';
        officeCode = values.portalTarget.replace('OFFICE:', '');
      } else {
        role = 'STUDENT';
      }

      const user = await clearanceApi.login(values.username, values.password, role, officeCode);
      onLoginSuccess(user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  const onSubmitChangePassword = async (values: ChangePasswordFormValues) => {
    setResetError(null);
    try {
      const res = await clearanceApi.resetPasswordWithCredentials({
        username: values.username,
        email: values.email,
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setResetSuccess(res);
      setValue('username', res.username);
      setValue('password', '');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  const fillDemo = (portalTarget: string, username: string, password: string) => {
    setAuthError(null);
    setValue('portalTarget', portalTarget, { shouldValidate: true });
    setValue('username', username, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F4F9] text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      {/* Left Institutional Panel with Official MWU Gate Backdrop */}
      <aside className="relative overflow-hidden lg:w-[44%] bg-[#0B3C7A] text-white border-b-4 lg:border-b-0 lg:border-r-4 border-[#E0A800] flex flex-col justify-between px-8 py-10">
        <img
          src="/assets/aistudio/sandt_bffa876b.webp"
          alt="Madda Walabu University Main Entrance Gate"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B3C7A]/88 via-[#0B3C7A]/80 to-[#08244D]/95"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#E0A800]" />
            <span>Verify Slip / Public Portal</span>
          </button>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg bg-[#08244D]/90 p-0.5 border border-white/15">
              {(['en', 'om', 'am'] as Locale[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLocale(code)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                    locale === code ? 'bg-[#E0A800] text-[#08244D]' : 'text-slate-200'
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
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#08244D]/90 border border-white/15 text-slate-200 hover:text-white"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="relative z-10 my-10 flex flex-col items-center text-center max-w-md mx-auto">
          <MwuCrest size={116} className="shadow-xl" />
          <h1 className="mt-6 text-2xl sm:text-3xl font-bold tracking-tight">
            Madda Walabu University
          </h1>
          <p className="mt-1.5 text-sm sm:text-base font-semibold text-[#E0A800]">
            Student Clearance Management System
          </p>
          <div className="my-6 h-px w-full bg-white/25" />
          <p className="text-xs sm:text-sm text-sky-100/95 leading-relaxed">
            Request, track and complete your clearance online — no more walking between offices
          </p>
        </div>

        <div className="relative z-10 text-center text-[11px] text-sky-200/90">
          Robe, Bale, Oromia, Ethiopia | Digital Services Directorate
        </div>
      </aside>

      {/* Right Login Card */}
      <main className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 sm:p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700">
            <img
              src="/assets/aistudio/mwu-header-logo_7bb16530.png"
              alt="Madda Walabu University — Devoted to Impact"
              className="h-11 w-auto mx-auto object-contain"
            />
          </div>

          {!forgotMode ? (
            <>

              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h2 className="text-2xl font-bold text-[#0B3C7A] dark:text-white">
                  {t.loginTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.loginSubtitle}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmitLogin)} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="login-portal"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Portal / Office Role
                  </label>
                  <select
                    id="login-portal"
                    {...register('portalTarget')}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="STUDENT">Student Portal</option>
                    <optgroup label="Independent University Offices (8)">
                      {MWU_OFFICES.map((off) => (
                        <option key={off.code} value={`OFFICE:${off.code}`}>
                          {off.name[locale]} Dashboard
                        </option>
                      ))}
                    </optgroup>
                    <option value="ADMIN">System Administrator</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {t.idLabel} / Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    placeholder="e.g. UGRR/50139/15, LIB-001, or ADMIN-001"
                    {...register('username')}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.username && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {errors.username.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {t.passwordLabel}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      {...register('password')}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((s) => !s)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      {...register('rememberMe')}
                      className="h-4 w-4 rounded border-slate-300 accent-[#0B3C7A]"
                    />
                    <span>{t.rememberMe}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setResetError(null);
                      setResetSuccess(null);
                    }}
                    className="font-semibold text-[#0B3C7A] hover:underline dark:text-sky-400"
                  >
                    {t.forgotPassword} / Change Password
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B3C7A] px-4 py-2.5 text-sm font-bold tracking-wide text-white shadow-xs transition-colors hover:bg-[#082d5e] disabled:opacity-60"
                >
                  <Lock className="h-4 w-4" />
                  <span>{isSubmitting ? 'Signing in...' : t.signInAction}</span>
                </button>
              </form>

              {/* Quick Demo Accounts: Students, System Admin & ALL 8 Independent Offices */}
              <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-[#1E8E5A]" />
                    <span>Students &amp; System Administrator</span>
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => fillDemo('STUDENT', 'UGRR/50139/15', 'student123')}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-left hover:border-[#0B3C7A] dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      Aklilu T.
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 truncate">
                      UGRR/50139/15
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('STUDENT', 'UGRR/50871/15', 'student123')}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-left hover:border-[#0B3C7A] dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      Hana B.
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 truncate">
                      UGRR/50871/15
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('ADMIN', 'ADMIN-001', 'admin123')}
                    className="rounded-md border border-[#E0A800]/70 bg-amber-50/70 px-2 py-1.5 text-left hover:border-[#0B3C7A] dark:border-amber-900 dark:bg-amber-950/30"
                  >
                    <div className="font-bold text-[#0B3C7A] dark:text-[#E0A800] truncate">
                      System Admin
                    </div>
                    <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 truncate">
                      ADMIN-001
                    </div>
                  </button>
                </div>

                <div className="mt-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  All 8 Independent Office Portals (Click office to fill)
                </div>
                <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  {MWU_OFFICES.map((off) => {
                    const officeUsername = OFFICE_DEMO_IDS[off.code] ?? `${off.code}-001`;
                    return (
                      <button
                        key={off.code}
                        type="button"
                        onClick={() =>
                          fillDemo(`OFFICE:${off.code}`, officeUsername, 'officer123')
                        }
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-left hover:border-[#0B3C7A] hover:bg-sky-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-sky-500"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {off.name[locale]}
                        </div>
                        <div className="font-mono text-[9px] text-slate-500 truncate">
                          {officeUsername}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3.5 border-t border-slate-100 pt-3 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <div>
                  All accounts, generated 6-digit passwords, and MWU emails are issued solely by
                  the System Administrator.
                </div>
              </div>
            </>
          ) : (
            /* Forgot / Change Password Using Generated Email + Generated 6-Digit Password */
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E0A800]/15 text-[#B45309] dark:text-[#E0A800]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Change Password with Generated Credentials
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verify your Student/Staff ID, generated MWU email, and initial 6-digit password
                    to set your own secret password.
                  </p>
                </div>
              </div>

              {resetError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetSuccess ? (
                <div className="mt-6 space-y-4">
                  <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1E8E5A]" />
                    <div>
                      <div className="font-semibold">Secret Password Updated Successfully</div>
                      <p className="mt-1">
                        Password changed for <strong>{resetSuccess.fullName}</strong> (
                        <span className="font-mono">{resetSuccess.username}</span> ·{' '}
                        <span className="font-mono">{resetSuccess.email}</span>). You can now sign
                        in with your new secret password.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForgotMode(false)}
                    className="w-full rounded-lg bg-[#0B3C7A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#082d5e]"
                  >
                    Return to Login
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={resetForm.handleSubmit(onSubmitChangePassword)}
                  className="mt-5 space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="reset-username"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      University ID / Username
                    </label>
                    <input
                      id="reset-username"
                      type="text"
                      placeholder="e.g. UGRR/50139/15"
                      {...resetForm.register('username')}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {resetForm.formState.errors.username && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {resetForm.formState.errors.username.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Generated MWU Email Address
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        id="reset-email"
                        type="email"
                        placeholder="e.g. ugrr.50139.15@mwu.edu.et"
                        {...resetForm.register('email')}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3.5 font-mono text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    {resetForm.formState.errors.email && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {resetForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reset-current-pwd"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Current / Generated 6-Digit Password
                    </label>
                    <input
                      id="reset-current-pwd"
                      type="password"
                      placeholder="Enter your generated 6-digit password"
                      {...resetForm.register('currentPassword')}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {resetForm.formState.errors.currentPassword && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {resetForm.formState.errors.currentPassword.message}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="reset-new-pwd"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        New Secret Password
                      </label>
                      <input
                        id="reset-new-pwd"
                        type="password"
                        placeholder="Min 6 characters"
                        {...resetForm.register('newPassword')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      {resetForm.formState.errors.newPassword && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          {resetForm.formState.errors.newPassword.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-pwd"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="reset-confirm-pwd"
                        type="password"
                        placeholder="Repeat new password"
                        {...resetForm.register('confirmPassword')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0B3C7A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      {resetForm.formState.errors.confirmPassword && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          {resetForm.formState.errors.confirmPassword.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setForgotMode(false)}
                      className="flex-1 rounded-lg border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetForm.formState.isSubmitting}
                      className="flex-1 rounded-lg bg-[#1E8E5A] py-2.5 text-xs font-bold text-white hover:bg-[#177247] disabled:opacity-60"
                    >
                      {resetForm.formState.isSubmitting ? 'Updating...' : 'Save New Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
