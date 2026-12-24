import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Checks whether another active (non-deleted, non-archived) staff assignment in
 * any of `departmentIds` already uses `musterNumber`. Returns a readable label
 * ("<Name> in <Dept>"), or null when no conflict exists.
 */
export async function findMusterConflict(
  supabase: SupabaseClient<Database>,
  musterNumber: number,
  departmentIds: string[],
  excludeStaffId?: string,
): Promise<string | null> {
  if (departmentIds.length === 0) return null;
  let query = supabase
    .from("staff_department_assignments")
    .select(
      "staff_id, department_id, muster_number, departments(code, name), staff_profiles!inner(first_name, last_name, status, deleted_at)",
    )
    .eq("muster_number", musterNumber)
    .in("department_id", departmentIds)
    .is("deleted_at", null)
    .neq("status", "archived")
    .is("staff_profiles.deleted_at", null)
    .neq("staff_profiles.status", "archived")
    .limit(1);
  if (excludeStaffId) query = query.neq("staff_id", excludeStaffId);
  const { data, error } = await query;
  if (error) throw error;
  const row = data?.[0] as
    | {
        departments?: { code?: string | null; name?: string | null } | null;
        staff_profiles?: { first_name: string; last_name: string } | null;
      }
    | undefined;
  const sp = row?.staff_profiles;
  if (!sp) return null;
  const name = `${sp.first_name} ${sp.last_name}`.trim();
  const dept = row?.departments?.code || row?.departments?.name;
  return dept ? `${name} in ${dept}` : name;
}

const DIGITS_ONLY_REGEX = /^\d+$/;

/** Parses a muster number: blank -> null, otherwise a non-negative integer (0 is valid). */
export function parseMusterNumber(value: unknown): number | null | undefined {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  if (!DIGITS_ONLY_REGEX.test(text)) return undefined;
  return Number(text);
}
