# TODO — College-wise Dynamic "Why \<College\>" Section, Nursing (`SVION`) & Course Detail Mapping

> **Status (2027-01-02):** Code implementation for **A.2.1–A.2.4** (college-wise **Why \<College\>** heading/subtitle, fallback toggle, extra icons, admin hint) and **C.1.1–C.1.3** (`/programs/[program]` dynamic course details mapping) is **complete** (`eslint` + `tsc --noEmit` passed). Remaining items are content entry, optional enhancements, and browser QA.  
> **Related tracker:** [`website-requirements-todo.md`](./website-requirements-todo.md)

---

## Part A: College-wise Dynamic "Why \<College\>" (`why_choose`) Section

### Verified Current State (Code & Live DB)
- The **database and resolver already support college-scoped `why_choose` cards**:
  - `src/lib/homepage.functions.ts` — `getCollegeHomepageItems(slug)` queries `homepage_items` where `scope_type = 'college'` and `college_id = college.id`.
  - `src/app/(site)/colleges/[college]/page.tsx` — `resolve("why_choose")` uses college-specific rows when present, otherwise **silently falls back** to `scope_type = 'global'` rows.
  - `src/components/admin-next/pages/AdminHomepagePage.tsx` (`/admin/homepage`) — already includes a scope selector (`global` vs each college) for creating/editing `why_choose` items.
- **Why Diploma / Nursing currently show engineering text:** All **6 live `why_choose` rows** are `scope_type = 'global'` (`college_id = null`) with engineering-specific copy (*"AICTE-approved"*, *"250+ qualified professors"*, *"core engineering firms"*):
  1. `Industry-Ready Curriculum`
  2. `Expert Faculty`
  3. `Strong Placement Record`
  4. `Modern Infrastructure`
  5. `Research & Innovation`
  6. `Holistic Development`
- **Hardcoded heading & subtitle:** `src/components/site-next/CollegeLandingPage.tsx` (`WhySection`) currently hardcodes:
  - `title="A Place to Grow, Not Just Study"`
  - `subtitle="Faculty, infrastructure, research and industry links at ${college.shortCode}"`

### Registered Colleges (Verified Live IDs)

| Code | Name | Slug | Live `why_choose` Overrides |
| --- | --- | --- | --- |
| `SVIT` | Sardar Vallabhbhai Patel Institute of Technology | `svit-degree` | `0` (falls back to global) |
| `Diploma` | Sardar Vallabhbhai Patel Institute of Technology-Diploma | `diploma` | `0` (falls back to global) |
| `SVION` | Sardar Vallabhbhai Patel Institute of Nursing | `sardar-vallabhbhai-patel-institute-of-nursing` | `0` (falls back to global) |
| `MBA` | Sardar Vallabhbhai Patel Institute of Technology- Business Administration | `svit-mba` | `0` (falls back to global) |
| `SVICA` | Sardar Vallabhbhai Patel Institute of Computer Applications | `svica` | `0` (falls back to global) |
| `COA` | College of Architecture | `svit-coa` | `0` (falls back to global) |

### A.1 Content Setup TODO (Works Today in `/admin/homepage` — No Code Change Required)
- [ ] **A.1.1** Confirm copy (title, description, icon) for each college's **Why \<College\>** cards (usually 3–6 cards per college):
  - [ ] `Diploma` (`/colleges/diploma`) — replace global engineering wording (AICTE / core engineering / 250+ professors) with Diploma / polytechnic highlights.
  - [ ] `SVION` (`/colleges/sardar-vallabhbhai-patel-institute-of-nursing`) — nursing-specific highlights (see Part B below).
  - [ ] `SVIT` (`/colleges/svit-degree`) — engineering highlights (or keep inheriting global if intended).
  - [ ] `MBA` (`/colleges/svit-mba`) — management highlights.
  - [ ] `SVICA` (`/colleges/svica`) — BCA / B.Sc. (IT) / computer applications highlights.
  - [ ] `COA` (`/colleges/svit-coa`) — architecture / studio / COA-approved highlights.
- [ ] **A.1.2** In `/admin/homepage`, select each college scope and add its `why_choose` items with `is_active = true`, `status = 'published'`, and sequential `sort_order`.
- [ ] **A.1.3** Verify each college page also reviews `stat` and `trust_badge` overrides (`resolve()` applies the same fallback to global items).

### A.2 Optional Code & Admin UX Enhancements
- [x] **A.2.1** Make the section heading & subtitle configurable per college instead of hardcoded in `CollegeLandingPage.tsx` (`WhySection`):
  - Stored optional `why_title` and `why_subtitle` in `colleges.metadata` (read in `src/app/(site)/colleges/[college]/page.tsx`).
  - Exposed in `src/components/admin-next/pages/CollegePagesPanel.tsx` (`/admin/homepage` → College Pages).
  - Falls back to current default text when blank.
- [x] **A.2.2** Per-college fallback toggle when a college has **0** college-scoped `why_choose` items:
  - Added `inherit_global_why_choose` checkbox in `CollegePagesPanel.tsx` (defaults to `true`; uncheck to hide the section + its `AmbientBand` until college-specific cards are added).
