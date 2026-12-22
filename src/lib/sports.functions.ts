import { publicSupabase } from "@/lib/supabase-public";

/** A sports highlight carried over from the old `facilities` row (see the entry-model migration). */
export interface SportHighlight {
  title: string;
  description?: string | null;
}

/**
 * `metadata` on sports merged in from `facilities` (Carrom, Pickleball,
 * Weightlifting, …) carries the old venue name, subtitle and highlights.
 */
export interface SportMetadata {
  venue_name?: string | null;
  subtitle?: string | null;
  highlights?: SportHighlight[] | null;
  [key: string]: unknown;
}

export interface Sport {
  id: string;
  name: string;
  slug: string;
  category: "outdoor" | "indoor" | "aquatic" | "combat";
  description: string | null;
  card_photo_url: string | null;
  has_detail_page: boolean;
  album_id: string | null;
  is_active: boolean;
  sort_order: number;
  status: "draft" | "published" | "archived";
  players_count: number | null;
  coach_name: string | null;
  coach_image_url: string | null;
  metadata: SportMetadata;
  created_at: string;
}

// Sports achievements used to live in `sports_achievements`; that table was
// merged into `achievements` (category = 'sports') and dropped.

export interface SportEventRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  tag: string | null;
  accent_color: string | null;
  description: string | null;
  start_date: string;
  end_date: string | null;
  event_type: string | null;
  has_detail_page: boolean;
  album_id: string | null;
  department: { code: string } | null;
}

export interface SportAchievementRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  date: string | null;
  description: string | null;
  has_detail_page: boolean;
  album_id: string | null;
}

export async function getSports() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("sports")
    .select(
      "id, name, slug, category, description, card_photo_url, has_detail_page, album_id, is_active, sort_order, status, players_count, coach_name, coach_image_url, metadata, created_at",
    )
    .eq("status", "published")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Sport[]).map((s) => ({ ...s, metadata: s.metadata ?? {} }));
}

export async function getSportsEvents(): Promise<SportEventRow[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, slug, title, subtitle, tag, accent_color, description, start_date, end_date, event_type, has_detail_page, album_id, department:departments(code)",
    )
    .eq("status", "published")
    .eq("event_type", "sports")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("start_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SportEventRow[];
}

export async function getSportsAchievements(): Promise<SportAchievementRow[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("achievements")
    .select("id, slug, title, category, date, description, has_detail_page, album_id")
    .eq("status", "published")
    .eq("category", "sports")
    .is("deleted_at", null)
    .order("date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SportAchievementRow[];
}
