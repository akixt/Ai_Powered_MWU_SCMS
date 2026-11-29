-- ============================================================================
-- MWU-SCMS Phase 4 Migration: Materialized Views, Integrations & Governance
-- ============================================================================

-- 1. Pre-aggregated Materialized Views for 10,000+ Student Analytics
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_clearance_daily_stats AS
SELECT
  date_trunc('day', cr."submittedAt")::date AS stat_day,
  cr."academicYearId",
  s."facultyId",
  s."departmentId",
  s."programType",
  cr."clearanceTypeId",
  COUNT(*)::int AS total_requests,
  COUNT(*) FILTER (WHERE cr."overallStatus" = 'COMPLETED')::int AS completed_count,
  COUNT(*) FILTER (WHERE cr."overallStatus" = 'REJECTED')::int AS rejected_count,
  COUNT(*) FILTER (WHERE cr."overallStatus" IN ('SUBMITTED', 'IN_PROGRESS', 'ACTION_REQUIRED'))::int AS pending_count,
  ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(cr."completedAt", NOW()) - cr."submittedAt")) / 3600.0)::numeric, 2) AS avg_completion_hours
FROM "ClearanceRequest" cr
JOIN "Student" s ON s.id = cr."studentId"
WHERE cr."deletedAt" IS NULL
GROUP BY 1, 2, 3, 4, 5, 6;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_clearance_daily_pk
ON mv_clearance_daily_stats (stat_day, "academicYearId", "facultyId", "departmentId", "programType", "clearanceTypeId");

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_office_sla_metrics AS
SELECT
  o.id AS office_id,
  o.code AS office_code,
  o."nameEn" AS office_name,
  o."slaHours" AS sla_hours,
  COUNT(*) FILTER (WHERE cs.status = 'PENDING')::int AS pending_count,
  COUNT(*) FILTER (WHERE cs.status = 'APPROVED')::int AS approved_count,
  COUNT(*) FILTER (WHERE cs.status = 'REJECTED')::int AS rejected_count,
  COUNT(*) FILTER (
    WHERE cs."reviewedAt" IS NOT NULL
      AND EXTRACT(EPOCH FROM (cs."reviewedAt" - cs."unlockedAt")) / 3600.0 > o."slaHours"
  )::int AS sla_breaches,
  ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(cs."reviewedAt", NOW()) - cs."unlockedAt")) / 3600.0)::numeric, 2) AS avg_response_hours
FROM "ClearanceStep" cs
JOIN "Office" o ON o.id = cs."officeId"
WHERE cs."unlockedAt" IS NOT NULL
GROUP BY 1, 2, 3, 4;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_office_sla_pk ON mv_office_sla_metrics (office_id);

-- 2. Officer Delegations
CREATE TABLE IF NOT EXISTS officer_delegations (
  id TEXT PRIMARY KEY,
  officer_user_id TEXT NOT NULL,
  delegate_user_id TEXT NOT NULL,
  office_code TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_delegation_dates CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_delegations_active ON officer_delegations (office_code, delegate_user_id, start_date, end_date) WHERE active = TRUE;

-- 3. Student Affairs Blacklist / Blocking Flags
CREATE TABLE IF NOT EXISTS student_flags (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  flagged_by_user_id TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  resolved_by_user_id TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_student_flags_active ON student_flags (student_id) WHERE active = TRUE;

-- 4. Versioned Workflow Templates & Conditional Rules
CREATE TABLE IF NOT EXISTS workflow_templates (
  id TEXT PRIMARY KEY,
  clearance_reason TEXT NOT NULL,
  version INT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  expiry_days INT NOT NULL DEFAULT 90,
  steps_json JSONB NOT NULL,
  created_by_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (clearance_reason, version)
);

-- 5. Adapter Configurations (Encrypted Credentials at Rest)
CREATE TABLE IF NOT EXISTS integration_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  endpoint_url TEXT NOT NULL,
  encrypted_credentials TEXT,
  last_sync_at TIMESTAMPTZ,
  last_sync_status TEXT NOT NULL DEFAULT 'Not Tested',
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sis_sync_conflicts (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  current_value TEXT NOT NULL,
  incoming_value TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  resolved_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Finance Fee Ledger & Idempotent Payment Webhooks
CREATE TABLE IF NOT EXISTS student_fee_ledgers (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  balance_etb NUMERIC(12, 2) NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OUTSTANDING',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL,
  amount_etb NUMERIC(12, 2) NOT NULL,
  signature_verified BOOLEAN NOT NULL,
  payload_hash TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Telegram Bot Linking & SMS Delivery Logs
CREATE TABLE IF NOT EXISTS telegram_links (
  student_id TEXT PRIMARY KEY,
  one_time_code TEXT UNIQUE,
  code_expires_at TIMESTAMPTZ,
  chat_id TEXT UNIQUE,
  preferred_locale TEXT NOT NULL DEFAULT 'en',
  linked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sms_delivery_logs (
  id TEXT PRIMARY KEY,
  recipient_masked TEXT NOT NULL,
  template_code TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Governance: Two-Person Approval & Retention Policy
CREATE TABLE IF NOT EXISTS two_person_approvals (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  summary TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  approved_by_user_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_SECOND_APPROVAL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  executed_at TIMESTAMPTZ,
  CONSTRAINT chk_distinct_approver CHECK (approved_by_user_id IS NULL OR approved_by_user_id <> requested_by_user_id)
);

CREATE TABLE IF NOT EXISTS data_retention_policies (
  id TEXT PRIMARY KEY DEFAULT 'default',
  archive_after_years INT NOT NULL DEFAULT 5,
  anonymize_after_archive BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ,
  archived_records_count INT NOT NULL DEFAULT 0
);
