# Audit batches 2 and 3: handoff

For the agent that continues `docs/audits/2026-12-25-admin-and-site-bug-audit.md`. Batch 1 (#1 to #14) and
#39 are done and live. **Batch 2 is done (2026-12-27, change log 29): start with batch 3.**
**Batch 3 is done too (2026-12-28, change logs 30 and 31).** What is left is under "Needs a yes" at the end. The audit holds the finding, file and fix for each number. This file adds the order, the
decisions and what batch 1 taught us, so none of it has to be worked out again.

## How to work

- One package per session, in the order below. Read only the audit rows and files of that package.
- Do not repeat the audit. Items marked **C** are confirmed. Reproduce items marked **R** first, and mark them
  "not a bug" in the audit if they do not hold.
- Line numbers are from commit `89b68d5` and have moved. Search for the function name.
- Anything new you find goes into the audit as a new row. Do not fix it on the side.
- Error messages say what happened, that nothing was saved, and what to do next.

## Safety

- **The local `.env` points at the production database.** Every local save is a real save. Test with rows named
  `ZZ TEST ...`, delete them afterwards by exact id, and block writes in the browser (replace `window.fetch`)
  when a test has to touch real content.
- The database is reached only through the `supabase-selfhosted` MCP server. **Never SSH.** Follow
  `docs/infra/SELF_HOSTED_SUPABASE.md`.
- Before the first migration of a session, take a backup with the owner's OK: `scripts/backup-supabase.sh`. The last one is
  from 2026-12-27.
- Test each migration on production inside a `do $$ ... raise exception 'ROLLED BACK %', results; end $$` block.
  The exception undoes everything and returns the results. Then show the owner the migration and the results, and
  **wait for a yes** before applying it.
- Test limited roles in the same kind of block:
  `perform set_config('request.jwt.claims', json_build_object('sub', '<user id>', 'role', 'authenticated')::text, true);`
  `perform set_config('role', 'authenticated', true);` and back to `postgres` afterwards.
- If live code still needs the old shape, use three steps: compatible migration, deploy, cleanup migration.
- Before removing a column or grant, search for embedded reads too, such as `staff:staff_profile_id (...)`. Missing
  one blanked the committees page in batch 1.
- After a migration run `NOTIFY pgrst, 'reload schema';` and update `src/integrations/supabase/types.ts`.

## Git and deploy

- Work on `nextjs-migration`. Another developer pushes to `main`, so `git fetch` first and bring `origin/main` in.
  Never force-push, rebase or amend pushed commits.
- Commit with `git -c commit.gpgsign=false`. No `Co-Authored-By` line.
- Ask before pushing to `main`: that deploys to production. When approved:
  `git push --atomic origin nextjs-migration nextjs-migration:main`.
- The build takes about 3 minutes, and the server picks it up some minutes later. It is live when the
  `last-modified` date of `https://svitvasad.ac.in/search-index.json` changes. Public pages are cached for 5 minutes.

## Checks for every package

1. `npx tsc --noEmit`, `npx eslint <changed files>`, `npx next build` (then `git checkout next-env.d.ts`). About ten
   formatting errors in files outside this work already exist.
2. Try each fix in Chrome: the normal case, the failing case and the message. Stop at login screens and ask the owner.
3. `node scripts/public-pages-snapshot.mjs save <dir> [url]` before and after, then `diff <before> <after>`.
   Explain every difference.
4. Add a change log entry (next number in `change_log/README.md`) and mark the items fixed in the audit.

## Batch 2

Decisions below are recommendations. Follow them unless the owner says otherwise.

### Package A: small, high value (#44, #42, #17, #43, #45)

- #44: after the new event is saved, create its own album and copy the source's live `gallery_media` rows (same
  file addresses, no upload; the app never deletes stored files). Keep the rule that forms never send `album_id`.
- #42: turn `cascade_entry_hard_delete_to_album` into an AFTER DELETE trigger on all seven tables. Delete the album
  only if no other entry uses it.
- #43: check what the public form and `src/lib/submissions-next.ts` read before changing the grant.

### Package B: saves that do nothing or say the wrong thing (#16, #18, #19, #20, #21, #23, #34, #35)

- Start with #16: one shared write helper that returns the error, treats 0 rows as "not saved", and turns common
  database errors into plain messages. Use it in every place #16 names, then for the rest of this package.
  Package C needs it too.

### Package C: trash and reuse of names (#15, #22, #27, #41)

- Pattern to copy: `20261225120000_staff_identity_active_only.sql` and `StaffMatchDialog.tsx`.
- #15: rows in the trash no longer block a slug, code, name or title. Restoring one whose value is taken is refused
  and names the holder. List any index that should stay strict and why. Check for `ON CONFLICT` and `upsert` first: they
  stop working when an index becomes partial.
- #22: remember the status at deletion and restore that. Older rows without one come back as draft.
- #41: also cover events copied with #44, which keep the source's slug in another department.

### Package D: staff and import (#24, #25, #26)

- #24: "Remove" takes the person out of the admin's own department only. Trashing the whole profile is for global
  admins, or when no other department is left.
- 100-PAP and 932-DHP have two main departments. The owner accepts this, so do not change it.

### Package E: users and access (#28 to #33)

- #28: also refuse to remove or disable the last global admin.
- #29: show the owner the duplicate grants before removing them.
- #30: build the page. The mail server fault is for the server operator, so describe it and stop there.
- #32: pass the scope in the policies. Hide the page only if that does not work for a table.

### Package F: lists, forms and errors (#36, #37, #38, #40)

- #36: fix the inquiries inbox and export first. Test paging with a lowered page size, not with 1,000 test rows.
- #38: check that a normal visitor can still submit after the change.
- #40: only the main query of a page may fail. Menus and side content keep their fallbacks. Next then keeps
  serving the last good page.

## Batch 3

All items are listed under "Batch 3: confusing" in the audit. Most are **R**: reproduce first.

1. **Public pages:** "Faculty" for people with no designation, placed-students count and trash, `/Home/StaffDetails/:id`
   redirect, links to clubs and centres without a page, items under a trashed or draft department, second head of
   department, expiry and "today" in Indian time, stray "0" on staff cards.
2. **Admin forms and tables:** search on recruiters, placed students and contact numbers, raw database text, busy
   state on Save buttons, saving during an upload, input lost when switching tabs, two people editing one record
   (reuse the `updated_at` check in `src/lib/save-page-metadata.ts`), hyphen in the labs slug, departments for
   `college_admin`.
3. **Media and import:** GIF and SVG uploads, drag and drop, "Delete Permanently" wording, picker limit of 200, CSV
   template code format, "Unknown error" in the achievement import, profile edit errors hidden in production, audit
   log failures.
4. **Prevention:** the four points at the end of the audit. Propose the test setup and get a yes before adding
   dependencies or CI steps.

Public text follows the copy rules in `CLAUDE.md`: no em dashes, no filler, no exclamation marks.

## Report at the end of a session

What is fixed, how it was tested, what was not tested, what changed in the production database, and which package is
next. Keep it short.

## Needs a yes from the owner

Tests against a local database, for create, edit, duplicate, trash, restore, import and limited roles:

- Add the `supabase` CLI as a dev dependency and start it in Docker (`supabase start`) with the production **schema only**,
  dumped by `scripts/backup-supabase.sh`, and made-up rows. No production data and no production keys.
- Run with `npm run test:db`. Each test runs in a transaction that is rolled back.
- In CI, before the Docker build: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run test:db` and
  `supabase/checks/database-rules.sql`. A failure stops the deploy. It adds about 3 to 4 minutes (estimate).