- [x] **A.2.3** Expanded `iconMap` in `src/components/site-next/WhyChooseGrid.tsx` with `HeartPulse`, `Stethoscope`, `Hospital`, `Compass`, `Ruler`, `Laptop`, `Code2`, and `BookOpen`.
- [x] **A.2.4** Added an amber hint banner in `src/components/admin-next/pages/AdminHomepagePage.tsx` when viewing a college scope with 0 `why_choose` items.
- [ ] **A.2.5** Verify `/admin/homepage` **"Copy from global"** helper (optional convenience) so admins can duplicate global cards into a college and edit the text instead of creating 6 rows from scratch.

### A.3 Verification Checklist (After Implementation)
- [ ] Check `/colleges/diploma` shows Diploma-specific cards (no stray engineering copy).
- [ ] Check `/colleges/sardar-vallabhbhai-patel-institute-of-nursing` shows Nursing-specific cards.
- [ ] Check every other college page (`svit-degree`, `svit-mba`, `svica`, `svit-coa`) renders intended cards or hides cleanly.
- [ ] Confirm main homepage (`/`) global **Why SVIT** section is unaffected.
- [ ] Confirm non-global college admins can only edit their own college's `why_choose` items (RLS check).

---

## Part B: Nursing (`SVION`) Changes TODO

> **Target College:** Sardar Vallabhbhai Patel Institute of Nursing (`SVION`)  
> **College ID:** `6d23f114-906c-4c38-86c4-a9e7d4e97fff`  
> **Public Route:** `/colleges/sardar-vallabhbhai-patel-institute-of-nursing`

### B.1 Decisions / Content Needed from College
- [ ] **B.1.1** Collect the exact **list of Nursing changes** requested by the SVION team (paste/add under **B.6** below).
- [ ] **B.1.2** Confirm official regulatory/affiliation names and badges (e.g., INC, GNC, university affiliation) for trust badges and disclosures.
- [ ] **B.1.3** Confirm whether Nursing should reuse SVIT's main campus recruiters or show its own hospital/healthcare placement partners.

### B.2 College Landing Page (`/colleges/sardar-vallabhbhai-patel-institute-of-nursing`)
- [ ] **B.2.1** **Hero section:** verify `hero_kicker`, `tagline`, `hero_subhead`, `logo_url`, and upload SVION-specific `hero_photos` (`/admin/homepage` → College Pages).
- [ ] **B.2.2** **Why SVION (`why_choose`):** replace inherited global engineering cards with Nursing-specific cards (add under `SVION` scope in `/admin/homepage`, plus optional Nursing icons from **A.2.3**).
  - *Draft ideas to confirm with SVION:* Regulatory-approved curriculum, clinical & hospital training, nursing simulation labs, experienced nursing faculty, healthcare placement support, holistic patient-care ethos.
- [ ] **B.2.3** **Stats strip (`stat`):** add `SVION`-scoped stats (e.g., years, intake, hospital beds/tie-ups, faculty) instead of inheriting global engineering stats.
- [ ] **B.2.4** **Trust badges (`trust_badge`):** add `SVION`-scoped approvals/affiliations instead of inheriting global engineering badges.
- [ ] **B.2.5** **Vision & Mission:** verify/update `colleges.metadata.vision` and `mission_points` for SVION.
- [ ] **B.2.6** **Principal's Message:** verify `principal_name`, `principal_title`, `principal_message`, and `principal_photo_url`.
- [ ] **B.2.7** **Academic Calendars:** verify SVION calendars appear under the college landing page (`/admin/academic-calendars`).
- [ ] **B.2.8** **Recruiters / Hospital Partners:** confirm whether `CollegeLandingPage` should support college-scoped recruiters/clinical partners instead of only `getRecruiterLogos()`.
- [ ] **B.2.9** **Events:** verify whether `Events` on the SVION landing page should filter to `SVION` events (or stay global).

### B.3 Programmes, Courses & Intake
- [ ] **B.3.1** Review all SVION departments and courses in `/admin/tables/departments` and `/admin/tables/courses`.
- [ ] **B.3.2** Confirm `GNM` `degree_level` classification (`certificate` / Diploma — also tracked in `website-requirements-todo.md` **1.5**).
- [ ] **B.3.3** Verify intake, duration, eligibility, fees, highlights, and outcomes for each Nursing course (e.g. `B.Sc. Nursing`, `GNM`, etc.) on `/courses`, `/admissions/intake-fees`, and department pages.

### B.4 Staff, Labs & Campus Content
- [ ] **B.4.1** Verify SVION staff profiles, designations, `Support staff` flags, muster numbers, and **photos** (`/admin/staff-wizards`).
- [ ] **B.4.2** Review SVION labs & clinical facilities (`/admin/labs`, `/admin/tables/facilities`) and upload photos.
- [ ] **B.4.3** Upload SVION-specific gallery photos, events, and achievements.

