# Step-by-Step Implementation TODO — Website Requirements & Issues

> **Source analysis:** [`website-requirements-changes-analysis.md`](./website-requirements-changes-analysis.md)  
> **Summary status list:** [`website-requirements-status.md`](./website-requirements-status.md)  
> **Status (2026-12-24):** Code updates for Courses (`Minor/Hons.`), About (Chairman's Message, History Milestone Titles, Unified Recognitions & Editor Cleanup), Accreditations Disclosures Move, Staff Wizards (per-dept Muster Number, Optional Designation, Support Staff flag, Duplicate Finder), Campus Life, Central Library, Photo Clipping, 2-Column Footer, `/admissions` Removal, and Sitemap alignment are complete. Pending items wait on Phase 0 decisions, content entry from the college, or confirming SQL migrations (`20261224125300` plus any unapplied entries in `2.5`). See change log [24](../../change_log/2026-12-24-24-accreditation-muster-history-support-flag.md).

---

## Phase 0: Confirmations & Decisions (Before Any Changes)

- [x] **0.1** Confirm **FR-01 / ISS-01**: Confirmed — refers to `"Disciplines We Offer"` heading in `SportsSection.tsx` (changed to `"Sports We Offer"`).
- [ ] **0.2** Confirm **FR-03 / ISS-03**: Exact fields for the `/careers` form, whether CV/PDF upload is required, and Dr. Thaker Sir's email/notification workflow.
- [x] **0.3** Confirm **FR-04 / ISS-04**: Decided 2026-12-21 to remove the `/admissions` landing page and replace all references/CTAs with `/courses` or `/admissions/intake-fees` (keeping `/admissions/intake-fees` and `/admissions/scholarships`).
- [x] **0.4** Confirm **FR-06 / ISS-06**: Should `/downloads` be hidden from navigation/links only, or also redirect/`notFound()`, and confirm Central Library downloads remain visible.
  - *Decided 2026-12-17: hide all links, `/downloads` redirects (temporarily) to `/courses` (updated 2026-12-21 from `/admissions`); Central Library downloads stay.*
- [x] **0.5** Confirm **FR-07 / ISS-07**: Check live DB (`menu_items`, `homepage_items`, `downloads`, `pages`) for any `"Academic Calendar"` entry to replace with `/courses`.
  - *Checked 2026-12-17: only a `downloads` notice ("Academic Calendar 2026-27", link `#`). Decision: remove it entirely (soft-deleted).*
- [x] **0.6** Confirm **FR-27 / FR-28 / ISS-19**: Course `sort_order` hierarchy applied (`20261217132000_courses_sort_order.sql`); remaining **Confirm** rows in `course-content-suggestions.md` tracked under **1.5**.
- [ ] **0.7** Confirm **FR-14 / ISS-10**: Should the Food Court Vendor List be structured (`metadata.vendors` table/cards) or plain facility `description`/`highlights`?
- [x] **0.8** Confirm **FR-23 / FR-24 / ISS-17**: Should `/about/media` embed student gallery albums inline or just link to `/gallery` with `show_in_public_gallery = true` albums enabled?
  - *Decided 2026-12-19: redirect `/about/media` directly to `/gallery` (`next.config.ts`, `about/media/page.tsx`, `menu_items`).*
- [x] **0.9** Confirm **ISS-20 / Section 3**: Confirm whether an HTML `/sitemap` page is needed alongside `/sitemap.xml` and `menu_items`, and clarify `"Synchronous verify"`.
  - *Decided 2026-12-21: `/sitemap.xml` (`sitemap.ts`) + `robots.ts` + navbar Search cover indexing without adding an HTML `/sitemap` page or footer UI link; `"Synchronous verify"` scope only needed if still tracked separately.*

---

## Phase 1: Database Records & Admin Content Updates (No Code Deploy Required)

> All items below already have working UI & DB support. Changes are applied via `/admin` (or verified SQL against self-hosted prod via `supabase-selfhosted` MCP).

### A. Admissions, Courses & Scholarships
- [ ] **1.1** (`FR-04 / ISS-04`) Clean up residual `"Inquiry Form"` / `/admissions/inquiry` references in live DB:
  - Update `pages` (`slug = 'admissions'`) `metadata.steps[0]` ("Fill Inquiry Form" → updated admission process step).
  - Update `homepage_items` (hero/promo buttons) and `app_settings` (`home_popup`) links pointing to `/admissions/inquiry`.
  - Check `menu_items` (`"Admissions 2026-27"` or similar quick links).
- [ ] **1.2** (`FR-05 / ISS-05`) Update scholarship entries in `/admin/scholarships` (`scholarships` table: amounts, eligibility, descriptions, status, `sort_order`).
- [x] **1.3** (`FR-06 / ISS-06`) Soft-delete / set `status = 'draft'` on `Downloads` links in `menu_items` (`/admin/menus` → `main_navigation` and `footer_navigation`).
  - *Done 2026-12-17: main-menu item soft-deleted; footer item already was.*
- [x] **1.4** (`FR-07 / ISS-07`) Audit `menu_items`, `homepage_items`, and `downloads` for any `"Academic Calendar"` item and replace/point to `/courses`.
  - *Done 2026-12-17: the one entry was soft-deleted (see 0.5).*
- [ ] **1.5** (`FR-08 / ISS-08`) Finalize all **Confirm** items in `courses` via `/admin/tables/courses` (set `GNM` `degree_level` to `certificate` / Diploma, rename `M.E. Engineering` → `Master of Engineering (M.E.)`, verify eligibility/intake/taglines).

### B. Campus Life & Facilities
- [ ] **1.6** (`FR-02 / ISS-02`) Upload NSS/NCC activity photos via `/admin/nss-ncc` → `Overview & Photos` (`EntryPhotosEditor`), plus photos on linked NSS/NCC events (`/admin/events`) and achievements (`/admin/tables/achievements`).
- [ ] **1.7** (`FR-09 / ISS-09`) Upload Campus Life photos:
  - `campus_life_tile` `image_url` in `/admin/homepage` → `Homepage Items`.
  - `campusLifePhoto` in `/admin/homepage` → `Hero Appearance`.
  - Cover/album photos on facilities, clubs, events, and sports entries.
- [ ] **1.8** (`FR-11 / ISS-11`) Set `sort_order` on `homepage_items` (`campus_life_tile`) in `/admin/homepage` so homepage Campus Life tiles appear in logical order.
- [ ] **1.9** (`FR-10, 12, 13 / ISS-10, 12`) Update `/admin/tables/facilities`:
  - Add missing amenities (Lifts, etc.) and Food Court entry (`category = 'amenities'`).
  - Expand facility `description` and `metadata.highlights` across existing facilities.

### C. Institute Administration, Accreditation & Committees
- [ ] **1.10a** (`FR-15 / ISS-13`) In `/admin/tables/board_members`:
  - Upload photographs (`photo_url`) and verify `sort_order` for each Board of Management member.
- [x] **1.10b** (`FR-16 / ISS-13`) **Trustee List & Board of Management Layout** (`/admin/page-editors/about` & `/about/board-of-management`):
  - Added `Trustee List` (`leadership.trustees` with `srNo`, `name`, `designation`, and `photoUrl` via `MediaUploader`) in `LeadershipMessagesEditor.tsx`.
  - Created idempotent SQL migration `supabase/migrations/20261217110000_about_leadership_trustees.sql` (query executed).
  - Updated `/about/board-of-management` so **Trustees** render as a clean **Name / Designation** table below **Board of Management** (no photos on trustees table), and Board of Management member photos use rectangular portrait frames (`aspect-[3/4]`, `object-top`) so upper portraits are not clipped. *(Admin data entry of individual trustees via `/admin/page-editors/about` ongoing as content is added.)*
- [ ] **1.11** (`FR-19, 20 / ISS-15`) Update leadership messages & photos:
  - Chairman message, strategic plan, core principles, and photo in `/admin/page-editors/about` (`LeadershipMessagesEditor`).
  - Principal message(s) and photo(s) in `/admin/tables/principal_messages` (and per-college principals in `/admin/colleges`).
- [ ] **1.12** (`FR-21, 22 / ISS-16`) Update committees and add `email` + `phone` for every member in `/admin/tables/committees` and `/admin/tables/committee_members`.
- [ ] **1.13** (`FR-23, 24 / ISS-17`) Enable `show_in_public_gallery = true` (`status = 'published'`) and update student media albums in `/admin/tables/gallery_albums` for `/gallery` (note `/about/media` now redirects to `/gallery`).
- [x] **1.14** (`FR-25 / ISS-18`) Clear any `Twitter` URL from Admin → Settings (`contact_info.social_links`) and from `pages.about.metadata.media.socialMedia`.
  - *Done 2026-12-17: removed from `contact_info.social_links` and `pages.about.metadata.media.socialMedia` (old value recorded in change log 21).*

---

## Phase 2: Database Schema Migrations

> Write versioned SQL files in `supabase/migrations/`, apply to self-hosted prod via `supabase-selfhosted` MCP (`apply_migration` + `NOTIFY pgrst, 'reload schema';`), keep cloud dev in sync, and regenerate `src/integrations/supabase/types.ts`.

- [x] **2.1** (`FR-27, 28 / ISS-19`) **Add `sort_order` to `courses`:**
  - Migration tracked in `supabase/migrations/20261217132000_courses_sort_order.sql` (`sort_order integer NOT NULL DEFAULT 0` + index on `(is_programme, degree_level, sort_order, name)` + initial Programme ordering).
- [ ] **2.2** (`FR-11 / ISS-11`, *if admin-controlled ordering is needed*) **Add `sort_order` to `facilities` / `centers` / `student_clubs`:**
  - Migration: `ALTER TABLE ... ADD COLUMN sort_order integer NOT NULL DEFAULT 0;` so Campus Life facility and society grids are not forced into alphabetical order.
- [ ] **2.3** (`FR-03 / ISS-03`, *if not reusing `inquiry_forms`*) **Careers submissions / resume storage:**
  - Either seed a `'careers'` row in `inquiry_forms` (reusing existing `inquiry_submissions` RLS & `/admin/inquiries` inbox) or add a dedicated `career_applications` table + RLS, and configure storage bucket/policy if public CV uploads are enabled.
- [x] **2.4** Regenerate `src/integrations/supabase/types.ts` from the updated live schema and verify `pending` migrations (`03–06` in `change_log/README.md`) are reconciled.
  - *Done 2026-12-17: types regenerated; 03–06 verified on production, 03 completed (`downloads` category check now includes `library`).*
- [ ] **2.5** *(Menu & Campus Life data updates, SQL created 2026-12-18/19)* Apply pending SQL migrations in Supabase SQL Editor:
  - `supabase/migrations/20261218160500_remove_admissions_from_academics_submenu.sql` (archive `/admissions` child under Academics).
  - `supabase/migrations/20261218160800_academics_menu_url_to_courses.sql` (point top-level Academics item to `/courses`).
  - `supabase/migrations/20261219110500_about_media_menu_to_gallery.sql` (point `SVIT Media` link from `/about/media` to `/gallery`).
  - `supabase/migrations/20261219113000_fix_campus_life_links.sql` (fix broken/legacy Campus Life `homepage_items` tile URLs and assign `auditorium` category `amenities`).
  - `supabase/migrations/20261221111500_footer_navigation_two_columns.sql` (replace `footer_navigation` with 2 clean columns: `Quick Links` and `Academics & Careers`).
  - `supabase/migrations/20261221112000_remove_admissions_page_links.sql` (archive `/admissions` / `/admissions/inquiry` menu items and point homepage/popup links to `/courses`).
- [x] **2.6** **Add `sort_order` to `placed_students` & update `save_placement_content` RPC:**
  - Created `supabase/migrations/20261221150000_placed_students_sort_order.sql`: adds nullable `sort_order integer DEFAULT NULL` + display-order index on `(status, sort_order ASC NULLS LAST, batch_year DESC NULLS LAST, created_at DESC)`, and updates `public.save_placement_content(jsonb, jsonb, jsonb)` to persist `sort_order` (NULL when blank). *(Awaiting execution in Supabase SQL Editor.)*
- [ ] **2.7** **Add `sort_order` to `accreditations`:**
  - Currently `accreditations` has no `sort_order` column (`getAllAccreditations()` sorts alphabetically by `organization ASC`).
  - Migration: `ALTER TABLE public.accreditations ADD COLUMN sort_order integer DEFAULT NULL;` (or `NOT NULL DEFAULT 0`) + index on `(status, sort_order ASC NULLS LAST, organization ASC)`, then regenerate `src/integrations/supabase/types.ts`.

---

## Phase 3: Code & UI Changes

### A. Public Site & Navigation
- [x] **3.1** (`FR-01 / ISS-01`) Updated `SportsSection.tsx` section heading from `"Disciplines We Offer"` to `"Sports We Offer"`.
- [ ] **3.2** (`FR-03 / ISS-03`) Build `src/components/site-next/CareerApplicationForm.tsx` and mount it on `src/app/(site)/careers/page.tsx` (with validation, honeypot/rate-limit protection, optional CV upload, and submission handler).
- [x] **3.3** (`FR-04 / ISS-04`) Update `fallbackContent.steps` in `src/app/(site)/admissions/page.tsx` to remove `"Fill Inquiry Form"` wording.
  - *Done 2026-12-17 (code fallback). The live step is 1.1.*
- [x] **3.4** (`FR-06 / ISS-06`) Hide Download section in code:
  - *Done 2026-12-17 (change log 21).*
  - Remove hardcoded `/downloads` links from `src/components/site-next/Footer.tsx` (`DEFAULT_COLUMNS`), `src/app/(site)/admissions/page.tsx`, and `src/app/(site)/courses/[course]/page.tsx`.
  - Remove `/downloads` from `src/app/sitemap.ts` and `scripts/build-search-index.ts`.
  - Redirect `/downloads` in `next.config.ts` or return `notFound()` in `src/app/(site)/downloads/page.tsx` (per Phase 0.4).
- [x] **3.5** (`FR-08, 26–28 / ISS-19`) Updated course queries to sort by `sort_order, name` in `programmes.functions.ts`, `intake-fees.functions.ts`, `departments.functions.ts`, and `admissions-details.functions.ts` (plus `src/integrations/supabase/types.ts`).
- [ ] **3.6** (`FR-14 / ISS-10`, *pending Phase 0.7*) Add structured Vendor List rendering (`metadata.vendors`) in `src/app/(site)/campus-life/facilities/[...slug]/page.tsx` and `src/lib/facilities.functions.ts`.
- [ ] **3.7** (`FR-11 / ISS-11`) Campus Life navigation ordering & links:
  - [x] *(Done 2026-12-19)* Aligned `CampusMegaPanel.tsx` & `CampusLifeNav.tsx` order (with Central Library before Sports), filtered broken facility/event links in the menu, expanded `/campus-life` overview cards, included Auditorium on `/campus-life/facilities`, and consolidated facility detail routes to `/campus-life/facilities#<slug>`.
  - [ ] Add `sort_order` to `facilities.functions.ts` and `centers.functions.ts` if custom DB ordering (`2.2`) is requested.
- [x] **3.8** (`FR-17, 18 / ISS-14`) Update `src/lib/accreditations.functions.ts` (`getAllAccreditations` to select `document_url`) and render PDF view/download links on `src/app/(site)/about/accreditation/page.tsx`.
  - *Done 2026-12-17.*
- [x] **3.9** (`FR-23, 24 / ISS-17`) Redirect `/about/media` directly to `/gallery`:
  - *Done 2026-12-19: replaced `src/app/(site)/about/media/page.tsx` with `redirect('/gallery')`, added permanent redirect in `next.config.ts`, and removed `/about/media` from `src/app/sitemap.ts` (`/gallery` is already indexed).*
- [x] **3.10** (`FR-25 / ISS-18`) Remove `Twitter` from `socialIconMap` in `src/components/site-next/Footer.tsx` and `socialIcons` in `src/app/(site)/about/media/page.tsx`.
  - *Done 2026-12-17 (`about/media/page.tsx` later replaced with `/gallery` redirect on 2026-12-19).*
- [x] **3.11** (`ISS-20 / Section 3`) Sitemap, footer sections & search alignment:
  - [x] *(Done 2026-12-17)* Sync `scripts/build-search-index.ts` with `src/app/sitemap.ts` (add `/news/[slug]`, `/programs/[program]`, `/campus-life/central-library`, `/campus-life/centre-of-excellence`, `/campus-life/nss-ncc`; drop redirected `/campus` and duplicate `CENTERS_WITH_OWN_PAGE` entries).
  - [x] *(Done 2026-12-21)* Updated `Footer.tsx` fallback and created `20261221111500_footer_navigation_two_columns.sql` with 2 columns (`Quick Links` and `Academics & Careers`) using core existing public routes (without `parents`, `student-login`, `anti-ragging`, `grievance`, or `sc-st`).
  - [x] *(Done 2026-12-21)* Confirmed `/sitemap.xml` (`sitemap.ts`) + `robots.ts` handle crawler discovery cleanly without adding an unlinked HTML `/sitemap` reference in the footer; removed `/admissions` and legacy facility leaf routes from `sitemap.ts` and `build-search-index.ts`.

### B. Admin Panel UX Improvements
- [x] **3.12** (`FR-18 / ISS-14`) Add a PDF/file uploader (`MediaUploader type="file"`) for `accreditation.relatedDocuments` in `AdminPageEditor` (or document clearly that accreditation PDFs belong in `/admin/tables/accreditations`).
  - *Done 2026-12-17: generic uploader for `fileUrl`/`documentUrl`/`pdfUrl` keys in `MetadataEditor`.*
- [x] **3.13** (`FR-15 / ISS-13`) Remove or hide the legacy unused `boardOfManagement` array from `src/components/admin-next/pages/LeadershipMessagesEditor.tsx` so admins always edit `/admin/tables/board_members`.
  - *Done 2026-12-17: replaced by a pointer to Admin > Board Members; saved data untouched.*
- [x] **3.14** (`FR-25 / ISS-18`) Remove `'Twitter'` from the Social Links field list in `src/components/admin-next/pages/AdminSettingsPage.tsx`.
  - *Done 2026-12-17.*
- [x] **3.15** (`FR-27 / ISS-19`) Configured `sort_order` help text and `degree_level`/`department_id` filters for `courses` in `AdminCrudManager.tsx` (`sort_order` is auto-detected for grid sorting & editing).
- [x] **3.16** *(UI organization — About & Admissions page editors)* Organize `/admin/page-editors/about` (`MetadataEditor.tsx` and `LeadershipMessagesEditor.tsx`) into collapsed-by-default accordion sections and nested subsection accordions (`Leadership Messages → Chairman / Board of Management / Trustee List`, `Hero`, `Quick Facts`, `History`, `Facilities`, etc.).
- [x] **3.17** *(Bugfix)* Fix `PageTransition.tsx` SSR/client hydration mismatch under `prefers-reduced-motion: reduce`.
- [x] **3.18** *(Courses & About UX refinements, 2026-12-18/19)*:
  - Removed `Intake` field from cards on `src/app/(site)/courses/page.tsx`.
  - Added `getBranchesByProgrammeCode` in `src/lib/programmes.functions.ts` and rendered **Branches under `{course.name}`** table on `src/app/(site)/courses/[course]/page.tsx` below Learning Outcomes and above Recruiters; removed the right-hand `At a glance` & `Quick Links` sidebar and expanded highlights/outcomes across the full container width.
  - Removed the four info/accreditation pill badges (`Est.`, `AICTE Approved`, `NBA Accredited`, `GTU Affiliated`) from `src/app/(site)/about/layout.tsx`.
- [x] **3.19** *(Central Library & Photo Clipping Fixes, 2026-12-19)*:
  - Removed **Books by college** table from `src/components/site-next/CentralLibrarySections.tsx`.
  - Defaulted `DetailPageLayout.tsx` & `EntryAlbumSlideshow.tsx` to uncropped `"fit"` (`object-contain`) so Event, CoE, NSS/NCC, and Society pages do not crop portrait posters/photos.
  - Updated Chairman/Principal/College Principal portraits (`chairman-message/page.tsx`, `principal-message/page.tsx`, `CollegeLandingPage.tsx`) to `aspect-[3/4]` with `object-cover object-top`; added `object-top` to `CommitteeMembers.tsx` & `PlacementPage.tsx` avatars; switched equipment thumbnails in `CenterPageSections.tsx` to `object-contain bg-paper-deep`.
- [x] **3.20** *(Admin Staff Wizards Experience Tab Fix, 2026-12-19)*:
  - Updated `src/components/admin-next/pages/AdminStaffWizardsPage.tsx` to check query errors, show existing `staff_work_experience` entries at the top with Edit/Update + Delete controls, add typed update handling (`handleSaveWorkExperience`), and show unmigrated legacy `staff_achievements` (`type = 'experience'`) rows with Edit & Convert.
- [x] **3.21** *(Remove `/admissions` Landing Page & References, 2026-12-21)*:
  - Deleted `src/app/(site)/admissions/page.tsx` and pointed `/admissions`, `/admissions/inquiry`, `/Home/Admissions`, and `/downloads` to `/courses` in `next.config.ts` (preserving `/admissions/intake-fees` and `/admissions/scholarships`).
  - Replaced internal `/admissions` links in `Footer.tsx`, `CollegeLandingPage.tsx`, `HeroNew.tsx`, `CTABanner.tsx`, `parents/page.tsx`, `home-popup.ts`, `intake-fees/page.tsx`, `scholarships/page.tsx`, `sitemap.ts`, and `build-search-index.ts`, plus added `20261221112000_remove_admissions_page_links.sql`.
- [x] **3.22** **Placement Order Setup (`placed_students` / Recruited Students Order):**
  - Updated `src/lib/placement.functions.ts` (`PlacedStudent.sortOrder`, `comparePlacedStudents`, `getPlacedStudents` ordering by `sort_order ASC NULLS LAST, batch_year DESC NULLS LAST, created_at DESC, student_name ASC, id ASC`, with column fallback until SQL runs) and `src/integrations/supabase/types.ts`.
  - Added optional `Display Order` input & `#N` manual-order badge in `/admin/tnp-hub` (`AdminTnpHubPage.tsx`) and `placed_students.sort_order` configuration in `AdminCrudManager.tsx` (blank = auto-ordered by latest batch & creation date).
- [ ] **3.23** **Accreditation Ordering Setup (`/about/accreditation` & `/admin/tables/accreditations`):**
  - Update `src/lib/accreditations.functions.ts` (`Accreditation` interface and `getAllAccreditations` to select and order by `sort_order ASC NULLS LAST, organization ASC`) so `/about/accreditation` displays recognitions & descriptions in controlled order.
  - Configure `accreditations.sort_order` help text and ordering (`nullsFirst: false`, fallback `organization ASC`) in `AdminCrudManager.tsx`.

---

## Phase 4: Verification & Rollout

- [ ] **4.1** Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` (including `scripts/build-search-index.ts`).
  - *2026-12-19: `tsc --noEmit` clean and edited files pass `eslint` (with Prettier CRLF rule disabled); full repo `lint` still has pre-existing `no-explicit-any` errors; `build` needs a fresh run after the 2026-12-19 edits.*
- [ ] **4.2** *(Public routes checked 2026-12-17; admin flows still need a logged-in check.)* Verify each public route locally (desktop + mobile) and test admin CRUD + upload flows (without regressing scoped roles or `revalidatePublicSite()`).
- [ ] **4.3** *(Change log 19–21 merged to `main`; latest 2026-12-19 changes ready to push.)* Document applied migrations and changes in `change_log/` per repository convention, run pending SQL migrations (`2.5`), and push to `main`.
