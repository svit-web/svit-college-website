# Website Requirements - Task Titles & Completion Status

> Detailed steps live in [`website-requirements-todo.md`](./website-requirements-todo.md).
> Last updated 2026-12-25. Change log entries: [19](../../change_log/2026-12-17-19-review-fixes-event-urls.md),
> [20](../../change_log/2026-12-17-20-build-reliability.md), [21](../../change_log/2026-12-17-21-website-requirements-batch.md),
> [22](../../change_log/2026-12-21-22-homepage-bento-calendars-placement-admin.md),
> [23](../../change_log/2026-12-23-23-no-explicit-any-cleanup.md),
> [24](../../change_log/2026-12-24-24-accreditation-muster-history-support-flag.md),
> [25](../../change_log/2026-12-24-25-trash-redesign-dashboard-counts.md).

## Completed

- [x] **Unify `/about/accreditation` Recognitions & Move Disclosures Editor to `/admin/tables/accreditations`** (2026-12-24): merged both `public.accreditations` sections into one full-width list; added `AccreditationDisclosuresEditor.tsx` under `/admin/tables/accreditations`; removed unused sections/fields (`quickFacts`, `coreValues`, `facilities`, `media`, `contact`, `hero.portraitUrl`, `accreditation.{nbaText, nirfText, aicteText, recognitions}`) from `/admin/page-editors/about` UI while preserving DB data on save
- [x] **Staff Wizards: Muster Number per Department, Optional Designation, Support Staff Flag & Duplicate Script** (2026-12-24): moved `muster_number` onto `staff_department_assignments` (`20261224132400`, applied), made `designation_id` nullable (`20261224125300`), wired existing `rank_group` as a **Support staff** toggle (fixes `"Senior Library Assistant"` appearing under Faculty), and added read-only `scripts/find-staff-duplicates.mjs`
- [x] **History Milestone Titles, Chairman's Message Layout & `Minor/Hons.` Degree Level** (2026-12-24): backfilled & rendered DB milestone titles (`20261224134200`, applied), moved Chairman's portrait to top with newline rendering, and added `'Minor/Hons.'` to `degree_level` (`20261224123000`, applied)
- [x] **Remove `/admissions` Landing Page & References** (`FR-04 / ISS-04`): deleted `admissions/page.tsx`, pointed `/admissions` & `/admissions/inquiry` redirects to `/courses` in `next.config.ts`, updated CTAs/breadcrumbs/footer/sitemap/search index (keeping `/admissions/intake-fees` and `/admissions/scholarships`), and added `20261221112000_remove_admissions_page_links.sql`
- [x] **Sitemap & Search Alignment (`ISS-20 / Section 3`)**: verified `/sitemap.xml` (`sitemap.ts`) + `robots.ts` + search index alignment; removed stale `/about/media`, `/admissions`, and individual facility leaf entries; no footer HTML `/sitemap` link needed
- [x] **2-Column Footer (`Quick Links` & `Academics & Careers`)**: updated `Footer.tsx` fallback and added `20261221111500_footer_navigation_two_columns.sql` removing `anti-ragging`, `grievance`, `parents`, `student-login`, and `sc-st` links
- [x] **Campus Life Menu & Tab Alignment, Overview Links & Facilities Anchor Redirects** (`FR-11 / ISS-11`): added Central Library before Sports and matched `CampusMegaPanel` & `CampusLifeNav` order; filtered 404 facility/event menu links; expanded `/campus-life` overview cards; included Auditorium and consolidated facility detail routes onto `/campus-life/facilities#<slug>` (+ `20261219113000_fix_campus_life_links.sql`)
- [x] **Central Library: Remove "Books by college" Breakdown** (`CentralLibrarySections.tsx`): removed per-college book table while keeping the total count stat
- [x] **Public Photo Clipping Fixes** (`DetailPageLayout`, `EntryAlbumSlideshow`, `chairman-message`, `principal-message`, `CollegeLandingPage`, `CommitteeMembers`, `PlacementPage`, `CenterPageSections`): defaulted detail page photos/slideshows to uncropped `fit` (`object-contain`), converted Leadership portraits to `aspect-[3/4]` with `object-top`, added `object-top` on avatars, and switched CoE/NSS equipment thumbnails to `object-contain`
- [x] **Staff Wizards Experience Tab View & Update Fix** (`/admin/staff-wizards` — `AdminStaffWizardsPage.tsx`): surfaced query errors, moved existing work experience records above the form with Edit/Update + Delete support, and surfaced legacy `staff_achievements` (`type = 'experience'`) entries with Edit & Convert
- [x] **Trustee List in About Editor & Table View on Public Page** (`FR-16 / ISS-13`): Name & Designation table below Board of Management; Board of Management photos updated to rectangular portrait frames (`aspect-[3/4]`, `object-top`)
- [x] **About Page Hero Info Pills Removed** (`src/app/(site)/about/layout.tsx`): removed the four `Est.` / `AICTE` / `NBA` / `GTU` pill badges below the About SVIT banner
- [x] **Redirect `/about/media` to `/gallery`** (`FR-23, FR-24 / ISS-17`): replaced `about/media/page.tsx` with `redirect('/gallery')`, added permanent redirect in `next.config.ts`, removed `/about/media` from `sitemap.ts`, and added `20261219110500_about_media_menu_to_gallery.sql`
- [x] **Academics Main Menu Navigation Updates**: added migrations to archive `/admissions` from the Academics submenu (`20261218160500_remove_admissions_from_academics_submenu.sql`) and point the top-level Academics item to `/courses` (`20261218160800_academics_menu_url_to_courses.sql`)
- [x] **`/courses` Cards & `/courses/[course]` Branches Table Layout**: removed `Intake` from `/courses` cards; added **Branches under `{course.name}`** table (`getBranchesByProgrammeCode`) below Learning Outcomes and above Recruiters; removed right-hand `At a glance` & `Quick Links` sidebar cards and expanded highlights/outcomes across full width
- [x] **About Page Editor Accordion Sections & Subsections (Collapsed by Default)**
- [x] **PageTransition Reduced-Motion Hydration Fix**
- [x] **Confirm & Update Disciplines Offered Heading to "Sports We Offer"** (`FR-01 / ISS-01`)
- [x] **Add `sort_order` Column & Sort Courses / Programmes by `sort_order`** (`FR-08, FR-26–28 / ISS-19`)
- [x] **Confirm Course Ordering Hierarchy** (`FR-27, FR-28 / ISS-19`)
- [x] **Confirm Hide Download Section Behavior** (`FR-06 / ISS-06`): links hidden everywhere, `/downloads` redirects (temporarily) to `/admissions`, Central Library downloads stay
- [x] **Hide Download Links in Navigation Menus** (`FR-06 / ISS-06`): main-menu item soft-deleted (footer one already was)
- [x] **Remove Hardcoded `/downloads` Links, Sitemap & Search Entries** (`FR-06 / ISS-06`)
- [x] **Confirm Academic Calendar Replacement in Live DB** (`FR-07 / ISS-07`): decision was to remove it entirely
- [x] **Replace Academic Calendar Menu/Content Links with Courses** (`FR-07 / ISS-07`): the only entry (a `downloads` notice linking to `#`) is soft-deleted; no menu or homepage item had it
- [x] **Clear Twitter Links from Settings & About Media Data** (`FR-25 / ISS-18`)
- [x] **Remove Twitter Button & Settings Input** (`FR-25 / ISS-18`)
- [x] **Clean Up Admission Page Fallback Steps** (`FR-04 / ISS-04`): code fallback only; the live step is item 1.1 below
- [x] **Render AICTE Accreditation PDF Links on `/about/accreditation`** (`FR-17, FR-18 / ISS-14`)
- [x] **Add PDF Uploader for `relatedDocuments` in About Page Editor** (`FR-18 / ISS-14`)
- [x] **Remove Legacy Unused `boardOfManagement` Block from Leadership Editor** (`FR-15 / ISS-13`)
- [x] **Sync Search Index with Sitemap** (`ISS-20 / Section 3`): the HTML sitemap page is still pending confirmation
- [x] **Regenerate Supabase TypeScript Types & Reconcile Pending Migrations**: types regenerated; 03–06 verified on production, 03 completed
- [x] **Run Typecheck & Production Build**: both pass. Lint: see Verification below
- [x] **Document Changes in `change_log/`**: entries 19–21

