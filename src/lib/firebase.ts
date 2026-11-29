import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Unsubscribe as AuthUnsubscribe,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { MWU_OFFICES } from '../data/mockClearance';
import type {
  AuthUser,
  CertificateRecord,
  ClearanceReason,
  ClearanceRequest,
  ClearanceStep,
  NotificationItem,
  StepStatus,
} from '../types/clearance';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!auth.currentUser) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

const BOOTSTRAP_ADMIN_EMAIL = 'akliluasebot2@gmail.com';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function toIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function subscribeFirebaseAuthState(
  callback: (fbUser: FirebaseUser | null) => void
): AuthUnsubscribe {
  return onAuthStateChanged(auth, (fbUser) => {
    if (fbUser) {
      void testConnection();
    }
    callback(fbUser);
  });
}

const inflightUserProvisions = new Map<string, Promise<AuthUser>>();

export async function provisionOrLoadFirebaseUser(fbUser: FirebaseUser): Promise<AuthUser> {
  const existingPromise = inflightUserProvisions.get(fbUser.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<AuthUser> => {
    const userPath = `users/${fbUser.uid}`;
    const userRef = doc(db, 'users', fbUser.uid);
    const isBootstrapAdmin =
      fbUser.emailVerified && fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

    let existingRole: 'STUDENT' | 'OFFICER' | 'ADMIN' = isBootstrapAdmin ? 'ADMIN' : 'STUDENT';
    let studentId = `MWU/${fbUser.uid.slice(0, 4).toUpperCase()}/15`;
    let officeCode: string | undefined;

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data();
        existingRole = isBootstrapAdmin ? 'ADMIN' : (data.role as 'STUDENT' | 'OFFICER' | 'ADMIN') || 'STUDENT';
        if (typeof data.studentId === 'string' && data.studentId) {
          studentId = data.studentId;
        }
        if (typeof data.officeCode === 'string' && data.officeCode) {
          officeCode = data.officeCode;
        }
        await updateDoc(userRef, {
          fullName: (fbUser.displayName || 'MWU Portal User').slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        const newDoc: Record<string, unknown> = {
          uid: fbUser.uid,
          email: (fbUser.email || 'user@mwu.edu.et').slice(0, 160),
          fullName: (fbUser.displayName || 'MWU Portal User').slice(0, 120),
          role: existingRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (existingRole === 'STUDENT') {
          newDoc.studentId = studentId;
        }
        await setDoc(userRef, newDoc);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    return {
      id: fbUser.uid,
      username: fbUser.email || fbUser.uid,
      fullName: fbUser.displayName || fbUser.email || 'MWU Portal User',
      role: existingRole,
      officeCode,
      studentProfile:
        existingRole === 'STUDENT'
          ? {
              studentId,
              fullName: fbUser.displayName || 'MWU Student',
              email: fbUser.email || '',
              phone: '+251 911 000 000',
              faculty: 'Computing',
              department: 'Information Systems',
              yearOfStudy: 4,
              programType: 'Regular',
              campus: 'Bale Robe Main Campus',
              isDormResident: true,
              isCafeUser: true,
            }
          : undefined,
    };
  })();

  inflightUserProvisions.set(fbUser.uid, task);
  try {
    return await task;
  } finally {
    inflightUserProvisions.delete(fbUser.uid);
  }
}

export async function signInWithGoogleFirebase(): Promise<AuthUser> {
  const credential = await signInWithPopup(auth, googleProvider);
  return provisionOrLoadFirebaseUser(credential.user);
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export async function appendFirebaseAuditLog(params: {
  actor: string;
  role: string;
  action: string;
  entity: string;
}): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const logId = sanitizeId(`aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const logPath = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorUid: auth.currentUser.uid,
      actor: params.actor.slice(0, 120),
      role: params.role.slice(0, 40),
      action: params.action.slice(0, 80),
      entity: params.entity.slice(0, 160),
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, logPath);
  }
}

function mapFirestoreStepDocs(docs: Array<{ data: () => Record<string, unknown> }>): ClearanceStep[] {
  return docs
    .map((sd) => {
      const s = sd.data();
      const off = MWU_OFFICES.find((o) => o.code === s.officeCode);
      return {
        id: String(s.id),
        officeId: off?.id ?? String(s.officeCode),
        officeCode: String(s.officeCode),
        officeName: off?.name ?? { en: String(s.officeCode), om: String(s.officeCode), am: String(s.officeCode) },
        stageOrder: Number(s.stageOrder),
        status: s.status as StepStatus,
        reviewerName: typeof s.reviewerName === 'string' ? s.reviewerName : undefined,
        reviewedAt: toIso(s.updatedAt),
        comment: typeof s.comment === 'string' ? s.comment : undefined,
        resubmittedNote: typeof s.resubmittedNote === 'string' ? s.resubmittedNote : undefined,
      };
    })
    .sort((a, b) => a.stageOrder - b.stageOrder);
}

export async function fetchFirebaseStudentRequests(uid: string): Promise<ClearanceRequest[]> {
  const path = 'clearanceRequests';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', uid));
    const reqSnap = await getDocs(q);
    const results: ClearanceRequest[] = [];

    for (const reqDoc of reqSnap.docs) {
      const r = reqDoc.data();
      const stepsPath = `clearanceRequests/${reqDoc.id}/steps`;
      const stepsSnap = await getDocs(
        query(collection(db, stepsPath), where('ownerUid', '==', uid))
      );
      const steps = mapFirestoreStepDocs(stepsSnap.docs);

      results.push({
        id: String(r.id),
        requestNumber: String(r.requestNumber),
        studentId: String(r.studentId),
        studentName: String(r.studentName),
        reason: r.reason as ClearanceReason,
        academicYear: String(r.academicYear),
        submittedAt: toIso(r.createdAt),
        updatedAt: toIso(r.updatedAt),
        overallStatus: r.overallStatus as ClearanceRequest['overallStatus'],
        certificateSerial: typeof r.certificateSerial === 'string' ? r.certificateSerial : undefined,
        steps,
        documents: [],
      });
    }

    return results.sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFirebaseClearanceRequest(params: {
  uid: string;
  studentId: string;
  studentName: string;
  reason: ClearanceReason;
  notes?: string;
}): Promise<ClearanceRequest> {
  const reqId = sanitizeId(`req-${Date.now()}`);
  const seq = String(Math.floor(150 + (Date.now() % 850))).padStart(5, '0');
  const requestNumber = `MWU-CLR-2026-${seq}`;
  const reqPath = `clearanceRequests/${reqId}`;

  try {
    await setDoc(doc(db, 'clearanceRequests', reqId), {
      id: reqId,
      ownerUid: params.uid,
      requestNumber,
      studentId: params.studentId.slice(0, 40),
      studentName: params.studentName.slice(0, 120),
      reason: params.reason,
      academicYear: '2025/2026',
      overallStatus: 'In Progress',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    const stepsOut: ClearanceStep[] = [];
    for (const off of MWU_OFFICES) {
      const stepId = sanitizeId(`stp-${reqId}-${off.code}`);
      const status: StepStatus = off.stageOrder === 1 ? 'Pending' : 'Locked';
      const comment =
        off.stageOrder === 1
          ? params.notes
            ? `Submitted with note: "${params.notes.slice(0, 400)}"`
            : 'Queued for office review.'
          : 'Unlocks automatically after preceding stage approvals.';

      batch.set(doc(db, 'clearanceRequests', reqId, 'steps', stepId), {
        id: stepId,
        requestId: reqId,
        ownerUid: params.uid,
        officeCode: off.code,
        stageOrder: off.stageOrder,
        status,
        comment,
        updatedAt: serverTimestamp(),
      });

      stepsOut.push({
        id: stepId,
        officeId: off.id,
        officeCode: off.code,
        officeName: off.name,
        stageOrder: off.stageOrder,
        status,
        comment,
      });
    }

    const notifId = sanitizeId(`notif-${Date.now()}`);
    batch.set(doc(db, 'users', params.uid, 'notifications', notifId), {
      id: notifId,
      ownerUid: params.uid,
      title: `Clearance request ${requestNumber} submitted`,
      message: `${params.reason} clearance routed to 5 Stage-1 units simultaneously.`,
      read: false,
      requestId: reqId,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await appendFirebaseAuditLog({
      actor: params.studentName,
      role: 'STUDENT',
      action: 'CLEARANCE_REQUEST_SUBMITTED',
      entity: requestNumber,
    });

    const now = new Date().toISOString();
    return {
      id: reqId,
      requestNumber,
      studentId: params.studentId,
      studentName: params.studentName,
      reason: params.reason,
      academicYear: '2025/2026',
      submittedAt: now,
      updatedAt: now,
      overallStatus: 'In Progress',
      steps: stepsOut,
      documents: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}

export async function resubmitFirebaseStep(params: {
  uid: string;
  requestId: string;
  stepId: string;
  note: string;
}): Promise<ClearanceRequest> {
  const stepPath = `clearanceRequests/${params.requestId}/steps/${params.stepId}`;
  try {
    await updateDoc(doc(db, 'clearanceRequests', params.requestId, 'steps', params.stepId), {
      status: 'Pending',
      resubmittedNote: params.note.slice(0, 500),
      comment: `Student resubmitted: "${params.note.slice(0, 460)}"`,
      updatedAt: serverTimestamp(),
    });

    const stepsSnap = await getDocs(
      query(
        collection(db, 'clearanceRequests', params.requestId, 'steps'),
        where('ownerUid', '==', params.uid)
      )
    );
    const steps = mapFirestoreStepDocs(stepsSnap.docs);
    const hasFlag = steps.some((s) => s.status === 'Rejected' || s.status === 'Info Requested');
    const overallStatus: ClearanceRequest['overallStatus'] = hasFlag ? 'Action Required' : 'In Progress';

    await updateDoc(doc(db, 'clearanceRequests', params.requestId), {
      overallStatus,
      updatedAt: serverTimestamp(),
    });

    const reqSnap = await getDoc(doc(db, 'clearanceRequests', params.requestId));
    const r = reqSnap.data() ?? {};
    const requestNumber = String(r.requestNumber ?? params.requestId);
    const studentName = String(r.studentName ?? 'MWU Student');

    await appendFirebaseAuditLog({
      actor: studentName,
      role: 'STUDENT',
      action: 'CLEARANCE_STEP_RESUBMITTED',
      entity: requestNumber,
    });

    return {
      id: String(r.id ?? params.requestId),
      requestNumber,
      studentId: String(r.studentId ?? ''),
      studentName,
      reason: (r.reason as ClearanceReason) ?? 'Graduation',
      academicYear: String(r.academicYear ?? '2025/2026'),
      submittedAt: toIso(r.createdAt),
      updatedAt: new Date().toISOString(),
      overallStatus,
      certificateSerial: typeof r.certificateSerial === 'string' ? r.certificateSerial : undefined,
      steps,
      documents: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, stepPath);
  }
}

export async function fetchFirebaseNotifications(uid: string): Promise<NotificationItem[]> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(collection(db, 'users', uid, 'notifications'), where('ownerUid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          title: String(data.title),
          message: String(data.message),
          createdAt: toIso(data.createdAt),
          read: Boolean(data.read),
          requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markAllFirebaseNotificationsRead(uid: string): Promise<NotificationItem[]> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(collection(db, 'users', uid, 'notifications'), where('ownerUid', '==', uid));
    const snap = await getDocs(q);
    const unreadDocs = snap.docs.filter((d) => !d.data().read);
    if (unreadDocs.length > 0) {
      const batch = writeBatch(db);
      for (const d of unreadDocs) {
        batch.update(d.ref, { read: true });
      }
      await batch.commit();
    }
    return fetchFirebaseNotifications(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeFirebaseNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const path = `users/${uid}/notifications`;
  const q = query(collection(db, 'users', uid, 'notifications'), where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: NotificationItem[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id),
            title: String(data.title),
            message: String(data.message),
            createdAt: toIso(data.createdAt),
            read: Boolean(data.read),
            requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function verifyFirebaseCertificate(serial: string): Promise<CertificateRecord | null> {
  const cleanId = sanitizeId(serial.trim().toUpperCase());
  if (!cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'certificates', cleanId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      serialNumber: String(d.serialNumber),
      verificationToken: String(d.verificationToken),
      requestNumber: String(d.requestNumber),
      studentId: String(d.studentId),
      studentName: String(d.studentName),
      program: String(d.program),
      faculty: String(d.faculty),
      reason: d.reason as ClearanceReason,
      issuedAt: toIso(d.issuedAt),
      issuedBy: String(d.issuedBy),
      status: d.status as CertificateRecord['status'],
      revocationReason: typeof d.revocationReason === 'string' ? d.revocationReason : undefined,
      verificationHash: String(d.verificationHash),
    };
  } catch {
    // Allow public verification to fall back cleanly to local registrar certificates
    return null;
  }
}
