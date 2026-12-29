import { fetchAll } from "@/lib/fetch-all";

// PostgREST .in() filters put every value in the request URL. Past roughly 80
// UUIDs the gateway in front of the self-hosted Supabase answers 502 (this
// failed the production build on /campus-life/events), so long id lists are
// queried in batches.
export const IN_FILTER_BATCH = 50;

export function chunk<T>(items: T[], size = IN_FILTER_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Run one query per batch of ids, in parallel, and concatenate the rows. A batch that can match
 * more than 1,000 rows must end with `.order("id").range(from, to)`; it is then read in pages.
 */
export async function selectInBatches<T>(
  ids: string[],
  query: (
    batch: string[],
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const results = await Promise.all(
    chunk(ids).map((batch) => fetchAll((from, to) => query(batch, from, to))),
  );
  return results.flat();
}
