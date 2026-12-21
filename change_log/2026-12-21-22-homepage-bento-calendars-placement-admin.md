# 22 - Homepage Bento redesign, Academic Calendars, Placement ordering & Admin UX

Code and documentation changes are ready on `main`. Six SQL migrations under
`supabase/migrations/` (`20261221111500` through `20261221150000`) need to be
applied in the Supabase SQL Editor (followed by `NOTIFY pgrst, 'reload schema';`).

## Homepage Two-Tone Bento Redesign & Layout Spacing
- **Our Institutes** (`src/components/site-next/InstitutesBentoGrid.tsx`, `src/app/(site)/page.tsx`): uniform-height two-tone (`crimson` & `navy` / `paper-deep`) Bento institute cards with watermark college logos.
- **Trust Band** (`src/components/site-next/TrustBand.tsx`, `src/lib/homepage-layout.ts`, `src/components/site-next/CollegeLandingPage.tsx`): shared Bento pill band positioned directly above *Reasons students choose us* (`carousel`); migration `20261221143000_update_trust_badges_and_layout.sql` archives accreditation / ISO badges and inserts replacement institutional badges.
- **Reasons, Stats, Campus Life & Why SVIT** (`Carousel.tsx`, `StatsBentoGrid.tsx`, `CampusLifeGrid.tsx`, `WhyChooseGrid.tsx`): unified two-tone Bento cards, composite `EngineeringLabsIcon` without card photos/AI icons, 4-column adaptive Stats grid, and balanced Campus Life header link.
- **News & Events** (`NewsEventsSection.tsx`, `homepage.functions.ts`): shows up to 2 featured News posts, 5 uniform compact Latest Events rows, and proportional Upcoming Events row.
- **Recruiters Marquee** (`RecruitersMarquee.tsx`, `src/app/globals.css`): taller Bento cards (`h-28 md:h-32`), larger logos (`h-16 md:h-20`), pure CSS continuous auto-sliding (`@keyframes recruiter-marquee`) that pauses on hover/focus.
- **Tighter Vertical Spacing** (`site-styles.ts`, `TrustBand.tsx`, `NewsEventsSection.tsx`): reduced `sectionSpacing` to `py-[clamp(22px,2.8vw,34px)]` and internal margins.

## Dynamic Academic Calendars
- Added `20261221114500_academic_calendars.sql`, `docs/plans/academic-calendar-plan.md`, `academic-calendars.functions.ts`, and `academic-calendars-next.ts`.
- Added `/admin/academic-calendars` (`AdminAcademicCalendarsPage.tsx`) for college/course PDF uploads with scoped admin permissions, plus public `/academic-calendar` (`AcademicCalendarBrowser.tsx`), college/course page embeds, `sitemap.ts`, and `build-search-index.ts`.

## Placement (`placed_students`) Manual + Auto-Latest Ordering
- Added `20261221150000_placed_students_sort_order.sql` adding nullable `sort_order` to `placed_students` and updating `public.save_placement_content`.
- Updated `src/lib/placement.functions.ts` (`comparePlacedStudents`, `getPlacedStudents` with column fallback until SQL is run), `src/integrations/supabase/types.ts`, `AdminTnpHubPage.tsx` (optional **Display Order** input + `#N` badge), and `AdminCrudManager.tsx`.

## Footer, `/admissions` Removal, Accreditation & Scholarships
- Removed `/admissions` landing page (`src/app/(site)/admissions/page.tsx`), redirected `/admissions`, `/admissions/inquiry`, `/Home/Admissions`, and `/downloads` to `/courses` in `next.config.ts`, simplified footer to 2 columns (`Quick Links`, `Academics & Careers`), and added `20261221111500_footer_navigation_two_columns.sql` and `20261221112000_remove_admissions_page_links.sql`.
- Moved scholarship `description` below Eligibility on `src/app/(site)/admissions/scholarships/page.tsx`.
- Removed Recognitions `View document (PDF)` link on `src/app/(site)/about/accreditation/page.tsx`.

## Sports, NSS/NCC & Admin UX
- Added `20261221131500_sports_and_nss_ncc_permissions.sql` and updated `admin-sections.ts`, `AdminCrudManager.tsx`, `sports.functions.ts`, `SportsSection.tsx`, `sports-and-athletics/page.tsx`, `campus-life/events/page.tsx`, and `EventsBrowser.tsx` for `sports_secretary` uploads, NSS/NCC rights, exact sports count, and Sports Events / Achievements sections.
- Fixed `/admin/events` route scope prop (`src/app/admin/(dashboard)/events/page.tsx`).
- Added searchable staff combobox for `committee_members` (`SearchableCombobox.tsx`), sidebar search (`AdminSidebar.tsx`), department/archive filters on `/admin/staff-wizards` (`AdminStaffWizardsPage.tsx`), and dedicated `/admin/careers` page (`AdminCareersPage.tsx`).

## Verify
1. Apply `20261221111500` through `20261221150000` in Supabase SQL Editor and run `NOTIFY pgrst, 'reload schema';`.
2. Verify `npx tsc --noEmit` and `npm run build` pass cleanly.
3. Check homepage Bento sections, `/academic-calendar`, `/placement`, `/admin/careers`, `/admin/academic-calendars`, and `/admin/tnp-hub`.
