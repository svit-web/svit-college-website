// Saves edited sections of a `pages` row without overwriting what someone else saved since
// the editor was opened. Runs in the browser with the admin's session, so RLS applies.
import type { createClient } from "@/app/lib/supabase/client";
import { toJson } from "@/lib/json";
import { mergeEditedSections } from "@/lib/merge-metadata";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

const sectionName = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .toLowerCase();

export async function savePageMetadata(
  supabase: ReturnType<typeof createClient>,
  input: {
    pageId: string;
    userId: string;
    loaded: JsonRecord;
    edited: JsonRecord;
    /** Returns a message when the merged content is invalid, otherwise null. */
    validate?: (metadata: JsonRecord) => string | null;
  },
): Promise<void> {
  const { data: latest, error: readError } = await supabase
    .from("pages")
    .select("metadata, updated_at")
    .eq("id", input.pageId)
    .single();
  if (readError) throw readError;

  const before = asRecord(latest.metadata);
  const { merged, conflicts } = mergeEditedSections(input.loaded, input.edited, before);
  if (conflicts.length > 0) {
    throw new Error(
      `Someone else changed ${conflicts.map(sectionName).join(", ")} after you opened this page, so nothing was saved. Copy your text, reload the page and add it again.`,
    );
  }
  const invalid = input.validate?.(merged);
  if (invalid) throw new Error(`Invalid content: ${invalid}`);

  // updated_at changes on every save, so this only matches if nobody saved since the read above.
  const { data: saved, error } = await supabase
    .from("pages")
    .update({ metadata: toJson(merged), updated_by: input.userId })
    .eq("id", input.pageId)
    .eq("updated_at", latest.updated_at)
    .select("id");
  if (error) throw error;
  if (!saved?.length) {
    throw new Error(
      "Nothing was saved. Someone else saved this page at the same moment, or you do not have permission to edit it. Try Save again.",
    );
  }

  const { error: auditError } = await supabase.from("audit_logs").insert({
    user_id: input.userId,
    action: "UPDATE",
    table_name: "pages",
    record_id: input.pageId,
    old_values: toJson(before),
    new_values: toJson(merged),
  });
  // Best effort: the save itself already succeeded.
  if (auditError) console.error("Failed to write to audit_logs:", auditError);
}
