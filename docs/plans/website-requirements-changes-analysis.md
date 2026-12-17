# Website Requirements & Issue List — Codebase Analysis & Change Classification

> **Source specification:** `C:\Users\gpuuser\Downloads\website_requirements_issue_list.md`  
> **Status:** Draft for review — **no code or database changes have been implemented yet.**  
> **Basis:** Verified directly against the current Next.js App Router codebase (`src/app/`, `src/components/`, `src/lib/`, `supabase/migrations/`, `change_log/`).

---

## Executive Summary

Cross-checking all **28 Functional Requirements (`FR-01`–`FR-28`)**, **20 Issues (`ISS-01`–`ISS-20`)**, and **Section 3 (Sitemap / Multipaging)** against the live codebase shows that:

1. **Several items are already supported in code and only need Database / Admin Panel content updates** (e.g., NSS/NCC photo uploads, Scholarships, Board of Management photos & trustees, Chairman/Principal messages & photos, Committee contact details, Campus Life photos).
2. **A few items were already partially addressed in recent work** (see [`change_log/2026-11-02-18-academics-menu-enquiry-removal.md`](../../change_log/2026-11-02-18-academics-menu-enquiry-removal.md) and [`course-content-suggestions.md`](../../course-content-suggestions.md)), leaving only residual cleanup and verification.
3. **Several items require real Code Changes and/or Database Schema Migrations** because the feature, column, or UI wiring does not exist yet (e.g., Careers application form, `courses.sort_order` for course ordering/hierarchy, rendering `accreditations.document_url` PDFs on the public Accreditation page, hiding `/downloads` links, removing Twitter UI support, structured Vendor List on Food Court/Facilities, Campus Life ordering).
4. **Five items from Section 5 remain ambiguous** in the handwritten notes and should be confirmed before coding.

### Classification Legend

| Category | Meaning |
|---|---|
| **DB Records Only** | Admin UI and public site already support this. Fix by adding/editing/publishing rows in Supabase via `/admin` (or SQL). No code deploy needed. |
| **Code Change Only** | Requires editing Next.js routes, components, data loaders, or config. No schema/migration change. |
| **DB Migration + Code** | Requires a new SQL migration (columns/tables/RLS + `types.ts` update) plus admin/public code changes. |
| **Hybrid (Code + DB Records)** | Requires both code edits and updating live rows in Supabase (`menu_items`, `pages`, `courses`, `accreditations`, etc.). |
| **Clarification Needed** | Ambiguous wording in the handwritten notes; confirm exact intent before implementing. |

---

## 1. Master Classification Matrix

