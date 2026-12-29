# Change log

One file per change, named `YYYY-MM-DD-NN-short-name.md`. Each entry lists what
changed, the files touched, any migration to apply, and how to verify.

## 2026-10-29 (branch `nextjs-migration`, uncommitted at time of writing)

| # | Change | Migration |
|---|---|---|
| 01 | [Central Library in Campus Life navigation](2026-10-29-01-central-library-navigation.md) | — |
| 02 | [Central Library dedicated page](2026-10-29-02-central-library-page.md) | `20261029120000_central_library.sql` |
| 03 | [Central Library staff, downloads & admin page](2026-10-29-03-central-library-admin.md) | `20261029130000_central_library_staff_downloads.sql` |
| 04 | [Department "Show in main menu" flag](2026-10-29-04-departments-show-in-menu.md) | `20261029140000_departments_show_in_menu.sql` |
| 05 | [Footer contact numbers (college-wise)](2026-10-29-05-footer-contact-numbers.md) | `20261029150000_contact_numbers.sql` |
| 06 | [Footer links driven by Menus / Nav](2026-10-29-06-footer-navigation-menu.md) | `20261029160000_footer_navigation_menu.sql` |
| 07 | [Column filters on admin tables (Menu Items)](2026-10-29-07-admin-table-column-filters.md) | — |
| 08 | [Librarian role: Central Library admin only](2026-10-30-08-librarian-role.md) (2026-10-30) | `20261030120000_librarian_role.sql` |
| 09 | [Library editors can read what /admin/library needs](2026-10-30-09-library-section-reads.md) (2026-10-30) | `20261030130000_library_section_reads.sql` |
| 10 | [Centre of Excellence & NSS / NCC pages + admin](2026-10-30-10-centre-pages.md) (2026-10-30) | `20261030140000_centre_pages.sql` |
| 11 | [Centre pages filled from existing content](2026-10-30-11-centre-pages-seed.md) (2026-10-30) | `20261030150000_centre_pages_seed.sql` (applied) |
| 12 | [Per-college hero & vision/mission, mobile sub-menus, recent-only menus](2026-10-30-12-college-pages-mobile-menu.md) (2026-10-30) | — |
| 13 | [All department events on Departmental Events pages](2026-11-02-13-department-events-all-types.md) (2026-11-02) | — |
| 14 | [Page transitions, loading indicator, larger recruiter marquee](2026-11-02-14-page-transitions-loading.md) (2026-11-02) | — |
| 15 | [Sort order for events on department, club and centre pages](2026-11-02-15-event-sort-order.md) (2026-11-02) | — |
| 16 | [MoUs by department, Placement MoUs page, department MoUs tab](2026-11-02-16-mous-by-department.md) (2026-11-02) | `20261102120000_mous_department_scope.sql` |
| 17 | [Programmes page, course fields, department scope, college content on departments](2026-11-02-17-programmes-scope-college-content.md) (2026-11-02) | `20261103120000_programme_entries.sql`, `20261103130000_achievements_college_backfill.sql` |
| 18 | [Academics menu, enquiry form removed, accreditation rename](2026-11-02-18-academics-menu-enquiry-removal.md) (2026-11-02) | — |
| 19 | [Code review fixes and per-department event URLs](2026-12-17-19-review-fixes-event-urls.md) (2026-12-17) | — |
| 20 | [Build reliability and faster CI](2026-12-17-20-build-reliability.md) (2026-12-17) | — |
| 21 | [Website requirements: Downloads, Twitter, accreditation PDFs, search](2026-12-17-21-website-requirements-batch.md) (2026-12-17) | completes `20261029130000` (03) |
| 22 | [Homepage Bento redesign, Academic Calendars, Placement ordering & Admin UX](2026-12-21-22-homepage-bento-calendars-placement-admin.md) (2026-12-21) | `20261221111500`, `20261221112000`, `20261221114500`, `20261221131500`, `20261221143000`, `20261221150000` |
| 23 | [No-explicit-any cleanup](2026-12-23-23-no-explicit-any-cleanup.md) (2026-12-23) | — |
| 24 | [Accreditation unification, About editor cleanup, Staff muster/support flag, History titles & Minor/Hons.](2026-12-24-24-accreditation-muster-history-support-flag.md) (2026-12-24) | `20261224123000` (applied), `20261224125300`, `20261224130800` (superseded), `20261224132400` (applied), `20261224134200` (applied) |
| 25 | [Trash redesign, dashboard counts, readable password reset errors](2026-12-24-25-trash-redesign-dashboard-counts.md) (2026-12-24) | — |
| 26 | [Staff codes and emails: trash no longer blocks, restore offered](2026-12-25-26-staff-code-email-trash.md) (2026-12-25) | `20261224125300` and `20261225120000_staff_identity_active_only.sql` (both applied) |
| 27 | [Audit batch 1: data loss, privacy and wrong public data](2026-12-25-27-audit-batch1.md) (2026-12-25) | `20261225140000`, `20261225141000`, `20261225150000` (applied) |
| 28 | [Public UI polish: logo loader, /colleges Bento, Enquire removal, header sizing & Campus Life images](2026-12-26-28-public-ui-logo-loader-colleges-bento.md) (2026-12-26) | — |
| 29 | [Audit batch 2: saves, trash and names, staff, access, lists and errors](2026-12-27-29-audit-batch2.md) (2026-12-27) | `20261227100000` to `20261227140000` (applied) |
| 30 | [Audit batch 3, group 1: public pages](2026-12-27-30-audit-batch3-public-pages.md) (2026-12-27) | `20261227150000` (applied) |
| 31 | [Audit batch 3, groups 2 to 4: admin forms, media and import, prevention](2026-12-28-31-audit-batch3-admin.md) (2026-12-28) | — |

**Apply migrations in the order above** on the self-hosted (production) Supabase,
then run `NOTIFY pgrst, 'reload schema';` (see `docs/infra/SELF_HOSTED_SUPABASE.md`).
Status at time of writing: 02's migration applied by the site owner; 03–06 pending.
Checked on production 2026-12-17: 03–06 are applied (03's `downloads` category check was missing
`'library'` and was completed that day, see 21), as are `20261217110000` and `20261217132000`.
On production as of 2026-11-02: 10–11, 16 and 17. For 16 the columns and backfill are confirmed;
its write policy can only be confirmed by testing as a department or Placement user.
The 2026-11-03 prefix on 17's migrations is a filename date only; they ran on 2026-11-02.

`src/integrations/supabase/types.ts` was regenerated from the production schema on 2026-12-17.
