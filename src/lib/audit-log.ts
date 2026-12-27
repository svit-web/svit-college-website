import { toast } from "sonner";
import type { createClient } from "@/app/lib/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";

/**
 * Writes to the audit log after a change was saved. A failure never undoes the change, but the admin
 * is told, because the change is then missing from the record of who did what.
 */
export async function writeAuditLog(
  supabase: ReturnType<typeof createClient>,
  rows: TablesInsert<"audit_logs">[],
): Promise<void> {
  if (rows.length === 0) return;
  // supabase-js returns database errors and only throws when the request itself fails.
  const failure = await supabase
    .from("audit_logs")
    .insert(rows)
    .then(
      ({ error }) => error,
      (err: unknown) => err,
    );
  if (!failure) return;
  console.error("Failed to write to audit_logs:", failure);
  toast.warning(
    "Your change was saved, but it could not be written to the audit log. Please tell a global admin.",
    { duration: 10000 },
  );
}
