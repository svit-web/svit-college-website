# Career Application Form & Admin Notification Plan (`/careers`)

> **Status:** Saved for later implementation — **no code or database changes have been applied yet.**  
> **Related requirements:** `FR-03` / `ISS-03` in [`website-requirements-changes-analysis.md`](./website-requirements-changes-analysis.md) and items **0.2**, **2.3**, **3.2** in [`website-requirements-todo.md`](./website-requirements-todo.md).

---

## 1. Architecture Summary (Reusing Existing Infrastructure)

The codebase already includes `inquiry_forms`, `inquiry_submissions`, database rate limiting, and `/admin/inquiries` (`src/components/admin-next/pages/AdminInquiriesPage.tsx`), while `src/components/admin-next/AdminHeader.tsx` already has a `<Bell>` icon button (currently decorative) and `inquiry_forms` already carries `recipient_emails text[]` (currently unused at runtime).

Recommended flow:
1. **Store form definition & submissions** in `inquiry_forms` (`slug = 'careers'`) + `inquiry_submissions` (reuses searchable inbox, `unread`/`read`/`replied` status, staff notes, CSV export, `reference_number`, and `enforce_inquiry_submission_rate_limit()`).
2. **Submit via a Next.js Server Action** so one server call can:
   - Validate inputs + honeypot,
   - Upload an optional CV/resume PDF/DOCX to a **private** Storage bucket via `supabaseAdmin` (no anonymous public bucket writes),
   - Insert into `inquiry_submissions`, and
   - Email `inquiry_forms.recipient_emails` (e.g., Dr. Thaker Sir / HR).
3. **In-app Admin notification:** Wire the `<Bell>` in `AdminHeader.tsx` to show live `status = 'unread'` submission counts and a dropdown linking directly to `/admin/inquiries?form=careers`.

---

## 2. Database Changes Required

### A. Seed the `'careers'` Form Template (`inquiry_forms`)
```sql
INSERT INTO public.inquiry_forms (form_name, slug, fields_config, recipient_emails, status)
VALUES (
  'Career Applications',
  'careers',
  '[
    {"name": "name", "label": "Full Name", "type": "text", "required": true},
    {"name": "email", "label": "Email", "type": "email", "required": true},
    {"name": "phone", "label": "Phone", "type": "tel", "required": true},
    {"name": "position", "label": "Position Applied For", "type": "text", "required": true},
    {"name": "department", "label": "Department / Specialization", "type": "text", "required": false},
    {"name": "qualification", "label": "Highest Qualification", "type": "text", "required": true},
    {"name": "experience_years", "label": "Experience (Years)", "type": "text", "required": false},
    {"name": "cover_note", "label": "Cover Note / Message", "type": "textarea", "required": false},
    {"name": "resume_path", "label": "Resume / CV", "type": "file", "required": false},
    {"name": "reference_number", "label": "Reference Number", "type": "text", "required": false}
  ]'::jsonb,
  ARRAY['dr.thaker@svitvasad.ac.in'], -- replace with actual recipient email(s)
  'published'
)
ON CONFLICT (slug) DO UPDATE
SET form_name = EXCLUDED.form_name,
    fields_config = EXCLUDED.fields_config,
    status = 'published';
```

### B. Private Storage Bucket for Resumes (if CV upload is enabled)
```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'career-resumes',
  'career-resumes',
  false,
  5242880, -- 5 MB
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins read career resumes"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'career-resumes'
    AND (public.is_global_admin() OR public.can_write_section('admissions'))
  );
```

### C. Partial Index for Fast Unread Notification Badge
```sql
CREATE INDEX IF NOT EXISTS idx_inquiry_submissions_unread
  ON public.inquiry_submissions (created_at DESC)
  WHERE status = 'unread' AND deleted_at IS NULL;
```

### D. Optional: Dedicated HR / Careers Section Grant
Currently `inquiry_submissions` RLS (`20260921072107_section_scoped_write_policies.sql`) allows `is_global_admin()` OR `can_write_section('admissions')`. If Dr. Thaker Sir should only see Career Applications and **not** student admissions inquiries/grievances, either add a `'careers'` `admin_sections` grant + RLS policy scoped to `slug = 'careers'` (or a dedicated `career_applications` table).

---

## 3. Code Implementation Plan

### Step 1 — Server Action & Email Notifier
- **Create `src/app/(site)/careers/actions.ts`:**
  - Validate form inputs (`zod`: name, email, phone, position, department, qualification, experience, cover note, honeypot `website_url`).
  - Validate optional resume file (`<= 5 MB`, `.pdf`/`.doc`/`.docx`) and upload via `supabaseAdmin` (`src/integrations/supabase/client.server.ts`) to `career-resumes/`.
  - Look up `inquiry_forms` (`slug = 'careers'`), generate `reference_number` (`CAR-...`), and insert into `inquiry_submissions` (`status: 'unread'`).
  - **Email notification:** Add `src/lib/mail.ts` (`nodemailer` SMTP or Resend API via `.env`) to email `inquiry_forms.recipient_emails`, logging failures without blocking DB persistence.

### Step 2 — Public `/careers` Page & Form UI
- **Create `src/components/site-next/CareerApplicationForm.tsx`:**
  - Match `GrievanceForm.tsx` (`fieldInput`, `pillPrimary`, honeypot field, loading spinner, reference number confirmation).
  - Position selector populated from `getJobListings()` plus `"General Application / Faculty & Staff"`.
  - File input for optional Resume/CV (PDF/DOC/DOCX, max 5 MB).
- **Update `src/app/(site)/careers/page.tsx`:**
  - Wire job card **Apply** actions to `#apply` with the position pre-selected, and mount `<CareerApplicationForm jobs={jobs} />`.

### Step 3 — Admin Inbox & Notification Bell
- **Update `src/components/admin-next/pages/AdminInquiriesPage.tsx` + `src/app/admin/actions.ts`:**
  - Support `?form=careers` pre-selection and status filtering (`All` / `Unread` / `Read` / `Replied`).
  - Render `resume_path` with a **Download CV** button backed by a `requireAdmin()`-gated signed-URL Server Action.
- **Wire Notifications in `src/components/admin-next/AdminHeader.tsx` & `src/app/admin/(dashboard)/layout.tsx`:**
  - Pass unread submission count + latest unread items (for admins allowed on `/admin/inquiries`) into `AdminShell` → `AdminHeader`.
  - Convert `<Bell>` into an interactive dropdown linking to `/admin/inquiries?form=careers`.

### Step 4 — Verification & Docs
- Run `npx tsc --noEmit`, `npm run lint`, and `npm run build`.
- Test `/careers` submission (with/without CV, honeypot, rate limit, email notification, Admin `<Bell>` badge, `/admin/inquiries` status update, CV signed-URL download, CSV export).
- Log the migration and changes in `change_log/`.

---

## 4. Open Confirmations Before Implementing
1. **Email transport & recipient:** SMTP (`nodemailer`) vs Resend, and exact recipient email(s) (e.g., Dr. Thaker Sir's email).
2. **Resume/CV field:** Optional vs required.
3. **Admin access scope:** Existing Global Admin / `admissions` account vs dedicated Careers-only role for Dr. Thaker Sir.
