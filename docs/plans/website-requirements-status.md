# Website Requirements - Task Titles & Completion Status

> Detailed steps live in [`website-requirements-todo.md`](./website-requirements-todo.md).
> Last updated 2026-12-17. Change log entries: [19](../../change_log/2026-12-17-19-review-fixes-event-urls.md),
> [20](../../change_log/2026-12-17-20-build-reliability.md), [21](../../change_log/2026-12-17-21-website-requirements-batch.md).

## Completed

- [x] **Trustee List & Trustee Photos in About Editor and Public Page** (`FR-16 / ISS-13`)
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

## Pending - Needs a Decision from the College (Phase 0)

- [ ] **Confirm Career Form Fields, CV Upload & Dr. Thaker Sir Workflow** (`FR-03 / ISS-03`): blocks the careers form and its storage
- [ ] **Confirm Admission / Intake Query Cleanup Scope** (`FR-04 / ISS-04`)
- [ ] **Confirm Food Court Vendor List Format** (`FR-14 / ISS-10`)
- [ ] **Confirm Student Media Gallery Placement** (`FR-23, FR-24 / ISS-17`)
- [ ] **Confirm HTML Sitemap Page & "Synchronous verify" Scope** (`ISS-20 / Section 3`)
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
- [ ] **Update Student Media Content & Enable Gallery Albums** (`FR-23, FR-24 / ISS-17`)

## Pending - Depends on the Decisions Above (Phases 2–3)

- [ ] **Add `sort_order` to `facilities` / `centers` / `student_clubs` (if needed)** (`FR-11 / ISS-11`)
- [ ] **Set Up Careers Form Storage / Submissions Schema** (`FR-03 / ISS-03`)
- [ ] **Build Career Application Form on `/careers`** (`FR-03 / ISS-03`)
- [ ] **Add Structured Vendor List Rendering on Facility Detail Pages** (`FR-14 / ISS-10`)
- [ ] **Update Campus Life Navigation & Section Ordering** (`FR-11 / ISS-11`)
- [ ] **Embed Student Media Gallery Albums on `/about/media` (if confirmed)** (`FR-23, FR-24 / ISS-17`)
- [ ] **Add HTML Sitemap Page (if confirmed)** (`ISS-20 / Section 3`)

## Verification & Rollout (Phase 4)

- [x] Typecheck (`tsc --noEmit`) clean; production build passes against production Supabase
- [ ] **Lint**: fails on 346 `no-explicit-any` errors already in the code (mostly admin components) plus warnings; not introduced by this work
- [ ] **Verify Admin Flows Logged In**: public routes were checked on a dev server; admin screens (user management, photo removal, Central Library downloads, page editors) still need a logged-in check
- [ ] **Deploy**: entries 19–20 are on `main`; entry 21's code changes are committed on `nextjs-migration` and need a push to `main`
