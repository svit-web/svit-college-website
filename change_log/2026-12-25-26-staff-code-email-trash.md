# 26 - Staff codes and emails: trash no longer blocks, restore offered

Migrations, both applied to production (self-hosted) on 2026-12-25:
- `20261224125300_staff_assignment_designation_nullable.sql` (pending from entry 24)
- `20261225120000_staff_identity_active_only.sql`

## Rules
- An employee code or email is unique among staff who are not in the trash, ignoring letter case.
  Archived and unassigned staff still count as live.
- A clash is refused by a database trigger that names the holder, so the form, CSV import and Trash
  all show the same message. The unique indexes stay as the guarantee when two people save at once.
- Blank codes and emails are stored as NULL.

## Admin panel
- **Add Faculty** looks the code and email up first (`find_staff_identity_matches`) and opens
  `StaffMatchDialog.tsx`:
  - in the trash: Restore profile, or Create new profile
  - no department: Assign a department (the department and designation already typed are kept)
  - otherwise: Open profile
- **Faculty import**: a row matching a trashed profile is reported instead of creating the person twice.
  Both staff imports match emails ignoring case.
- **Trash**: when one item in a group clashes, the others are still restored.
- Moving a profile to the trash reports a failure instead of always saying it worked. Adding a
  department shows the actual reason when it is refused.

## Verify
1. Add Faculty with a trashed person's code: the dialog offers to restore them.
2. Add Faculty with a live person's email: the dialog names them and opens their profile.
3. Restore a trashed profile whose code is in use again: the message names the holder.
