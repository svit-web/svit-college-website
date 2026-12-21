# Plan: Dynamic College & Course-Wise Academic Calendar (PDF Upload & Scoped Rights)

> **Status:** Draft for Review (Not Yet Implemented)  
> **Goal:** Allow authorized admins to upload and publish **Academic Calendar PDFs** dynamically for specific **Colleges** and **Courses**, with clearly scoped **DB RLS**, **Storage**, and **UI permissions**, and display the latest calendar(s) dynamically on the public website.

---

## 1. Architecture & Scoping Design Decisions

In this codebase:
- **Colleges** live in `public.colleges` (`id`, `institute_id`, `name`, `code`, `slug`).
- **Courses** live in `public.courses`, which contains **both**:
  - Top-level programmes (`is_programme = true`, `department_id IS NULL`, e.g., `engineering`, `me`, `diploma`, `bca`, `mba`, `bsc-nursing`).
  - Department/college-linked branch courses (`is_programme = false`, `department_id -> departments.id -> departments.college_id`).
- **Admin RBAC** uses two complementary mechanisms (`src/app/lib/auth/admin.ts`, `src/lib/admin-sections.ts`):
  1. **Role & Scope Tier** (`user_roles`: `global` > `trust` > `institute` > `college` > `department`).
  2. **Section Grants** (`admin_sections` + `user_section_grants` + `can_write_section(...)` + `ROUTE_SECTION_MAP`).

Because an Academic Calendar can apply either to an **entire College** (e.g., SVIT Engineering general calendar, SVICA, Diploma, SVION) OR to a **specific Course/Branch under a College** (e.g., B.E. Semester-wise or MBA-specific calendar):
- Each `academic_calendars` row will have a **required `college_id`** and an **optional `course_id`** (`NULL` = College-wide calendar; non-null = Course-specific calendar for that college).
- Adding a dedicated **`academic_year`** (e.g., `"2026-27"`), **`term`** / **`semester`** label (e.g., `"Odd Semester"`, `"Even Semester"`, `"Full Year"`), **`effective_from`**, and **`is_latest`** boolean makes "latest calendar" deterministic without overwriting past calendars (keeping history intact while highlighting the latest PDF).

---

## 2. Database Schema & SQL Migration Plan

Create a new migration (e.g., `supabase/migrations/<timestamp>_academic_calendars.sql`):

### 2.1 Table: `public.academic_calendars`

| Column | Type | Constraints / Default | Purpose |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Primary key |
| `college_id` | `uuid` | `NOT NULL REFERENCES public.colleges(id)` | Owning college (drives college/institute/trust scoping) |
| `course_id` | `uuid` | `NULL REFERENCES public.courses(id)` | Optional course/branch; `NULL` means College-wide calendar |
| `title` | `text` | `NOT NULL` | Display title (e.g., `"B.E. Academic Calendar 2026-27 (Odd Sem)"`) |
| `academic_year` | `text` | `NOT NULL` | Academic year string (e.g., `"2026-27"`) |
| `term` | `text` | `NULL` | Optional semester/term (e.g., `"Odd Semester"`, `"Annual"`, `"Sem 1–2"`) |
| `effective_from` | `date` | `NULL` | Optional start date / publish date for chronological ordering |
| `pdf_url` | `text` | `NOT NULL` | Public URL of uploaded PDF from Storage (`media` bucket) |
| `file_name` | `text` | `NULL` | Original uploaded PDF filename for clear download UI |
| `file_size` | `integer` | `NULL` | File size in bytes for displaying `"1.2 MB PDF"` |
| `is_latest` | `boolean` | `NOT NULL DEFAULT true` | Marks the active "Latest" calendar per `(college_id, course_id)` |
| `sort_order` | `integer` | `NOT NULL DEFAULT 0` | Tie-breaker / manual display ordering |
| `status` | `public.content_status` | `NOT NULL DEFAULT 'published'` | `'draft' \| 'published' \| 'archived'` |
| `metadata` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` | Extensible metadata |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT timezone('utc', now())` | Audit timestamps + `update_*_modtime` trigger |
| `created_by`, `updated_by` | `uuid` | `NULL` | Standard audit columns |
| `deleted_at`, `deleted_by` | `timestamptz`, `uuid` | `NULL` | Soft-delete columns matching project convention |

