# 25 - Trash redesign, dashboard counts, readable password reset errors

- **Trash** (`src/components/admin-next/pages/AdminTrashPage.tsx`, `trash-kinds.ts`): one page lists
  everything in the trash instead of one table at a time.
  - Rows deleted by the same person within 3 seconds are one deletion, so an event is listed with its
    album and photos and can be restored in one click. Restoring more than 10 items asks first.
  - Filter by section (same groups as the sidebar), by who deleted it, and search across all tables.
  - While a search or person filter is on, the page says "Showing 82 of 1,610 items" with a Clear filters
    button. The numbers beside each name count items.
  - `trash-kinds.ts` says how each table is named, labelled and illustrated. A new soft-delete table
    needs an entry there to show up.
  - `placement_cells` and `seo_metadata` were missing from the old list and are now included.
    `academic_calendars` is still left out because it is not in the generated types.
  - Permanent delete stays one item at a time, global admin only.
- **Dashboard**: tiles no longer count trashed rows.
- **Password reset**: both reset actions return a readable error instead of "React error #441". Reset
  emails themselves still fail with a 500 from the self-hosted Auth server.
