/** An ILIKE pattern that matches `value` exactly, ignoring letter case only. */
export function exactMatchPattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
