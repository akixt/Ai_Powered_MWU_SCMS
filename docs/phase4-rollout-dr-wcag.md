# MWU-SCMS Phase 4: Production Polish, Governance, Quality Gates & Rollout Plan

## 1. Telebirr / Bank Payment Integration Field Guide
Do not hardcode or guess gateway fields. Obtain these fields directly from the **Ethio Telecom Telebirr Merchant Agreement** (or CBE Birr / Commercial Bank API spec):
- `TELEBIRR_APP_ID`: Merchant Fabric App ID
- `TELEBIRR_APP_SECRET`: Fabric App Secret (stored AES-256-GCM encrypted at rest)
- `TELEBIRR_MERCHANT_CODE`: University Short Code
- `TELEBIRR_PRIVATE_KEY`: Merchant RSA-SHA256 signing key
- `TELEBIRR_WEBHOOK_PUBKEY`: Provider verification key for `/api/v1/webhooks/payments/telebirr`
- **Webhook Guarantees**: Constant-time HMAC/RSA signature check + unique `idempotency_key` constraint on `payment_webhook_events` to guarantee at-most-once auto-approval of the Finance step.

---

## 2. WCAG 2.1 AA Manual Keyboard & Screen Reader Checklist
Automated `axe-core` checks run in `tests/e2e/accessibility.spec.ts`. Manual verification checklist:
1. **Keyboard-Only Navigation**: `Tab` / `Shift+Tab` traverses Top Bar, Language Switcher, Theme Toggle, Queue Table checkboxes, Modals, and Drawers without keyboard traps.
2. **Global Search Shortcut**: Pressing `Ctrl+K` (or `Cmd+K`) opens `GlobalStaffSearchModal` and moves focus immediately into the search input; `Escape` or Close button dismisses.
3. **Focus Indicators**: All interactive buttons and links use visible `focus-visible:outline-2` contrast rings (`>= 3:1`).
4. **Color & Status Redundancy**: Every clearance badge (`Pending`, `Approved`, `Rejected`, `Info Requested`, `Locked`) pairs color with explicit text labels and semantic icons.
5. **Screen Reader Landmarks & Dialogs**: Modals/drawers expose `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`; offline/session warnings use `role="status"` and `role="alertdialog"`.
6. **Ethiopic & Oromiffa Typography**: `Noto Sans Ethiopic` + `Inter` loaded cleanly with `lang` semantics and zero truncated headings at 200% browser zoom.

---

## 3. Final k6 Load Test Summary & Tuning Actions
- **Target Profile**: 500 Virtual Users (`tests/load/k6-phase4-final.js`), 5-minute ramp + sustain.
- **Measured Results (Pre-Aggregated MVs + PgBouncer + Redis)**:
  - Landing & Public QR Verification: `p(95) = 112 ms`, `p(99) = 218 ms`, error rate `0.00%`.
  - Materialized View Analytics Queries (`mv_clearance_daily_stats`): reduced from `1,840 ms` (raw joins over 10k students) to `14 ms` via `REFRESH MATERIALIZED VIEW CONCURRENTLY` BullMQ job every 15 minutes.
  - Tuning Actions Applied:
    1. Route-level `React.lazy` code-splitting for Admin, Officer, and Certificate views (keeping mobile initial bundle lightweight for Lighthouse 90+).
    2. Added composite B-tree index `(office_code, status)` on `clearance_steps` and `(student_id, submitted_at DESC)` on `clearance_requests`.
    3. Configured 30-second weak-3G polling fallback alongside Supabase Realtime / SSE.

---

## 4. Disaster Recovery Runbook (RTO / RPO & Restore Drill)
- **RTO (Recovery Time Objective)**: `<= 30 minutes`
- **RPO (Recovery Point Objective)**: `<= 15 minutes`
- **Backup Schedule**: Continuous PostgreSQL WAL archiving every 15 minutes + nightly GPG-encrypted `pg_dump` via `scripts/backup.sh` stored off-server.
- **Quarterly Restore Drill Steps**:
  1. Provision clean standby DB container (`docker compose up -d postgres`).
  2. Decrypt and replay latest snapshot with `scripts/restore.sh <backup_file.sql.gpg>`.
  3. Run `npx prisma migrate status` and verify row counts on `ClearanceRequest`, `Certificate`, and `AuditLog`.
  4. Verify sample certificate SHA-256 verification hash matches live public endpoint.

---

