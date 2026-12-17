// Server functions for colleges data from Supabase
import type { Json } from "@/integrations/supabase/types";
import { publicSupabase, unwrap } from "@/lib/supabase-public";

export interface College {
  id: string;
  name: string;
  slug: string;
  code: string;
  logo_url: string | null;
  website_url: string | null;
  sort_order: number;
  status: "draft" | "published" | "archived";
  tagline: string | null;
  hero_kicker: string | null;
  hero_subhead: string | null;
  principal_name: string | null;
  principal_title: string | null;
  principal_message: string | null;
  principal_photo_url: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/**
 * Fetch all published colleges ordered by sort_order
 */
export type CollegeListItem = Pick<
  College,
  "id" | "name" | "slug" | "code" | "logo_url" | "tagline"
>;

export async function getAllColleges() {
  const supabase = publicSupabase();
  const result = await supabase
    .from("colleges")
    .select("id, name, slug, code, logo_url, tagline")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });

  return unwrap<CollegeListItem[]>(result, "colleges");
}

export interface CollegeDepartment {
  id: string;
  name: string;
  code: string;
  logo_url: string | null;
  metadata: Record<string, unknown>;
}

function asRecord(value: Json): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/**
 * Fetch departments for a college by college slug
 */
export async function getDepartmentsByCollegeSlug(slug: string): Promise<CollegeDepartment[]> {
  const supabase = publicSupabase();
  // First get the college id
  const { data: college, error: cErr } = await supabase
    .from("colleges")
    .select("id")
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();
  if (cErr || !college) return [];

  const { data, error } = await supabase
    .from("departments")
    .select("id, name, code, logo_url, metadata")
    .eq("college_id", college.id)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("name");
  if (error) return [];

  return (data ?? []).map((d) => ({ ...d, metadata: asRecord(d.metadata) }));
}

/**
 * Fetch a single college by slug
 */
export async function getCollegeBySlug(slug: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("colleges")
    .select(
      "name, slug, code, logo_url, tagline, hero_kicker, hero_subhead, principal_name, principal_title, principal_message, principal_photo_url, metadata",
    )
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;

  return data as College | null;
}
