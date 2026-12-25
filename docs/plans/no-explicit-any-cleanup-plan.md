# Plan: finish the `no-explicit-any` cleanup (batches 3–7)

Handoff for a fresh agent. Read `CLAUDE.md`, `AGENTS.md` and `PRODUCT.md` first.

## State on 2026-12-17

- Branch `nextjs-migration`. `main` was fast-forwarded to `cd3688c`.
- Done:
  - Batch 1 (`2c8befa`): data layer and public components.
  - Batch 2 (`cd3688c`): 16 small admin files.
  - Batch 3 (`9329fa2`): SeoEditor, AdminLabsPage, library-admin.ts, EntryPhotosEditor
    (plus a one-line `album_id` narrowing in AdminCenterPage and AdminLibraryPage). See "Batch 3 notes" below.
  - Batch 4 (`94a3142`): AdminPageEditor, center-admin.ts, AdminUserManagementPage
    (plus MetadataEditor `fromDbJson()` and LeadershipMessagesEditor `parseLeadership()`).
    See "Batch 4 notes" below.
  - Batches 3 and 4 were pushed on 2026-12-22 together with the upstream merge `9f39c18`.
  - Batch 5 (`23780e5`, pushed 2026-12-22): AdminTrashPage, AdminSportsPage, AdminInquiriesPage.
    See "Batch 5 notes" below.
  - Batch 6 (`4a3875c`, 2026-12-22): AdminMenusPage, AdminMediaPage, AdminHomepagePage.
    See "Batch 6 notes" below.
  - Batch 7a (`b315461`, 2026-12-22): AdminStaffWizardsPage. See "Batch 7a notes" below.
  - Batch 7b (`b8e8059`, 2026-12-23): AdminCrudManager, plus `fix(admin)` `074f41f`. See "Batch 7b notes".
- **Cleanup complete.** `npm run lint` (after batch 7b): 0 `@typescript-eslint/no-explicit-any`
  errors, 8 upstream `prettier/prettier` errors (batch 7a's `eslint --fix` fixed the 5 that were in
  the staff wizards file) and 15 `<img>` warnings. Change log entry 23. Before batch 6: 170 `@typescript-eslint/no-explicit-any` errors in 5 files, plus 15
  `<img>` warnings (leave those) and 13 `prettier/prettier` errors that came in with upstream
  commits `307e159` and `b20c94f` (not part of this cleanup; CI does not lint).
- `npx tsc --noEmit` is clean. Keep it clean after every batch.

| Errors | File |
| --- | --- |
| 0 | (none left) |

To recount the errors per file:

```
npx eslint src --format json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{for(const f of JSON.parse(d)){const n=f.messages.filter(m=>m.ruleId==="@typescript-eslint/no-explicit-any").length;if(n)console.log(n,f.filePath)}})'
```

## Rules (binding)

- **Goal:** make the code typed properly. Do not change behaviour. If you find a real bug, fix it in its own commit with a `fix(...)` message and say so. Batch 2 found one: `folder_id=eq.null` must be `.is("folder_id", null)`.
- **Banned:**
  - `eslint-disable` comments.
  - `as unknown as X`, except through the existing helpers.
  - Replacing `any` with `unknown` and then casting it straight back.
- **Use the existing helpers:**
  - `src/lib/json.ts`: `toJson(value)` for jsonb writes.
  - `src/lib/errors.ts`: `errorMessage(err, fallback)` in `catch (err)` blocks. Write `catch (err)`, not `catch (err: any)`.
  - `src/lib/supabase-public.ts`: `unwrap` / `unwrapAs` for reads.
  - Generated types in `src/integrations/supabase/types.ts`: `Tables<"x">`, `TablesInsert<"x">`, `TablesUpdate<"x">`, `Database["public"]["Enums"][...]`.
- **Metadata:** treat it as `Record<string, unknown>` and narrow with `typeof`, or with a small `text()` / `asRecord()` helper, before use.
- **Lucide icon props:** type them as `LucideIcon`.
- **Event handlers:** use React's event types.
- **Admin must not regress:** CSV imports, staff wizards, media, appearance, menus, CRUD, trash and audit log.
- **Commits:**
  - Use `git -c commit.gpgsign=false commit`.
  - No Co-Authored-By trailer.
  - Never amend or rebase pushed commits, and never force-push.
  - Do not commit `.env`, `.claude/settings.local.json` or a modified `next-env.d.ts`. Restore the last with `git checkout next-env.d.ts`.
