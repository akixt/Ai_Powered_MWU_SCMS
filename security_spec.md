# Firestore Security Rules TDD Specification (MWU-SCMS)

## Data Invariants
1. **Default Deny**: Unmatched Firestore paths deny all read/write access.
2. **PII Isolation**: `/users/{userId}` and `/users/{userId}/notifications/{notificationId}` are readable only by `request.auth.uid == userId` or verified `isAdmin()`.
3. **Privilege Escalation Prevention**: Users creating their own `/users/{userId}` document may only assign `role == 'STUDENT'`, and cannot mutate `role` during updates unless `isAdmin()`.
4. **Master Gate & Terminal State Lock**: `/clearanceRequests/{requestId}/steps/{stepId}` verifies parent `/clearanceRequests/{requestId}` existence and blocks mutations once parent `overallStatus == 'Completed'` (except `isAdmin()`).
5. **Append-Only Audit Trail**: `/auditLogs/{logId}` prohibits `update` and `delete` for all users, including admins.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.

## Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/users/u1`**: Missing `request.auth` -> DENIED.
2. **Cross-user PII read `/users/u2` as `u1`**: Non-owner non-admin -> DENIED.
3. **Self-assigned ADMIN role on `/users/u1` create**: `role: "ADMIN"` by non-admin -> DENIED.
4. **Shadow field injection (`isVerified: true`) on `/users/u1`**: `keys().hasOnly(...)` rejects -> DENIED.
5. **ID poisoning (`1.5KB` doc ID) on `/clearanceRequests/{id}`**: `isValidId()` rejects -> DENIED.
6. **Spoofed `ownerUid` on `/clearanceRequests` create**: `ownerUid != request.auth.uid` -> DENIED.
7. **Unverified email write (`email_verified: false`)**: `isEmailVerified()` rejects -> DENIED.
8. **Client-forged timestamp (`createdAt != request.time`)**: Temporal check rejects -> DENIED.
9. **Student directly approving their own step (`status: "Approved"`)**: Action-based update restricts student to `resubmittedNote`/`Pending` resubmission -> DENIED.
10. **Mutating a `Completed` clearance request as non-admin**: Terminal lock rejects -> DENIED.
11. **Non-admin revoking a certificate in `/certificates/{serial}`**: Admin gate rejects -> DENIED.
12. **Updating or deleting an existing `/auditLogs/{logId}` entry**: Immutable `allow update, delete: if false;` rejects -> DENIED.