## Not part of the original list, done 2026-12-17

- [x] **Per-department event URLs** (`/departments/[dept]/events/[slug]`): fixed the build failing since 2026-11-15
- [x] **Code review fixes** (admin scope checks, trashed rows hidden, photo soft delete, hydration fix, types)
- [x] **Build reliability**: proxy cache turned off on the server, `.in()` batching, read retries, CI 4 min 16 s → 1 min 59 s

## Not part of the original list, done 2026-12-23 to 2026-12-25

- [x] **`no-explicit-any` cleanup**: 0 errors left, see [the plan](./no-explicit-any-cleanup-plan.md)
- [x] **Trash redesign** (`/admin/trash`): every deleted item on one page, grouped by deletion, with section filters, search and "Deleted by"
- [x] **Dashboard counts**: tiles no longer count trashed rows
- [x] **Readable password reset errors** in User Management
- [ ] **Password reset emails**: fail with a 500 from the self-hosted Auth server. Needs someone with server access to check `GOTRUE_SMTP_*`
- [ ] **Trash restore of `placed_students`**: fails because the table has no `updated_by` column
- [ ] **Academic calendars in Trash**: not listed until `types.ts` is regenerated with `academic_calendars`

## Pending - Needs a Decision from the College (Phase 0)

- [ ] **Confirm Career Form Fields, CV Upload & Dr. Thaker Sir Workflow** (`FR-03 / ISS-03`): blocks the careers form and its storage
- [x] **Confirm Admission / Intake Query Cleanup Scope & `/admissions` Removal** (`FR-04 / ISS-04`): `/admissions` page removed & references cleaned up 2026-12-21
- [ ] **Confirm Food Court Vendor List Format** (`FR-14 / ISS-10`)
- [x] **Confirm Student Media Gallery Placement** (`FR-23, FR-24 / ISS-17`): decided 2026-12-19 to redirect `/about/media` directly to `/gallery`
- [x] **Confirm Sitemap Setup** (`ISS-20 / Section 3`): `/sitemap.xml` (`sitemap.ts`) + `robots.ts` retained; no separate HTML `/sitemap` page/link needed
- [ ] **Confirm Campus Life Order** (`FR-11 / ISS-11`): needed before reordering nav and tiles

