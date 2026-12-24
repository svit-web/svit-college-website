# 23 - Accreditation unification, About editor cleanup, Staff muster/support flag, History titles & Minor/Hons.

Code, migrations, and documentation changes ready on `main`. SQL migrations
applied by the site owner in Supabase SQL Editor on 2026-12-24:
- `20261224123000_add_minor_hons_degree_level.sql` (`ALTER TYPE ... 'Minor/Hons.'`)
- `20261224132400_move_muster_number_to_assignments.sql` (supersedes `20261224130800`)
- `20261224134200_backfill_history_milestone_titles.sql`

Pending confirmation: `20261224125300_staff_assignment_designation_nullable.sql`
(makes `staff_department_assignments.designation_id` nullable; run if not already applied, followed by `NOTIFY pgrst, 'reload schema';`).

## Accreditation Page & Admin Cleanup
- **Unified Recognitions section** (`src/app/(site)/about/accreditation/page.tsx`): merged the left table and right 3-card `.slice(0, 3)` column (both sourced from `public.accreditations`) into a single full-width Recognitions list showing each title, crimson status value, and full description below.
- **Hidden unused fields & sections in `/admin/page-editors/about`** (`src/components/admin-next/MetadataEditor.tsx`, `src/components/admin-next/pages/AdminPageEditor.tsx`, `src/app/admin/(dashboard)/page-editors/[slug]/page.tsx`):
  - Added `hiddenFields` support for nested keys inside single-key sections (kept on save).
  - Updated `omitKeys` filtering so omitted top-level keys stay hidden from **Other Fields** while remaining preserved on save (keeps `validateAboutPageMetadata` passing).
  - Hidden unused sections: `quickFacts`, `coreValues`, `facilities`, `media`, `contact`.
  - Hidden unused nested fields: `hero.portraitUrl` and `accreditation.{nbaText, nirfText, aicteText, recognitions}`.
- **Moved Accreditation & Disclosures to `/admin/tables/accreditations`**:
  - Added `src/components/admin-next/pages/AccreditationDisclosuresEditor.tsx` (edits only `metadata.accreditation` on `pages` row `slug = "about"`, preserves hidden keys and other metadata, validates via `validateAboutPageMetadata`, logs to `audit_logs`).
  - Mounted it below the `accreditations` CRUD table in `src/app/admin/(dashboard)/tables/[tableId]/page.tsx` and moved `"accreditation"` into `omitKeys` on `/admin/page-editors/about`. Both routes share the `about_us` section permission.

## Staff Wizards: Muster Number, Optional Designation, Support Flag & Duplicates Script
- **Department-level `muster_number`** (`20261224132400_move_muster_number_to_assignments.sql`, supersedes `20261224130800_muster_number_unique_per_department.sql`):
  - Moves muster numbers onto `staff_department_assignments` with a partial unique index `staff_assignments_dept_muster_unique` (active staff + active assignments only, non-destructive backfill).
  - Updated `src/integrations/supabase/types.ts`, `src/lib/muster-check.ts`, `src/lib/department-content.functions.ts`, `src/lib/faculty-import.ts`, and `src/components/admin-next/pages/AdminStaffWizardsPage.tsx` (fallback `a.muster_number ?? s.muster_number ?? null`, default muster display, inline **Muster** editor).
- **Optional Designation** (`20261224125300_staff_assignment_designation_nullable.sql`, `src/integrations/supabase/types.ts`, `AdminStaffWizardsPage.tsx`): allows saving department assignments with `designation_id = null`.
- **Support Staff flag (`staff_department_assignments.rank_group`)**:
  - Uses existing `rank_group` column (`"Support"` / `"Faculty"` / `null` — no migration needed).
  - Updated `src/lib/department-content.functions.ts` so grouping checks `isHead` → explicit `rank_group` → `designations.category` → legacy regex only when `category` is `null` (fixes `"Senior Library Assistant"` appearing under Faculty).
  - Added **Support staff** checkbox in **Add Assignment** and **Current Assignments** cards in `AdminStaffWizardsPage.tsx`, plus a **Support** badge and safer error message handling in catch blocks.
- **Read-only duplicate finder**: added `scripts/find-staff-duplicates.mjs` to list exact, swapped, and near-duplicate `staff_profiles` records without modifying data.

## History Milestone Titles, Chairman's Message & `Minor/Hons.` Degree Level
- **History Milestone Titles** (`20261224134200_backfill_history_milestone_titles.sql`, `src/components/admin-next/MetadataEditor.tsx`, `src/lib/pages.functions.ts`, `src/components/site-next/HistoryTimeline.tsx`): added `title` field in `/admin/page-editors/about` milestone items (`ARRAY_ITEM_EXPECTED_KEYS` + preview label), backfilled 14 live milestones, and rendered DB `m.title` in `HistoryTimeline`.
- **Chairman's Message** (`src/app/(site)/about/chairman-message/page.tsx`): moved portrait, name, and title to the top of the card (matching `/about/principal-message`), enabled `whitespace-pre-line` + escaped newline handling on `quote` and `strategicPlanText`, and removed literal quotes.
- **`Minor/Hons.` degree level** (`20261224123000_add_minor_hons_degree_level.sql`, `src/integrations/supabase/types.ts`, `AdminCrudManager.tsx`, `programmes.functions.ts`, `departments.functions.ts`, `courses/page.tsx`, `intake-fees/page.tsx`, `programs/[program]/page.tsx`, `DepartmentSections.tsx`): added `'Minor/Hons.'` to the `degree_level` enum and frontend selectors/labels.

## Verify
1. Confirm `20261224125300_staff_assignment_designation_nullable.sql` has been run in Supabase SQL Editor (`NOTIFY pgrst, 'reload schema';`).
2. `cmd /c "npx tsc --noEmit"` passed with exit code `0`.
3. Check `/about/accreditation`, `/admin/tables/accreditations`, `/admin/page-editors/about`, `/about/chairman-message`, `/about/history-vision-mission`, `/admin/staff-wizards`, and department staff pages (e.g., `"Senior Library Assistant"` under Support Staff).
