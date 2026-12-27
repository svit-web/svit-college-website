// The API returns at most this many rows per request, without saying that it cut the list.
export const MAX_ROWS = 1000;

/**
 * Every row of a query, page by page. The query must have an order that never ties
 * (end it with `.order("id")`), or rows can be skipped between pages.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = MAX_ROWS,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < pageSize) return rows;
  }
}
