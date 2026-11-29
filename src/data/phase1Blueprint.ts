export type Locale = 'en' | 'om' | 'am';

export interface TableColumn {
  name: string;
  type: string;
  key?: 'PK' | 'FK' | 'UQ' | 'IDX';
  nullable?: boolean;
  note: string;
}

export interface SchemaTable {
  name: string;
  domain: 'Identity & RBAC' | 'Academics & Offices' | 'Workflow Engine' | 'Execution & Docs' | 'Certificates & Audit';
  softDelete: boolean;
  summary: string;
  indexes: string[];
  columns: TableColumn[];
}

export const SCHEMA_TABLES: SchemaTable[] = [
  {
    name: 'users',
    domain: 'Identity & RBAC',
    softDelete: true,
    summary: 'Core authentication account for students, officers, deans, registrar, and admins.',
    indexes: ['uq_users_username_active (LOWER(username))', 'uq_users_email_active (LOWER(email))', 'idx_users_status_deleted'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'gen_random_uuid()' },
      { name: 'username', type: 'VARCHAR(80)', key: 'UQ', note: 'Student ID (MWU/...) or Staff ID' },
      { name: 'email', type: 'VARCHAR(255)', key: 'UQ', nullable: true, note: 'Institutional email' },
      { name: 'full_name', type: 'VARCHAR(180)', note: 'Display name' },
      { name: 'password_hash', type: 'TEXT', note: 'Argon2id hash' },
      { name: 'must_change_password', type: 'BOOLEAN', note: 'First-login forced rotation' },
      { name: 'two_factor_enabled', type: 'BOOLEAN', note: 'Optional TOTP for staff' },
      { name: 'preferred_locale', type: 'locale_code', note: 'EN | OM | AM' },
      { name: 'failed_login_attempts', type: 'INT', note: 'Brute-force lockout counter' },
      { name: 'locked_until', type: 'TIMESTAMPTZ', nullable: true, note: 'Temporary lockout expiry' },
      { name: 'deleted_at', type: 'TIMESTAMPTZ', nullable: true, note: 'Soft-delete timestamp' },
    ],
  },
  {
    name: 'roles',
    domain: 'Identity & RBAC',
    softDelete: false,
    summary: 'System and institutional roles enforced by NestJS RBAC guards.',
    indexes: ['roles_code_key (code)'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(50)', key: 'UQ', note: 'STUDENT, CLEARANCE_OFFICER, DEPARTMENT_HEAD, COLLEGE_DEAN, REGISTRAR, SUPER_ADMIN' },
      { name: 'name', type: 'VARCHAR(100)', note: 'Human-readable role title' },
      { name: 'is_system', type: 'BOOLEAN', note: 'Protects built-in roles from deletion' },
    ],
  },
  {
    name: 'permissions',
    domain: 'Identity & RBAC',
    softDelete: false,
    summary: 'Fine-grained resource:action capability definitions.',
    indexes: ['permissions_code_key (code)', 'permissions_resource_action_key'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(100)', key: 'UQ', note: 'e.g. clearance:review, certificate:issue' },
      { name: 'resource', type: 'VARCHAR(50)', note: 'Domain resource' },
      { name: 'action', type: 'VARCHAR(50)', note: 'Allowed action' },
    ],
  },
  {
    name: 'role_permissions',
    domain: 'Identity & RBAC',
    softDelete: false,
    summary: 'Many-to-many mapping between roles and permissions.',
    indexes: ['PRIMARY KEY (role_id, permission_id)'],
    columns: [
      { name: 'role_id', type: 'UUID', key: 'PK', note: 'FK -> roles.id' },
      { name: 'permission_id', type: 'UUID', key: 'PK', note: 'FK -> permissions.id' },
      { name: 'assigned_at', type: 'TIMESTAMPTZ', note: 'Assignment timestamp' },
    ],
  },
  {
    name: 'user_roles',
    domain: 'Identity & RBAC',
    softDelete: false,
    summary: 'Assigns one or more roles to a user account.',
    indexes: ['UNIQUE (user_id, role_id)', 'idx_user_roles_role'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'user_id', type: 'UUID', key: 'FK', note: 'FK -> users.id' },
      { name: 'role_id', type: 'UUID', key: 'FK', note: 'FK -> roles.id' },
      { name: 'assigned_by', type: 'UUID', nullable: true, note: 'Admin user ID' },
    ],
  },
  {
    name: 'refresh_tokens',
    domain: 'Identity & RBAC',
    softDelete: false,
    summary: 'Hashed httpOnly refresh token sessions supporting revocation and rotation.',
    indexes: ['refresh_tokens_token_hash_key', 'idx_refresh_tokens_lookup'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'user_id', type: 'UUID', key: 'FK', note: 'FK -> users.id' },
      { name: 'token_hash', type: 'VARCHAR(128)', key: 'UQ', note: 'SHA-256 of opaque refresh token' },
      { name: 'expires_at', type: 'TIMESTAMPTZ', note: 'Session expiration' },
      { name: 'revoked_at', type: 'TIMESTAMPTZ', nullable: true, note: 'Explicit logout/rotation timestamp' },
    ],
  },
  {
    name: 'academic_years',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'University academic calendar periods; enforces single active year.',
    indexes: ['uq_single_current_academic_year (WHERE is_current = TRUE)'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(30)', key: 'UQ', note: 'e.g. 2025/2026' },
      { name: 'name', type: 'VARCHAR(100)', note: 'Display label with E.C. reference' },
      { name: 'starts_at', type: 'DATE', note: 'Start date' },
      { name: 'ends_at', type: 'DATE', note: 'End date (CHECK ends_at > starts_at)' },
      { name: 'is_current', type: 'BOOLEAN', note: 'Active academic year flag' },
    ],
  },
  {
    name: 'faculties',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'MWU colleges and schools across Bale Robe and Goba campuses.',
    indexes: ['uq_faculties_code_active (UPPER(code))'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(30)', key: 'UQ', note: 'SET, CNCS, CBE, CANR, CMHS' },
      { name: 'name_en', type: 'VARCHAR(180)', note: 'English faculty name' },
      { name: 'name_om', type: 'VARCHAR(180)', nullable: true, note: 'Afaan Oromoo faculty name' },
      { name: 'name_am', type: 'VARCHAR(180)', nullable: true, note: 'Amharic faculty name' },
      { name: 'campus', type: 'VARCHAR(120)', note: 'Campus location' },
    ],
  },
  {
    name: 'departments',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'Academic departments belonging to a faculty/college.',
    indexes: ['uq_departments_code_active', 'idx_departments_faculty'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'faculty_id', type: 'UUID', key: 'FK', note: 'FK -> faculties.id' },
      { name: 'code', type: 'VARCHAR(30)', key: 'UQ', note: 'CSE, CVE, ACCT, PH, ...' },
      { name: 'name_en', type: 'VARCHAR(180)', note: 'English department name' },
      { name: 'name_om', type: 'VARCHAR(180)', nullable: true, note: 'Afaan Oromoo name' },
      { name: 'name_am', type: 'VARCHAR(180)', nullable: true, note: 'Amharic name' },
    ],
  },
  {
    name: 'students',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'Academic enrollment profile used to auto-fill requests and evaluate conditional steps.',
    indexes: ['uq_students_id_no_active', 'idx_students_faculty_dept'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'user_id', type: 'UUID', key: 'FK', note: '1:1 FK -> users.id' },
      { name: 'student_id_no', type: 'VARCHAR(40)', key: 'UQ', note: 'e.g. MWU/1420/14' },
      { name: 'faculty_id', type: 'UUID', key: 'FK', note: 'FK -> faculties.id' },
      { name: 'department_id', type: 'UUID', key: 'FK', note: 'FK -> departments.id' },
      { name: 'program_type', type: 'program_type', note: 'REGULAR | EXTENSION | SUMMER | WEEKEND' },
      { name: 'is_dorm_resident', type: 'BOOLEAN', note: 'Controls Dormitory step applicability' },
      { name: 'is_cafe_user', type: 'BOOLEAN', note: 'Controls Cafeteria step applicability' },
      { name: 'status', type: 'student_status', note: 'ACTIVE | GRADUATED | WITHDRAWN | ...' },
    ],
  },
  {
    name: 'offices',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'The 10 clearance offices with trilingual names, building info, and scoping rules.',
    indexes: ['uq_offices_code_active'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(50)', key: 'UQ', note: 'LIBRARY, DORMITORY, REGISTRAR, ...' },
      { name: 'name_en', type: 'VARCHAR(180)', note: 'English office title' },
      { name: 'name_om', type: 'VARCHAR(180)', nullable: true, note: 'Afaan Oromoo office title' },
      { name: 'name_am', type: 'VARCHAR(180)', nullable: true, note: 'Amharic office title' },
      { name: 'scope', type: 'office_scope', note: 'CAMPUS_WIDE | COLLEGE_SCOPED | DEPARTMENT_SCOPED' },
      { name: 'is_final_approver', type: 'BOOLEAN', note: 'True for Office of the Registrar' },
      { name: 'default_sla_hours', type: 'INT', note: 'Default SLA window (24–48h)' },
    ],
  },
  {
    name: 'officer_assignments',
    domain: 'Academics & Offices',
    softDelete: true,
    summary: 'Binds staff users to an office and optional faculty/department scope for strict queue isolation.',
    indexes: ['idx_officer_assignments_user', 'idx_officer_assignments_scope'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'user_id', type: 'UUID', key: 'FK', note: 'FK -> users.id' },
      { name: 'office_id', type: 'UUID', key: 'FK', note: 'FK -> offices.id' },
      { name: 'faculty_id', type: 'UUID', key: 'FK', nullable: true, note: 'Scopes College Dean' },
      { name: 'department_id', type: 'UUID', key: 'FK', nullable: true, note: 'Scopes Department Head' },
      { name: 'is_active', type: 'BOOLEAN', note: 'Active assignment toggle' },
    ],
  },
  {
    name: 'clearance_types',
    domain: 'Workflow Engine',
    softDelete: true,
    summary: 'Configurable clearance reasons (Graduation, Withdrawal, Dismissal, Transfer, Temporary Leave).',
    indexes: ['uq_clearance_types_code_active'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'code', type: 'VARCHAR(50)', key: 'UQ', note: 'GRADUATION, WITHDRAWAL, ...' },
      { name: 'name_en', type: 'VARCHAR(150)', note: 'English label' },
      { name: 'name_om', type: 'VARCHAR(150)', nullable: true, note: 'Afaan Oromoo label' },
      { name: 'name_am', type: 'VARCHAR(150)', nullable: true, note: 'Amharic label' },
    ],
  },
  {
    name: 'workflow_templates',
    domain: 'Workflow Engine',
    softDelete: true,
    summary: 'Versioned workflow definitions per clearance type so in-flight requests remain consistent.',
    indexes: ['UNIQUE (clearance_type_id, version)', 'uq_active_workflow_per_type'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'clearance_type_id', type: 'UUID', key: 'FK', note: 'FK -> clearance_types.id' },
      { name: 'version', type: 'INT', note: 'Monotonic template version' },
      { name: 'name', type: 'VARCHAR(180)', note: 'Template name' },
      { name: 'is_active', type: 'BOOLEAN', note: 'One active template per clearance type' },
    ],
  },
  {
    name: 'workflow_steps',
    domain: 'Workflow Engine',
    softDelete: false,
    summary: 'Stage-grouped parallel/sequential rules, SLA hours, document requirements, and conditions.',
    indexes: ['UNIQUE (workflow_template_id, office_id)', 'idx_workflow_steps_stage'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'workflow_template_id', type: 'UUID', key: 'FK', note: 'FK -> workflow_templates.id' },
      { name: 'office_id', type: 'UUID', key: 'FK', note: 'FK -> offices.id' },
      { name: 'stage_order', type: 'INT', note: 'Same stage_order = parallel; next stage waits' },
      { name: 'requires_document', type: 'BOOLEAN', note: 'Enforces supporting attachment' },
      { name: 'allow_bulk_approve', type: 'BOOLEAN', note: 'Permits batch officer approval' },
      { name: 'sla_hours', type: 'INT', note: 'Step SLA deadline in hours' },
      { name: 'condition_expr', type: 'JSONB', nullable: true, note: 'e.g. {"field":"isDormResident","equals":true}' },
    ],
  },
  {
    name: 'clearance_requests',
    domain: 'Execution & Docs',
    softDelete: true,
    summary: 'Student clearance request lifecycle anchored to a snapshot workflow template version.',
    indexes: ['clearance_requests_request_number_key', 'idx_clearance_requests_student', 'idx_clearance_requests_analytics'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'request_number', type: 'VARCHAR(40)', key: 'UQ', note: 'MWU-CLR-2026-000142' },
      { name: 'student_id', type: 'UUID', key: 'FK', note: 'FK -> students.id' },
      { name: 'clearance_type_id', type: 'UUID', key: 'FK', note: 'FK -> clearance_types.id' },
      { name: 'workflow_template_id', type: 'UUID', key: 'FK', note: 'Pinned template version' },
      { name: 'academic_year_id', type: 'UUID', key: 'FK', note: 'FK -> academic_years.id' },
      { name: 'status', type: 'clearance_request_status', note: 'DRAFT -> IN_PROGRESS -> COMPLETED' },
      { name: 'current_stage_order', type: 'INT', note: 'Active stage index' },
    ],
  },
  {
    name: 'clearance_steps',
    domain: 'Execution & Docs',
    softDelete: false,
    summary: 'Per-request office decision state with optimistic locking and SLA escalation tracking.',
    indexes: ['UNIQUE (clearance_request_id, office_id)', 'idx_clearance_steps_officer_queue'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'clearance_request_id', type: 'UUID', key: 'FK', note: 'FK -> clearance_requests.id' },
      { name: 'workflow_step_id', type: 'UUID', key: 'FK', note: 'FK -> workflow_steps.id' },
      { name: 'office_id', type: 'UUID', key: 'FK', note: 'FK -> offices.id' },
      { name: 'stage_order', type: 'INT', note: 'Copied from template' },
      { name: 'status', type: 'clearance_step_status', note: 'LOCKED | PENDING | APPROVED | REJECTED | INFO_REQUESTED | SKIPPED' },
      { name: 'reviewed_by_user_id', type: 'UUID', key: 'FK', nullable: true, note: 'Approving/rejecting officer' },
      { name: 'decision_reason', type: 'TEXT', nullable: true, note: 'Mandatory on rejection/info request' },
      { name: 'sla_due_at', type: 'TIMESTAMPTZ', nullable: true, note: 'Computed on unlock' },
      { name: 'version', type: 'INT', note: 'Optimistic lock counter' },
    ],
  },
  {
    name: 'documents',
    domain: 'Execution & Docs',
    softDelete: true,
    summary: 'Uploaded supporting PDF/JPG/PNG files stored in MinIO with SHA-256 & ClamAV scan state.',
    indexes: ['documents_storage_key_key', 'idx_documents_request'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'clearance_request_id', type: 'UUID', key: 'FK', note: 'FK -> clearance_requests.id' },
      { name: 'clearance_step_id', type: 'UUID', key: 'FK', nullable: true, note: 'Optional step-targeted proof' },
      { name: 'storage_key', type: 'VARCHAR(512)', key: 'UQ', note: 'Random UUID object key (never executable)' },
      { name: 'mime_type', type: 'VARCHAR(100)', note: 'Validated magic-byte MIME' },
      { name: 'size_bytes', type: 'INT', note: 'CHECK <= 10 MB' },
      { name: 'virus_scan_status', type: 'virus_scan_status', note: 'PENDING | CLEAN | INFECTED' },
    ],
  },
  {
    name: 'comments',
    domain: 'Execution & Docs',
    softDelete: true,
    summary: 'Threaded student-officer clarifications and internal officer-only notes.',
    indexes: ['idx_comments_request'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'clearance_request_id', type: 'UUID', key: 'FK', note: 'FK -> clearance_requests.id' },
      { name: 'clearance_step_id', type: 'UUID', key: 'FK', nullable: true, note: 'Optional office step context' },
      { name: 'author_user_id', type: 'UUID', key: 'FK', note: 'FK -> users.id' },
      { name: 'body', type: 'TEXT', note: 'Comment message' },
      { name: 'is_internal_note', type: 'BOOLEAN', note: 'Hidden from student if true' },
    ],
  },
  {
    name: 'notifications',
    domain: 'Execution & Docs',
    softDelete: false,
    summary: 'In-app, email, and SMS notification ledger processed by BullMQ workers.',
    indexes: ['idx_notifications_user_inbox'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'user_id', type: 'UUID', key: 'FK', note: 'Recipient user' },
      { name: 'clearance_request_id', type: 'UUID', key: 'FK', nullable: true, note: 'Related clearance request' },
      { name: 'channel', type: 'notification_channel', note: 'IN_APP | EMAIL | SMS' },
      { name: 'status', type: 'notification_status', note: 'QUEUED | SENT | DELIVERED | FAILED | READ' },
      { name: 'read_at', type: 'TIMESTAMPTZ', nullable: true, note: 'Read receipt' },
    ],
  },
  {
    name: 'certificates',
    domain: 'Certificates & Audit',
    softDelete: false,
    summary: 'Digitally signed PDF clearance certificate issued solely by the Registrar upon full approval.',
    indexes: ['certificates_serial_number_key', 'certificates_verification_token_key', 'idx_certificates_verify'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'clearance_request_id', type: 'UUID', key: 'UQ', note: '1:1 FK -> clearance_requests.id' },
      { name: 'serial_number', type: 'VARCHAR(60)', key: 'UQ', note: 'MWU-CERT-2026-8F4A21C' },
      { name: 'verification_token', type: 'VARCHAR(128)', key: 'UQ', note: 'QR URL lookup token' },
      { name: 'digital_signature', type: 'TEXT', note: 'Ed25519 / HMAC-SHA256 signature' },
      { name: 'status', type: 'certificate_status', note: 'VALID | REVOKED' },
      { name: 'verification_count', type: 'INT', note: 'Public QR scan counter' },
    ],
  },
  {
    name: 'audit_logs',
    domain: 'Certificates & Audit',
    softDelete: false,
    summary: 'Append-only immutable security & compliance log protected by PostgreSQL BEFORE UPDATE/DELETE trigger.',
    indexes: ['idx_audit_logs_entity', 'idx_audit_logs_actor', 'idx_audit_logs_action'],
    columns: [
      { name: 'id', type: 'UUID', key: 'PK', note: 'Primary key' },
      { name: 'actor_user_id', type: 'UUID', key: 'FK', nullable: true, note: 'FK -> users.id' },
      { name: 'actor_role', type: 'VARCHAR(60)', nullable: true, note: 'Role snapshot at execution' },
      { name: 'action', type: 'VARCHAR(100)', note: 'CLEARANCE_STEP_APPROVED, CERTIFICATE_ISSUED, ...' },
      { name: 'entity_type', type: 'VARCHAR(80)', note: 'Target model name' },
      { name: 'entity_id', type: 'VARCHAR(80)', nullable: true, note: 'Target record UUID' },
      { name: 'ip_address', type: 'VARCHAR(64)', nullable: true, note: 'Client IP' },
      { name: 'before_state', type: 'JSONB', nullable: true, note: 'Prior state snapshot' },
      { name: 'after_state', type: 'JSONB', nullable: true, note: 'Post state snapshot' },
      { name: 'created_at', type: 'TIMESTAMPTZ', note: 'Immutable timestamp' },
    ],
  },
];

