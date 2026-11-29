# MWU-SCMS — Madda Walabu University Student Clearance Management System

Digital, auditable, mobile-first student clearance platform built for **Madda Walabu University** (Bale Robe & Goba Campuses, Oromia, Ethiopia). Supports **English**, **Afaan Oromoo**, and **Amharic** (`Noto Sans Ethiopic`), parallel and sequential office approvals, ClamAV attachment scanning, and tamper-evident PDF certificates with public QR verification.

---

## Architecture Overview
- **Frontend**: React / Next.js App Router, Tailwind CSS, React Hook Form + Zod, TanStack Query (optimistic updates + 3G retry), Recharts, PWA App Shell (`public/sw.js` + `manifest.json`).
- **Backend**: NestJS REST API + OpenAPI/Swagger (`/api/docs`), BullMQ background workers (PDF/QR rendering, SLA escalations, ClamAV scanning, trilingual email/SMS).
- **Data & Storage**: PostgreSQL 16 (22 normalized tables + append-only `audit_logs` trigger), Redis 7, MinIO S3-compatible object vault, ClamAV antivirus daemon.
- **Reverse Proxy**: Nginx with TLS 1.3, gzip compression, CSP/HSTS headers, rate limiting, and SSE stream support.

## Quick Start (Local Development)
```bash
npm install
npm run dev       # Starts frontend on http://localhost:3000
npm run lint      # TypeScript check (tsc --noEmit)
npm run build     # Production bundle
```

### Demo Accounts (Interactive Preview)
| Role | ID / Username | Password |
| :--- | :--- | :--- |
| Student (Active 6/10) | `MWU/1420/14` | `student123` |
| Student (Completed + Cert) | `MWU/0891/13` | `student123` |
| Library Clearance Officer | `LIB-001` | `officer123` |
| Super Admin | `ADMIN-001` | `admin123` |
| Sample Certificate Serial | `MWU-CERT-2026-8F4A21C` | *(Public Verify — No Login)* |

## API Documentation
When running the NestJS API container (`docker compose up`), interactive OpenAPI/Swagger docs are served at:
- `https://clearance.mwu.edu.et/api/docs`

## Testing
- **E2E & Accessibility (Playwright + axe-core)**: `npx playwright test tests/e2e/`
- **RBAC Authorization (Supertest)**: `npx jest tests/api/rbac-authz.spec.ts`
- **Load Test (500 concurrent users)**: `k6 run tests/load/k6-500vus.js`

## Security Highlights
- Argon2id password hashing, brute-force lockout, optional staff TOTP 2FA, and 15-minute inactivity auto-logout.
- Strict server-side RBAC + department/faculty scope guards (`officer_assignments`).
- AES-256-GCM field-level encryption, HMAC-SHA256 certificate QR tokens, SHA-256 PDF digests, and ClamAV `INSTREAM` attachment scanning.
- Database-enforced append-only `audit_logs` (`BEFORE UPDATE OR DELETE` trigger).

## Documentation Index
- [Phase 1 Architecture & ER Schema](docs/phase-1-architecture.md)
- [On-Premise Ubuntu Deployment Guide](docs/deployment-ubuntu.md)
- [Admin, Officer & Student Manuals + Data Protection Policy](docs/manuals-and-policies.md)
