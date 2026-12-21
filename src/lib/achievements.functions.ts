// Public data access for achievements (an Entry type, see CONTEXT.md).
// Department-scoped lists live in department-content.functions.ts; this module
// holds the shared category labels and the single-achievement Detail page query.
import { publicSupabase } from "@/lib/supabase-public";
import { getEntryAlbum } from "@/lib/gallery.functions";
import type { EntryAlbum } from "@/lib/entry";

export const ACHIEVEMENT_CATEGORY_LABELS: Record<string, string> = {
  student: "Student",
  faculty: "Faculty",
  college: "College",
  department: "Department",
  sports: "Sports",
};

export function achievementCategoryLabel(category: string | null | undefined): string {
  if (!category) return "Achievement";
  return (
    ACHIEVEMENT_CATEGORY_LABELS[category] ?? category.charAt(0).toUpperCase() + category.slice(1)
  );
}

export function achievementDetailHref(slug: string): string {
  return `/achievements/${slug}`;
}

export interface AchievementDetail {
  id: string;
  slug: string;
  title: string;
  category: string;
  date: string;
  description: string | null;
  cardPhotoUrl: string | null;
  album: EntryAlbum | null;
  department: { name: string; code: string } | null;
}

export interface AchievementSummary {
  id: string;
  slug: string;
  title: string;
  description: string | null;
}

export interface CampusAchievement {
  id: string;
  slug: string;
  title: string;
  category: string;
  date: string;
  description: string | null;
  cardPhotoUrl: string | null;
  hasDetailPage: boolean;
  albumId: string | null;
  department: { name: string; code: string } | null;
  college: { name: string; code: string } | null;
}

/**
 * Every published achievement across the institution — backs /campus-life/achievements
 * and /campus-life overview. Newest first by date.
 */
export async function getCampusAchievements(): Promise<CampusAchievement[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("achievements")
    .select(
      "id, slug, title, category, date, description, card_photo_url, has_detail_page, album_id, departments ( name, code ), colleges ( name, code )",
    )
    .eq("status", "published")
    .is("deleted_at", null)
    .order("date", { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    date: row.date,
    description: row.description,
    cardPhotoUrl: row.card_photo_url ?? null,
    hasDetailPage: row.has_detail_page,
    albumId: row.album_id,
    department: row.departments ? { name: row.departments.name, code: row.departments.code } : null,
    college: row.colleges ? { name: row.colleges.name, code: row.colleges.code } : null,
  }));
}

/**
 * Every published, has-a-detail-page achievement — for the search index
 * (achievements were never indexed at all; see
 * docs/audits/events-achievements-add-flow-2026-10.md #8). Filtered to
 * `has_detail_page: true` so a search result never links to a 404 — see
 * getAchievementDetailBySlug's matching filter below.
 */
export async function getAllAchievements(): Promise<AchievementSummary[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("achievements")
    .select("id, slug, title, description")
    .eq("status", "published")
    .is("deleted_at", null)
    .eq("has_detail_page", true)
    .order("date", { ascending: false });

  if (error) throw error;
  return (data ?? []) as AchievementSummary[];
}

/**
 * A published achievement that has a Detail page. Returns null when the slug
 * doesn't exist, isn't published, or `has_detail_page` is off, so the route
 * 404s instead of exposing a page the admin didn't enable.
 */
export async function getAchievementDetailBySlug(slug: string): Promise<AchievementDetail | null> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("achievements")
    .select(
      "id, slug, title, category, date, description, card_photo_url, album_id, has_detail_page, departments ( name, code )",
    )
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .eq("has_detail_page", true)
    .maybeSingle();

  if (error) {
    console.error("Error fetching achievement:", error);
    throw error;
  }
  if (!data) return null;

  const row = data;
  const album = row.album_id ? await getEntryAlbum(row.album_id).catch(() => null) : null;

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    date: row.date,
    description: row.description,
    cardPhotoUrl: album?.coverUrl ?? null,
    album,
    department: row.departments ? { name: row.departments.name, code: row.departments.code } : null,
  };
}
