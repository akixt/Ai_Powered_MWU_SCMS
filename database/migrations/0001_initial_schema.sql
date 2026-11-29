-- ============================================================================
-- MWU-SCMS Initial PostgreSQL Migration (0001_initial_schema.sql)
-- Target Engine: PostgreSQL 16+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------

CREATE TYPE user_status AS ENUM ('ACTIVE', 'INACTIVE', 'LOCKED', 'PENDING_PASSWORD_CHANGE');
CREATE TYPE program_type AS ENUM ('REGULAR', 'EXTENSION', 'SUMMER', 'WEEKEND');
CREATE TYPE student_status AS ENUM ('ACTIVE', 'GRADUATED', 'WITHDRAWN', 'DISMISSED', 'TRANSFERRED', 'ON_LEAVE');
CREATE TYPE office_scope AS ENUM ('CAMPUS_WIDE', 'COLLEGE_SCOPED', 'DEPARTMENT_SCOPED');
CREATE TYPE clearance_request_status AS ENUM ('DRAFT', 'SUBMITTED', 'IN_PROGRESS', 'ACTION_REQUIRED', 'APPROVED_FOR_FINAL', 'COMPLETED', 'CANCELLED');
CREATE TYPE clearance_step_status AS ENUM ('LOCKED', 'PENDING', 'APPROVED', 'REJECTED', 'INFO_REQUESTED', 'SKIPPED');
CREATE TYPE virus_scan_status AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'SCAN_FAILED');
CREATE TYPE notification_channel AS ENUM ('IN_APP', 'EMAIL', 'SMS');
CREATE TYPE notification_status AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'READ');
CREATE TYPE certificate_status AS ENUM ('VALID', 'REVOKED');
CREATE TYPE locale_code AS ENUM ('EN', 'OM', 'AM');