| FR / Issue | Topic | Classification | Current Codebase State | Required Action |
|---|---|---|---|---|
| **FR-01 / ISS-01** | Disciplines Offered | **Clarification Needed** (Code and/or DB Records) | `SportsSection.tsx` has heading `"Disciplines We Offer"` on Sports & Athletics; `courses.tagline` mentions discipline counts (`"9 disciplines"`, `"4 Disciplines"`). | Confirm if note refers to the Sports heading (→ Code change in `SportsSection.tsx`) or academic course taglines/listings (→ DB update in `courses` / `homepage_items`). |
| **FR-02 / ISS-02** | NSS/NCC Photos | **DB Records Only** *(Verify)* | `/admin/nss-ncc` (`AdminCenterPage.tsx`) already includes `EntryPhotosEditor` (multi-photo album upload) and public `/campus-life/nss-ncc` renders `EntryAlbumSlideshow`. | Upload photos to the `nss-ncc` centre record and linked NSS/NCC events/achievements via `/admin/nss-ncc`. Code change needed only if an inline activity-photo upload tab is wanted inside `/admin/nss-ncc`. |
| **FR-03 / ISS-03** | Career Section & Form (Dr. Thaker Sir) | **Code Change + DB Records** *(+ Storage policy if resume upload is required)* | `/careers` (`src/app/(site)/careers/page.tsx`) renders `homepage_items` (`item_type = 'job'`) with `mailto:` links only — **no form exists**. | Build a public Career Application Form on `/careers` backed by `inquiry_forms`/`inquiry_submissions` (or a dedicated table/Server Action + optional email notification). Clarify CV/PDF upload and Dr. Thaker Sir's role. |
| **FR-04 / ISS-04** | Admission / Intake Form Cleanup | **Hybrid (Minor Code + DB Records)** — *Mostly Done* | `/admissions/inquiry` & `InquiryForm.tsx` were already removed (`change_log/...-18`). `/admissions` fallback step 1 still says `"Fill Inquiry Form"`, and `change_log` notes live `homepage_items` / `home_popup` / `menu_items` still mention/link to it. | Update fallback step 1 in `src/app/(site)/admissions/page.tsx`; clean up `pages` (`admissions`), `homepage_items`, `home_popup`, and `menu_items` in DB. Review `/admissions/intake-fees` for any remaining unwanted text. |
| **FR-05 / ISS-05** | Scholarship Page | **DB Records Only** *(unless layout/fields change)* | `/admissions/scholarships` renders `scholarships` table grouped by `merit`, `govt`, `need`, `sports`, `other`; managed at `/admin/scholarships`. | Update/add scholarship records via `/admin/scholarships`. Confirm if any UI/field changes (e.g., deadlines, apply links) are required. |
| **FR-06 / ISS-06** | Hide Download Section | **Hybrid (DB Records + Code Change)** | `/downloads` is an active route linked from `menu_items`, `Footer.tsx` (`DEFAULT_COLUMNS`), `admissions/page.tsx`, `courses/[course]/page.tsx`, `sitemap.ts`, and `build-search-index.ts`. | Soft-delete/hide `Downloads` in `menu_items` (Admin → Menus), remove hardcoded links in `Footer.tsx`, `admissions/page.tsx`, `courses/[course]/page.tsx`, `sitemap.ts`, `build-search-index.ts`, and redirect or return `notFound()` on `/downloads` if the route itself must be inaccessible. |
| **FR-07 / ISS-07** | Replace Academic Calendar with Courses | **DB Records Check + Clarification** | No hardcoded "Academic Calendar" exists in `src/`. Academics menu already includes `Programmes` (`/courses`). | Inspect live DB `menu_items`, `homepage_items`, `downloads`, and `pages` for any remaining "Academic Calendar" entries and replace with `/courses`. |
| **FR-08 / ISS-08 & FR-26–28 / ISS-19** | Courses Content, Section, Ordering & Hierarchy (e.g. B.E. placement) | **DB Migration + Code + DB Records** | 12 programme descriptions/highlights/outcomes were seeded (`course-content-suggestions.md`), but **Confirm** items remain. **`courses` table has no `sort_order` column**, and `getAllProgrammes()` has **no `.order()`** at all. | Add `sort_order` to `courses` (SQL migration + `types.ts` + `AdminCrudManager`), sort by `sort_order` in `programmes.functions.ts`, `intake-fees.functions.ts`, and `departments.functions.ts`, set hierarchy order (e.g., B.E. first), and finalize unconfirmed course eligibility/names. |
| **FR-09 / ISS-09** | Campus Life Photos | **DB Records Only** | Homepage tiles (`homepage_items` `campus_life_tile`) support `image_url`; Campus Life banner uses `hero_appearance.campusLifePhoto`; Facilities/Clubs/Events/Sports use `EntryPhotosEditor`. | Upload photos via Admin → Homepage (tiles + Hero Appearance) and Campus Life admin sections. |
| **FR-10, 12, 13, 14 / ISS-10, 12** | Facilities (Lifts, Amenities, Descriptions, Food Court, Vendor List) | **Hybrid (DB Records + Optional Code Change)** | `facilities` table supports `name`, `subtitle`, `description`, `category` (`academic`/`amenities`), `album_id`, and `metadata.highlights`. `/campus-life/facilities/[...slug]` does **not** render a structured vendor list (`metadata.vendors`). | Add Lifts, Food Court, and richer facility descriptions in `/admin/tables/facilities`. If a structured Vendor List (beyond plain text/highlights) is desired, add `metadata.vendors` UI in `facilities/[...slug]/page.tsx` and admin. |
| **FR-11 / ISS-11** | Campus Life Ordering | **Hybrid (DB Records + Code Change / Optional Migration)** | Homepage tiles (`homepage_items`) already sort by `sort_order`. However, `CampusLifeNav.tsx` & `CampusMegaPanel.tsx` hardcode category order and sort mega-items by `created_at DESC`; `getAllFacilities()` & `getAllCenters()` sort alphabetically by `name` (no `sort_order`). | Reorder homepage `campus_life_tile` rows via `sort_order` in Admin. For `/campus-life` subpages and facility/centre grids, update code ordering (and add `sort_order` migration on `facilities`/`centers`/`student_clubs` if admin-controlled ordering is needed). |
| **FR-15, 16 / ISS-13** | Board of Management Photos & Trustees List | **DB Records Only** *(+ optional legacy admin cleanup)* | `board_members` table already has `photo_url`, `name`, `designation`, `sort_order`; `/about/board-of-management` renders photos; `/admin/tables/board_members` auto-provides `MediaUploader`. *(Legacy `LeadershipMessagesEditor` still has an unused `boardOfManagement` array.)* | Add/update trustees and upload photos via `/admin/tables/board_members`. Optionally remove the unused `boardOfManagement` editor block in `LeadershipMessagesEditor.tsx` to avoid admin confusion. |
| **FR-17, 18 / ISS-14** | AICTE Accreditation & PDF Upload | **Code Change + DB Records** | `accreditations.document_url` exists in DB and `/admin/tables/accreditations` renders a file/PDF uploader, **but `getAllAccreditations()` never selects `document_url` and `about/accreditation/page.tsx` never renders it**. Meanwhile `relatedDocuments` in `AdminPageEditor` has no PDF uploader (plain URL input only). | Select and render `document_url` download/view links on `src/app/(site)/about/accreditation/page.tsx` (and optionally add a PDF uploader for `relatedDocuments`), then upload the AICTE PDFs in `/admin/tables/accreditations`. |
| **FR-19, 20 / ISS-15** | Chairman's & Principal's Messages and Photos | **DB Records Only** | Chairman message + photo (`MediaUploader`) live in Admin → About Page (`LeadershipMessagesEditor`); Principal messages + photos live in `/admin/tables/principal_messages` (and per-college principals in `/admin/colleges`). | Update messages and upload photos via Admin → About Page, Principal Messages, and Colleges. |
| **FR-21, 22 / ISS-16** | Student Committees & Member Contact Details | **DB Records Only** | `committee_members` table already has `email` and `phone`; `CommitteeMembers.tsx` already renders `mailto:` and `tel:` links. | Update committees and member `email`/`phone` records via `/admin/tables/committees` and `/admin/tables/committee_members`. |
| **FR-23, 24 / ISS-17** | Student Media & Media Gallery | **DB Records Only** *(+ Optional Code Change)* | `/about/media` shows `pages.about.metadata.media` (`intro`, `publications`, `socialMedia`) and links to `/gallery`. `/gallery` renders `gallery_albums` where `show_in_public_gallery = true`. | Update `about` → `media` metadata in Admin → About Page, and set `show_in_public_gallery = true` on relevant albums in `/admin/tables/gallery_albums`. Code change only needed if `/about/media` should embed gallery albums directly. |
| **FR-25 / ISS-18** | Hide Twitter Button | **Code Change + DB Records** | `Footer.tsx`, `AdminSettingsPage.tsx`, and `about/media/page.tsx` still include `Twitter` (footer renders it if `social_links.Twitter` is non-empty). `DesktopUtilityBar` and `MobileNavPanel` already omit it. | Remove `Twitter` from `Footer.tsx`, `AdminSettingsPage.tsx`, and `about/media/page.tsx` (and clear `social_links.Twitter` / `about.media.socialMedia` in DB). |
| **ISS-20 & Sec. 3** | Sitemap & Multipaging Navigation | **Code Change + DB Records + Clarification** | `sitemap.ts` generates XML `/sitemap.xml`. No HTML `/sitemap` page exists. `scripts/build-search-index.ts` is missing recent routes (`/news/[slug]`, `/programs/[program]`, `/campus-life/central-library`, `/campus-life/centre-of-excellence`, `/campus-life/nss-ncc`). | Confirm scope (HTML `/sitemap` page vs XML/search/menu structure); sync `build-search-index.ts` with `sitemap.ts`; review `menu_items` in DB for Academics/Campus Life/About multipage links. |

