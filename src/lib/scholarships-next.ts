// Next.js-safe admin writes for scholarships. Runs in the browser with the
// admin's session so RLS enforces write access, same pattern as the rest of
// the admin panel (savePlacementContent, AdminCrudManager, etc).
import { createClient } from "@/app/lib/supabase/client";
import type { Scholarship } from "@/lib/scholarships.functions";
import { mustChange } from "@/lib/admin-write";
import { saveRecord } from "@/lib/save-record";

/**
 * Every non-deleted scholarship, drafts included. Reads with the admin's
 * session: the anon SELECT policy only returns published rows.
 */
export async function getAllScholarshipsAdmin(): Promise<Scholarship[]> {
  const { data, error } = await createClient()
    .from("scholarships")
    .select("*")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as Scholarship[];
}

export async function upsertScholarship(
  input: Partial<Scholarship> & { name: string; type: string },
  /** The scholarship as it was when the form was opened. */
  opened?: Scholarship,
): Promise<Scholarship> {
  const supabase = createClient();
  const { id, ...fields } = input;
  if (id) {
    return saveRecord<Scholarship>(supabase, "scholarships", {
      id,
      loaded: opened ?? {},
      edited: fields,
    });
  }
  const { data, error } = await supabase.from("scholarships").insert(fields).select().single();
  if (error) throw error;
  return data as unknown as Scholarship;
}

export async function deleteScholarship(id: string): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  await mustChange(
    supabase
      .from("scholarships")
      .update({ deleted_at: new Date().toISOString(), deleted_by: user?.id ?? null })
      .eq("id", id)
      .select("id"),
  );
}