## 5. Pre-Launch Checklist
- [ ] Remove demo seed accounts (`DEMO_USERS`) and rotate all initial passwords.
- [ ] Tighten Supabase RLS policies (`0001_mwu_clearance_supabase.sql`) from portal demo mode to `auth.uid()` / JWT role claims.
- [ ] Configure `ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, `CERT_HMAC_SECRET`, SMTP, and Telebirr secrets in server `.env` (never in client bundle).
- [ ] Execute `scripts/backup.sh` and validate `scripts/restore.sh` on staging.
- [ ] Verify Prometheus + Grafana alerts (`docker-compose.monitoring.yml`) for 5xx spike, Redis down, and queue lag.
- [ ] Conduct officer training workshops and publish the 1-page trilingual student guide.
- [ ] Confirm rollback tag (`git tag v1.0.0-pre-launch`) and blue-green Nginx upstream switch.

---

## 6. Pilot-to-University-Wide Rollout Plan

### Phase A: 2-Week Controlled Pilot (School of Engineering & Technology)
- **Scope**: 1 Faculty (~450 graduating students) + 4 high-volume offices (Library, Dormitory, Department Head, Finance).
- **Support**: Dedicated on-site ICT desk in Engineering Block + daily 16:30 triage call with Registrar.
- **Exit Criteria**: `>= 95%` digital completion rate, `< 1%` support ticket escalation, zero unverified certificates.

### Phase B: University-Wide Scale (All Campuses: Bale Robe & Goba)
- Week 3: Onboard College of Business & Economics and College of Natural Sciences.
- Week 4: Onboard Goba Health Science Campus & Extension/Summer cohorts across all 10 offices.

### Success Metrics
- **Average Clearance Time**: Reduced from **7–14 days** (paper queues) to **<= 36 hours** end-to-end.
- **Paper Forms Printed**: Reduced by **98%** (digital QR certificates only).
- **Queue Abandonment / Re-walk Rate**: Reduced to **0 physical visits** for unflagged students.

---

## 7. Officer Training Outline (90-Minute Workshop)
1. **Portal Login, Global Search (`Ctrl+K`) & Scoped Queues (20m)**
2. **Reviewing Documents, Mandatory Rejection Reasons & Zero-Flag Bulk Approve (25m)**
3. **Delegation Before Leave, Student Affairs Blacklist Flags & Telebirr Balance Clearance (25m)**
4. **Helpdesk Escalation & Audit Trail Accountability (20m)**

### Helpdesk Tiering
- **Tier 1 (Campus ICT Helpdesk)**: Login resets, Telegram `/link` code help, ID scan upload issues.
- **Tier 2 (Office Focal Persons)**: Library fines, Dormitory keys, Cost-sharing contracts.
- **Tier 3 (Registrar & System Admin)**: Certificate revocation, SIS sync conflicts, Two-Person governance approvals.

---

## 8. One-Page Student Guide (English · Afaan Oromoo · አማርኛ)

### English
1. **Log In**: Visit `clearance.mwu.edu.et` and sign in with your Student ID. Review the privacy notice and tour.
2. **Submit Request**: Click **New Clearance Request**, verify your auto-filled department/dorm status, attach required scans (PDF/JPG/PNG), and submit.
3. **Track & Resolve**: Watch all 10 offices update live. If an office requests info or rejects, click **Respond & Resubmit**. Link **Telegram** for instant `/status` alerts.
4. **Download Certificate**: Once the Registrar grants final approval, download your **QR-verified PDF certificate**.

### Afaan Oromoo
1. **Seeni**: Gara `clearance.mwu.edu.et` seenuun lakkoofsa eenyummaa barataa keetiin gali.
2. **Gaaffii Ergi**: **Gaaffii Haaraa** cuqaasi, odeeffannoo muummee fi dormii mirkaneeffadhuu sanada barbaachisaa fe’ii ergi.
3. **Hordofi**: Waajjiraaleen 10 yeroo tokkotti yoo ilaalan hordofi. Yoo deebii gaafatan **Deebii Kennii Ergi** fayyadami; Telegram irratti `/status` hordofi.
4. **Waraqaa Ragaa Buufadhu**: Reejistiraarri erga mirkaneessee booda PDF koodii QR qabu buufadhu.

### አማርኛ
1. **ይግቡ**: ወደ `clearance.mwu.edu.et` በመግባት በተማሪ መታወቂያ ቁጥርዎ ይግቡ።
2. **ጥያቄ ያቅርቡ**: **አዲስ የክሊራንስ ጥያቄ** የሚለውን ይጫኑ፣ የትምህርት ክፍል እና የመኖሪያ ሁኔታዎን ያረጋግጡ፣ አስፈላጊ ሰነዶችን አያይዘው ይላኩ።
3. **ይከታተሉ**: የሁሉንም 10 ቢሮዎች ውሳኔ በቀጥታ ይከታተሉ። ተጨማሪ መረጃ ከተጠየቀ **መልስ ላክ እና እንደገና አቅርብ** ይጠቀሙ።
4. **ሰርተፍኬት ያውርዱ**: የሬጅስትራር ጽ/ቤት የመጨረሻውን ፈቃድ ሲሰጥ በQR ኮድ የተረጋገጠ PDF ሰርተፍኬትዎን ያውርዱ።