- **Database:**
  - Production Supabase is self-hosted. Reach it only through the `supabase-selfhosted` MCP, and never over SSH.
  - Read-only queries are fine for checking. Ask the user before any write that is not part of a click-through they approved.
  - A schema change needs a migration in `supabase/migrations/`. Tell the user it must also be applied to the cloud project `agezrfclusigfqysbxwb`.
- **Pushing:**
  - Push only when the user asks.
  - Push `nextjs-migration`, then fast-forward `main` with `git push origin nextjs-migration:main`.
  - Check CI with `gh run list --branch main`.

## Per-batch loop (repeat for every batch)

1. Fix the files in the batch.
2. Run `npx eslint --fix` on those files.
3. `npx tsc --noEmit` must be clean.
4. `npm run lint`: the `any` count must drop by exactly that batch's count, and no new warnings may appear.
5. `npm run build` must pass. It needs the public Supabase env vars.
6. Smoke-test in the browser:
   1. Run `npx next start -p 3123`.
   2. Ask the user to log in as an admin in Chrome.
   3. Click through every screen the batch touched (checklist below), checking that lists load, forms open with the right values, and the console has no errors.
   4. For saves, take a hash of the affected rows through the MCP before and after (`md5(row_to_json(t)::text)`). A save with no edits must leave the rows identical.
   5. If a test row is needed, name it `ZZ Test (delete me)` and soft-delete it afterwards.
7. Commit once per batch: `refactor(admin): type <area> (no-explicit-any batch N)`.
8. Stop the server by its process id and close the test tab.
9. Report the counts and what was clicked.

## Batch 3: small libs and editors (24 errors): done in `9329fa2`

### Batch 3 notes

- **Hash checks:** a DB trigger bumps `updated_at` on every save, so a full-row md5 always changes.
  Compare `md5((to_jsonb(t) - 'updated_at' - 'updated_by')::text)` instead.
- **Photos are not jsonb.** EntryPhotosEditor reads and writes `gallery_media` rows, so no `Photo`
  parser was needed. The dynamic `.from(tableId)` album-link step narrows `tableId` to an `EntryTable`
  union derived from the generated types (tables with a nullable `album_id`), checked by an
  exhaustive `Record<EntryTable, true>`. Reuse that pattern for other dynamic-table code (Trash, CRUD).
- **Union-table writes:** `.update()` on a union table name type-checks, `.insert()` does not. Narrow
  the row by its own columns per table (see `upsertLibraryRow`).
- **Native `confirm()` dialogs** block the browser tools. Stub `window.confirm` for the one click.
- **Click-through done:** Labs edit + no-change save; Library overview, highlights, e-resource and
  rule no-change saves; library rule insert + soft delete (`ZZ Test (delete me)`, in Trash); event edit
  (photos, cover, SEO panel) + no-change save. All content hashes identical, no console errors.
- **Not tested:**
  - SEO save: prod has 0 `seo_metadata` rows, so any save inserts a row; the panel was only opened.
  - Photo add/remove: auto mode blocked uploading a test image to the prod media bucket. Needs the
    user's OK. Plan: a draft `ZZ Test (delete me)` event, drop a photo (exercises the album-link path),
    remove it, then soft-delete the event. The uploaded file stays in storage.

Covers SeoEditor (4), AdminLabsPage (5), library-admin.ts (6) and EntryPhotosEditor (9).

- **library-admin.ts:** type the rows with `Tables<"library_*">`. Check the generated types for the exact table names.
- **EntryPhotosEditor:** photos are jsonb arrays. Define a `Photo` interface and parse with a guard; write with `toJson`.
- **SeoEditor:** seo metadata is a `Record<string, unknown>` narrowed with a `text()` helper.
- **Click-through:**
  - The SEO panel on any page editor: open, save with no changes, check the hash.
  - Labs list and edit.
  - Library admin screens.
  - An entry with photos (event or club): add a photo, remove it, save, check the hash.

## Batch 4: page editor, centres, users (27 errors): done in `94a3142`

### Batch 4 notes

- **jsonb into MetadataEditor:** use `fromDbJson()` from `MetadataEditor.tsx`. The generated `Json`
  type allows `undefined` object values, so it is not assignable to the editor's `JsonValue`.
  Batch 6 (Sports, Homepage) and 7b (CRUD) pass metadata to MetadataEditor too.
