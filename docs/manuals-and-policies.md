# MWU-SCMS User Manuals, Troubleshooting FAQ & Data Protection Policy

---

## 1. Student Guide
1. **Sign In**: Open `https://clearance.mwu.edu.et`, click **Login**, and enter your Student ID (e.g., `MWU/1420/14`) and password. Change your default password on first login.
   > *[Screenshot Placeholder: Student Login & Language Switcher (EN / OM / AM)]*
2. **Submit Request**: Click **New Clearance Request**, choose your reason (`Graduation`, `Withdrawal`, `Transfer`, `Dismissal`, or `Temporary Leave`), verify your auto-filled Faculty/Department/Program, attach required documents (PDF/JPG/PNG, max 5 MB), and submit.
   > *[Screenshot Placeholder: New Clearance Request Modal with Drag-and-Drop Upload]*
3. **Track & Resolve Rejections**: Monitor your progress ring and 10-office timeline. If an office marks **Rejected** or **Info Requested**, resolve the item and click **Respond & Resubmit** on that specific office card—approved steps remain intact.
4. **Download Certificate**: Once **10 of 10** offices approve, click **Preview & Download Certificate** to save your QR-verifiable PDF.

---

## 2. Clearance Officer Guide
1. **Scoped Queue**: Log in with your Staff ID. You see only requests routed to your office (and for Department Heads / Deans, only students in your department or college).
   > *[Screenshot Placeholder: Officer Queue Table & Filters]*
2. **Review & Decide**: Click **Review** to inspect attached documents and student history.
   - **Approve**: Clears the step immediately (use **Bulk Approve** for verified zero-liability batches).
   - **Request Info / Reject**: Enter a clear, actionable reason so the student can resolve and resubmit.

---

## 3. Administrator & Registrar Manual
- **Workflow Configuration**: Adjust approval order and SLA hours per clearance type without redeploying code.
- **Bulk Student Import**: Import graduating cohorts via CSV (`student_id, full_name, department`).
- **Analytics & Bottlenecks**: Monitor average turnaround hours per office, pending counts, and rejection trends.
- **Certificate Revocation**: Revoke compromised or erroneous certificates with a mandatory reason; public QR lookups update instantaneously.
- **Audit Logs**: Inspect immutable, timestamped action records (`actor`, `role`, `action`, `entity`, `IP`).

---

## 4. Troubleshooting FAQ
- **Stuck at Stage 2–5 ("Waiting Stage")**: Dependent stages unlock automatically only after every active Stage 1 office approves.
- **Attachment Rejected on Upload**: Confirm the file is PDF, JPG, or PNG under 5 MB and re-export if corrupted.
- **Slow 3G Connection**: The PWA caches the app shell locally and falls back to 30-second background polling if SSE disconnects.

---

## 5. Data Protection & Backup Policy
- **Data Minimization**: Collects only academic and clearance-settlement fields necessary for university sign-off.
- **Encryption**: TLS 1.3 in transit, AES-256-GCM field encryption for sensitive identifiers, Argon2id password hashes, and SHA-256 digests on every PDF certificate.
- **Backups & Retention**: Automated daily `pg_dump` + MinIO object mirror at 02:00 EAT with SHA-256 integrity manifests and **14-day rolling retention**. Disaster recovery is verified quarterly via `scripts/restore.sh`.
- **Audit Retention**: `audit_logs` are immutable at the PostgreSQL trigger level (`BEFORE UPDATE OR DELETE`).