export interface WorkflowNodeBlueprint {
  officeCode: string;
  name: Record<Locale, string>;
  stage: number;
  scope: string;
  slaHours: number;
  conditional?: 'dorm' | 'cafe';
  omittedFor?: string[];
  docRequiredFor?: string[];
}

export const WORKFLOW_NODES: WorkflowNodeBlueprint[] = [
  {
    officeCode: 'LIBRARY',
    name: { en: 'Main & Branch Library', om: 'Mana Kitaabaa Guddaa', am: 'ዋናው ቤተ-መጻሕፍት' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 24,
  },
  {
    officeCode: 'DORMITORY',
    name: { en: 'Dormitory & Student Services', om: 'Tajaajila Dormii', am: 'የመኖሪያ ቤት አገልግሎት' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 24,
    conditional: 'dorm',
  },
  {
    officeCode: 'CAFETERIA',
    name: { en: 'Student Cafeteria Services', om: 'Tajaajila Kaafeeteeriyaa', am: 'የካፌቴሪያ አገልግሎት' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 24,
    conditional: 'cafe',
  },
  {
    officeCode: 'SPORTS_STORE',
    name: { en: 'Sports & Property Store', om: 'Istoorkii Ispoortii fi Qabeenyaa', am: 'የስፖርት እና ንብረት ክፍል' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 36,
  },
  {
    officeCode: 'ICT',
    name: { en: 'ICT Directorate', om: 'Daayirektoreetii ICT', am: 'የአይሲቲ ዳይሬክቶሬት' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 24,
  },
  {
    officeCode: 'DISCIPLINE',
    name: { en: 'Student Discipline & Affairs', om: 'Naamusaa fi Dhimma Barattootaa', am: 'የተማሪዎች ዲሲፕሊን' },
    stage: 1,
    scope: 'Campus-wide',
    slaHours: 48,
  },
  {
    officeCode: 'DEPT_HEAD',
    name: { en: 'Department Head', om: 'Hogganaa Muummee', am: 'የትምህርት ክፍል ኃላፊ' },
    stage: 2,
    scope: 'Department-scoped',
    slaHours: 48,
    docRequiredFor: ['TRANSFER', 'TEMPORARY_LEAVE'],
  },
  {
    officeCode: 'COLLEGE_DEAN',
    name: { en: 'College / School Dean', om: 'Diinii Kolleejjii', am: 'የኮሌጅ ዲን' },
    stage: 3,
    scope: 'College-scoped',
    slaHours: 48,
    omittedFor: ['TEMPORARY_LEAVE'],
  },
  {
    officeCode: 'FINANCE',
    name: { en: 'Finance & Cost-Sharing', om: 'Waajjira Faayinaansii', am: 'ፋይናንስ እና የወጪ መጋራት' },
    stage: 4,
    scope: 'Campus-wide',
    slaHours: 48,
    docRequiredFor: ['GRADUATION'],
  },
  {
    officeCode: 'REGISTRAR',
    name: { en: 'Office of the Registrar', om: 'Waajjira Reejistiraaraa', am: 'የሬጅስትራር ጽ/ቤት' },
    stage: 5,
    scope: 'Final Certificate Issuer',
    slaHours: 48,
  },
];

export const TRANSLATIONS: Record<
  Locale,
  {
    brand: string;
    subtitle: string;
    navOverview: string;
    navArch: string;
    navSchema: string;
    navWorkflow: string;
    phaseAction: string;
    heroTitle: string;
    heroDesc: string;
  }
> = {
  en: {
    brand: 'MWU-SCMS',
    subtitle: 'Madda Walabu University · Bale Robe, Oromia',
    navOverview: 'Requirements',
    navArch: 'Architecture',
    navSchema: 'ER Schema',
    navWorkflow: 'Workflow DAG',
    phaseAction: 'Phase 1 Blueprint',
    heroTitle: 'Student Clearance Management System Architecture',
    heroDesc:
      'Phase 1 foundation covering requirements, operational assumptions for low-bandwidth mobile access, Dockerized NestJS/Next.js architecture, and a normalized 22-table PostgreSQL schema.',
  },
  om: {
    brand: 'MWU-SCMS',
    subtitle: 'Yuunivarsiitii Madda Walaabuu · Roobee Baalee, Oromiyaa',
    navOverview: 'Ulaagaalee',
    navArch: 'Caasaa Sirnaa',
    navSchema: 'Kuusaa Deetaa',
    navWorkflow: 'Adeemsa Hojii',
    phaseAction: 'Karoora Marsaa 1',
    heroTitle: 'Caasaa Sirna Bulchiinsa Qulqullina Barattootaa',
    heroDesc:
      'Bu’uura marsaa jalqabaa: xiinxala fedhii, tilmaamota hojii bilbilaa fi interneetii suuta’aaf qophaa’e, caasaa NestJS/Next.js fi kuusaa deetaa PostgreSQL.',
  },
  am: {
    brand: 'MWU-SCMS',
    subtitle: 'መዳ ወላቡ ዩኒቨርሲቲ · ባሌ ሮቤ፣ ኦሮሚያ',
    navOverview: 'መስፈርቶች',
    navArch: 'የስርዓት አወቃቀር',
    navSchema: 'ዳታቤዝ ንድፍ',
    navWorkflow: 'የሥራ ፍሰት',
    phaseAction: 'ምዕራፍ 1 ንድፍ',
    heroTitle: 'የተማሪዎች ዲጂታል ክሊራንስ አስተዳደር ስርዓት ንድፍ',
    heroDesc:
      'የመጀመሪያው ምዕራፍ መሠረት፡ የስርዓት መስፈርቶች፣ ለዝቅተኛ ኢንተርኔት እና ሞባይል የተዘጋጀ አወቃቀር፣ እንዲሁም የተሟላ የPostgreSQL ዳታቤዝ ንድፍ።',
  },
};
