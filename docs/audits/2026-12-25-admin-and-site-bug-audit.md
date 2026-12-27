# Admin panel and public site bug audit (2026-12-25)

Read-only audit: four agents by area, plus a pass over the production database rules. Line numbers are
as of commit `89b68d5`.

**Status:** batch 1 (#1 to #14) fixed 2026-12-25, see `change_log/2026-12-25-27-audit-batch1.md`. #39 is
fixed too. Batch 2 (#15 to #45) fixed 2026-12-27, see `change_log/2026-12-27-29-audit-batch2.md`. Batch 3 fixed 2026-12-27 and 28, see change
log 30 (public pages) and 31 (admin, media, prevention). Still open: the findings marked "open" near the end.

- **C** = confirmed in a second check, against the code, production data, or both.
- **R** = reported by one reviewer with exact steps, not yet checked a second time. Check before fixing.

Paths: `pages/` is `src/components/admin-next/pages/`, `CRUD` is `src/components/admin-next/AdminCrudManager.tsx`.

## Batch 1: data loss, privacy, wrong public data

| # | Problem | Where | Fix | |
|---|---|---|---|---|
| 1 | Placement hub: if the page fails to load, Save stays enabled and trashes every draft/published student (1,153 live rows) and every published recruiter | `pages/AdminTnpHubPage.tsx:62-84`, `save_placement_content` | No editor or Save after a failed load; the function refuses an unexpected empty list | C |
| 2 | Placement hub: saving an old tab trashes students and recruiters added elsewhere since it loaded | same | Send the loaded ids; trash only ids that were loaded and then removed | C |
| 3 | Staff phone, gender and account id are readable with the public key (71 phones), as are trashed and draft rows of events, posts, achievements and others | anon SELECT policies `USING (true)` | Anon reads limited to published, non-trashed rows; private staff columns revoked from anon | C |
| 4 | Bulk Publish / Draft / Delete can act on the wrong rows: selection follows row position, not the record, across page, search, filter and sort changes | `CRUD:1701` | `getRowId`, and clear the selection when the list changes | C |
| 5 | Add photos to a saved entry, close, reopen, Save: the album is unlinked and its photos vanish | `CRUD:1097-1120, 2016, 2434` | Reload on close; never write `album_id` from the form | R |
| 6 | Restoring an entry or album brings back photos deleted earlier, and publishes them (51 such photos exist) | `cascade_album_soft_delete_to_media` | Restore only what was trashed together with the album | C |
| 7 | "Delete permanently" on a department or college also deletes its live events, posts, achievements, assignments and access, without saying so | `pages/AdminTrashPage.tsx` purge, `ON DELETE CASCADE` | Refuse while children exist and list them | C |
| 8 | Staff pages: 10 show no department and 8 show a department the person was removed from | `src/lib/staff.functions.ts:69-78` | Ignore trashed assignments; use any live one when none is primary; repair the data | C |
| 9 | Site search lists 23 trashed staff, linking to a 404 or hiding the live person with the same code | `scripts/build-search-index.ts:319-336` | Filter `deleted_at` | C |
| 10 | "Access Disabled" stays on screen after a new role is granted, while the user does have access | `user-management/actions.ts:262, 447, 500` | Refuse grants while disabled; work out the badge from live grants | C |
| 11 | Two editors of the About page overwrite each other's saved changes | `pages/AdminPageEditor.tsx:107`, `pages/AccreditationDisclosuresEditor.tsx:73` | Merge only the keys each screen owns, onto a fresh read | C |
| 12 | A read error fills Settings and Hero Appearance with defaults, and Save then stores them | `site-settings.functions.ts:52,67`, `theme.functions.ts:55` | Admin reads fail loudly; defaults for the public site only | C |
| 13 | Invalid JSON is saved over a sport's or homepage item's extra fields | `pages/AdminSportsPage.tsx:169`, `pages/AdminHomepagePage.tsx:401` | Block Save, as the page editor does | C |
| 14 | Switching college during a save puts one college's content on another | `pages/CollegePagesPanel.tsx:92,134,172` | Lock the picker while saving | C |

## Batch 2: work blocked, or success shown when nothing was saved

| # | Problem | Where | Fix | |
|---|---|---|---|---|
| 15 | Trashed items keep their slug, code, name or title: 34 unique indexes on 25 tables ignore `deleted_at`. The admin sees raw database text | database, `CRUD:1445` | Live-only indexes where reuse makes sense, plus a message naming the holder and offering a restore | C |
| 16 | A save the database quietly refuses (0 rows) reports success | `CRUD` update, delete, bulk; `EntryPhotosEditor`; SEO; scholarships, admissions, careers, homepage, sports | One shared write helper that treats 0 rows as "not saved" | C |
| 17 | Placed students cannot be restored from Trash or bulk published: the table has no `updated_by` | `AdminTrashPage`, `CRUD:151` | Add the column | C |
| 18 | Changing a college or department event to Global always fails, on a hidden field | `CRUD:1312-1328` | Clear `college_id` for wider scopes | C |
| 19 | A typed code or slug in the wrong format is replaced with one made from the name, with "Changes saved!" | `CRUD:1335-1360` | Normalise what was typed and say what was stored | C |
| 20 | A record whose department is a draft or trashed loses it in the picker | `CRUD:904-912` | Always show the current value, labelled | C |
| 21 | SEO edits are lost unless saved separately; the SEO link can be left dangling | `SeoEditor.tsx:87-130` | Save SEO with the record; hide it from people who cannot save it | R |
| 22 | Restore publishes everything, including former drafts | `AdminTrashPage.tsx:288-296` | Remember the status before deletion | C |
| 23 | Removing a department or achievement says "Removed." even when it failed | `pages/AdminStaffWizardsPage.tsx:922,962` | Check the result | C |
| 24 | A department admin is told a shared person has only one department, and the bin removes them from every department | same, `771, 922` | Count all departments; say so in the confirmation | R |
| 25 | "Open profile" on someone outside your departments opens a blank form (introduced with entry 26) | same, `462-520`, `StaffMatchDialog.tsx` | Offer "Add to my department" instead | R |
| 26 | CSV import: if the department step fails, a half-saved person is left behind; one department's muster number spills into others | `src/lib/faculty-import.ts:225-335` | Undo the new profile on failure; write the muster number to the assignment only | C |
| 27 | Trashed or archived staff keep their muster number (none affected today) | muster index | Free it when the person leaves, check on restore | C |
| 28 | An admin can remove their own Administrator role | `user-management/actions.ts:480` | Refuse for self and for the last admin | C |
| 29 | Two users hold the same role twice: the unique rule never fires over empty columns | `unique_user_role_scope`, `unique_user_section_scope` | `NULLS NOT DISTINCT` on live rows, after removing the copies | C |
| 30 | Password reset has no page to set a new password; reset emails also fail on the server | `login/actions.ts:63` | Add the page; the email fault is an operator task | C |
| 31 | Signing in without access returns to the login page with no message | `(dashboard)/layout.tsx` | Say so and sign out | R |
| 32 | Section access limited to a department (2 users, news and events) opens pages it cannot save on | `admin-sections.ts`, `can_write_section('x')` | Pass the scope in the policies, or hide the page | C |
| 33 | Someone with only Home Page access cannot save Hero Appearance | `src/lib/theme-next.ts:39` | Update instead of upsert | C |
| 34 | Editing a draft menu link publishes it; reordering new sub-links does nothing but says it worked | `pages/AdminMenusPage.tsx:205, 237, 302` | Set status on create only; renumber siblings | C (order: R) |
| 35 | Deleting a media folder hides the files inside it | `pages/AdminMediaPage.tsx:157` | Refuse while it has files | C |
| 36 | Lists stop at 1,000 rows (confirmed server limit). Inquiries inbox and export have no paging | `pages/AdminInquiriesPage.tsx:116`, `gallery.functions.ts:153` | Page through all rows | C |
| 37 | The submissions export lets a visitor's text run as an Excel formula | `pages/AdminInquiriesPage.tsx:270` | Escape leading `= + - @` | C |
| 38 | The form submission limit never triggers for visitors | `enforce_inquiry_submission_rate_limit` | `SECURITY DEFINER` | C |
| 39 | Placement saves, and staff restore/delete, do not refresh the public site | `src/app/lib/supabase/client.ts:32` | Refresh after those calls | C |
| 40 | A failed query is shown as "no vacancies" or a 404, and cached | several `.catch(() => [])` | Let the main query fail so the last good page stays | R |
| 41 | The same slug in two departments breaks both pages for posts, achievements and albums (none today) | `posts`, `achievements`, `gallery` functions | Unique live slugs for these three | C |
| 42 | Anything with a photo album (events, posts, achievements, sports, clubs, facilities, centres) cannot be deleted permanently: "tuple to be deleted was already modified". Nothing is lost | `cascade_entry_hard_delete_to_album` runs before the delete | Run it after the delete | C |
| 43 | `inquiry_forms.recipient_emails` is readable with the public key (3 forms) | anon grant on `inquiry_forms` | Grant the public columns only | C |
| 44 | "Reuse from existing event" says the photo album is linked, but the new event has no photos: the form never sends `album_id` since batch 1. Linking the same album would be worse, as trashing one event would hide the other's photos (none share one today) | `EventReusePicker.tsx`, `CRUD:1291` | Give the new event its own album with copies of the photo rows | C |
| 45 | Deactivated accounts stay in User Management under a scrambled address (3 today) | `user-management/actions.ts:162` | Leave out users with `deleted_at` | C |

## Batch 3: confusing

- **Fixed 2026-12-27.** **C** "Faculty" is printed for people with no designation, now possible (`department-content.functions.ts:102`).
- **Fixed 2026-12-27.** **C** The homepage placed-students count ignores `deleted_at` (none affected today).
- **Fixed 2026-12-27.** **C** `/Home/StaffDetails/:id` redirects to `/staff`, which does not exist. Now goes to `/colleges`.
- **Fixed 2026-12-27.** Confirmed. Links to clubs and centres that have no detail page (1 club today): site search, the
  Centre & Cells menu, the tabs on centre pages. The events page of such a club was also reachable.
- **Fixed 2026-12-28.** Confirmed. Items under a trashed or draft department still appear
  publicly (nothing affected today), and department events then link to a 404.
  `20261227150000_public_hide_items_of_hidden_departments.sql`
- **Fixed 2026-12-27.** Confirmed (no department has two today). A second head of department disappears from the staff list.
- **Fixed 2026-12-27.** Confirmed. News posts vanish at 05:30 on their expiry date; "today" is the UTC date, so past events linger until 05:30.
- **Fixed 2026-12-27.** Confirmed. A stray "0" on staff cards with under a year of teaching.
- **Fixed 2026-12-28.** Confirmed. Table search does nothing on recruiters, placed students and contact numbers.
- **Fixed 2026-12-28.** Confirmed. Raw database text for end date before start date, menu links with no URL, centres with no college.
- **Fixed 2026-12-28.** Confirmed. No busy state on several Save buttons, so a double click creates two.
- **Fixed 2026-12-28.** Confirmed. Save is allowed while a file is still uploading.
- **Fixed 2026-12-28.** Confirmed. Unsaved input is dropped when switching tabs or adding an achievement.
- **Fixed 2026-12-28.** Confirmed. Two admins editing the same record: the last save silently wins.
- **Fixed 2026-12-28.** Confirmed. GIFs lose animation and SVG logos are converted on upload.
- **Fixed 2026-12-28.** Confirmed. CSV template uses an employee code format the form rejects.
- **Fixed 2026-12-28.** Confirmed. Achievement import shows "Unknown error" for database errors.
- **Fixed 2026-12-28.** Confirmed. User management errors on section grants and profile edits are masked in production.
- **Fixed 2026-12-28.** Confirmed. Audit log write failures are never reported.
- **Fixed 2026-12-28.** Confirmed. Media: drag and drop does nothing, "Delete Permanently" only moves to Trash, picker shows 200 files.
- **Fixed 2026-12-28.** Confirmed. Labs: a hyphen cannot be typed in the slug; `college_admin` sees no departments.

Found while fixing batch 2:

- **Fixed 2026-12-28.** **C** Saving an inquiry form always sets it to published, so editing a draft form publishes it
  (`pages/AdminInquiriesPage.tsx`, `handleSaveForm`).
- **Fixed 2026-12-28.** **C** The confirmation for deleting an inquiry form says its submissions are deleted permanently. The form only
  moves to the trash (same file, `handleDeleteForm`).
- **C** Open. A college page shows no departments when that query fails, and is cached that way
  (`src/lib/colleges.functions.ts`, two `return []`).

Found while fixing batch 3, group 1:

- **C** Open. An expired news post stays readable at its own address and in the sitemap; only the lists drop it
  (`getPostBySlug` in `src/lib/posts.functions.ts`, `src/app/sitemap.ts`). The comment on the function says otherwise.
- **C** Open. Photo albums do not record the department of their event or achievement, so an album of a hidden department
  that is also shown in the Gallery stays there.
- **R** Open. Dates are shown in the visitor's time zone. In the Americas an event may show
  the day before (`formatDate` in `NewsEventsSection.tsx`, `src/lib/event-types.ts`).

Found while fixing batch 3, groups 2 to 4:

- **Fixed 2026-12-28.** **C** The staff form refused 61 existing employee codes that start with letters (`L226-LGS`), so
  the profiles of those people, 7 of them public, could not be saved.
- **Fixed 2026-12-28.** **C** A lab with its own page but no slug was linked as `/labs/null` (1 today, in `CSD`).
- **C** Open. Only the table screens, page editors and trash write to the audit log. Changes made in the staff wizard,
  labs, sports, menus, library, centre, placement and settings screens are not recorded.
- **C** Open. A new event needs a number in Sort Order, although 0 means "not set" (`AdminCrudManager`).

## Preventing a repeat

Done 2026-12-28: 1, 2 and 4, and tests for the shared helpers (`npm test`). Not done: the database tests of point 3 and
running any of this in CI. Proposal in `docs/plans/audit-batches-2-and-3-handoff.md`.


1. One shared write helper for the admin panel: checks the error, treats 0 rows as a failure, turns database
   errors into plain messages. A lint rule rejects writes whose result is ignored.
2. A database check script for CI: unique indexes that count trashed rows, anon policies that expose drafts or
   trash, `SECURITY DEFINER` functions without a role check. Exceptions are listed with a reason.
3. Tests for create, edit, duplicate, trash, restore, import and limited roles, against a local database.
4. A short checklist in `CLAUDE.md` for new admin features.
