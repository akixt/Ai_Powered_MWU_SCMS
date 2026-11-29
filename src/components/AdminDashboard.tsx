import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BellRing,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { MWU_OFFICES } from '../data/mockClearance';
import {
  getDepartmentsForCollege,
  MWU_COLLEGES_CATALOG,
  MWU_COLLEGE_NAMES,
  normalizeCollegeName,
} from '../data/mwuAcademics';
import { QUERY_KEYS } from '../hooks/useClearanceQueries';
import { UI_COPY } from '../i18n/translations';
import {
  clearanceApi,
  generateInstitutionalEmail,
  generateSixDigitPassword,
} from '../lib/api';
import { generateCertificatePdf, triggerBlobDownload } from '../lib/certificatePdf';
import type {
  AuthUser,
  BulkStudentImportResult,
  CertificateRecord,
  ClearanceReason,
  ClearanceRequest,
  Locale,
  OfficeContact,
  ProgramType,
  UserDirectoryEntry,
  UserRole,
} from '../types/clearance';
import {
  AdminAnalyticsPanel,
  AdminGovernancePanel,
  AdminIntegrationsPanel,
  AdminReportsPanel,
} from './AdminPhase4Panels';
import { ActivityLogPanel } from './ActivityLogPanel';
import { GlobalStaffSearchModal } from './GlobalStaffSearchModal';
import { MwuPortalShell, type PortalNavItem } from './MwuPortalShell';
import { OfficerUnitsWorkspace } from './OfficerUnitsWorkspace';
import { StatusBadge } from './StatusBadge';

interface AdminDashboardProps {
  user: AuthUser;
  locale: Locale;
  onChangeLocale: (loc: Locale) => void;
  dark: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  onBackHome: () => void;
  onOpenCertificate?: (cert: CertificateRecord) => void;
}

type AdminNav =
  | 'dashboard'
  | 'units'
  | 'users'
  | 'requests'
  | 'reports'
  | 'settings'
  | 'activity'
  | 'audit'
  | 'advanced';

const UNIT_BAR_COLORS = [
  '#0B3C7A',
  '#0D9488',
  '#1E8E5A',
  '#0284C7',
  '#DC2626',
  '#D97706',
  '#7C3AED',
  '#1E8E5A',
];