- **Generic list editors** (centre lists): rows are only known at runtime, so they are taken as
  `TablesInsert<T>` / `TablesUpdate<T>` at one commented boundary in `upsertCenterRow`.
- **CoE row hash changed on the first no-change save, then stayed stable.** The public page
  rendered identically before and after. Most likely cause: the Lab and Overview forms trim
  strings and save every lab value as a string (for example `established: 2019` → `"2019"`). That
  form code was not changed in this batch, and `updateCenter` writes the same values as before.
- **Audit logs:** each `pages` save writes two rows, one from a DB trigger (full row) and one
  from the editor (metadata only).
- **Pre-existing:** `/admin/page-editors/<unknown slug>` shows the "Page Error" panel (React #441)
  instead of a 404.
- **Click-through done:** About editor (leadership edit round-trip, save), Admissions editor
  (JSON view toggle, save); every CoE tab, including an equipment edit, a `ZZ Test` insert,
  reorder and soft delete, and a MoU tag/untag; NSS/NCC loads; User Management list, Manage
  Access and Edit Profile dialogs (opened only, no changes). Page, list, role and grant hashes
  unchanged; no console errors.

Covers AdminPageEditor (8), center-admin.ts (9) and AdminUserManagementPage (10).

- **center-admin.ts:** reuse the `ListRow = Record<string, unknown>` approach from `AdminCenterPage` (batch 2).
- **AdminUserManagementPage:** type the role and scope joins (`user_roles` with `roles`). Keep the enable/disable toggle logic exactly the same; it archives and restores grants.
- **Click-through:**
  - A CMS page: edit, then save with no changes.
  - Every Centre of Excellence tab.
  - User Management: list loads, roles show, the edit dialog opens. Do not toggle a real user without asking. If one is needed, use the sports_secretary demo account and only with the user's OK.

## Batch 5: trash, sports, inquiries (37 errors): done in `23780e5`

### Batch 5 notes

- **Restore already resets status.** The "known bug" below was fixed upstream before this batch:
  restore sends `status: "published"` when the row has a `status` column.
- **Pre-existing bug (not fixed):** `placed_students` has no `updated_by` column, but Trash restore
  always sends `updated_by`, so restoring a placed student will fail. The generated types surfaced
  it (`staff_achievements` and `staff_work_experience` also have no `status`, which the runtime
  check already handles). Needs a separate `fix(trash)` commit.
- **Trash typing:** `TrashTable` is the `as const` table list; rows are mapped to a small
  `TrashRecord` (label, code, hasStatus). The restore payload goes through one commented
  `TablesUpdate<TrashTable>` boundary cast because the table is picked at runtime.
- **Sports Carrom row hash changed on a no-change save.** Rows migrated from facilities have `NULL`
  coach/photo fields; the edit form has always loaded them as `""`, so the first save writes empty
  strings. Unchanged code, invisible on the public site. Cricket's no-change save kept its hash.
- **Scholarships page delete** (not AdminCrudManager) leaves `status` as is and writes no audit row.
  The `ZZ Test` scholarship is now soft-deleted with `status = 'published'` (was `draft`).
- **Click-through done:** Trash: all 50 tables load (counts checked against the DB), `ZZ Test`
  scholarship restored (audit row written) and soft-deleted again. Sports: list, Cricket and
  Carrom (nested metadata) edit + no-change save. Inquiries: both templates, search filter
  (counts match SQL), template edit modal opened and cancelled. Inquiry hashes unchanged; no
  console errors.

Covers AdminTrashPage (11), AdminSportsPage (12) and AdminInquiriesPage (14).

- **Trash:** it is a union over many tables. Use a discriminated row type (`{ table: TrashTable; id; title; deleted_at; ... }`).
- **Known bug, don't fix silently:** restoring from Trash does not reset `status` from `archived`. Report it; don't change it in this batch.
- **Inquiries:** submitted data is jsonb, so render it through narrowing.
- **Click-through:**
  - Trash: list all types. Restore the `ZZ Test` scholarship from batch 2, then soft-delete it again.
  - Sports: list, edit, save with no changes.
  - Inquiries: list, filter, detail view.

## Batch 6: menus, media, homepage (52 errors): done in `4a3875c`

### Batch 6 notes

- **Shared media types:** `src/components/admin-next/media-types.ts` holds `MediaFolder`/`MediaFile`
  (full rows), the picker's `Pick` types and `toScopeLevel()`. No `eq("folder_id", null)` bug left.
- **Homepage is `homepage_items` rows, not `app_settings` jsonb** (the plan text below was wrong).
  The campus-life tile entity picker used a dynamic `any` table; it is now one typed query per
  table (events/student_clubs/facilities), same filters. Option counts match SQL (14/27/143).
- **Homepage no-change saves change the row hash once, then it stays stable.** The edit form has
  always loaded NULL text columns as `""` and spreads the form into the payload, so the first save
  writes empty strings (12 or 13 unsaved rows already had `""` from earlier admin saves). Not
  caused by this batch; invisible on the public site. Second saves kept the hash.
- **Pre-existing race (not fixed):** switching the Homepage scope while a reload is still running
  can briefly show the previous scope's items (no request cancellation in `loadItems`).
- **No audit triggers** on `homepage_items`, `menu_items` or `media_*`; `audit_logs` gets nothing.
- **Click-through done:** Menus: all 3 trees fully expanded (counts match SQL), reorder down and
  back, no-change saves on a `quote` and a `group` item (hash unchanged). Media: root and
  subfolder, breadcrumbs, 2 file-detail no-change saves (hash unchanged), Create Folder dialog
  opened and cancelled (upload not run). MediaLibraryPicker browse + search. Homepage: every
  scope (counts match SQL), one no-change save per item type per scope (17 rows), entity options
  for every tile link type, Add dialog cancelled. Local and live home page text identical (only
  Cloudflare's email obfuscation differs). No console errors.


Covers AdminMenusPage (14), AdminMediaPage (17) and AdminHomepagePage (21).

- **Menus:** the tree is built from `menu_items`. Define a `MenuNode` type with `children: MenuNode[]`.
- **Media:**
  - Type folders and files the same way as `MediaLibraryPicker` (`MediaFolderRow` / `MediaFileRow`). Extract them into a shared types module and import them in both places.
  - Look for the same `eq("folder_id", null)` bug.
- **Homepage:** the section configs in `app_settings` are jsonb. Type each section config, and parse it with defaults when reading.
- **Click-through:**
  - Menus: expand the tree, reorder one item, save. Then reorder it back and save, and check the hash.
  - Media: browse root and subfolders, search, open the upload dialog. Don't upload unless needed.
  - Homepage: every section, save with no changes, check the hash. Also compare the live home page with the local one and confirm the text is identical.

## Batch 7a: AdminStaffWizardsPage (42 errors, was 47): done in `b315461`

### Batch 7a notes

- **No import preview exists.** Both import dialogs parse and write in one step. The "preview" was
  run with 2 `ZZ Test (delete me)` rows that fail validation before any write (faculty: unknown
  designation, unknown post; achievements: unknown email). Both showed 0 created, 2 errors.
- **General form:** `office_hours` and `social_links` are parsed from jsonb on load. Live data only
  holds `{day, time}` strings and string links, and the save filters are unchanged, so no-change
  saves keep the row hash (checked on 3 profiles).
- **Dead filter removed:** `handleDeleteAssignment` filtered on `a.deleted_at`, which the query
  never selects (it already loads only live rows). Now `assignments.length <= 1`; same behaviour.
- **Other admins edit staff on prod during the day.** Several `staff_profiles` and
  `staff_work_experience` rows changed during the test (Chirag Trivedi, Jigisha Patel). Compare
  hashes on rows created before the baseline, and check `updated_at` against what you clicked.
- **Click-through done:** list (449 cards, matches SQL), status/department/unassigned filters,
  search and muster sort (all match SQL); every panel tab on 3 profiles (office hours, 3 social
  links, 68 achievements, 2 assignments with posts); Posts picker opened; General no-change save
  on 3 profiles and 3 work-experience no-change edits (hashes unchanged); Achievements and Add
  Faculty forms opened (no writes); both import dialogs; Unassigned panel (95 rows, show deleted,
  assign form opened and cancelled). Public `/departments/civ/staff`, `/staff/511-SPD` and
  `/staff/3022-PDM` match the live site text. No console errors.


- Highest-risk screen: it handles CSV faculty import (`src/lib/faculty-import.ts`, papaparse) and the staff wizards.
- Type the parsed CSV rows. Reuse the `staff_profiles` `Update` type that batch 1 introduced in faculty-import.ts.
- **Click-through:**
  - Open every wizard step and every import dialog.
  - Preview an import from a small CSV (2 fake rows) without committing it.
  - If the import has to be committed, use `ZZ Test` names and soft-delete them afterwards.
  - Check the staff list and one staff profile page against the live site.
- Commit 7a on its own.

## Batch 7b: AdminCrudManager (76 errors): done in `b8e8059`

### Batch 7b notes

- **Typing:** `get_table_schema_info` is parsed into `TableSchema`; rows are `CrudRow`
  (`Record<string, unknown>`), narrowed at the controls by `textValue` (same as `value || ""`),
  `inputValue` and `toJsonValue`. `tableId` is taken as the `TableName` union once (the schema RPC
  confirms it exists). Select, filters, update and delete type-check on the union; literal column
  names that not every table has are passed `as string` (checked against the live columns first).
- **Insert boundary:** supabase-js rejects `.insert()` on the table-name union, and a generic
  `<T extends TableName>` helper doesn't help either. The one insert uses a commented `as never`.
  Updates use `TablesUpdate<TableName>` (`softDeletePayload`, `statusPayload`, `persistRecord`).
- **Bug fixed (`074f41f`):** NOT NULL array columns (`menu_items.permissions_required`,
  `media_files.tags`) were marked required, so an untouched edit could not be saved. Pre-existing.
- **Scope-typed tables send `college_id: null`** for department-scoped rows; the DB trigger
  re-derives it, so the row is unchanged (the app's audit row shows the diff, the trigger's doesn't).
- **Another admin edited an achievement during the test**, which changed the table hash. The DB
  trigger's full-row audit entries showed only `updated_at`/`updated_by` changing on every row I saved.
- **Click-through done:** all 36 `/admin/tables/*` screens plus `/admin/colleges`, `/admin/events`,
  `/admin/posts`, `/admin/recruiters` load with row counts matching SQL; department, scope-type and
  per-table filters (events, achievements, menu_items, courses), search, page size and paging match
  SQL; FK labels render. No-change saves on 14 tables (events, courses, departments, board_members,
  menu_items, media_files, recruiters, placed_students, library_info_items, pages (About validation),
  gallery_albums, achievements, colleges): hashes unchanged. `content_categories` insert of
  `ZZ Test (delete me)` (slug auto-generated, kept on rename), edit, soft delete (status archived,
  INSERT/UPDATE/DELETE audit rows), listed in Trash.
- **Tested later, on 2026-12-24:**
  - Bulk Publish, Draft and Delete on 2 ZZ rows in `content_categories`: passed, with audit rows. Rows purged.
  - Scoped editor (Editor, Department: Civil Engineering, temporary account now deactivated): row counts
    match SQL, the 18 global-only pages tried redirect to `/admin`, RLS allows updates to Civil rows only, and
    5 no-change saves left the baseline hashes unchanged.
  - Password reset: setting a new password works. The reset email fails with a 500 from the self-hosted
    Auth server (SMTP settings suspected, not confirmed). The unreadable error it showed was fixed in `d72a0fa`.
- **Follow-up work:** Trash redesign and dashboard counts, see change log entry 25.


- Generic engine behind every `/admin/tables/*` screen.
- Make it generic over the table name: `TableName extends keyof Database["public"]["Tables"]`, with `Row = Tables<T>`.
- **Where full generics fight PostgREST typing:**
  - Use a narrow `CrudRow = Record<string, unknown> & { id: string }` at the boundary.
  - Type the column and field configs (`FieldConfig { key; type: "text" | "select" | ...; ... }`).
  - The slug/code auto-generation (from name or title) must keep working.
- **Click-through, for every `/admin/tables/*` route:**
  - The list loads.
  - Create a `ZZ Test` row in one table. Check that its code or slug auto-generates, edit it, then soft-delete it.
  - In at least 3 other tables, save with no changes and check the hash.
  - Check the scope filters by viewing as a scoped editor if the user provides one.
- Commit 7b on its own.

## Done when

- `npm run lint` reports 0 errors (the `<img>` warnings can stay).
- tsc and the build are clean.
- Every batch has been click-tested and committed separately.
- Change log entry added in `docs/` (see entries 19–21 from 2026-12-17 for the format).
- The CLAUDE.md line "Some `any` casts in the data layer/`admin.ts`" is updated.