## Pending - Content from the College (Phase 1, via `/admin`)

- [ ] **Clean Up Residual Admission Inquiry References in DB** (`FR-04 / ISS-04`): live step 1 on `/admissions` still says "Fill Inquiry Form"; the home popup's second button still points to `/downloads` (now redirects to `/admissions`). Not changed without approval
- [ ] **Update Scholarship Page Records** (`FR-05 / ISS-05`)
- [ ] **Finalize Unconfirmed Course Details** (`FR-08 / ISS-08`)
- [ ] **Upload NSS/NCC Activity Photos** (`FR-02 / ISS-02`)
- [ ] **Upload Campus Life Photos** (`FR-09 / ISS-09`)
- [ ] **Set Campus Life Tile Ordering on Homepage** (`FR-11 / ISS-11`)
- [ ] **Add Lifts, Food Court & Detailed Facility Descriptions** (`FR-10, FR-12, FR-13 / ISS-10, ISS-12`)
- [ ] **Upload Board of Management Member Photos** (`FR-15 / ISS-13`)
- [ ] **Update Chairman's & Principal's Messages and Photos** (`FR-19, FR-20 / ISS-15`)
- [ ] **Add Student Committee Member Contact Details** (`FR-21, FR-22 / ISS-16`)
- [ ] **Enable Gallery Albums for Student Media in `/gallery`** (`FR-23, FR-24 / ISS-17`): `/about/media` now redirects to `/gallery`; album visibility/photos still managed via `/admin/tables/gallery_albums`

## Pending - Depends on the Decisions Above (Phases 2–3)

- [ ] **Add `sort_order` to `facilities` / `centers` / `student_clubs` (if needed)** (`FR-11 / ISS-11`)
- [ ] **Set Up Careers Form Storage / Submissions Schema** (`FR-03 / ISS-03`)
- [ ] **Build Career Application Form on `/careers`** (`FR-03 / ISS-03`)
- [ ] **Add Structured Vendor List Rendering on Facility Detail Pages** (`FR-14 / ISS-10`)
- [ ] **Update Campus Life Navigation & Section Ordering** (`FR-11 / ISS-11`)
- [ ] **Accreditation Ordering Setup (`accreditations.sort_order`)**: add `sort_order` column to `accreditations`, sort `getAllAccreditations()` by `sort_order` (falling back to `organization ASC`), and expose `sort_order` help text in `/admin/tables/accreditations`
- [x] **Placement Order Setup (`placed_students` / Recruited Students Order)**: added optional `sort_order` (`NULL` = auto latest by batch & date; numbered entries pinned first) across `20261221150000_placed_students_sort_order.sql`, `placement.functions.ts`, `AdminTnpHubPage.tsx`, and `AdminCrudManager.tsx`
- [x] **Redirect `/about/media` to `/gallery` (Replaces Embedded Media Albums)** (`FR-23, FR-24 / ISS-17`)
- [x] **Sitemap Verification & Cleanup (`/sitemap.xml`)** (`ISS-20 / Section 3`)

## Verification & Rollout (Phase 4)

- [x] Typecheck (`tsc --noEmit`) clean; edited files pass `eslint` (without Prettier CRLF rule); full repo lint still has pre-existing `no-explicit-any` errors
- [ ] **Lint**: fails on pre-existing `no-explicit-any` errors (mostly admin components) plus warnings; not introduced by this work
- [ ] **Verify Admin Flows Logged In**: public routes were checked on a dev server; admin screens (user management, photo removal, Central Library downloads, page editors) still need a logged-in check
- [ ] **Deploy / SQL Run**: entries 19–24 are on `main`; `20261224125300` (optional designation nullable) applied 2026-12-25; confirm any remaining earlier migrations (`20261218160500` through `20261221150000`) are applied in Supabase SQL Editor (`20261224123000`, `20261224132400`, and `20261224134200` already applied 2026-12-24)
