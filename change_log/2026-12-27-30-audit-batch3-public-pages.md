# 30 - Audit batch 3, group 1: public pages

Fixes the public page items under "Batch 3" in `docs/audits/2026-12-25-admin-and-site-bug-audit.md`.

Migration (self-hosted production): `20261227150000_public_hide_items_of_hidden_departments.sql`, **not applied yet**.
The code does not depend on it.

## Rules
- **"Today" is the date in India**: use `todayInIndia()` (`src/lib/india-date.ts`) to compare event and expiry dates,
  never the current UTC time. A news post stays up through its expiry date, like a MoU.
- **A club or centre is linked only when it has a detail page**, also in the menu, the tabs and site search.
- **Every head of department** is shown at the top of the staff page.
- Staff with no designation show none. Under half a year of experience shows nothing.
- Old `/Home/StaffDetails/...` links go to `/colleges`.
- After the migration, visitors see the events, news, achievements, labs, courses, clubs, albums and staff of a
  department only while that department is published. Placed students and MoUs stay.

## Verify
1. Search for "iShare": the club is not offered as a result, as it has no page.
2. `/Home/StaffDetails/12` opens the college list.
3. The staff pages of `ASH01` and `SVION` show no lone "0".