### 2.2 Consistency Constraints & Triggers

1. **College ↔ Course validation trigger (`before insert or update`):**
   - If `course_id IS NOT NULL` and the selected `courses` row has a non-null `department_id`, verify that `(SELECT d.college_id FROM public.departments d WHERE d.id = course.department_id) = NEW.college_id`. Reject mismatched `(college_id, course_id)` pairs at the DB layer so a scoped admin cannot attach another college's course.
   - *(Note: if selecting top-level `is_programme = true` rows where `department_id IS NULL` is desired, decide whether `course_id` targets branch courses only or also programmes via metadata/mapping — see Section 8.)*
2. **Single "Latest" Calendar Trigger / Partial Unique Index:**
   - Ensure at most **one published, non-deleted row** has `is_latest = true` per `(college_id, COALESCE(course_id, '00000000-0000-0000-0000-000000000000'::uuid))`:
     - Either a `BEFORE INSERT OR UPDATE` trigger that automatically sets `is_latest = false` on sibling published rows for the same `(college_id, course_id)` when `NEW.is_latest = true AND NEW.status = 'published' AND NEW.deleted_at IS NULL`, **plus** a partial unique index `WHERE is_latest = true AND status = 'published' AND deleted_at IS NULL` as a hard DB guarantee.
3. **Updated-at trigger:** Reuse existing `update_updated_at_column()` / modtime trigger pattern.

---

## 3. Explicit Rights & Permissions Specification (RBAC + RLS + Storage)

### 3.1 Role & Scope Rights Matrix

| Actor / Role (`user_roles` / `user_section_grants`) | Can View Admin Page? | Which Colleges / Courses Can They Select & Write? | Database Write RLS Enforcement | Public Site Visibility |
|---|---|---|---|---|
| **Public / Anonymous (`anon`)** | No | Read-only | Cannot insert/update/delete | `SELECT` where `status = 'published' AND deleted_at IS NULL` |
| **Global Admin (`admin` or `editor`, `scope_type = 'global'`)** | Yes | **All** colleges + **All** courses + College-wide calendars | `can_write_scoped_record(...)` matches `scope_type = 'global'` | Full access |
| **Trust / Institute Admin (`editor`, `scope_type = 'trust'` or `'institute'`)** | Yes | Colleges belonging to their `trust_id` / `institute_id` + courses under them | `can_write_scoped_record(trust_id, institute_id, college_id, dept_id)` resolves `institute_id` & `trust_id` via `colleges -> institutes` | Full access within trust/institute |
| **College Admin (`editor` or `college_admin`, `scope_type = 'college'`)** | Yes | **Only their assigned `college_id`** (both College-wide calendars `course_id IS NULL` AND any course belonging to their college) | `can_write_scoped_record(..., p_college_id => college_id, ...)` matches `ur.college_id = college_id` | Full access within their college |
| **Department Admin (`editor` or `department_admin`, `scope_type = 'department'`)** | **Configurable** *(Recommended: Yes, course-only within their department)* | **Only courses belonging to their `department_id`** (`course_id IS NOT NULL` where `course.department_id = ur.department_id`). **Cannot** overwrite College-wide calendars (`course_id IS NULL`). | `p_department_id` passes `(SELECT c.department_id FROM public.courses c WHERE c.id = academic_calendars.course_id)`; `NULL` when `course_id IS NULL`, so `ur.scope_type = 'department'` only passes when `course_id` belongs to their department! | Full access within their department's courses |
| **Dedicated Section Editor (`admin_sections` code = `'academic_calendars'` or `'academics'`)** *(Optional)* | Yes (if granted via User Management) | Respects the section grant's `scope_type` (`global`, `institute`, `college`, or `department`) | `OR public.can_write_section('academic_calendars', institute_id, college_id, dept_id)` | Matches section grant scope |
| **Other Section-Only Roles (`sports_secretary`, `librarian` without `'academic_calendars'` grant)** | **No** (hidden in sidebar; `/admin/academic-calendars` redirects to `/admin`) | None | Denied by RLS | No write access |

