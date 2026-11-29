-- ============================================================================
-- MWU Clearance (MWU-SCMS) — Supabase PostgreSQL Schema, RLS, Storage & Seed
-- Run this script once in the Supabase SQL Editor (Project: nmeafhxijpbsjjvhyjgk)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Offices Reference Table
CREATE TABLE IF NOT EXISTS public.offices (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name_en TEXT NOT NULL,
  name_om TEXT NOT NULL,
  name_am TEXT NOT NULL,
  building TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  sla_hours INT NOT NULL DEFAULT 24,
  stage_order INT NOT NULL DEFAULT 1
);

-- 2. Clearance Requests
CREATE TABLE IF NOT EXISTS public.clearance_requests (
  id TEXT PRIMARY KEY,
  request_number TEXT UNIQUE NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2025/2026',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  overall_status TEXT NOT NULL DEFAULT 'In Progress',
  certificate_serial TEXT
);
CREATE INDEX IF NOT EXISTS idx_clr_req_student ON public.clearance_requests (student_id, submitted_at DESC);

-- 3. Clearance Steps (10 per request)
CREATE TABLE IF NOT EXISTS public.clearance_steps (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES public.clearance_requests(id) ON DELETE CASCADE,
  office_id TEXT NOT NULL REFERENCES public.offices(id),
  office_code TEXT NOT NULL,
  stage_order INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Locked',
  reviewer_name TEXT,
  reviewed_at TIMESTAMPTZ,
  comment TEXT,
  resubmitted_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_clr_steps_req ON public.clearance_steps (request_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_clr_steps_office ON public.clearance_steps (office_code, status);

-- 4. Uploaded Supporting Documents
CREATE TABLE IF NOT EXISTS public.clearance_documents (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES public.clearance_requests(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  size_bytes INT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  request_id TEXT,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Issued Certificates (Public Verification)
CREATE TABLE IF NOT EXISTS public.certificates (
  serial_number TEXT PRIMARY KEY,
  verification_token TEXT UNIQUE NOT NULL,
  request_number TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  program TEXT NOT NULL,
  faculty TEXT NOT NULL,
  reason TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Valid',
  revocation_reason TEXT,
  verification_hash TEXT NOT NULL
);

-- 7. Public Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title_en TEXT NOT NULL,
  title_om TEXT NOT NULL,
  title_am TEXT NOT NULL,
  body_en TEXT NOT NULL,
  body_om TEXT NOT NULL,
  body_am TEXT NOT NULL,
  date_label TEXT NOT NULL,
  category TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '0.0.0.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs table is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON public.audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- 9. Enable Row-Level Security & Policies
ALTER TABLE public.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clearance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clearance_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clearance_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read policies for directory, announcements & certificate verification
DROP POLICY IF EXISTS "Public read offices" ON public.offices;
CREATE POLICY "Public read offices" ON public.offices FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read announcements" ON public.announcements;
CREATE POLICY "Public read announcements" ON public.announcements FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read certificates" ON public.certificates;
CREATE POLICY "Public read certificates" ON public.certificates FOR SELECT USING (true);

-- Demo/MVP policies for authenticated or portal sessions (tighten with auth.uid() JWT claims in production)
DROP POLICY IF EXISTS "Portal rw requests" ON public.clearance_requests;
CREATE POLICY "Portal rw requests" ON public.clearance_requests FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal rw steps" ON public.clearance_steps;
CREATE POLICY "Portal rw steps" ON public.clearance_steps FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal rw docs" ON public.clearance_documents;
CREATE POLICY "Portal rw docs" ON public.clearance_documents FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal rw notifications" ON public.notifications;
CREATE POLICY "Portal rw notifications" ON public.notifications FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal rw certificates" ON public.certificates;
CREATE POLICY "Portal rw certificates" ON public.certificates FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal rw announcements" ON public.announcements;
CREATE POLICY "Portal rw announcements" ON public.announcements FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Portal insert audit" ON public.audit_logs;
CREATE POLICY "Portal insert audit" ON public.audit_logs FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Portal read audit" ON public.audit_logs;
CREATE POLICY "Portal read audit" ON public.audit_logs FOR SELECT USING (true);

-- 10. Realtime Publication
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.clearance_requests;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.clearance_steps;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.certificates;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 11. Storage Bucket & Policies for Supporting Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('clearance-documents', 'clearance-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Portal storage objects" ON storage.objects;
CREATE POLICY "Portal storage objects"
ON storage.objects FOR ALL
USING (bucket_id = 'clearance-documents')
WITH CHECK (bucket_id = 'clearance-documents');

-- 12. Seed Reference Offices & Initial Demo Records
INSERT INTO public.offices (id, code, name_en, name_om, name_am, building, email, phone, sla_hours, stage_order)
VALUES
  ('off-lib', 'LIBRARY', 'Main & Branch Library', 'Mana Kitaabaa Guddaa', 'ዋናው ቤተ-መጻሕፍት', 'Central Library, Ground Floor', 'library.clearance@mwu.edu.et', '+251 22 665 2104', 24, 1),
  ('off-dorm', 'DORMITORY', 'Dormitory Services', 'Tajaajila Dormii', 'የመኖሪያ ቤት አገልግሎት', 'Student Services Block B', 'dormitory@mwu.edu.et', '+251 22 665 2118', 24, 1),
  ('off-cafe', 'CAFETERIA', 'Student Cafeteria', 'Kaafeeteeriyaa Barattootaa', 'የተማሪዎች ካፌቴሪያ', 'Main Dining Hall Office', 'cafeteria@mwu.edu.et', '+251 22 665 2122', 24, 1),
  ('off-prop', 'PROPERTY_STORE', 'Property & Sports Store', 'Istoorkii Qabeenyaa fi Ispoortii', 'የንብረት እና ስፖርት ክፍል', 'Gymnasium & General Store Rm 04', 'property.store@mwu.edu.et', '+251 22 665 2135', 36, 1),
  ('off-ict', 'ICT', 'ICT Directorate', 'Daayirektoreetii ICT', 'የአይሲቲ ዳይሬክቶሬት', 'ICT Center, Room 102', 'ict.support@mwu.edu.et', '+251 22 665 2140', 24, 1),
  ('off-affairs', 'STUDENT_AFFAIRS', 'Student Affairs & Discipline', 'Dhimma Barattootaa fi Naamusa', 'የተማሪዎች ጉዳይ እና ዲሲፕሊን', 'Dean of Students Office, Rm 12', 'student.affairs@mwu.edu.et', '+251 22 665 2151', 48, 1),
  ('off-dept', 'DEPARTMENT', 'Department Head', 'Hogganaa Muummee', 'የትምህርት ክፍል ኃላፊ', 'Respective Academic Department', 'departments@mwu.edu.et', '+251 22 665 2160', 48, 2),
  ('off-dean', 'COLLEGE_DEAN', 'College / School Dean', 'Diinii Kolleejjii', 'የኮሌጅ ዲን ጽ/ቤት', 'College Administration Wing', 'deans@mwu.edu.et', '+251 22 665 2175', 48, 3),
  ('off-fin', 'FINANCE', 'Finance & Cost-Sharing', 'Waajjira Faayinaansii', 'ፋይናንስ እና የወጪ መጋራት', 'Admin Building, 1st Floor', 'finance.clearance@mwu.edu.et', '+251 22 665 2188', 48, 4),
  ('off-reg', 'REGISTRAR', 'Office of the Registrar', 'Waajjira Reejistiraaraa', 'የሬጅስትራር ጽ/ቤት', 'Admin Building, Ground Floor', 'registrar@mwu.edu.et', '+251 22 665 2199', 48, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.certificates (serial_number, verification_token, request_number, student_id, student_name, program, faculty, reason, issued_at, issued_by, status, verification_hash)
VALUES
  ('MWU-CERT-2026-8F4A21C', 'hmac-mwu-cert-2026-8f4a21c', 'MWU-CLR-2026-00089', 'MWU/0891/13', 'Bontu Tadesse', 'B.Sc. in Accounting & Finance (Regular)', 'College of Business & Economics', 'Graduation', '2026-06-09T11:30:00Z', 'Dr. Chaltu Tadesse, University Registrar', 'Valid', 'sha256:9f84c2e1b7a0...e41d'),
  ('MWU-CERT-2025-3C9B10E', 'hmac-mwu-cert-2025-3c9b10e', 'MWU-CLR-2025-00078', 'MWU/1420/14', 'Gemechu Kebede', 'B.Sc. in Computer Science (Regular)', 'School of Engineering & Technology', 'Temporary Leave', '2025-02-04T16:40:00Z', 'Dr. Chaltu Tadesse, University Registrar', 'Valid', 'sha256:4a12b8f3c9d0...71b9')
ON CONFLICT (serial_number) DO NOTHING;

INSERT INTO public.clearance_requests (id, request_number, student_id, student_name, reason, academic_year, submitted_at, updated_at, overall_status, certificate_serial)
VALUES
  ('req-active-1', 'MWU-CLR-2026-00142', 'MWU/1420/14', 'Gemechu Kebede', 'Graduation', '2025/2026', '2026-06-14T09:15:00Z', '2026-06-16T14:20:00Z', 'Action Required', NULL),
  ('req-bontu-1', 'MWU-CLR-2026-00089', 'MWU/0891/13', 'Bontu Tadesse', 'Graduation', '2025/2026', '2026-06-05T10:00:00Z', '2026-06-09T11:30:00Z', 'Completed', 'MWU-CERT-2026-8F4A21C')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.clearance_steps (id, request_id, office_id, office_code, stage_order, status, reviewer_name, reviewed_at, comment)
VALUES
  ('stp-1', 'req-active-1', 'off-lib', 'LIBRARY', 1, 'Rejected', 'Selamawit Bekele', '2026-06-15T10:30:00Z', 'Outstanding overdue textbook: "Operating System Concepts (9th Ed.)", barcode #MWU-LIB-8841.'),
  ('stp-2', 'req-active-1', 'off-dorm', 'DORMITORY', 1, 'Approved', 'Tola Roba', '2026-06-14T15:12:00Z', 'Room B-204 key verified.'),
  ('stp-3', 'req-active-1', 'off-cafe', 'CAFETERIA', 1, 'Approved', 'Hanna Mekonnen', '2026-06-14T16:05:00Z', 'Meal card #MC-4419 surrendered.'),
  ('stp-4', 'req-active-1', 'off-prop', 'PROPERTY_STORE', 1, 'Approved', 'Desta Alemayehu', '2026-06-15T08:40:00Z', 'No unreturned property.'),
  ('stp-5', 'req-active-1', 'off-ict', 'ICT', 1, 'Approved', 'Dawit Tesfaye', '2026-06-15T11:20:00Z', 'Campus Wi-Fi deactivated.'),
  ('stp-6', 'req-active-1', 'off-affairs', 'STUDENT_AFFAIRS', 1, 'Info Requested', 'Kedir Mohammed', '2026-06-16T09:05:00Z', 'Please upload a clear scan of your Student ID card front & back.'),
  ('stp-7', 'req-active-1', 'off-dept', 'DEPARTMENT', 2, 'Approved', 'Abebe Girma (Dept. Head)', '2026-06-16T11:45:00Z', 'Senior thesis verified.'),
  ('stp-8', 'req-active-1', 'off-dean', 'COLLEGE_DEAN', 3, 'Approved', 'Dr. Tigist Hailu', '2026-06-16T13:10:00Z', 'Graduation senate list confirmed.'),
  ('stp-9', 'req-active-1', 'off-fin', 'FINANCE', 4, 'Pending', NULL, NULL, 'In queue for cost-sharing contract verification.'),
  ('stp-10', 'req-active-1', 'off-reg', 'REGISTRAR', 5, 'Locked', NULL, NULL, 'Unlocks automatically after all preceding 9 offices approve.')
ON CONFLICT (id) DO NOTHING;
