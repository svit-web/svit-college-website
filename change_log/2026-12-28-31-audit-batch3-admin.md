# 31 - Audit batch 3, groups 2 to 4: admin forms, media and import, prevention

Fixes the rest of "Batch 3" in `docs/audits/2026-12-25-admin-and-site-bug-audit.md`. No migration.

## Rules
- **Edits go through `saveRecord()`** (`src/lib/save-record.ts`), settings through `saveSetting()`. They send only the
  fields that were changed. If someone else changed the same field after the form was opened, nothing is saved and the
  message names the field. Give it the row the form was filled from (`loaded`), not a fresh one.
- **Save buttons wait for uploads and for the save itself**: `useUploading()` and a busy state.
- **Tabs use `TabPanel`**, which hides a tab instead of removing it, so unsaved text stays. In the staff panel, adding a
  department, experience or achievement refreshes the lists only.
- **New database checks need a sentence** in `RULE_MESSAGES` (`src/lib/errors.ts`).
- **Table search** looks in the columns listed in `SEARCH_COLUMNS` (`AdminCrudManager`), or in all text columns.
- **GIF and SVG files are uploaded as they are.** Other images are still compressed.
- **Audit log**: write with `writeAuditLog()`. The admin is told when it fails.
- **User management actions** return `{ error }`. Production hides the text of thrown errors.
- Employee codes: a number, a hyphen and initials (`1265-NIC`), with up to 3 letters in front for older ones (`L226-LGS`).
  The CSV import checks this too.
- Labs: shows the departments the admin is responsible for.

## Prevention
- Lint rule `svit/no-ignored-write`: a database write whose result is ignored is an error.
- `npm test`: tests for the shared helpers. No new dependency.
- `supabase/checks/database-rules.sql`: run it after every migration. No rows means all is well.
- Checklist for new admin features in `CLAUDE.md`.

## Verify
1. Open the same event in two windows. Change the title in both: the second save is refused. Change different fields:
   both are kept.
2. In the staff panel, type in Bio, add an achievement, go back to General: the text is still there.
3. Drop two files on the Media Library: both are added.