-- ----------------------------------------------------------------------------
-- TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username              VARCHAR(80) NOT NULL,
  email                 VARCHAR(255),
  phone                 VARCHAR(30),
  full_name             VARCHAR(180) NOT NULL,
  password_hash         TEXT NOT NULL,
  must_change_password  BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_secret     TEXT,
  preferred_locale      locale_code NOT NULL DEFAULT 'EN',
  status                user_status NOT NULL DEFAULT 'ACTIVE',
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  last_login_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at            TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_users_username_active ON users (LOWER(username)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_email_active ON users (LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_users_status_deleted ON users (status, deleted_at);

CREATE TABLE roles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(50) NOT NULL UNIQUE,
  name        VARCHAR(100) NOT NULL,
  description TEXT,
  is_system   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(100) NOT NULL UNIQUE,
  resource    VARCHAR(50) NOT NULL,
  action      VARCHAR(50) NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (resource, action)
);

CREATE TABLE role_permissions (
  role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id     UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by UUID,
  UNIQUE (user_id, role_id)
);
CREATE INDEX idx_user_roles_role ON user_roles (role_id);

CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(128) NOT NULL UNIQUE,
  user_agent  VARCHAR(512),
  ip_address  VARCHAR(64),
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_refresh_tokens_lookup ON refresh_tokens (user_id, revoked_at, expires_at);

CREATE TABLE academic_years (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       VARCHAR(30) NOT NULL UNIQUE,
  name       VARCHAR(100) NOT NULL,
  starts_at  DATE NOT NULL,
  ends_at    DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT chk_academic_year_dates CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX uq_single_current_academic_year ON academic_years (is_current) WHERE is_current = TRUE AND deleted_at IS NULL;

CREATE TABLE faculties (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       VARCHAR(30) NOT NULL,
  name_en    VARCHAR(180) NOT NULL,
  name_om    VARCHAR(180),
  name_am    VARCHAR(180),
  campus     VARCHAR(120) NOT NULL DEFAULT 'Bale Robe Main Campus',
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_faculties_code_active ON faculties (UPPER(code)) WHERE deleted_at IS NULL;

CREATE TABLE departments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES faculties(id) ON DELETE RESTRICT,
  code       VARCHAR(30) NOT NULL,
  name_en    VARCHAR(180) NOT NULL,
  name_om    VARCHAR(180),
  name_am    VARCHAR(180),
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_departments_code_active ON departments (UPPER(code)) WHERE deleted_at IS NULL;
CREATE INDEX idx_departments_faculty ON departments (faculty_id, is_active, deleted_at);

CREATE TABLE students (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  student_id_no    VARCHAR(40) NOT NULL,
  faculty_id       UUID NOT NULL REFERENCES faculties(id) ON DELETE RESTRICT,
  department_id    UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  admission_year   INT NOT NULL,
  study_year       INT NOT NULL,
  program_type     program_type NOT NULL DEFAULT 'REGULAR',
  is_dorm_resident BOOLEAN NOT NULL DEFAULT TRUE,
  is_cafe_user     BOOLEAN NOT NULL DEFAULT TRUE,
  status           student_status NOT NULL DEFAULT 'ACTIVE',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at       TIMESTAMPTZ,
  CONSTRAINT chk_study_year_range CHECK (study_year BETWEEN 1 AND 8)
);
CREATE UNIQUE INDEX uq_students_id_no_active ON students (UPPER(student_id_no)) WHERE deleted_at IS NULL;
CREATE INDEX idx_students_faculty_dept ON students (faculty_id, department_id);

CREATE TABLE offices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code              VARCHAR(50) NOT NULL,
  name_en           VARCHAR(180) NOT NULL,
  name_om           VARCHAR(180),
  name_am           VARCHAR(180),
  description_en    TEXT,
  description_om    TEXT,
  description_am    TEXT,
  scope             office_scope NOT NULL DEFAULT 'CAMPUS_WIDE',
  is_final_approver BOOLEAN NOT NULL DEFAULT FALSE,
  contact_email     VARCHAR(255),
  contact_phone     VARCHAR(40),
  building_location VARCHAR(180),
  default_sla_hours INT NOT NULL DEFAULT 48,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_offices_code_active ON offices (UPPER(code)) WHERE deleted_at IS NULL;

CREATE TABLE officer_assignments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  office_id     UUID NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
  faculty_id    UUID REFERENCES faculties(id) ON DELETE RESTRICT,
  department_id UUID REFERENCES departments(id) ON DELETE RESTRICT,
  is_primary    BOOLEAN NOT NULL DEFAULT TRUE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ
);
CREATE INDEX idx_officer_assignments_user ON officer_assignments (user_id, is_active, deleted_at);
CREATE INDEX idx_officer_assignments_scope ON officer_assignments (office_id, faculty_id, department_id) WHERE is_active = TRUE AND deleted_at IS NULL;

CREATE TABLE clearance_types (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code           VARCHAR(50) NOT NULL,
  name_en        VARCHAR(150) NOT NULL,
  name_om        VARCHAR(150),
  name_am        VARCHAR(150),
  description_en TEXT,
  description_om TEXT,
  description_am TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at     TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_clearance_types_code_active ON clearance_types (UPPER(code)) WHERE deleted_at IS NULL;

CREATE TABLE workflow_templates (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_type_id UUID NOT NULL REFERENCES clearance_types(id) ON DELETE RESTRICT,
  version           INT NOT NULL DEFAULT 1,
  name              VARCHAR(180) NOT NULL,
  description       TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  published_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ,
  UNIQUE (clearance_type_id, version)
);
CREATE UNIQUE INDEX uq_active_workflow_per_type ON workflow_templates (clearance_type_id) WHERE is_active = TRUE AND deleted_at IS NULL;

CREATE TABLE workflow_steps (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_template_id UUID NOT NULL REFERENCES workflow_templates(id) ON DELETE CASCADE,
  office_id            UUID NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
  stage_order          INT NOT NULL,
  is_mandatory         BOOLEAN NOT NULL DEFAULT TRUE,
  requires_document    BOOLEAN NOT NULL DEFAULT FALSE,
  allow_bulk_approve   BOOLEAN NOT NULL DEFAULT FALSE,
  sla_hours            INT NOT NULL DEFAULT 48,
  condition_expr       JSONB,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workflow_template_id, office_id),
  CONSTRAINT chk_stage_order_positive CHECK (stage_order >= 1)
);
CREATE INDEX idx_workflow_steps_stage ON workflow_steps (workflow_template_id, stage_order);

CREATE TABLE clearance_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number       VARCHAR(40) NOT NULL UNIQUE,
  student_id           UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  clearance_type_id    UUID NOT NULL REFERENCES clearance_types(id) ON DELETE RESTRICT,
  workflow_template_id UUID NOT NULL REFERENCES workflow_templates(id) ON DELETE RESTRICT,
  academic_year_id     UUID NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  reason_detail        TEXT,
  status               clearance_request_status NOT NULL DEFAULT 'DRAFT',
  current_stage_order  INT NOT NULL DEFAULT 1,
  submitted_at         TIMESTAMPTZ,
  completed_at         TIMESTAMPTZ,
  cancelled_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ
);
CREATE INDEX idx_clearance_requests_student ON clearance_requests (student_id, status, deleted_at);
CREATE INDEX idx_clearance_requests_analytics ON clearance_requests (academic_year_id, clearance_type_id, status);
CREATE INDEX idx_clearance_requests_submitted ON clearance_requests (submitted_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE clearance_steps (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_request_id UUID NOT NULL REFERENCES clearance_requests(id) ON DELETE CASCADE,
  workflow_step_id     UUID NOT NULL REFERENCES workflow_steps(id) ON DELETE RESTRICT,
  office_id            UUID NOT NULL REFERENCES offices(id) ON DELETE RESTRICT,
  stage_order          INT NOT NULL,
  status               clearance_step_status NOT NULL DEFAULT 'LOCKED',
  reviewed_by_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  decision_reason      TEXT,
  unlocked_at          TIMESTAMPTZ,
  sla_due_at           TIMESTAMPTZ,
  escalated_at         TIMESTAMPTZ,
  reviewed_at          TIMESTAMPTZ,
  resubmitted_at       TIMESTAMPTZ,
  version              INT NOT NULL DEFAULT 1,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (clearance_request_id, office_id)
);
CREATE INDEX idx_clearance_steps_officer_queue ON clearance_steps (office_id, status, sla_due_at);
CREATE INDEX idx_clearance_steps_request_stage ON clearance_steps (clearance_request_id, stage_order, status);

CREATE TABLE sla_escalations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_step_id UUID NOT NULL REFERENCES clearance_steps(id) ON DELETE CASCADE,
  level             INT NOT NULL DEFAULT 1,
  notified_user_ids JSONB NOT NULL,
  triggered_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sla_escalations_step ON sla_escalations (clearance_step_id, level);

CREATE TABLE documents (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_request_id UUID NOT NULL REFERENCES clearance_requests(id) ON DELETE CASCADE,
  clearance_step_id    UUID REFERENCES clearance_steps(id) ON DELETE SET NULL,
  uploaded_by_user_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_filename    VARCHAR(255) NOT NULL,
  storage_key          VARCHAR(512) NOT NULL UNIQUE,
  mime_type            VARCHAR(100) NOT NULL,
  size_bytes           INT NOT NULL,
  sha256_checksum      VARCHAR(64) NOT NULL,
  virus_scan_status    virus_scan_status NOT NULL DEFAULT 'PENDING',
  scanned_at           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ,
  CONSTRAINT chk_document_size CHECK (size_bytes > 0 AND size_bytes <= 10485760)
);
CREATE INDEX idx_documents_request ON documents (clearance_request_id, deleted_at);

CREATE TABLE comments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_request_id UUID NOT NULL REFERENCES clearance_requests(id) ON DELETE CASCADE,
  clearance_step_id    UUID REFERENCES clearance_steps(id) ON DELETE SET NULL,
  author_user_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body                 TEXT NOT NULL,
  is_internal_note     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ
);
CREATE INDEX idx_comments_request ON comments (clearance_request_id, created_at);

CREATE TABLE notifications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clearance_request_id UUID REFERENCES clearance_requests(id) ON DELETE SET NULL,
  channel              notification_channel NOT NULL DEFAULT 'IN_APP',
  title                VARCHAR(200) NOT NULL,
  message              TEXT NOT NULL,
  status               notification_status NOT NULL DEFAULT 'QUEUED',
  metadata             JSONB,
  read_at              TIMESTAMPTZ,
  sent_at              TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notifications_user_inbox ON notifications (user_id, read_at, created_at DESC);

CREATE TABLE certificates (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clearance_request_id UUID NOT NULL UNIQUE REFERENCES clearance_requests(id) ON DELETE RESTRICT,
  serial_number        VARCHAR(60) NOT NULL UNIQUE,
  verification_token   VARCHAR(128) NOT NULL UNIQUE,
  digital_signature    TEXT NOT NULL,
  pdf_storage_key      VARCHAR(512) NOT NULL,
  issued_by_user_id    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  issued_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status               certificate_status NOT NULL DEFAULT 'VALID',
  revoked_at           TIMESTAMPTZ,
  revoked_by_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  revocation_reason    TEXT,
  verification_count   INT NOT NULL DEFAULT 0,
  last_verified_at     TIMESTAMPTZ
);
CREATE INDEX idx_certificates_verify ON certificates (serial_number, status);

CREATE TABLE audit_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role    VARCHAR(60),
  action        VARCHAR(100) NOT NULL,
  entity_type   VARCHAR(80) NOT NULL,
  entity_id     VARCHAR(80),
  ip_address    VARCHAR(64),
  user_agent    VARCHAR(512),
  before_state  JSONB,
  after_state   JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_user_id, created_at DESC);
CREATE INDEX idx_audit_logs_action ON audit_logs (action, created_at DESC);

-- Enforce strict append-only immutability on audit_logs at the database level
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is immutable: % operations are prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TABLE announcements (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en     VARCHAR(220) NOT NULL,
  title_om     VARCHAR(220),
  title_am     VARCHAR(220),
  body_en      TEXT NOT NULL,
  body_om      TEXT,
  body_am      TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  expires_at   TIMESTAMPTZ,
  author_id    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at   TIMESTAMPTZ
);
CREATE INDEX idx_announcements_public ON announcements (is_published, published_at DESC, deleted_at);

CREATE TABLE settings (
  key           VARCHAR(100) PRIMARY KEY,
  value         JSONB NOT NULL,
  description   TEXT,
  is_public     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_id UUID
);
