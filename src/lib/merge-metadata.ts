type JsonRecord = Record<string, unknown>;

/** JSON equality that ignores key order (Postgres jsonb does not keep it). */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameJson(item, b[i]))
    );
  }
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const left = a as JsonRecord;
  const right = b as JsonRecord;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]))
  );
}

/**
 * Puts the sections edited on this screen onto the latest saved metadata, so two people
 * editing different sections of one page keep both changes. A section changed on both
 * sides is returned in `conflicts` and must not be saved.
 */
export function mergeEditedSections(
  loaded: JsonRecord,
  edited: JsonRecord,
  latest: JsonRecord,
): { merged: JsonRecord; conflicts: string[] } {
  const merged = { ...latest };
  const conflicts: string[] = [];
  for (const key of new Set([...Object.keys(loaded), ...Object.keys(edited)])) {
    if (sameJson(loaded[key], edited[key])) continue;
    if (!sameJson(loaded[key], latest[key]) && !sameJson(edited[key], latest[key])) {
      conflicts.push(key);
      continue;
    }
    if (key in edited) merged[key] = edited[key];
    else delete merged[key];
  }
  return { merged, conflicts };
}