export function AdminDashboard({
  user,
  locale,
  onChangeLocale,
  dark,
  onToggleDark,
  onLogout,
  onBackHome,
  onOpenCertificate,
}: AdminDashboardProps) {
  const t = UI_COPY[locale];
  const qc = useQueryClient();

  const [nav, setNav] = useState<AdminNav>('dashboard');
  const [selectedUnitCode, setSelectedUnitCode] = useState<'ALL' | string>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);

  const { data: analytics } = useQuery({
    queryKey: QUERY_KEYS.adminAnalytics,
    queryFn: () => clearanceApi.getAdminAnalytics(),
  });
  const { data: usersList = [] } = useQuery({
    queryKey: QUERY_KEYS.usersDirectory,
    queryFn: () => clearanceApi.getUsersDirectory(),
  });
  const { data: allRequests = [] } = useQuery({
    queryKey: ['allRequests'],
    queryFn: () => clearanceApi.getAllRequests(),
  });
  const { data: auditLogs = [] } = useQuery({
    queryKey: QUERY_KEYS.auditLogs,
    queryFn: () => clearanceApi.getAuditLogs(),
  });
  const { data: certificates = [] } = useQuery({
    queryKey: QUERY_KEYS.certificates,
    queryFn: () => clearanceApi.getAllCertificates(),
  });

  // User Add/Edit Modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDirectoryEntry | null>(null);
  const [uFullName, setUFullName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [showModalPassword, setShowModalPassword] = useState(true);
  const [uRole, setURole] = useState<UserRole>('OFFICER');
  const [uCollege, setUCollege] = useState('Computing');
  const [uDeptOrOffice, setUDeptOrOffice] = useState('Finance');
  const [uOfficeCode, setUOfficeCode] = useState('FINANCE');
  const [uYearOfStudy, setUYearOfStudy] = useState(4);
  const [uPhone, setUPhone] = useState('+251 911 00 00 00');
  const [uEmail, setUEmail] = useState('');
  const [uStatus, setUStatus] = useState<'Active' | 'Pending' | 'Deactivated'>('Active');
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [revealedUserIds, setRevealedUserIds] = useState<Record<string, boolean>>({});
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [userPage, setUserPage] = useState(1);

  // Bulk Excel / CSV Import (supports 21,000+ MWU students)
  const [csvText, setCsvText] = useState(
    'UGRR/52010/15,Chaltu Megersa,Information Systems\nUGRR/52011/15,Dawit Hailu,Civil Engineering'
  );
  const [excelImporting, setExcelImporting] = useState(false);
  const [overwriteExistingIds, setOverwriteExistingIds] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkStudentImportResult | null>(null);

  // All Requests filter & Admin Request Override Modal
  const [reqQuery, setReqQuery] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('ALL');
  const [reqCollegeFilter, setReqCollegeFilter] = useState<string>('ALL');
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [sendingEscalation, setSendingEscalation] = useState(false);
  const [escalationFeedback, setEscalationFeedback] = useState<string | null>(null);
  const [inspectingRequestId, setInspectingRequestId] = useState<string | null>(null);
  const [overrideRemark, setOverrideRemark] = useState('Processed by System Administrator');
  const [reqControlFeedback, setReqControlFeedback] = useState<string | null>(null);

  // Certificates search & PDF download state
  const [certQuery, setCertQuery] = useState('');
  const [downloadingCertSerial, setDownloadingCertSerial] = useState<string | null>(null);

  // Reports filter (PDF FR: generate reports filtered by department, college, academic year)
  const [repCollege, setRepCollege] = useState('ALL');
  const [repDept, setRepDept] = useState('ALL');
  const [repYear, setRepYear] = useState('ALL');
  const [repStatus, setRepStatus] = useState('ALL');

  // Configurable Units, Clearance Types & Stage Order
  const [configUnits, setConfigUnits] = useState<OfficeContact[]>(() =>
    clearanceApi.getConfigurableUnits()
  );
  const [configTypes, setConfigTypes] = useState<ClearanceReason[]>(() =>
    clearanceApi.getConfigurableClearanceTypes()
  );
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitStage, setNewUnitStage] = useState(1);
  const [configFeedback, setConfigFeedback] = useState<string | null>(null);

  // Announcements
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annStatus, setAnnStatus] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'users', label: 'Manage Users', icon: <Users className="h-4 w-4" /> },
    { id: 'units', label: 'Clearance Units', icon: <Building2 className="h-4 w-4" /> },
    { id: 'requests', label: 'All Requests', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'reports', label: 'Reports', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'settings', label: 'System Settings', icon: <Settings className="h-4 w-4" /> },
    { id: 'activity', label: 'Activity Log', icon: <History className="h-4 w-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
    { id: 'advanced', label: 'Advanced & DR', icon: <BarChart3 className="h-4 w-4" /> },
  ];

  const generateCredentialPassword = (role: UserRole) => {
    if (role === 'STUDENT') return generateSixDigitPassword();
    return generateSixDigitPassword();
  };

  const toggleRevealPassword = (id: string) => {
    setRevealedUserIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openAddUserModal = () => {
    setEditingUser(null);
    setUFullName('');
    setUUsername('');
    setUPassword(generateSixDigitPassword());
    setShowModalPassword(true);
    setURole('OFFICER');
    setUCollege('Computing');
    setUDeptOrOffice('Finance');
    setUOfficeCode('FINANCE');
    setUYearOfStudy(4);
    setUPhone('+251 911 00 00 00');
    setUEmail('');
    setUStatus('Active');
    setUserFormError(null);
    setUserModalOpen(true);
  };

  const openEditUserModal = (entry: UserDirectoryEntry) => {
    setEditingUser(entry);
    setUFullName(entry.fullName);
    setUUsername(entry.username);
    setUPassword(entry.password ?? '');
    setShowModalPassword(true);
    setURole(entry.role);
    setUCollege(normalizeCollegeName(entry.college));
    setUDeptOrOffice(entry.departmentOrOffice);
    setUOfficeCode(entry.officeCode ?? 'FINANCE');
    setUYearOfStudy(entry.yearOfStudy ?? 4);
    setUPhone(entry.phone ?? '+251 911 00 00 00');
    setUEmail(entry.email ?? '');
    setUStatus(entry.status ?? 'Active');
    setUserFormError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uFullName.trim() || !uUsername.trim() || !uPassword.trim()) {
      setUserFormError('Full name, username, and password are required.');
      return;
    }
    const normalizedUsername = uUsername.trim();
    const duplicate = usersList.find(
      (u) =>
        u.username.toUpperCase() === normalizedUsername.toUpperCase() &&
        u.id !== editingUser?.id
    );
    if (duplicate) {
      setUserFormError(`Username "${normalizedUsername}" is already assigned to ${duplicate.fullName}.`);
      return;
    }

    const payload: Omit<UserDirectoryEntry, 'id'> = {
      fullName: uFullName.trim(),
      username: normalizedUsername,
      password: uPassword.trim(),
      role: uRole,
      college: uRole === 'STUDENT' ? uCollege.trim() : undefined,
      departmentOrOffice: uDeptOrOffice.trim(),
      officeCode: uRole === 'OFFICER' ? uOfficeCode : undefined,
      yearOfStudy: uRole === 'STUDENT' ? uYearOfStudy : undefined,
      phone: uPhone.trim() || undefined,
      email: uEmail.trim() || generateInstitutionalEmail(normalizedUsername),
      status: uStatus,
    };

    try {
      if (editingUser) {
        await clearanceApi.updateUserAccount(editingUser.id, payload, user.fullName);
      } else {
        await clearanceApi.addUserAccount(payload, user.fullName);
      }
      qc.invalidateQueries({ queryKey: QUERY_KEYS.usersDirectory });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
      setUserModalOpen(false);
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'Unable to save user credentials.');
    }
  };

  const handleToggleUserActive = async (entry: UserDirectoryEntry) => {
    try {
      const nextStatus = entry.status === 'Deactivated' ? 'Active' : 'Deactivated';
      await clearanceApi.updateUserAccount(entry.id, { status: nextStatus }, user.fullName);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.usersDirectory });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const handleDeleteUser = async (entry: UserDirectoryEntry) => {
    try {
      await clearanceApi.deleteUserAccount(entry.id, user.fullName);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.usersDirectory });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to delete user.');
    }
  };

  const inspectingRequest: ClearanceRequest | null = useMemo(
    () => allRequests.find((r) => r.id === inspectingRequestId) ?? null,
    [allRequests, inspectingRequestId]
  );

  const handleAdminStepOverride = async (
    requestId: string,
    stepId: string,
    decision: 'Approved' | 'Rejected' | 'Pending' | 'Info Requested'
  ) => {
    setReqControlFeedback(null);
    try {
      await clearanceApi.decideOfficerStep({
        requestId,
        stepId,
        decision,
        reason: overrideRemark.trim() || `Updated by System Admin (${user.fullName})`,
        reviewerName: `${user.fullName} (Admin)`,
        reviewerUserId: user.username,
        reviewerRole: user.role,
        adminOverride: true,
      });
      await qc.invalidateQueries({ queryKey: ['allRequests'] });
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) });
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.certificates });
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.adminAnalytics });
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
      await qc.invalidateQueries({ queryKey: ['activityLogs'] });
      setReqControlFeedback(`Step updated to ${decision}.`);
    } catch (err) {
      setReqControlFeedback(
        err instanceof Error ? err.message : 'Unable to update clearance step.'
      );
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    try {
      await clearanceApi.deleteRequest(requestId, user.fullName);
      if (inspectingRequestId === requestId) setInspectingRequestId(null);
      qc.invalidateQueries({ queryKey: ['allRequests'] });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(undefined) });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.adminAnalytics });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setReqControlFeedback(
        err instanceof Error ? err.message : 'Unable to delete clearance request.'
      );
    }
  };

  const USERS_PAGE_SIZE = 20;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      const okRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
      if (!okRole) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.departmentOrOffice.toLowerCase().includes(q)
      );
    });
  }, [usersList, userSearch, userRoleFilter]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PAGE_SIZE));
  const safeUserPage = Math.min(userPage, totalUserPages);
  const pagedUsers = useMemo(() => {
    const start = (safeUserPage - 1) * USERS_PAGE_SIZE;
    return filteredUsers.slice(start, start + USERS_PAGE_SIZE);
  }, [filteredUsers, safeUserPage]);

  const studentAccountsCount = useMemo(
    () => usersList.filter((u) => u.role === 'STUDENT').length,
    [usersList]
  );

  const handleImportCsv = async () => {
    setExcelImporting(true);
    setImportMessage(null);
    try {
      const res = await clearanceApi.importStudentsCsv(csvText, user.fullName);
      setImportResult(res);
      setImportMessage(
        `Imported ${res.importedCount.toLocaleString()} students (6-digit passwords & @mwu.edu.et emails auto-generated). Skipped ${res.skippedDuplicates} duplicates.`
      );
      qc.invalidateQueries({ queryKey: QUERY_KEYS.usersDirectory });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setImportMessage(err instanceof Error ? err.message : 'Unable to import CSV students.');
    } finally {
      setExcelImporting(false);
    }
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExcelImporting(true);
    setImportMessage(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setImportMessage('No worksheet found inside the uploaded Excel file.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[firstSheetName],
        { defval: '' }
      );

      const pickCol = (row: Record<string, unknown>, candidates: string[]): string => {
        for (const key of Object.keys(row)) {
          const norm = key.trim().toLowerCase().replace(/[\s-]+/g, '_');
          if (candidates.includes(norm)) {
            return String(row[key] ?? '').trim();
          }
        }
        return '';
      };

      const mappedRows = rawRows
        .map((row) => {
          const studentId = pickCol(row, [
            'student_id',
            'id',
            'id_number',
            'university_id',
            'username',
            'stud_id',
          ]);
          const fullName = pickCol(row, [
            'full_name',
            'name',
            'student_name',
            'fullname',
          ]);
          const college = pickCol(row, ['college', 'faculty', 'school']);
          const department = pickCol(row, ['department', 'dept', 'program_name']);
          const yearRaw = pickCol(row, ['year', 'year_of_study', 'academic_year_level']);
          const programRaw = pickCol(row, ['program', 'program_type', 'modality']);
          const phone = pickCol(row, ['phone', 'mobile', 'phone_number']);
          const email = pickCol(row, ['email', 'email_address']);
          const password = pickCol(row, ['password', 'pin']);

          const progNorm: ProgramType =
            programRaw.toLowerCase() === 'extension'
              ? 'Extension'
              : programRaw.toLowerCase() === 'summer'
              ? 'Summer'
              : 'Regular';

          return {
            studentId,
            fullName,
            college: college || undefined,
            department: department || undefined,
            yearOfStudy: Number(yearRaw) || 4,
            programType: progNorm,
            phone: phone || undefined,
            email: email || undefined,
            password: password || undefined,
          };
        })
        .filter((r) => r.studentId && r.fullName);

      if (mappedRows.length === 0) {
        setImportMessage(
          'No valid student rows found. Ensure columns include "student_id" and "full_name".'
        );
        return;
      }

      const res = await clearanceApi.importStudentsBulk(
        mappedRows,
        user.fullName,
        overwriteExistingIds
      );
      setImportResult(res);
      setImportMessage(
        `Excel "${file.name}" processed (${res.totalProcessed.toLocaleString()} rows): ${res.importedCount.toLocaleString()} created, ${res.updatedCount.toLocaleString()} updated, ${res.skippedDuplicates.toLocaleString()} duplicates skipped.`
      );
      setUserPage(1);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.usersDirectory });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setImportMessage(
        err instanceof Error ? err.message : 'Unable to parse Excel file.'
      );
    } finally {
      setExcelImporting(false);
    }
  };

  const handleDownloadExcelTemplate = () => {
    const sampleData = [
      {
        student_id: 'UGRR/53001/15',
        full_name: 'Bontu Tadesse',
        college: 'Computing',
        department: 'Information Systems',
        year_of_study: 4,
        program_type: 'Regular',
        phone: '+251911223344',
      },
      {
        student_id: 'UGRR/53002/15',
        full_name: 'Roba Gemechu',
        college: 'Engineering',
        department: 'Civil Engineering',
        year_of_study: 5,
        program_type: 'Regular',
        phone: '+251922334455',
      },
      {
        student_id: 'UGRR/53003/15',
        full_name: 'Tigist Alemu',
        college: 'Business and Economics',
        department: 'Accounting and Finance',
        year_of_study: 3,
        program_type: 'Extension',
        phone: '+251933445566',
      },
      {
        student_id: 'UGRR/53004/15',
        full_name: 'Chala Bekele',
        college: 'Medicine and Health Sciences',
        department: 'Public Health',
        year_of_study: 4,
        program_type: 'Regular',
        phone: '+251944556677',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MWU_Students');
    XLSX.writeFile(wb, 'MWU_Students_Import_Template.xlsx');
  };

  const handleExportStudentCredentialsExcel = () => {
    const students = usersList.filter((u) => u.role === 'STUDENT');
    const rows = students.map((s) => ({
      Student_ID_Username: s.username,
      Full_Name: s.fullName,
      Generated_MWU_Email: s.email ?? generateInstitutionalEmail(s.username),
      Generated_6Digit_Password: s.password ?? '',
      College: s.college ?? '',
      Department: s.departmentOrOffice,
      Year: s.yearOfStudy ?? 4,
      Status: s.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Student_Credentials');
    XLSX.writeFile(wb, 'MWU_Student_Credentials.xlsx');
  };

  const filteredRequests = useMemo(() => {
    const q = reqQuery.trim().toLowerCase();
    return allRequests.filter((r) => {
      const okStatus = reqStatusFilter === 'ALL' || r.overallStatus === reqStatusFilter;
      const okCollege =
        reqCollegeFilter === 'ALL' || normalizeCollegeName(r.college) === reqCollegeFilter;
      const okQ =
        !q ||
        r.studentName.toLowerCase().includes(q) ||
        r.studentId.toLowerCase().includes(q) ||
        r.requestNumber.toLowerCase().includes(q);
      return okStatus && okCollege && okQ;
    });
  }, [allRequests, reqQuery, reqStatusFilter, reqCollegeFilter]);

  const stalledPendingRequests = useMemo(() => {
    const now = Date.now();
    return allRequests.filter((r) => {
      if (r.overallStatus !== 'In Progress' && r.overallStatus !== 'Action Required') return false;
      const submittedMs = new Date(r.submittedAt).getTime();
      return !Number.isNaN(submittedMs) && now - submittedMs >= 48 * 3600000;
    });
  }, [allRequests]);

  const filteredCertificates = useMemo(() => {
    const q = certQuery.trim().toLowerCase();
    if (!q) return certificates;
    return certificates.filter(
      (c) =>
        c.serialNumber.toLowerCase().includes(q) ||
        c.studentName.toLowerCase().includes(q) ||
        c.studentId.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q)
    );
  }, [certificates, certQuery]);

  const filteredReportRows = useMemo(() => {
    return allRequests.filter((r) => {
      const okCol = repCollege === 'ALL' || normalizeCollegeName(r.college) === repCollege;
      const okDept = repDept === 'ALL' || (r.department ?? '') === repDept;
      const okYear = repYear === 'ALL' || r.academicYear === repYear;
      const okStat =
        repStatus === 'ALL' ||
        (repStatus === 'Cleared' && r.overallStatus === 'Completed') ||
        (repStatus === 'Pending' && r.overallStatus === 'In Progress') ||
        (repStatus === 'Rejected' && r.overallStatus === 'Action Required');
      return okCol && okDept && okYear && okStat;
    });
  }, [allRequests, repCollege, repDept, repYear, repStatus]);

  const handleExportReportCsv = () => {
    const headers = ['Request #', 'Student ID', 'Student Name', 'College', 'Department', 'Type', 'Year', 'Status'];
    const rows = filteredReportRows.map((r) => [
      r.requestNumber,
      r.studentId,
      r.studentName,
      r.college ?? '',
      r.department ?? '',
      r.reason,
      r.academicYear,
      r.overallStatus === 'Completed' ? 'Cleared' : r.overallStatus,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MWU-Clearance-Report-${repYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMoveUnitStage = async (index: number, delta: -1 | 1) => {
    const target = configUnits[index];
    if (!target) return;
    const nextStage = Math.min(4, Math.max(1, target.stageOrder + delta));
    const next = configUnits.map((u, idx) =>
      idx === index ? { ...u, stageOrder: nextStage } : u
    );
    setConfigUnits(next);
    try {
      await clearanceApi.saveConfigurableUnits(next, user.fullName);
      setConfigFeedback(`Updated "${target.name.en}" to Stage ${nextStage}.`);
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to update stage.');
    }
  };

  const handleToggleUnitActive = async (index: number) => {
    const next = configUnits.map((u, idx) =>
      idx === index ? { ...u, active: u.active === false } : u
    );
    setConfigUnits(next);
    try {
      await clearanceApi.saveConfigurableUnits(next, user.fullName);
      setConfigFeedback('Clearance unit configuration saved.');
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to save configuration.');
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) return;
    const code = newUnitName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const created: OfficeContact = {
      id: `off-${Date.now()}`,
      code,
      name: { en: newUnitName.trim(), om: newUnitName.trim(), am: newUnitName.trim() },
      building: 'Admin Campus Wing',
      email: `${code.toLowerCase()}@mwu.edu.et`,
      phone: '+251 22 665 2100',
      slaHours: 24,
      stageOrder: newUnitStage,
      sampleOfficer: 'Assigned Officer',
      active: true,
      checklistItems: ['Obligations checked', 'Records verified', 'Cleared'],
    };
    const next = [...configUnits, created];
    setConfigUnits(next);
    try {
      await clearanceApi.saveConfigurableUnits(next, user.fullName);
      setNewUnitName('');
      setConfigFeedback(`Added clearance unit "${created.name.en}" at Stage ${newUnitStage}.`);
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to add clearance unit.');
    }
  };

  const handleToggleType = async (typeName: ClearanceReason) => {
    const exists = configTypes.includes(typeName);
    if (exists && configTypes.length <= 1) return;
    const next = exists
      ? configTypes.filter((c) => c !== typeName)
      : [...configTypes, typeName];
    setConfigTypes(next);
    try {
      await clearanceApi.saveConfigurableClearanceTypes(next, user.fullName);
      setConfigFeedback(`Clearance types updated: ${next.join(', ')}.`);
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to update clearance types.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    try {
      await clearanceApi.addAnnouncement(
        annTitle.trim(),
        annBody.trim(),
        'Registrar Notice',
        user.fullName
      );
      setAnnTitle('');
      setAnnBody('');
      setAnnStatus('Announcement published to landing portal.');
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.announcements });
    } catch (err) {
      setAnnStatus(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  };

  const handleRevokeCert = async (serialNumber: string) => {
    try {
      await clearanceApi.revokeCertificate(
        serialNumber,
        'Revoked by Registrar / Administrator',
        user.fullName
      );
      qc.invalidateQueries({ queryKey: QUERY_KEYS.certificates });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to revoke certificate.');
    }
  };

  const handleReinstateCert = async (serialNumber: string) => {
    try {
      await clearanceApi.reinstateCertificate(serialNumber, user.fullName);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.certificates });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to reinstate certificate.');
    }
  };

  const handleDownloadAdminCertPdf = async (cert: CertificateRecord) => {
    setDownloadingCertSerial(cert.serialNumber);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mwu.edu.et';
      const verifyUrl = `${origin}/?verify=${encodeURIComponent(cert.serialNumber)}`;
      const { blobUrl, filename } = await generateCertificatePdf({
        certificate: cert,
        verifyUrl,
      });
      triggerBlobDownload(blobUrl, filename);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      setConfigFeedback(err instanceof Error ? err.message : 'Unable to download PDF.');
    } finally {
      setDownloadingCertSerial(null);
    }
  };

  const handleSendEscalation = async (targets: ClearanceRequest[]) => {
    if (targets.length === 0) return;
    setSendingEscalation(true);
    setEscalationFeedback(null);
    try {
      const payload = targets.map((r) => {
        const currentPending =
          r.steps.find((s) => s.status === 'Pending' || s.status === 'In Review') ?? r.steps[0];
        return {
          requestId: r.id,
          requestNumber: r.requestNumber,
          studentName: r.studentName,
          officeName: currentPending?.officeName.en ?? 'Assigned Office',
        };
      });
      const dispatchedCount = await clearanceApi.sendEscalationReminder(
        payload,
        user.fullName,
        user.username
      );
      setEscalationFeedback(
        `Priority SLA reminder dispatched for ${dispatchedCount} clearance request(s) and logged in Audit Logs.`
      );
      setSelectedRequestIds([]);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
    } catch (err) {
      setEscalationFeedback(
        err instanceof Error ? err.message : 'Unable to dispatch SLA reminder.'
      );
    } finally {
      setSendingEscalation(false);
    }
  };

  const handleExportSelectedRequestsXlsx = () => {
    const selectedSet = new Set(selectedRequestIds);
    const source =
      selectedSet.size > 0
        ? filteredRequests.filter((r) => selectedSet.has(r.id))
        : filteredRequests;
    const rows = source.map((r) => ({
      Request_Number: r.requestNumber,
      Student_ID: r.studentId,
      Student_Name: r.studentName,
      College: normalizeCollegeName(r.college),
      Department: r.department ?? '',
      Reason: r.reason,
      Academic_Year: r.academicYear,
      Units_Cleared: `${r.steps.filter((s) => s.status === 'Approved').length}/${r.steps.length}`,
      Overall_Status: r.overallStatus === 'Completed' ? 'Cleared' : r.overallStatus,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MWU_Requests');
    XLSX.writeFile(wb, 'MWU_Clearance_Requests.xlsx');
  };

  return (
    <>
      <MwuPortalShell
        userLabel={`${user.fullName} (Admin)`}
        navItems={navItems}
        activeNavId={nav}
        onSelectNav={(id) => {
          setNav(id as AdminNav);
          if (id === 'units') setSelectedUnitCode('ALL');
        }}
        locale={locale}
        onChangeLocale={onChangeLocale}
        dark={dark}
        onToggleDark={onToggleDark}
        onLogout={onLogout}
        onBackHome={onBackHome}
        headerExtra={
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-[#08244D] border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:text-white"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
            <kbd className="rounded bg-white/10 px-1 font-mono text-[10px]">Ctrl+K</kbd>
          </button>
        }
      >
        {/* SCREEN 06: ADMINISTRATOR DASHBOARD (Matches PDF Figure 8) */}
        {nav === 'dashboard' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B3C7A] dark:text-white">
                Administrator Dashboard
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                University-wide clearance overview, approval turnaround, and user directory.
              </p>
            </div>

            {/* 4 KPI Cards (Matches Figure 8) */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#0B3C7A] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">Total Requests</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#0B3C7A] tabular-nums dark:text-white">
                  {analytics?.totals.totalRequests.toLocaleString() ?? '1,284'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#1E8E5A] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">Completed</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#1E8E5A] tabular-nums">
                  {analytics?.totals.completed.toLocaleString() ?? '764'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 border-t-4 border-t-[#E0A800] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">In Progress</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#B45309] tabular-nums dark:text-[#E0A800]">
                  {analytics?.totals.pending.toLocaleString() ?? '468'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 border-t-4 border-t-red-600 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-medium text-slate-500">Rejected</div>
                <div className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
                  {analytics?.totals.rejected.toLocaleString() ?? '52'}
                </div>
              </div>
            </div>

            {/* SLA Bottleneck & Priority Escalation Alert Banner */}
            {(stalledPendingRequests.length > 0 || escalationFeedback) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
                <div className="flex items-start gap-2.5">
                  <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                  <div>
                    <div className="font-bold text-amber-950 dark:text-amber-200">
                      {stalledPendingRequests.length} Clearance Request(s) Exceeded 48h Turnaround
                    </div>
                    <p className="text-amber-800 dark:text-amber-300">
                      {escalationFeedback ??
                        'Dispatch a priority SLA reminder to stalled offices or inspect pending units directly.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {stalledPendingRequests.length > 0 && (
                    <button
                      type="button"
                      disabled={sendingEscalation}
                      onClick={() => handleSendEscalation(stalledPendingRequests)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3C7A] px-3 py-1.5 font-bold text-white hover:bg-[#082d5e] disabled:opacity-50"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>
                        {sendingEscalation ? 'Sending...' : 'Send SLA Reminder'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReqStatusFilter('In Progress');
                      setNav('requests');
                    }}
                    className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                  >
                    Inspect Queue
                  </button>
                </div>
              </div>
            )}

            {/* Side-by-side Bar Charts (Matches Figure 8: Jun-Nov & Average Approval Time) */}
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Requests per Month
                </h2>
                <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                    <BarChart data={analytics?.requestsOverTime ?? []}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="submitted" name="Requests" fill="#0B3C7A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Average Approval Time (Hours)
                </h2>
                <div className="mt-4 h-60 min-h-[240px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                    <BarChart data={analytics?.officePerformance ?? []} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="office" type="category" width={92} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="avgHours" name="Avg Hours" radius={[0, 4, 4, 0]}>
                        {(analytics?.officePerformance ?? []).map((entry, idx) => (
                          <Cell
                            key={entry.officeCode}
                            fill={UNIT_BAR_COLORS[idx % UNIT_BAR_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* User Management Card directly on Screen 06 (Matches Figure 8) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                    User Management ({usersList.length.toLocaleString()} total ·{' '}
                    {studentAccountsCount.toLocaleString()} students)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Showing page {safeUserPage} of {totalUserPages} ({filteredUsers.length.toLocaleString()} matched)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNav('users')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3C7A] px-3 py-2 text-xs font-bold text-white hover:bg-[#082d5e]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Excel Import (21k+ Students)</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddUserModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E8E5A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#177247]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add New User</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#0B3C7A] text-white">
                      <th className="px-3.5 py-2.5 font-semibold">Name &amp; Username</th>
                      <th className="px-3.5 py-2.5 font-semibold">Email &amp; Password</th>
                      <th className="px-3.5 py-2.5 font-semibold">Role / Office</th>
                      <th className="px-3.5 py-2.5 font-semibold">Unit / Department</th>
                      <th className="px-3.5 py-2.5 font-semibold">Status</th>
                      <th className="px-3.5 py-2.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pagedUsers.map((u) => {
                      const isShown = Boolean(revealedUserIds[u.id]);
                      return (
                        <tr key={u.id}>
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {u.fullName}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">{u.username}</div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-mono text-[10px] text-slate-500">
                              {u.email ?? generateInstitutionalEmail(u.username)}
                            </div>
                            <div className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                              <span>{isShown ? u.password || '—' : '••••••'}</span>
                              <button
                                type="button"
                                onClick={() => toggleRevealPassword(u.id)}
                                className="text-slate-400 hover:text-[#0B3C7A] dark:hover:text-white"
                                aria-label="Toggle password visibility"
                              >
                                {isShown ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 font-medium">
                            {u.role === 'OFFICER'
                              ? `${u.departmentOrOffice} Office`
                              : u.role === 'ADMIN'
                              ? 'System Administrator'
                              : 'Student'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                            {u.departmentOrOffice}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                                u.status === 'Deactivated'
                                  ? 'bg-slate-500'
                                  : u.status === 'Pending'
                                  ? 'bg-[#E0A800] text-[#08244D]'
                                  : 'bg-[#1E8E5A]'
                              }`}
                            >
                              {u.status ?? 'Active'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="rounded bg-[#0B3C7A] px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                Edit / Pass
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserActive(u)}
                                className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                {u.status === 'Deactivated' ? 'Activate' : 'Deactivate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                                aria-label={`Delete ${u.fullName}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalUserPages > 1 && (
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Page {safeUserPage} of {totalUserPages}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={safeUserPage <= 1}
                      onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeUserPage >= totalUserPages}
                      onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SCREEN 08 & 09-16: CLEARANCE UNITS */}
        {nav === 'units' && (
          <OfficerUnitsWorkspace
            user={user}
            locale={locale}
            activeUnitCode={selectedUnitCode}
            onSelectUnit={setSelectedUnitCode}
          />
        )}

        {/* MANAGE USERS & BULK EXCEL IMPORT (21,000+ MWU Students) */}
        {nav === 'users' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B3C7A] dark:text-white">
                    <FileSpreadsheet className="h-4 w-4 text-[#1E8E5A]" />
                    <h2>Bulk Student Excel Import (21,000+ Scale)</h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700"
                  >
                    <Download className="h-3 w-3" />
                    <span>Template .xlsx</span>
                  </button>
                </div>

                <p className="mt-1.5 text-xs text-slate-500">
                  Upload an Excel (<code className="font-mono">.xlsx</code>,{' '}
                  <code className="font-mono">.xls</code>, <code className="font-mono">.csv</code>)
                  roster with <code className="font-mono">student_id</code> &amp;{' '}
                  <code className="font-mono">full_name</code>. Uses <strong>Student ID</strong> as
                  the unique key and automatically generates a <strong>6-digit password</strong> and{' '}
                  <strong>@mwu.edu.et email</strong> for every student.
                </p>

                <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#0B3C7A]/40 bg-sky-50/40 px-4 py-5 text-center hover:border-[#0B3C7A] dark:border-slate-700 dark:bg-slate-950">
                  <Upload className="h-6 w-6 text-[#0B3C7A] dark:text-[#E0A800]" />
                  <span className="mt-2 text-xs font-bold text-[#0B3C7A] dark:text-white">
                    {excelImporting
                      ? 'Importing Excel & generating credentials...'
                      : 'Click to upload MWU Student Excel (.xlsx / .xls / .csv)'}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    Supports 21,000+ rows · Deduplicates by Student ID
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    disabled={excelImporting}
                    onChange={handleExcelFileUpload}
                    className="hidden"
                  />
                </label>

                <label className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwriteExistingIds}
                    onChange={(e) => setOverwriteExistingIds(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0B3C7A]"
                  />
                  <span>Update existing profile details if Student ID already exists</span>
                </label>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportStudentCredentialsExcel}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E8E5A] px-3 py-2 text-xs font-bold text-white hover:bg-[#177247]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Generated Credentials (.xlsx)</span>
                  </button>
                </div>

                {importMessage && (
                  <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#1E8E5A] dark:bg-emerald-950/30">
                    {importMessage}
                  </p>
                )}

                {importResult && importResult.sampleGenerated.length > 0 && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] dark:border-slate-800 dark:bg-slate-950">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      Sample Auto-Generated Student Credentials (First {importResult.sampleGenerated.length})
                    </div>
                    <div className="mt-1.5 space-y-1 max-h-40 overflow-y-auto">
                      {importResult.sampleGenerated.map((s) => (
                        <div
                          key={s.studentId}
                          className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-1 last:border-0 dark:border-slate-800"
                        >
                          <div className="truncate">
                            <span className="font-mono font-bold">{s.studentId}</span> · {s.fullName}
                            <div className="font-mono text-[10px] text-slate-500">{s.email}</div>
                          </div>
                          <span className="shrink-0 rounded bg-[#0B3C7A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {s.password}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Quick CSV Paste Import
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Format: <code className="font-mono">student_id, full_name, department</code>{' '}
                    (auto-generates 6-digit password &amp; MWU email)
                  </p>
                  <textarea
                    rows={3}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={excelImporting}
                    onClick={handleImportCsv}
                    className="mt-2 rounded-lg bg-[#0B3C7A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#082d5e]"
                  >
                    Import Pasted Records
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Portal Users &amp; All 8 Offices ({filteredUsers.length.toLocaleString()} shown /{' '}
                  {usersList.length.toLocaleString()} total)
                </h2>
                <button
                  type="button"
                  onClick={openAddUserModal}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E8E5A] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Create User &amp; Password</span>
                </button>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setUserPage(1);
                    }}
                    placeholder="Search ID, name, email, or department..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => {
                    setUserRoleFilter(e.target.value as 'ALL' | UserRole);
                    setUserPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="ALL">All Roles</option>
                  <option value="STUDENT">Students ({studentAccountsCount.toLocaleString()})</option>
                  <option value="OFFICER">8 University Offices</option>
                  <option value="ADMIN">System Administrators</option>
                </select>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-3">ID &amp; Email</th>
                      <th className="py-2 pr-3">Password</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Office / Dept</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pagedUsers.map((u) => {
                      const isShown = Boolean(revealedUserIds[u.id]);
                      return (
                        <tr key={u.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono font-semibold">{u.username}</div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {u.email ?? generateInstitutionalEmail(u.username)}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="inline-flex items-center gap-1 font-mono text-[11px]">
                              <span>{isShown ? u.password || '—' : '••••••'}</span>
                              <button
                                type="button"
                                onClick={() => toggleRevealPassword(u.id)}
                                className="text-slate-400 hover:text-[#0B3C7A] dark:hover:text-white"
                                aria-label="Toggle password"
                              >
                                {isShown ? (
                                  <EyeOff className="h-3 w-3" />
                                ) : (
                                  <Eye className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">{u.fullName}</td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {u.role === 'OFFICER'
                              ? `${u.departmentOrOffice} Office`
                              : u.role === 'ADMIN'
                              ? 'System Admin'
                              : u.departmentOrOffice}
                          </td>
                          <td className="py-2.5 pr-3">{u.status ?? 'Active'}</td>
                          <td className="py-2.5 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openEditUserModal(u)}
                              className="text-[#0B3C7A] font-semibold hover:underline dark:text-sky-400"
                            >
                              Edit / Reset
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="text-red-600 font-semibold hover:underline"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalUserPages > 1 && (
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Page {safeUserPage} of {totalUserPages}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={safeUserPage <= 1}
                      onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeUserPage >= totalUserPages}
                      onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ALL REQUESTS TAB */}
        {nav === 'requests' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-xl font-bold text-[#0B3C7A] dark:text-white">
                All University Clearance Requests ({filteredRequests.length})
              </h1>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={reqQuery}
                  onChange={(e) => setReqQuery(e.target.value)}
                  placeholder="Search student or request #..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <select
                  value={reqCollegeFilter}
                  onChange={(e) => setReqCollegeFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="ALL">All Colleges / Schools (9)</option>
                  {MWU_COLLEGE_NAMES.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
                <select
                  value={reqStatusFilter}
                  onChange={(e) => setReqStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Action Required">Action Required</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            {escalationFeedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#1E8E5A] dark:border-emerald-900 dark:bg-emerald-950/30">
                {escalationFeedback}
              </div>
            )}

            {selectedRequestIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B3C7A]/20 bg-[#0B3C7A]/5 px-4 py-2.5 text-xs dark:border-[#E0A800]/30 dark:bg-slate-900">
                <span className="font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                  {selectedRequestIds.length} request(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sendingEscalation}
                    onClick={() => {
                      const chosen = filteredRequests.filter((r) =>
                        selectedRequestIds.includes(r.id)
                      );
                      handleSendEscalation(chosen);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B3C7A] px-3 py-1.5 font-bold text-white hover:bg-[#082d5e] disabled:opacity-50"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>Send SLA Reminder</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSelectedRequestsXlsx}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1E8E5A] px-3 py-1.5 font-bold text-white hover:bg-[#177247]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Export Selected (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRequestIds([])}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#0B3C7A] text-white">
                      <th className="w-9 px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all requests"
                          checked={
                            filteredRequests.length > 0 &&
                            filteredRequests.every((r) => selectedRequestIds.includes(r.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRequestIds(filteredRequests.map((r) => r.id));
                            } else {
                              setSelectedRequestIds([]);
                            }
                          }}
                          className="h-3.5 w-3.5 accent-[#E0A800]"
                        />
                      </th>
                      <th className="px-4 py-3 font-semibold">Request #</th>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">College / Dept</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Units Cleared</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Admin Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRequests.map((r) => {
                      const done = r.steps.filter((s) => s.status === 'Approved').length;
                      const isChecked = selectedRequestIds.includes(r.id);
                      return (
                        <tr
                          key={r.id}
                          className={isChecked ? 'bg-sky-50/70 dark:bg-sky-950/20' : undefined}
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${r.requestNumber}`}
                              checked={isChecked}
                              onChange={() =>
                                setSelectedRequestIds((prev) =>
                                  prev.includes(r.id)
                                    ? prev.filter((id) => id !== r.id)
                                    : [...prev, r.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#0B3C7A]"
                            />
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                            {r.requestNumber}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">{r.studentName}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {r.studentId}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {normalizeCollegeName(r.college)} · {r.department ?? 'Information Systems'}
                          </td>
                          <td className="px-4 py-3">{r.reason}</td>
                          <td className="px-4 py-3 font-mono font-bold tabular-nums">
                            {done} / {r.steps.length}
                          </td>
                          <td className="px-4 py-3 font-semibold">
                            {r.overallStatus === 'Completed' ? 'Cleared' : r.overallStatus}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReqControlFeedback(null);
                                  setInspectingRequestId(r.id);
                                }}
                                className="rounded bg-[#0B3C7A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#082d5e]"
                              >
                                Inspect / Override
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRequest(r.id)}
                                className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                                aria-label={`Delete ${r.requestNumber}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* REPORTS TAB (Department / College / Academic Year Filters + Export) */}
        {nav === 'reports' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h1 className="text-lg font-bold text-[#0B3C7A] dark:text-white">
                    Clearance Status Reports (By College, Department &amp; Year)
                  </h1>
                  <p className="text-xs text-slate-500">
                    Filter cleared, pending, and rejected students for Senate and Registrar reporting.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportReportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E8E5A] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-4 text-xs">
                <select
                  value={repCollege}
                  onChange={(e) => {
                    const col = e.target.value;
                    setRepCollege(col);
                    if (col !== 'ALL') {
                      const depts = getDepartmentsForCollege(col);
                      if (repDept !== 'ALL' && !depts.includes(repDept)) {
                        setRepDept('ALL');
                      }
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="ALL">All Colleges / Schools (9)</option>
                  {MWU_COLLEGE_NAMES.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
                <select
                  value={repDept}
                  onChange={(e) => setRepDept(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="ALL">All Departments</option>
                  {getDepartmentsForCollege(repCollege).map((dep) => (
                    <option key={dep} value={dep}>
                      {dep}
                    </option>
                  ))}
                </select>
                <select
                  value={repYear}
                  onChange={(e) => setRepYear(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="ALL">All Academic Years</option>
                  <option value="2026/2027">2026/2027</option>
                  <option value="2025/2026">2025/2026</option>
                </select>
                <select
                  value={repStatus}
                  onChange={(e) => setRepStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Cleared">Cleared</option>
                  <option value="Pending">Pending / In Progress</option>
                  <option value="Rejected">Rejected / Action Required</option>
                </select>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-3">Request #</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">College</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3">Year</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredReportRows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{r.requestNumber}</td>
                        <td className="py-2.5 pr-3">
                          {r.studentName} ({r.studentId})
                        </td>
                        <td className="py-2.5 pr-3">{normalizeCollegeName(r.college)}</td>
                        <td className="py-2.5 pr-3">{r.department ?? 'Information Systems'}</td>
                        <td className="py-2.5 pr-3 font-mono">{r.academicYear}</td>
                        <td className="py-2.5 font-semibold">
                          {r.overallStatus === 'Completed' ? 'Cleared' : r.overallStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <AdminReportsPanel user={user} />
          </div>
        )}

        {/* SYSTEM SETTINGS: CONFIGURE UNITS, CLEARANCE TYPES, APPROVAL ORDER, CERTIFICATES & NOTICES */}
        {nav === 'settings' && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h1 className="text-base font-bold text-[#0B3C7A] dark:text-white">
                  Configure Clearance Units &amp; 4-Stage Approval Order
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Add clearance units, enable/disable steps, or adjust Stage 1–4 ordering for new
                  requests.
                </p>

                {configFeedback && (
                  <p className="mt-2 rounded bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#1E8E5A] dark:bg-emerald-950/30">
                    {configFeedback}
                  </p>
                )}

                <div className="mt-4 space-y-2 text-xs">
                  {configUnits.map((unit, idx) => (
                    <div
                      key={unit.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {unit.name[locale]}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-[#0B3C7A] dark:text-[#E0A800]">
                          Stage {unit.stageOrder}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleMoveUnitStage(idx, -1)}
                          title="Move to earlier stage"
                          className="rounded border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveUnitStage(idx, 1)}
                          title="Move to later stage"
                          className="rounded border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUnitActive(idx)}
                          className={`rounded px-2.5 py-1 text-[11px] font-bold text-white ${
                            unit.active !== false ? 'bg-[#1E8E5A]' : 'bg-slate-500'
                          }`}
                        >
                          {unit.active !== false ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddUnit} className="mt-4 flex flex-wrap gap-2 text-xs">
                  <input
                    type="text"
                    value={newUnitName}
                    onChange={(e) => setNewUnitName(e.target.value)}
                    placeholder="New clearance unit name..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    value={newUnitStage}
                    onChange={(e) => setNewUnitStage(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value={1}>Stage 1</option>
                    <option value={2}>Stage 2</option>
                    <option value={3}>Stage 3</option>
                    <option value={4}>Stage 4</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0B3C7A] px-4 py-2 font-bold text-white"
                  >
                    Add Unit
                  </button>
                </form>
              </div>

              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                    Clearance Types
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enable or disable clearance types offered to students on Screen 03.
                  </p>
                  <div className="mt-3 space-y-2 text-xs">
                    {(
                      ['Graduation', 'Withdrawal', 'Dismissal', 'Transfer', 'Temporary Leave'] as ClearanceReason[]
                    ).map((ct) => (
                      <label
                        key={ct}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800 cursor-pointer"
                      >
                        <span className="font-medium">{ct}</span>
                        <input
                          type="checkbox"
                          checked={configTypes.includes(ct)}
                          onChange={() => handleToggleType(ct)}
                          className="h-4 w-4 accent-[#0B3C7A]"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Megaphone className="h-4 w-4 text-[#E0A800]" />
                    <h2>Publish Portal Announcement</h2>
                  </div>
                  <form onSubmit={handlePublishAnnouncement} className="mt-3 space-y-2.5 text-xs">
                    <input
                      type="text"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Announcement title..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    />
                    <textarea
                      rows={3}
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Details..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0B3C7A] px-4 py-2 font-bold text-white"
                    >
                      Publish Notice
                    </button>
                    {annStatus && <p className="text-[#1E8E5A] font-semibold">{annStatus}</p>}
                  </form>
                </div>
              </div>
            </div>

            {/* Issued Clearance Slips Registry */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-[#0B3C7A] dark:text-white">
                  Issued Clearance Slips &amp; Certificates ({filteredCertificates.length})
                </h2>
                <input
                  type="text"
                  value={certQuery}
                  onChange={(e) => setCertQuery(e.target.value)}
                  placeholder="Search serial, student ID or name..."
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {filteredCertificates.map((cert) => (
                  <div
                    key={cert.serialNumber}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-mono font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                        {cert.serialNumber}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        {cert.studentName} ({cert.studentId}) ·{' '}
                        <span
                          className={
                            cert.status === 'Revoked'
                              ? 'font-bold text-red-600'
                              : 'font-semibold text-[#1E8E5A]'
                          }
                        >
                          {cert.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={downloadingCertSerial === cert.serialNumber}
                        onClick={() => handleDownloadAdminCertPdf(cert)}
                        className="inline-flex items-center gap-1 rounded bg-[#1E8E5A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#177247] disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" />
                        <span>{downloadingCertSerial === cert.serialNumber ? 'PDF...' : 'PDF'}</span>
                      </button>
                      {onOpenCertificate && (
                        <button
                          type="button"
                          onClick={() => onOpenCertificate(cert)}
                          className="rounded bg-[#0B3C7A] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Preview
                        </button>
                      )}
                      {cert.status === 'Valid' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeCert(cert.serialNumber)}
                          className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <ShieldAlert className="h-3 w-3" />
                          <span>Revoke</span>
                        </button>
                      )}
                      {cert.status === 'Revoked' && (
                        <button
                          type="button"
                          onClick={() => handleReinstateCert(cert.serialNumber)}
                          className="inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reinstate</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ACTIVITY LOG TAB (Chronological Approvals & Rejections with User IDs) */}
        {nav === 'activity' && <ActivityLogPanel />}

        {/* AUDIT LOGS TAB */}
        {nav === 'audit' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-lg font-bold text-[#0B3C7A] dark:text-white">
              System Audit Logs
            </h1>
            <p className="text-xs text-slate-500">
              Every approval, rejection, obligation change, login, and slip issuance is logged with
              timestamps.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#0B3C7A] text-white">
                    <th className="px-3.5 py-2.5 font-semibold">Timestamp</th>
                    <th className="px-3.5 py-2.5 font-semibold">Actor</th>
                    <th className="px-3.5 py-2.5 font-semibold">Role</th>
                    <th className="px-3.5 py-2.5 font-semibold">Action</th>
                    <th className="px-3.5 py-2.5 font-semibold">Entity</th>
                    <th className="px-3.5 py-2.5 font-semibold">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3.5 py-2.5 font-mono text-slate-500 tabular-nums">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold">{log.actor}</div>
                        {log.actorUserId && (
                          <div className="font-mono text-[10px] text-slate-500">
                            ID: {log.actorUserId}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">{log.role}</td>
                      <td className="px-3.5 py-2.5 font-mono text-[#0B3C7A] dark:text-emerald-400">
                        {log.action}
                      </td>
                      <td className="px-3.5 py-2.5">{log.entity}</td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-500">{log.ipAddress}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ADVANCED ANALYTICS, INTEGRATIONS & GOVERNANCE TAB */}
        {nav === 'advanced' && (
          <div className="space-y-8">
            <AdminAnalyticsPanel />
            <AdminIntegrationsPanel />
            <AdminGovernancePanel user={user} />
          </div>
        )}
      </MwuPortalShell>

      {/* Add / Edit User & Credentials Modal (Admin-Created Username & Password) */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0B3C7A] dark:text-[#E0A800]" />
                <h2 className="text-base font-bold text-[#0B3C7A] dark:text-white">
                  {editingUser ? 'Edit User & Reset Credentials' : 'Create User & Credentials'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold">Full Name</label>
                <input
                  type="text"
                  required
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  placeholder="e.g. Ato Dawit M."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold">Username / Login ID</label>
                  <input
                    type="text"
                    required
                    value={uUsername}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUUsername(val);
                      if (!editingUser && val.trim()) {
                        setUEmail(generateInstitutionalEmail(val));
                      }
                    }}
                    placeholder="e.g. FIN-002 or UGRR/51000/15"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold">6-Digit / Custom Password</label>
                    <button
                      type="button"
                      onClick={() => setUPassword(generateCredentialPassword(uRole))}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0B3C7A] hover:underline dark:text-sky-400"
                    >
                      <RefreshCw className="h-2.5 w-2.5" />
                      <span>6-Digit Gen</span>
                    </button>
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showModalPassword ? 'text' : 'password'}
                      required
                      value={uPassword}
                      onChange={(e) => setUPassword(e.target.value)}
                      placeholder="Assign 6-digit password"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 font-mono dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowModalPassword((p) => !p)}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password"
                    >
                      {showModalPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold">Role</label>
                  <select
                    value={uRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setURole(nextRole);
                      if (!editingUser) {
                        if (nextRole === 'STUDENT') {
                          setUDeptOrOffice('Information Systems');
                        } else if (nextRole === 'ADMIN') {
                          setUDeptOrOffice('System Administration');
                        } else {
                          const unit = configUnits.find((o) => o.code === uOfficeCode);
                          if (unit) setUDeptOrOffice(unit.name.en);
                        }
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="OFFICER">University Office Portal</option>
                    <option value="ADMIN">System Administrator</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold">Account Status</label>
                  <select
                    value={uStatus}
                    onChange={(e) =>
                      setUStatus(e.target.value as 'Active' | 'Pending' | 'Deactivated')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Deactivated">Deactivated</option>
                  </select>
                </div>
              </div>

              {uRole === 'OFFICER' ? (
                <div>
                  <label className="block font-semibold">Assigned Clearance Unit</label>
                  <select
                    value={uOfficeCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setUOfficeCode(code);
                      const unit = configUnits.find((o) => o.code === code);
                      if (unit) setUDeptOrOffice(unit.name.en);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {configUnits.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.name.en} (Stage {o.stageOrder})
                      </option>
                    ))}
                  </select>
                </div>
              ) : uRole === 'STUDENT' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold">College / School</label>
                    <select
                      value={normalizeCollegeName(uCollege)}
                      onChange={(e) => {
                        const nextCol = e.target.value;
                        setUCollege(nextCol);
                        const valid = getDepartmentsForCollege(nextCol);
                        if (valid.length > 0 && !valid.includes(uDeptOrOffice)) {
                          setUDeptOrOffice(valid[0]);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    >
                      {MWU_COLLEGE_NAMES.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold">Department / Program</label>
                    <select
                      value={uDeptOrOffice}
                      onChange={(e) => setUDeptOrOffice(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    >
                      {(() => {
                        const colEntry = MWU_COLLEGES_CATALOG.find(
                          (c) => c.name === normalizeCollegeName(uCollege)
                        );
                        if (!colEntry) {
                          return getDepartmentsForCollege(uCollege).map((dep) => (
                            <option key={dep} value={dep}>
                              {dep}
                            </option>
                          ));
                        }
                        return (
                          <>
                            {colEntry.undergraduate.length > 0 && (
                              <optgroup label="Undergraduate">
                                {colEntry.undergraduate.map((dep) => (
                                  <option key={`ug-${dep}`} value={dep}>
                                    {dep}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {colEntry.masters.length > 0 && (
                              <optgroup label="Master's">
                                {colEntry.masters.map((dep) => (
                                  <option key={`ms-${dep}`} value={dep}>
                                    {dep} (Master&apos;s)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {colEntry.phd.length > 0 && (
                              <optgroup label="PhD">
                                {colEntry.phd.map((dep) => (
                                  <option key={`phd-${dep}`} value={dep}>
                                    {dep} (PhD)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        );
                      })()}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold">Year of Study</label>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={uYearOfStudy}
                      onChange={(e) => setUYearOfStudy(Number(e.target.value) || 1)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold">Phone (optional)</label>
                    <input
                      type="text"
                      value={uPhone}
                      onChange={(e) => setUPhone(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold">Department / Office</label>
                  <input
                    type="text"
                    value={uDeptOrOffice}
                    onChange={(e) => setUDeptOrOffice(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold">Email (optional)</label>
                <input
                  type="email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="name@mwu.edu.et"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {userFormError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {userFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1E8E5A] px-4 py-2 font-bold text-white"
                >
                  {editingUser ? 'Save Credentials' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* System Admin Full Request Inspect & Override Modal */}
      {inspectingRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#0B3C7A] dark:text-[#E0A800]">
                    {inspectingRequest.requestNumber}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {inspectingRequest.overallStatus}
                  </span>
                </div>
                <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                  {inspectingRequest.studentName} ({inspectingRequest.studentId})
                </div>
                <div className="text-[11px] text-slate-500">
                  {normalizeCollegeName(inspectingRequest.college)} ·{' '}
                  {inspectingRequest.department ?? 'Information Systems'} ·{' '}
                  {inspectingRequest.reason}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingRequestId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={overrideRemark}
                  onChange={(e) => setOverrideRemark(e.target.value)}
                  placeholder="Admin override remark..."
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                {inspectingRequest.certificateSerial && onOpenCertificate && (
                  <button
                    type="button"
                    onClick={() => {
                      const found = certificates.find(
                        (c) => c.serialNumber === inspectingRequest.certificateSerial
                      );
                      if (found) onOpenCertificate(found);
                    }}
                    className="rounded-lg bg-[#0B3C7A] px-3 py-1.5 font-bold text-white"
                  >
                    Open Slip ({inspectingRequest.certificateSerial})
                  </button>
                )}
              </div>

              {reqControlFeedback && (
                <p className="flex items-center gap-1.5 rounded bg-emerald-50 px-3 py-1.5 font-semibold text-[#1E8E5A] dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{reqControlFeedback}</span>
                </p>
              )}

              <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Reviewer / Note</th>
                      <th className="px-3 py-2 text-right">System Admin Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {inspectingRequest.steps.map((step) => (
                      <tr key={step.id}>
                        <td className="px-3 py-2 font-mono">S{step.stageOrder}</td>
                        <td className="px-3 py-2 font-semibold">{step.officeName[locale]}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={step.status} label={t.statuses[step.status]} />
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">
                          {step.reviewerName ? `${step.reviewerName}: ` : ''}
                          {step.comment || '—'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminStepOverride(inspectingRequest.id, step.id, 'Approved')
                              }
                              className="rounded bg-[#1E8E5A] px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminStepOverride(inspectingRequest.id, step.id, 'Rejected')
                              }
                              className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminStepOverride(inspectingRequest.id, step.id, 'Pending')
                              }
                              className="rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Reopen
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => handleDeleteRequest(inspectingRequest.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Request</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectingRequestId(null)}
                  className="rounded-lg border border-slate-300 px-4 py-1.5 font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <GlobalStaffSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectCertificate={onOpenCertificate}
      />
    </>
  );
}
