# 19 - Code review fixes and per-department event URLs

No migration. Merged to `main` in PR #10 (2026-12-17) and deployed by the Docker build.

## Per-department event URLs (build fix)
Department event slugs are only unique within a department (`unique_event_slug_dept`), but
`/campus-life/events/[slug]` looked events up by slug alone. Four departments have an
`industrial-visit` event, so pre-rendering threw `PGRST116` and every build since 2026-11-15 failed.

- Department events: `/departments/[dept]/events/[slug]` (new route, inside the department layout,
  "Departmental Events" tab active).
- Global, college and club events stay at `/campus-life/events/[slug]`.
- An old `/campus-life/events/[slug]` link to a department event redirects when the slug names one
  department event and 404s when it is ambiguous.
- Every event link goes through `eventHref()` in `src/lib/event-links.ts`: sitemap, search index,
  homepage tiles and News & Events, Campus Life mega menu, club, centre and department pages.
- The mega menu and search index skip events without a detail page (they used to link to a 404).
- Shared detail view: `src/components/site-next/EventDetail.tsx`.

## Review fixes
- Admin: role and section grants reject a trust/college/department scope with no id; the OAuth
  callback only trusts `http`/`https` in `x-forwarded-proto`; Google login falls back to the site URL.
- Public data: trashed courses, About/Admissions pages and colleges no longer show (soft delete
  leaves `status = 'published'`, so queries must also filter `deleted_at`).
- Admin: removing an album photo soft-deletes it, so it can be restored from Trash.
- Site: `PageTransition` reduced-motion check is hydration-safe (was regenerating every page on the
  client when the visitor prefers reduced motion).
- `getAdminUser()` is wrapped in React `cache()` (one lookup per request instead of two).
- `src/integrations/supabase/types.ts` regenerated from production; casts that only existed for the
  stale types removed.
- Copy: filler and an unsourced claim removed from the sports section; footer accordion exposes
  `aria-expanded`.
- Formatting: Prettier applied repo-wide via `eslint --fix` (double quotes everywhere).

## Verify
1. `/departments/EE/events/industrial-visit` renders with the Departmental Events tab active.
2. `/campus-life/events/stem-workshop-for-school-students` redirects to `/departments/CIV/events/...`.
3. `/campus-life/events/industrial-visit` shows the not-found page.
