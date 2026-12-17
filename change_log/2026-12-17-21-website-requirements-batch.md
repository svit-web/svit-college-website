# 21 - Website requirements: Downloads, Twitter, accreditation PDFs, search

Live data changes and the migration 03 fix are already on production. The code changes need a deploy.

## Downloads page hidden (FR-06 / ISS-06)
- `/downloads` redirects to `/admissions` (temporary, `next.config.ts`), so it is easy to bring back.
  The page and `downloads.functions.ts` are removed; the Central Library keeps its own downloads and
  admin still edits the `downloads` table.
- Links removed: footer defaults, the Fees card on `/admissions` (now "View intake and fees" to
  `/admissions/intake-fees`), "Syllabus" in course Quick Links, CTA banner and popup defaults
  (the second button is hidden when empty), sitemap, search index.
- Live: the main-menu "Downloads" item (`a689a1eb-...`) is soft-deleted. The footer one was already.
- Not changed (live data, not approved): the home popup's saved second button still points to
  `/downloads`, which now lands on `/admissions`.

## Academic Calendar removed (FR-07 / ISS-07)
- Live: the "Academic Calendar 2026-27" notice in `downloads` (`6c07a090-...`, link was `#`) is
  soft-deleted. No menu or homepage item mentioned it.

## Twitter removed (FR-25 / ISS-18)
- Code: removed from the footer icon map, `/about/media` (old Twitter/X entries are filtered out), and
  the Social Links fields in Admin > Settings. The `twitter:*` sharing meta tags stay.
- Live: removed `Twitter` (it was empty) from `app_settings.contact_info.social_links`, and the
  `https://twitter.com/SVITOfficial` entry from `pages.about.metadata.media.socialMedia`.

## Admissions fallback step (FR-04 / ISS-04)
- The code fallback step 1 is now "Choose a Programme". The live step 1 on `/admissions` still says
  "Fill Inquiry Form" (item 1.1, live data, not changed).

## Accreditation PDFs (FR-17, FR-18 / ISS-14)
- `/about/accreditation`: each recognition with a `document_url` shows "View document (PDF)"
  (AICTE, GTU and NIRF have one; NBA does not).
- Admin page editors: metadata keys ending in `fileUrl`/`documentUrl`/`pdfUrl` (About >
  Accreditation > Related Documents) get a file uploader instead of a text box.

## Board of Management list retired in the leadership editor (FR-15 / ISS-13)
- The public page reads `board_members`, so the old `leadership.boardOfManagement` list was never
  shown. The editor now points to Admin > Board Members; the saved data is left as is.

## Search index matches the sitemap (ISS-20)
- Added news posts (new "News" group), department programmes (`/programs/[id]`), Central Library,
  Centre of Excellence and NSS / NCC. Dropped `/campus` (redirected) and the CoE / NSS-NCC
  `/student-corner` duplicates.

## Migration 03 completed on production
- `20261029130000_central_library_staff_downloads.sql` was only half applied: the `downloads`
  category check lacked `'library'`, so Central Library downloads could not be saved. The check now
  includes it. Migrations 04-06, `20261217110000` and `20261217132000` were already applied.

## Verify
1. `/downloads` redirects to `/admissions`; no page links to it.
2. `/about/accreditation` shows three PDF links.
3. Footer and `/about/media` show Facebook, Instagram, LinkedIn only.
4. Admin > Central Library: a download with category Library saves.
5. Site search finds a news post and "NSS".
