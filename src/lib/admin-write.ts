import { NOTHING_SAVED_MESSAGE } from "@/lib/errors";

/**
 * Runs an admin update or delete and throws unless it really changed the rows.
 *
 * The database does not report an error when its access rules block an update:
 * it just changes 0 rows. So the query must end with `.select("id")`, which
 * returns the rows that changed. `expected` is how many should have.
 */
export async function mustChange<T>(
  query: PromiseLike<{ data: T[] | null; error: unknown }>,
  expected = 1,
): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) throw new Error(NOTHING_SAVED_MESSAGE);
  if (rows.length < expected) {
    throw new Error(
      `Only ${rows.length} of ${expected} records were changed. You do not have permission for the others, or they were deleted in the meantime.`,
    );
  }
  return rows;
}
