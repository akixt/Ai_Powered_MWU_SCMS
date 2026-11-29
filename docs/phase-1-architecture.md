# MWU-SCMS — Phase 1: Requirements Summary, Assumptions, Architecture & Database Design

## 1. Requirements Summary

Madda Walabu University (Bale Robe, Oromia, Ethiopia) currently executes student clearance on paper forms routed manually across 10 university offices. **MWU-SCMS** replaces this process with a low-bandwidth, mobile-first, trilingual (`English`, `Afaan Oromoo`, `Amharic`), auditable digital clearance platform capable of running reliably on modest on-premise university hardware.

### Core Capabilities
- **Student Self-Service**: Login via Student ID, auto-populated academic profile, document upload (virus-scanned), live stepper tracking across parallel & sequential offices, targeted resubmission on rejection, and downloadable PDF certificate with QR verification.
- **Scoped Office Queues**: Each of the 10 offices (`Library`, `Dormitory`, `Cafeteria`, `Sports & Property Store`, `ICT Directorate`, `Student Discipline`, `Department Head`, `College Dean`, `Finance / Cost-Sharing`, `Registrar`) sees only requests assigned to its office—and for Department Heads / Deans, strictly scoped to their own department or faculty.
- **Configurable Workflow Engine**: Admins define per-clearance-type templates (`Graduation`, `Withdrawal`, `Dismissal`, `Transfer`, `Temporary Leave`) with parallel stages, sequential dependencies, conditional steps (e.g., dormitory/cafeteria checks skipped for non-boarding students), and SLA escalation timers.
- **Public Verification**: Unauthenticated QR/serial verification endpoint for employers, registrars, and external institutions.
- **Immutable Auditability**: Append-only `audit_logs` capturing actor, role, entity state diffs, IP, and timestamp.

---

## 2. Explicit Assumptions & Clarifying Questions

### Stated Assumptions (Proceeding Immediately)
1. **Campus Scope**: MWU operates Bale Robe Main Campus and Goba Health Campus; campus-wide offices exist per campus or centrally, while `Department Head` and `College Dean` are strictly scoped via `officer_assignments`.
2. **Rejection & Resubmission Semantics**: When an office rejects or requests info, the clearance request transitions to `ACTION_REQUIRED`, while other parallel steps in the same stage remain intact. Once the student resubmits, **only the rejecting / info-requesting step** re-enters `PENDING` (already-approved parallel steps are never invalidated).
3. **Conditional Steps**: Non-boarding or extension students without dormitory/cafeteria allocations automatically receive `SKIPPED` status on `DORMITORY`/`CAFETERIA` steps based on `condition_expr` evaluated at submission time.
4. **On-Premise Hosting**: The university hosts via Docker Compose (`Nginx` + `Next.js` + `NestJS` + `PostgreSQL 16` + `Redis 7` + `MinIO` + optional `ClamAV` container) on an Ubuntu 22.04/24.04 LTS server (minimum 4 vCPU, 8 GB RAM).
5. **Ethiopian & Gregorian Dates**: Database stores UTC `TIMESTAMPTZ` internally; UI renders formatted Gregorian dates alongside Ethiopian Calendar (E.C.) labels where helpful for Registrar notices.
6. **SMS Gateway**: Notification worker uses an abstract adapter (`EmailAdapter`, `SmsAdapter`) defaulting to SMTP/Ethio Telecom-compatible REST webhook when credentials are configured, degrading gracefully to in-app + email without blocking workflow transitions.

### Questions for University Stakeholders (Non-Blocking)
1. Should Goba Referral Hospital Campus have separate physical Library/Dormitory/Cafeteria officer queues from Bale Robe Main Campus?
2. Does MWU require 2FA (TOTP) mandatory for `REGISTRAR` and `SUPER_ADMIN`, or optional for all staff?
3. What official institutional crest/seal PNG and signatory title should appear on the PDF clearance certificate?

---

## 3. System Architecture Diagram

```mermaid
flowchart TB
  subgraph Clients["Clients (Mobile-First PWA / Low-Bandwidth 3G)"]
    WEB["Students, Officers, Registrar, Super Admin\nNext.js App Router + next-intl (EN/OM/AM)"]
    PUB["Public Verifier\nQR Scan / Serial Lookup (No Auth)"]
  end

  subgraph Edge["On-Premise Edge"]
    NGX["Nginx Reverse Proxy\nTLS Termination, Gzip/Brotli, Rate Limits, Static Cache"]
  end

  subgraph App["Application Tier (Docker Network)"]
    FE["Next.js 15 Frontend Server\nSSR + PWA + Tailwind CSS"]
    API["NestJS REST API\nRBAC Guards, Zod/Class-Validator DTOs, Workflow Engine"]
    WRK["BullMQ Background Workers\nPDF/QR Generator, ClamAV Scan Hook, SLA Escalation Cron, Email/SMS"]
  end

  subgraph Data["Persistence & Storage Tier"]
    PG[("PostgreSQL 16\nNormalized Schema + Immutable Audit Logs")]
    RD[("Redis 7\nBullMQ Queues, Rate-Limit Counters, Session/Cache")]
    S3[("MinIO S3 Storage\nUploaded Documents & Signed PDF Certificates")]
    AV["ClamAV Daemon\nAttachment Virus Scanning"]
  end

  WEB --> NGX
  PUB --> NGX
  NGX --> FE
  NGX --> API
  FE --> API
  API --> PG
  API --> RD
  API --> S3
  API --> WRK
  WRK --> PG
  WRK --> RD
  WRK --> S3
  WRK --> AV
```

