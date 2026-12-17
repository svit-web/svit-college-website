/**
 * The message of a caught value. Supabase errors are plain objects with a
 * `message`, not always `Error` instances, so both are read the same way.
 */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err && typeof err === "object" && "message" in err) {
    const { message } = err as { message: unknown };
    if (typeof message === "string" && message) return message;
  }
  return typeof err === "string" && err ? err : fallback;
}
