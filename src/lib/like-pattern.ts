/** An ILIKE pattern that matches `value` exactly, ignoring letter case only. */
export function exactMatchPattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** "Contains this text" for use inside a PostgREST `or=(...)` filter, where commas and brackets need quoting. */
export function containsPattern(value: string): string {
  const like = `%${value.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return `"${like.replace(/["\\]/g, "\\$&")}"`;
}
