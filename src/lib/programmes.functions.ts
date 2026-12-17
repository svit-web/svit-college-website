// Server functions for programme-level data from Supabase
import { publicSupabase, unwrap } from "@/lib/supabase-public";

export interface Programme {
  id: string;
  code: string;
  name: string;
  status: "draft" | "published" | "archived";
  is_programme: boolean;
  degree_level: "undergraduate" | "graduate" | "doctorate" | "certificate";
  tagline: string;
  short_name: string;
  full_name: string;
  duration: string;
  eligibility: string;
  intake: number;
  color: string;
  accent: string;
  description: string;
  sort_order: number;
  metadata: {
    outcomes: string[];
    highlights: string[];
  };
}

/**
 * Fetch all programme-level entries (is_programme = true)
 */
export async function getAllProgrammes() {
  const supabase = publicSupabase();
  const result = await supabase
    .from("courses")
    .select(
      "code, name, tagline, short_name, full_name, duration, eligibility, intake, color, degree_level, description, sort_order",
    )
    .eq("status", "published")
    .is("deleted_at", null)
    .eq("is_programme", true)
    .is("department_id", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return unwrap<Programme[]>(result as any, "programmes");
}

/**
 * Fetch a single programme by its code
 */
export async function getProgrammeBySlug(slug: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("courses")
    .select("code, name, tagline, full_name, duration, eligibility, intake, description, metadata")
    .eq("status", "published")
    .is("deleted_at", null)
    .eq("code", slug)
    .eq("is_programme", true)
    .is("department_id", null)
    .maybeSingle();

  if (error) throw error;

  return data as unknown as Programme | null;
}
