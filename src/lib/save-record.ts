// Saves the fields an admin edited without overwriting what someone else saved since the form was
// opened. Runs in the browser with the admin's session, so RLS applies.
import type { createClient } from "@/app/lib/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { NOTHING_SAVED_MESSAGE } from "@/lib/errors";
import { toJson } from "@/lib/json";
import { mergeEditedSections, sameJson } from "@/lib/merge-metadata";

type JsonRecord = Record<string, unknown>;
type TableName = keyof Database["public"]["Tables"];
type Client = ReturnType<typeof createClient>;

/** Someone else changed the same record. Nothing was saved, and the list on screen is out of date. */
export class EditConflictError extends Error {}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIDNIGHT_REGEX = /T00:00:00(\.0+)?(Z|\+00:00)$/;

/** Empty text, null and undefined are the same to a form. So are a day and midnight UTC on that day. */
function normalize(value: unknown): unknown {
  if (value === undefined || value === "") return null;
  if (typeof value === "string" && MIDNIGHT_REGEX.test(value)) {
    const day = value.slice(0, 10);
    if (DATE_REGEX.test(day)) return day;
  }
  return value;
}

const same = (a: unknown, b: unknown) => sameJson(normalize(a), normalize(b));

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

const words = (column: string) => column.replace(/_id$/, "").replaceAll("_", " ");

function conflictError(columns: string[]): EditConflictError {
  return new EditConflictError(
    `Nothing was saved. Someone else changed the ${columns.map(words).join(", ")} after you opened this. Copy your text, reload the page and add your change again.`,
  );
}

/**
 * The columns of `edited` that differ from what the form was opened with. Throws when someone else
 * changed one of the same columns in the meantime. `metadata` is compared key by key.
 */
export function pickChanges(
  loaded: JsonRecord,
  edited: JsonRecord,
  latest: JsonRecord,
): JsonRecord {
  const changes: JsonRecord = {};
  const conflicts: string[] = [];
  for (const [column, value] of Object.entries(edited)) {
    if (column === "metadata" && value && typeof value === "object" && !Array.isArray(value)) {
      const merge = mergeEditedSections(
        asRecord(loaded.metadata),
        asRecord(value),
        asRecord(latest.metadata),
      );
      conflicts.push(...merge.conflicts);
      if (!sameJson(merge.merged, asRecord(latest.metadata))) changes.metadata = merge.merged;
      continue;
    }
    // The form was opened without this column, so there is nothing to compare it with.
    const known = column in loaded;
    if (known && same(value, loaded[column])) continue;
    if (known && !same(latest[column], loaded[column]) && !same(latest[column], value)) {
      conflicts.push(column);
      continue;
    }
    changes[column] = value;
  }
  if (conflicts.length > 0) throw conflictError(conflicts);
  return changes;
}

/**
 * Updates one row with the fields that were really edited and returns the row as it is now stored.
 * `loaded` is the row the form was filled from. `stamp` (such as updated_by) is written with every
 * change but never compared.
 */
export async function saveRecord<Row extends object>(
  supabase: Client,
  table: TableName | "academic_calendars",
  input: { id: string; loaded: object; edited: object; stamp?: object },
): Promise<Row> {
  // The table is only known at runtime, so the row is read and written untyped here, once.
  // Postgres and RLS still check every write.
  const rows = () => supabase.from(table as "pages");
  const { data, error: readError } = await rows().select("*").eq("id", input.id).maybeSingle();
  if (readError) throw readError;
  if (!data) throw new Error(NOTHING_SAVED_MESSAGE);
  const latest = data as unknown as JsonRecord;
  if (latest.deleted_at) {
    throw new EditConflictError(
      "Nothing was saved. Someone else moved this to the trash after you opened it. Copy your text, then ask a global admin to restore it.",
    );
  }

  const changes = pickChanges(input.loaded as JsonRecord, input.edited as JsonRecord, latest);
  if (Object.keys(changes).length === 0) return latest as Row;

  const { data: saved, error } = await rows()
    .update({ ...changes, ...input.stamp } as never)
    .eq("id", input.id)
    // Changes on every save, so this only matches if nobody saved since the read above.
    .eq("updated_at", String(latest.updated_at))
    .select("*");
  if (error) throw error;
  if (saved.length > 0) return saved[0] as unknown as Row;

  const { data: again } = await rows().select("updated_at").eq("id", input.id).maybeSingle();
  throw again && again.updated_at !== latest.updated_at
    ? new EditConflictError(
        "Nothing was saved. Someone else saved this at the same moment. Try Save again.",
      )
    : new Error(NOTHING_SAVED_MESSAGE);
}

/**
 * Saves one row of app_settings the same way. `parse` turns a stored value into the shape the form
 * uses, so defaults added while reading do not look like somebody's change.
 */
export async function saveSetting<T>(
  supabase: Client,
  input: {
    key: string;
    loaded: T;
    edited: T;
    parse?: (value: unknown) => T;
    userId?: string;
  },
): Promise<void> {
  const { data: row, error: readError } = await supabase
    .from("app_settings")
    .select("value, updated_at")
    .eq("key", input.key)
    .maybeSingle();
  if (readError) throw readError;

  const stamp = {
    updated_at: new Date().toISOString(),
    ...(input.userId ? { updated_by: input.userId } : {}),
  };
  if (!row) {
    const { error } = await supabase
      .from("app_settings")
      .insert({ key: input.key, value: toJson(input.edited), ...stamp });
    if (error) throw error;
    return;
  }

  const latest = input.parse ? input.parse(row.value) : row.value;
  const isObject = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  let value: unknown = input.edited;
  if (isObject(input.edited) && isObject(input.loaded) && isObject(latest)) {
    const { merged, conflicts } = mergeEditedSections(
      asRecord(input.loaded),
      asRecord(input.edited),
      asRecord(latest),
    );
    if (conflicts.length > 0) throw conflictError(conflicts);
    // Keys the form does not know about are kept.
    value = { ...asRecord(row.value), ...merged };
  } else {
    if (same(input.edited, input.loaded)) return;
    if (!same(latest, input.loaded) && !same(latest, input.edited)) {
      throw new EditConflictError(
        "Nothing was saved. Someone else changed this after you opened the page. Copy your text, reload the page and add your change again.",
      );
    }
  }

  const { data: saved, error } = await supabase
    .from("app_settings")
    .update({ value: toJson(value), ...stamp })
    .eq("key", input.key)
    .eq("updated_at", row.updated_at)
    .select("key");
  if (error) throw error;
  if (!saved.length) throw new Error(NOTHING_SAVED_MESSAGE);
}