### 3.2 Exact RLS Policies on `public.academic_calendars`

1. **Public Read (`anon`):**
   ```sql
   CREATE POLICY "Public read published academic_calendars"
     ON public.academic_calendars FOR SELECT
     TO anon
     USING (status = 'published' AND deleted_at IS NULL);
   ```
2. **Authenticated Read (`authenticated`):**
   - Authenticated admins/editors can read published rows **plus** drafts/scoped rows they are permitted to manage (or `USING ((status = 'published' AND deleted_at IS NULL) OR <write_check>)` so non-authorized authenticated users cannot inspect unpublished drafts of other colleges).
3. **Scoped Write (`INSERT`, `UPDATE`, `DELETE` for `authenticated`):**
   - Wrap the ancestry lookup in `STABLE SECURITY DEFINER` / inline subqueries mirroring `20261014150000_trust_and_institute_scope_cascade.sql`:
     - `p_college_id := academic_calendars.college_id`
     - `p_institute_id := (SELECT c.institute_id FROM public.colleges c WHERE c.id = academic_calendars.college_id)`
     - `p_trust_id := (SELECT i.trust_id FROM public.colleges c JOIN public.institutes i ON i.id = c.institute_id WHERE c.id = academic_calendars.college_id)`
     - `p_department_id := (SELECT crs.department_id FROM public.courses crs WHERE crs.id = academic_calendars.course_id)`
   - Policy check:
     ```sql
     public.can_write_scoped_record(p_trust_id, p_institute_id, p_college_id, p_department_id)
     OR public.can_write_section('academic_calendars', p_institute_id, p_college_id, p_department_id)
     ```
   - Apply on `INSERT` (`WITH CHECK`), `UPDATE` (`USING` and `WITH CHECK` — prevents moving a row to a different college/course outside the user's scope), and `DELETE` (`USING`).

### 3.3 Section Grant Wiring (`admin_sections` & `src/lib/admin-sections.ts`)

1. Seed a new `admin_sections` row in migration:
   - `code`: `'academic_calendars'`, `name`: `'Academic Calendars'` (with `ON CONFLICT (code) DO NOTHING`).
   - This immediately makes **"Academic Calendars"** assignable per-user (at Global / Institute / College / Department scope) from `/admin/user-management` without changing role tables.
2. In `src/lib/admin-sections.ts`:
   - Do **NOT** put `/admin/academic-calendars` in `GLOBAL_ONLY_ROUTE_PREFIXES` or `COLLEGE_OR_ABOVE_ROUTE_PREFIXES` (so Trust, Institute, College, and optionally Department admins can access it by scope). *(If Department Admins should NOT manage calendars, add `/admin/academic-calendars` to `COLLEGE_OR_ABOVE_ROUTE_PREFIXES` instead.)*
   - Add `"/admin/academic-calendars": ["academic_calendars"]` to `ROUTE_SECTION_MAP` so section-granted users also unlock the route cleanly.
   - Note on `src/app/lib/auth/admin.ts`: If you ever want a user with *only* a section grant (and no `editor`/`admin` role) to sign into `/admin`, either grant them `editor` at their scope + section or verify whether section-only roles need a dedicated code in `AUTHORIZED_ROLE_CODES`. Using existing `editor` at the target scope (for college/dept admins) or adding `'academic_calendars'` grant on top follows existing project practice.

### 3.4 Storage Permissions (`storage.objects` in `media` bucket)

Verified from `supabase/migrations/20260807042646_rbac_harden_user_roles_and_media_storage.sql` and `src/lib/upload-media-next.ts`:
- Existing `media` bucket allows `authenticated` `INSERT`, public `SELECT`, and `owner = auth.uid() OR is_global_admin()` for `UPDATE`/`DELETE`.
- **Upload path convention:** Upload calendar PDFs under `folderPrefix: "academic-calendars/"` (using `upsert: false`, matching `uploadRawFile` in `upload-media-next.ts`).
- **Why this works safely for scoped admins:**
  - When a College Admin replaces a PDF, `MediaUploader` uploads a **new** uniquely timestamped PDF (`INSERT`) and updates `academic_calendars.pdf_url`.
  - If they replace a file *they* uploaded (`owner = auth.uid()`), old-file cleanup succeeds; if they replace a file originally uploaded by a Global Admin, `pdf_url` on `academic_calendars` still updates cleanly while `storage.objects` protects the original uploader's file from unauthorized overwrite (we should ignore non-owner storage delete 403s or keep archived PDFs referenced by historical rows!).
- **Recommended validation hardening in Uploader:**
  - Enforce **PDF only** (`file.type === "application/pdf"` or `.pdf` extension) and max size (e.g. `<= 10 MB`) in the Academic Calendar uploader before calling `uploadMediaFile`.

---

## 4. Admin UI Plan (`/admin/academic-calendars`)

### 4.1 Files to Create / Update
- **Route Guard Page:** `src/app/admin/(dashboard)/academic-calendars/page.tsx`
  - Server component calling `requireAdmin()` + `getScopeLevel(admin)` + `isRouteAllowedForUser("/admin/academic-calendars", level, admin.sections.map(s => s.code))`, redirecting unauthorized users to `/admin` (mirroring `src/app/admin/(dashboard)/admissions-details/page.tsx`).
- **Sidebar Link:** `src/components/admin-next/AdminSidebar.tsx`
  - Add `{ label: "Academic Calendars", to: "/admin/academic-calendars" }` under `NAV_GROUPS` -> `"Academics"` (right below `Courses` or `Facilities`). Existing `isRouteAllowedForUser` will hide/show it automatically based on user scope and section grants.
- **Admin Manager Component:** `src/components/admin-next/pages/AdminAcademicCalendarsPage.tsx`
  - Fetches colleges, courses (with `department -> college_id`), and existing `academic_calendars` rows.
  - Uses `useUserScope(admin.roles)` + `admin.sections` to filter UI options cleanly:
    - **College dropdown:** Pre-filled and locked if user has a single `collegeId` scope; narrowed to `collegeIds` / `instituteIds` if multi-college or institute-scoped; shows all colleges for Global Admin.
    - **Course dropdown:** Dynamically filtered by the selected `college_id`:
      - Includes an `"All Courses / College-wide"` (`course_id = null`) option for Global / Trust / Institute / College admins (disabled for Department-only admins!).
      - Lists courses under the selected college (further filtered to `departmentIds` for Department Admins).
    - **Form fields:**
      - `college_id` (required)
      - `course_id` (optional / scoped)
      - `academic_year` (e.g., `"2026-27"`, required)
      - `term` (optional, e.g., `"Odd Semester"`, `"Even Semester"`, `"Annual"`)
      - `title` (auto-suggested from College + Course + Year + Term, editable)
      - `effective_from` (optional date)
      - **PDF Upload** via `MediaUploader` (`type="file"`, constrained to PDF only, storing `pdf_url`, `file_name`, `file_size`)
      - `is_latest` checkbox (`true` by default; explains that enabling this automatically marks it as the current/latest calendar for that College/Course)
      - `status` (`published` / `draft` / `archived`)
    - **Table & Filters:**
      - Filter bar by College, Academic Year, Status, and "Latest only" toggle.
      - Row actions: Preview PDF (opens in new tab), "Mark as Latest" quick button, Edit, Soft Delete.
      - Call `revalidatePublicSite()` on create/update/delete so public ISR pages refresh immediately.

---

## 5. Public Website Integration Plan

### 5.1 Data Fetching Helper (`src/lib/academic-calendars.functions.ts`)
- Export cached/public queries using `publicSupabase()`:
  - `getPublishedAcademicCalendars({ latestOnly?: boolean, collegeSlug?: string, courseId?: string })` returning calendars joined with `college (id, name, short_name/code, slug)` and `course (id, name, code, short_name, department_id)`.
  - `getLatestCalendarForCollege(collegeId)` (college-wide latest + course-wise latest under that college).
  - `getLatestCalendarForCourse(courseId)` (falls back to college-wide latest if no course-specific calendar exists).

### 5.2 Public Pages & Components
1. **Dedicated Page: `src/app/(site)/academic-calendar/page.tsx`** (`revalidate = 300`):
   - Hero section (`PageHero`) + filterable by **College** (tabs/pills) and toggle/accordion for **Latest Academic Calendars** vs **Previous / Archive** (if archived historical years are kept).
   - Clean cards/table showing College badge, Course name (or `"College-wide"`), Academic Year & Term, Effective Date, File Size, and **View PDF / Download PDF** buttons.
2. **Contextual Surfaces (Dynamic Integration):**
   - **College Landing Page (`src/app/(site)/colleges/[college]/page.tsx` & `CollegeLandingPage.tsx`):** Display a compact "Latest Academic Calendar" download card/link for that college (and quick link to `/academic-calendar?college=<slug>`).
   - **Course Detail Page (`src/app/(site)/courses/[course]/page.tsx`):** If any branch courses under the programme (or the college) have a latest academic calendar, show direct PDF download links in the Branches table or a dedicated "Academic Calendars" callout.
3. **Navigation, Sitemap & Search:**
   - Add **Academic Calendar** (`/academic-calendar`) to the **Academics** submenu (via `menu_items` seed SQL / Header fallback) and optionally to Footer Quick Links.
   - Include `/academic-calendar` in `src/app/sitemap.ts` and `src/lib/build-search-index.ts`.

---

## 6. Verification Plan (Post-Implementation)

1. **Migration & RLS Verification (SQL / Supabase Studio / API):**
   - Verify `anon` can `SELECT` only `status = 'published' AND deleted_at IS NULL`.
   - Verify `Global Admin` can insert/update/delete for any college/course.
   - Verify `College Admin (College A)` **succeeds** on College A (both `course_id IS NULL` and courses in College A) and **fails (RLS 42501)** when attempting to insert/update/delete for College B.
   - Verify `Department Admin (Dept X)` **succeeds** only for courses in Dept X and **fails (RLS 42501)** on College-wide calendars (`course_id IS NULL`) or courses in Dept Y.
   - Verify toggling `is_latest = true` on a new academic year automatically demotes the previous `is_latest` calendar for the same `(college_id, course_id)`.
2. **Admin UI & Upload Flow:**
   - Confirm non-PDF files are rejected cleanly in the uploader.
   - Confirm uploading a PDF stores it under `media/academic-calendars/...` and sets `pdf_url`, `file_name`, `file_size`.
   - Confirm `AdminSidebar` hides/shows `Academic Calendars` correctly per role/section grant.
3. **Public Site & Build Checks:**
   - Run `npm run typecheck` and `npm run build` (ensuring `revalidatePublicSite()` invalidates `/academic-calendar`, `/colleges/[college]`, and `/courses/[course]`).

---

## 7. Open Decisions to Confirm Before Implementing

1. **Department Admin Rights:** Should `department_admin` / department-scoped `editor` users be allowed to upload calendars for **their department's courses only**, OR should Academic Calendar uploads be restricted to **College Admins & Global/Institute Admins** (`COLLEGE_OR_ABOVE_ROUTE_PREFIXES`)?
2. **Course Selection Granularity:** Should the Course dropdown list **individual branches** (e.g., *B.E. Computer Engineering*, *MCA*, *MBA*, *B.Arch* — rows with `department_id IS NOT NULL`), or also **top-level programmes** (`is_programme = true`, e.g., *B.E. Engineering*, *Diploma*)? *(Note: If programmes are included, a `programme_id` or college-programme mapping is helpful since top-level programmes currently have `department_id = NULL`.)*
3. **Public Menu Placement:** Should `/academic-calendar` be added to the top **Academics** navigation menu and Footer once live?