---

## 4. Monorepo Folder Structure

```text
mwu-scms/
├── .github/
│   └── workflows/
│       └── ci.yml                      # Lint, unit/integration tests, Docker build
├── docker/
│   ├── nginx/
│   │   └── default.conf                # TLS, security headers, API/web routing
│   ├── postgres/
│   │   └── init.sql
│   └── docker-compose.yml              # Single-command on-premise stack
├── packages/
│   └── shared/                         # Shared TypeScript enums, error codes, i18n keys
├── apps/
│   ├── api/                            # NestJS Backend API + Workers
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/                 # Guards, decorators, interceptors, audit middleware
│   │   │   ├── modules/
│   │   │   │   ├── auth/               # JWT + refresh cookie, Argon2id, lockout, 2FA
│   │   │   │   ├── users/              # User & CSV bulk student import
│   │   │   │   ├── academics/          # Faculties, departments, academic years
│   │   │   │   ├── offices/            # Offices & scoped officer assignments
│   │   │   │   ├── workflows/          # Configurable templates & step DAGs
│   │   │   │   ├── clearance/          # Requests, parallel/sequential engine, resubmission
│   │   │   │   ├── documents/          # MinIO presigned/streamed uploads + ClamAV hook
│   │   │   │   ├── certificates/       # PDFKit/Playwright PDF + QR + HMAC/Ed25519 verify
│   │   │   │   ├── notifications/      # BullMQ in-app, SMTP email, SMS adapter
│   │   │   │   ├── analytics/          # Bottlenecks, SLA compliance, CSV/PDF reports
│   │   │   │   └── audit/              # Read-only audit log query service
│   │   │   └── workers/                # BullMQ processors (SLA cron, PDF, AV scan)
│   │   └── test/                       # Jest unit & Supertest integration suites
│   └── web/                            # Next.js App Router Frontend (PWA)
│       ├── messages/
│       │   ├── en.json
│       │   ├── om.json
│       │   └── am.json
│       ├── src/
│       │   ├── app/[locale]/
│       │   │   ├── page.tsx            # Public landing page (workflow, offices, FAQ, notices)
│       │   │   ├── verify/             # Public QR / serial certificate verification
│       │   │   ├── login/
│       │   │   ├── student/            # Progress stepper, request form, documents, certificate
│       │   │   ├── officer/            # Scoped queue, filters, bulk approve, review modal
│       │   │   └── admin/              # Users, CSV import, workflow builder, analytics, audit
│       │   ├── components/
│       │   └── lib/
│       └── e2e/                        # Playwright E2E specs
└── docs/
    ├── phase-1-architecture.md
    └── deployment-ubuntu.md
```

---

## 5. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : includes
  permissions ||--o{ role_permissions : defines
  users ||--o| students : "profile for"
  users ||--o{ officer_assignments : "assigned as"
  users ||--o{ refresh_tokens : owns
  users ||--o{ audit_logs : performs

  faculties ||--o{ departments : contains
  faculties ||--o{ students : enrolls
  departments ||--o{ students : majors
  offices ||--o{ officer_assignments : staffs
  faculties ||--o{ officer_assignments : "scopes dean"
  departments ||--o{ officer_assignments : "scopes head"

  clearance_types ||--o{ workflow_templates : configures
  workflow_templates ||--o{ workflow_steps : defines
  offices ||--o{ workflow_steps : "executes at"

  students ||--o{ clearance_requests : submits
  academic_years ||--o{ clearance_requests : "belongs to"
  clearance_types ||--o{ clearance_requests : classifies
  workflow_templates ||--o{ clearance_requests : instantiates

  clearance_requests ||--o{ clearance_steps : tracks
  workflow_steps ||--o{ clearance_steps : spawns
  offices ||--o{ clearance_steps : reviews
  clearance_steps ||--o{ sla_escalations : triggers

  clearance_requests ||--o{ documents : attaches
  clearance_steps ||--o{ documents : "optional proof"
  clearance_requests ||--o{ comments : discusses
  clearance_steps ||--o{ comments : notes
  clearance_requests ||--o{ notifications : emits
  clearance_requests ||--o| certificates : produces
```

---

## 6. Key Architectural Decisions & Trade-offs

1. **Stage-Grouped DAG (`stage_order` integer on `workflow_steps`) vs. Arbitrary Graph Edges**:
   - *Decision*: Steps sharing the same `stage_order` run in **parallel**; stage $N+1$ unlocks only when all non-skipped steps in stage $N$ reach `APPROVED`.
   - *Trade-off*: Covers 100% of university clearance topologies (parallel Stage 1 offices $\rightarrow$ Dept Head $\rightarrow$ Dean $\rightarrow$ Finance $\rightarrow$ Registrar) while keeping admin workflow configuration intuitive and cycle-free.
2. **NestJS Modular Monolith + BullMQ Workers vs. Microservices**:
   - *Decision*: Single NestJS API + Redis-backed worker process.
   - *Trade-off*: Much simpler to deploy, monitor, and back up on a single on-premise university server while keeping clean module boundaries and asynchronous off-loading for PDFs, AV scans, and SLA alerts.
3. **Database-Enforced Audit Immutability**:
   - *Decision*: PostgreSQL `BEFORE UPDATE OR DELETE` trigger on `audit_logs` plus omitted `deleted_at`.
   - *Trade-off*: Even a compromised application query cannot rewrite historical approval trails.