### B.5 Verification Checklist (After Changes)
- [ ] No engineering terms (*"AICTE"*, *"core engineering firms"*, etc.) remain on `/colleges/sardar-vallabhbhai-patel-institute-of-nursing`.
- [ ] All SVION courses, fees, intake, and brochures match the approved prospectus.
- [ ] Staff photos (or initials fallback) render cleanly on SVION department staff pages.
- [ ] Mobile and desktop layout checked for hero, cards, principal message, and calendars.
- [ ] Ambient SVG animations and full-width header render cleanly behind/above content.

### B.6 Additional Nursing-Specific Changes (To Be Added)
- [ ] *(Add specific requested items here before starting implementation.)*

---

## Part C: Course / Program Detail Page Dynamic Mapping (`/programs/[program]`)

> **Issue Verified from Screenshots & Code (2027-01-02):**  
> `/admin/tables/courses` already stores rich details for courses (confirmed on **B.Sc. Nursing** under `SVION`: `intake = 60`, `fees_per_semester = 59000`, `description`, `duration = "4 Year"`, `eligibility`, `short_name = "B.Sc. Nursing"`, `year_started = 2022`, `duration_years = 4`), **but the public `/programs/[program]` page still renders the placeholder:**  
> *"Full program details (curriculum, eligibility, fees, career pathways and admission process) will be published here."*

### Verified Root Cause (Code)
- **`src/lib/departments.functions.ts` — `getCourseWithDept()` (lines 187–215):**
  - Only selects: `id, name, code, degree_level, metadata, department_id, short_name, year_started, duration_years, intake, departments(id, name, code)`.
  - **Does NOT select** `description`, `eligibility`, `fees_per_semester`, `duration`, `brochure_file_url`, or `tagline` from `public.courses`.
- **`src/app/(site)/programs/[program]/page.tsx` (lines 68–116):**
  - Renders only the 4 KPI cards (`Degree Level`, `Year Started`, `Intake`, `Duration`) plus `metadata.highlights` and `metadata.outcomes`.
  - When `highlights` and `outcomes` are empty, it unconditionally displays the placeholder message even though `description`, `eligibility`, and `fees_per_semester` are already saved in the database.

### C.1 Code Mapping TODO
- [x] **C.1.1** Extended `getCourseWithDept()` in `src/lib/departments.functions.ts` to select and return `description`, `eligibility`, `fees_per_semester`, `duration`, `brochure_file_url`, and `tagline`.
- [x] **C.1.2** Updated `src/app/(site)/programs/[program]/page.tsx` to render `tagline` (hero subtitle), `Fees / Semester` KPI card (`₹`-prefixed), `Overview` (`description`), `Eligibility`, `Download Programme Brochure` button (`brochure_file_url`), `highlights`, and `outcomes`. Placeholder now shows **only** when all detail fields are empty.
- [x] **C.1.3** Updated `generateMetadata()` in `/programs/[program]/page.tsx` to use `metaDescription(course.description)` when available.
- [ ] **C.1.4** Check whether `/courses/[course]/page.tsx` (parent programme route) also omits any populated `courses` columns (`eligibility`, `fees_per_semester`, `brochure_file_url`, `duration`).
- [ ] **C.1.5** Check whether `src/lib/departments.functions.ts` → `getCourseById()` or any other course detail query has the same missing columns.

### C.2 Database Content Cleanup & Verification TODO
- [ ] **C.2.1** Inspect **B.Sc. Nursing** and **GNM** (and audit all 38 rows in `/admin/tables/courses`) for stray formatting artifacts spotted in the admin screenshot:
  - Raw Markdown characters (e.g., `Nursing)**` inside `description`).
  - Redundant headings pasted inside field values (e.g., `ELIGIBILITY CRITERIA 1. B.Sc. Nursing...` inside `eligibility`).
  - Consistency between `duration` (`"4 Year"`) and `duration_years` (`4`), and currency formatting in `fees_per_semester` (`59000` vs `45,675`).
- [ ] **C.2.2** Decide whether **plain text** vs **sanitized/safe Markdown** should be rendered for `description` and `eligibility` (prefer clean text or safe formatting — avoid raw `**` leaking to visitors).
- [ ] **C.2.3** Optionally fill `metadata.highlights` and `metadata.outcomes` for courses that need bulleted highlights/outcomes alongside `description` and `eligibility`.

### C.3 QA Verification Checklist (After Implementation)
- [ ] Open `/programs/<bsc-nursing-id>` and verify `description`, `eligibility`, `fees_per_semester`, `intake`, `year_started`, and `duration` all display accurately (no placeholder sentence).
- [ ] Open `/programs/<gnm-id>` and verify all populated fields render cleanly.
- [ ] Spot-check at least 1 course per college (`SVIT`, `Diploma`, `MBA`, `SVICA`, `COA`, `SVION`) to ensure no raw Markdown (`**`), duplicated labels, or awkward empty states.
- [ ] Verify a course with genuinely empty details still shows a graceful fallback message.
- [ ] Confirm `fees_per_semester` on `/programs/[program]` matches `/admissions/intake-fees` for the same course.