---

## 2. Detailed Per-Area Change Breakdown

### A. Academic & Student Information (`FR-01`–`FR-08`, `FR-26`–`FR-28`)

1. **Disciplines Offered (`FR-01` / `ISS-01`)**
   - **Code location:** [`src/components/site-next/SportsSection.tsx`](../../src/components/site-next/SportsSection.tsx#L158-L189) renders `<SectionHeading eyebrow="Our Sports" title="Disciplines We Offer" />`, and `SportsStats` renders `"Outdoor Disciplines"` / `"Indoor Disciplines"`. Meanwhile, [`src/components/site-next/CollegeLandingPage.tsx`](../../src/components/site-next/CollegeLandingPage.tsx#L263) renders `"Programmes at {shortCode}"`.
   - **Required change:** Confirm whether the note is flagging `"Disciplines We Offer"` on the Sports page (fix: rename heading in `SportsSection.tsx`, e.g., `"Sports We Offer"` / `"Sports & Games"`) or a misconfigured tagline/homepage item (fix in `courses` / `homepage_items`).

2. **NSS/NCC Photos (`FR-02` / `ISS-02`)**
   - **Code location:** [`src/components/admin-next/pages/AdminCenterPage.tsx`](../../src/components/admin-next/pages/AdminCenterPage.tsx#L296-L308) (`OverviewTab`) already embeds `EntryPhotosEditor` for `tableId="centers"`, and [`src/app/(site)/campus-life/nss-ncc/page.tsx`](../../src/app/(site)/campus-life/nss-ncc/page.tsx) passes `album` to `DetailPageLayout`.
   - **Required change:** **DB Records Only** — upload photos in Admin → NSS / NCC (`Overview & Photos`) and on individual NSS/NCC events (`/admin/events`) or achievements (`/admin/tables/achievements`).

3. **Career Form (`FR-03` / `ISS-03`)**
   - **Code location:** [`src/app/(site)/careers/page.tsx`](../../src/app/(site)/careers/page.tsx) only reads `getJobListings()` and renders `mailto:` links.
   - **Required change:**
     - Create a client form component (e.g., `src/components/site-next/CareerApplicationForm.tsx`) with fields such as Name, Email, Phone, Position/Department, Qualification/Experience, Message, and optional CV upload.
     - Wire submission either via existing [`submitForm`](../../src/lib/submissions-next.ts) (`inquiry_forms` row with `slug = 'careers'`, visible in `/admin/inquiries`) or a dedicated Server Action / email dispatch (to Dr. Thaker Sir / HR).
     - If public visitors must upload a resume PDF directly, add a rate-limited Server Action using `supabaseAdmin` storage upload (since browser `MediaUploader` requires admin auth).

4. **Admission / Intake Form Cleanup (`FR-04` / `ISS-04`)**
   - **Code location:** [`src/app/(site)/admissions/page.tsx`](../../src/app/(site)/admissions/page.tsx#L23-L35), [`src/app/(site)/admissions/intake-fees/page.tsx`](../../src/app/(site)/admissions/intake-fees/page.tsx), and [`change_log/2026-11-02-18-academics-menu-enquiry-removal.md`](../../change_log/2026-11-02-18-academics-menu-enquiry-removal.md).
   - **Required change:**
     - Update `fallbackContent.steps[0]` in `admissions/page.tsx` (`"Fill Inquiry Form"` → updated admission step).
     - Update live DB rows in `pages` (`slug = 'admissions'`), `homepage_items` (hero/promo links pointing to `/admissions/inquiry`), `app_settings` (`home_popup`), and `menu_items` (`"Admissions 2026-27"`).

5. **Scholarship Page (`FR-05` / `ISS-05`)**
   - **Code location:** [`src/app/(site)/admissions/scholarships/page.tsx`](../../src/app/(site)/admissions/scholarships/page.tsx) and [`src/components/admin-next/pages/AdminScholarshipsPage.tsx`](../../src/components/admin-next/pages/AdminScholarshipsPage.tsx).
   - **Required change:** **DB Records Only** via `/admin/scholarships` (unless specific UI/schema additions like external application URLs or deadlines are requested).

6. **Hide Download Section (`FR-06` / `ISS-06`)**
   - **Code locations referencing `/downloads`:**
     - [`src/components/site-next/Footer.tsx`](../../src/components/site-next/Footer.tsx#L79) (`DEFAULT_COLUMNS`)
     - [`src/app/(site)/admissions/page.tsx`](../../src/app/(site)/admissions/page.tsx#L102)
     - [`src/app/(site)/courses/[course]/page.tsx`](../../src/app/(site)/courses/[course]/page.tsx#L122)
     - [`src/app/sitemap.ts`](../../src/app/sitemap.ts#L51)
     - [`scripts/build-search-index.ts`](../../scripts/build-search-index.ts#L214-L220)
     - [`src/app/(site)/downloads/page.tsx`](../../src/app/(site)/downloads/page.tsx)
   - **Required change:**
     - **DB:** Soft-delete/draft the `Downloads` item in `menu_items` (under `main_navigation` → Academics and `footer_navigation`).
     - **Code:** Remove hardcoded `/downloads` links in `admissions/page.tsx`, `courses/[course]/page.tsx`, `Footer.tsx`, `sitemap.ts`, and `build-search-index.ts`. Decide whether `/downloads` should return `notFound()` / redirect to `/admissions` in `next.config.ts` (note: Central Library downloads on `/campus-life/central-library` use `library_resources`, separate from `/downloads`).

7. **Academic Calendar → Courses (`FR-07` / `ISS-07`)**
   - **Code location:** No `"Academic Calendar"` exists in `src/`.
   - **Required change:** Check live Supabase `menu_items`, `homepage_items`, `downloads`, and `pages` for any `"Academic Calendar"` links/labels and replace/point to `/courses`.

8. **Courses Content, Ordering & Hierarchy (`FR-08`, `FR-26`–`FR-28` / `ISS-08`, `ISS-19`)**
   - **Schema gap:** `courses` in [`src/integrations/supabase/types.ts`](../../src/integrations/supabase/types.ts#L1105-L1134) has **no `sort_order` column**.
   - **Code locations:**
     - [`src/lib/programmes.functions.ts`](../../src/lib/programmes.functions.ts#L29-L41) (`getAllProgrammes` has no `.order()`)
     - [`src/lib/intake-fees.functions.ts`](../../src/lib/intake-fees.functions.ts#L34) (orders by `name` only)
     - [`src/lib/departments.functions.ts`](../../src/lib/departments.functions.ts) (department courses)
     - [`src/app/(site)/courses/page.tsx`](../../src/app/(site)/courses/page.tsx#L18-L23) (groups by `LEVELS`: Undergraduate, Postgraduate, Diploma, Doctorate)
     - [`src/components/admin-next/AdminCrudManager.tsx`](../../src/components/admin-next/AdminCrudManager.tsx#L265-L290)
   - **Required change:**
     - **DB Migration:** Add `sort_order integer NOT NULL DEFAULT 0` to `courses` (with index + PostgREST reload), regenerate `types.ts`.
     - **Code:** Update `getAllProgrammes()` (and `getAllCoursesWithIntakeFees()` / department courses) to `.order("sort_order", { ascending: true }).order("name", { ascending: true })`. Expose `sort_order` cleanly in `AdminCrudManager`.
     - **DB Records:** Set `sort_order` values matching the agreed academic hierarchy (e.g., B.E. first) and resolve the **Confirm** rows noted in [`course-content-suggestions.md`](../../course-content-suggestions.md#L11-L24) (e.g., `GNM` degree level → `certificate`/Diploma, `M.E.` naming, eligibility figures).

---

### B. Campus Life & Facilities (`FR-09`–`FR-14` / `ISS-09`–`ISS-12`)

1. **Campus Life Photos (`FR-09` / `ISS-09`) — DB Records Only:**
   - Upload `image_url` on `campus_life_tile` items (`Admin → Homepage → Homepage Items`), `campusLifePhoto` (`Admin → Homepage → Hero Appearance`), and Entry albums on Facilities, Clubs, Events, Sports.
2. **Facilities Details, Lifts, Food Court & Vendor List (`FR-10`, `FR-12`, `FR-13`, `FR-14` / `ISS-10`, `ISS-12`):**
   - **DB Records:** Add/publish facility rows (Lifts, Food Court, campus amenities) with full `description`, `highlights`, and album photos in `/admin/tables/facilities`.
   - **Optional Code Change (FR-14 Vendor List):** [`src/app/(site)/campus-life/facilities/[...slug]/page.tsx`](../../src/app/(site)/campus-life/facilities/[...slug]/page.tsx) currently renders only `description`, `album`, and `metadata.highlights`. If vendors (e.g., Food Court stalls/vendors) should be rendered as a dedicated table/card grid rather than text inside `description`/`highlights`, add support for `metadata.vendors` (`{ name, category, items, timings }[]`) on the facility detail page and in `AdminCrudManager`.
3. **Campus Life Ordering (`FR-11` / `ISS-11`):**
   - **Homepage tiles:** Already ordered by `homepage_items.sort_order` (DB update only).
   - **Campus Life tabs & mega-menu:** [`CampusLifeNav.tsx`](../../src/components/site-next/CampusLifeNav.tsx#L18-L27) and [`CampusMegaPanel.tsx`](../../src/components/site-next/nav/CampusMegaPanel.tsx#L61-L147) hardcode category order and sort items by `created_at` descending.
   - **Facilities & Centres lists:** `facilities` and `centers` tables have no `sort_order` column and sort alphabetically by `name`. Adding admin-controlled ordering requires a `sort_order` migration on `facilities`/`centers` (and `student_clubs` if needed) + `.order("sort_order")` in `*.functions.ts`.

---

### C. Administration & Accreditation (`FR-15`–`FR-20` / `ISS-13`–`ISS-15`)

1. **Board of Management & Trustees (`FR-15`, `FR-16` / `ISS-13`) — DB Records Only:**
   - `/about/board-of-management` reads `board_members` (with `photo_url`, `name`, `designation`, `sort_order`). `/admin/tables/board_members` already provides `<MediaUploader type="image" />` for `photo_url`.
   - *Optional code cleanup:* Remove the legacy unused `boardOfManagement` array from [`LeadershipMessagesEditor.tsx`](../../src/components/admin-next/pages/LeadershipMessagesEditor.tsx#L205-L269) so admins aren't misled into editing `pages.metadata.leadership.boardOfManagement`.
2. **AICTE Accreditation & PDF Upload (`FR-17`, `FR-18` / `ISS-14`) — Code Change + DB Records:**
   - `accreditations.document_url` already exists in the schema and has a file uploader in `/admin/tables/accreditations`, **but** [`getAllAccreditations()`](../../src/lib/accreditations.functions.ts#L26) omits `document_url` and [`about/accreditation/page.tsx`](../../src/app/(site)/about/accreditation/page.tsx) never renders it.
   - **Code change:** Add `document_url` to `getAllAccreditations()` and render a View/Download PDF link/card on `/about/accreditation` whenever `acc.document_url` is set. Also consider adding a file-upload widget for `accreditation.relatedDocuments` in `AdminPageEditor` (or consolidating disclosure PDFs into `accreditations` / `downloads`).
3. **Chairman's & Principal's Messages/Photos (`FR-19`, `FR-20` / `ISS-15`) — DB Records Only:**
   - Chairman message + photo: Admin → Website CMS → About Page (`LeadershipMessagesEditor`).
   - Principal message(s) + photo(s): Admin → Website CMS → Principal Messages (`/admin/tables/principal_messages`) and per-college principals under Admin → Academics → Colleges (`/admin/colleges`).

---

### D. Committees, Media & Social (`FR-21`–`FR-25` / `ISS-16`–`ISS-18`)

1. **Committees & Contact Details (`FR-21`, `FR-22` / `ISS-16`) — DB Records Only:**
   - `committee_members` already supports `email` and `phone`, and [`CommitteeMembers.tsx`](../../src/components/site-next/CommitteeMembers.tsx#L58-L79) already renders them. Populate missing contacts in `/admin/tables/committee_members`.
2. **Student Media & Gallery (`FR-23`, `FR-24` / `ISS-17`) — DB Records (+ Optional Code):**
   - Update `pages.about.metadata.media` in Admin → About Page, and ensure student media albums in `/admin/tables/gallery_albums` have `status = 'published'` and `show_in_public_gallery = true`.
   - *Optional code change:* Embed featured student-media albums directly on `/about/media` instead of only linking to `/gallery`.
3. **Hide Twitter Button (`FR-25` / `ISS-18`) — Code Change + DB Records:**
   - Remove `Twitter` from `socialIconMap` in [`Footer.tsx`](../../src/components/site-next/Footer.tsx#L36-L42), from the platform list in [`AdminSettingsPage.tsx`](../../src/components/admin-next/pages/AdminSettingsPage.tsx#L138), and from `socialIcons` in [`about/media/page.tsx`](../../src/app/(site)/about/media/page.tsx#L14-L15). Also clear any saved `Twitter` entries in `app_settings` (`contact_info.social_links`) and `pages.about.metadata.media.socialMedia`.

---

### E. Sitemap & Multipaging (`ISS-20` & Section 3)

- **XML Sitemap vs. Search Index:** [`src/app/sitemap.ts`](../../src/app/sitemap.ts) covers static + dynamic routes, but [`scripts/build-search-index.ts`](../../scripts/build-search-index.ts) is missing `/news/[slug]`, `/programs/[program]`, `/campus-life/central-library`, `/campus-life/centre-of-excellence`, and `/campus-life/nss-ncc`, and still indexes `/campus` (which redirects) and `CENTERS_WITH_OWN_PAGE` under `/student-corner/*`.
- **Navigation / Multipaging:** Most sections listed in Section 3 (Academics, Admissions, Courses, Campus Life, Facilities, Student Activities, Committees, Accreditation, Administration) already have dedicated Next.js routes, wired through Supabase `menu_items`. Clarify if an **HTML `/sitemap` page** for visitors is also wanted.

---

## 3. Items Requiring Owner Confirmation Before Implementation

1. **FR-01 / ISS-01 (Disciplines Offered):** Does this refer to the `"Disciplines We Offer"` heading inside `SportsSection.tsx` (Sports & Athletics), or to academic course taglines / college programmes?
2. **FR-03 / ISS-03 (Career Form & Dr. Thaker Sir):** Should `/careers` use an on-page application form saving to `inquiry_submissions` (like Inquiries Inbox), also send email notifications to Dr. Thaker Sir, and accept CV/PDF file uploads?
3. **FR-04 / ISS-04 ("remove unwanted query"):** Confirm that removing `/admissions/inquiry` (already done) + cleaning up `"Fill Inquiry Form"` text and old `/admissions/inquiry` links in DB covers this, or if `/admissions/intake-fees` also needs changes.
4. **FR-06 / ISS-06 (Hide Download Section):** Should `/downloads` only be hidden from menus/links (and `/campus-life/central-library` downloads kept), or should `/downloads` itself return 404 / redirect?
5. **FR-27–28 / ISS-19 (Course Ordering & Hierarchy):** Confirm the exact display order (e.g., B.E. → B.Arch → BID → B.Sc IT → BCA → BBA → B.Sc Nursing under Undergraduate; M.E. → MBA → MCA under Postgraduate; Diploma Engg → GNM under Diploma) and verify the **Confirm** rows in `course-content-suggestions.md`.
6. **Section 3 / ISS-20 ("Sitemap", "Multipaging", "Synchronous verify"):** Confirm whether an HTML `/sitemap` page is required in addition to `/sitemap.xml` and `menu_items` navigation updates, and clarify what `"Synchronous verify"` refers to.
