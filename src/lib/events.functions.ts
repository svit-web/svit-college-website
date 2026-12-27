// Server functions for events from Supabase
import { publicSupabase } from "@/lib/supabase-public";
import type { EventType } from "@/lib/event-types";
import { SEO_OVERRIDE_SELECT, type SeoOverride } from "@/lib/seo";

export interface CampusEvent {
  id: string;
  title: string;
  slug: string;
  /**
   * Free-text tag that predates `event_type`. Still the primary subtitle/accent
   * source for most live rows (8 of 11 as of this writing vs. 3 with `event_type`
   * set) — read as a fallback on the events list, the event detail page,
   * `CollegeLandingPage` and `EventsNewsSlider`. Not actually deprecated until
   * those rows are backfilled with `event_type`/`subtitle`.
   */
  tag: string | null;
  description: string | null;
  start_date: string;
  end_date: string | null;
  location: string | null;
  map_url: string | null;
  registration_link: string | null;
  card_photo_url: string | null;
  has_detail_page: boolean;
  album_id: string | null;
  event_type: EventType | null;
  club_id: string | null;
  sort_order: number;
  status: "draft" | "published" | "cancelled" | "archived";
  scope_type: "global" | "trust" | "institute" | "college" | "department";
  is_featured: boolean;
  college: { name: string; slug: string } | null;
  department: { name: string; code: string } | null;
  club: { name: string; slug: string; has_detail_page: boolean } | null;
  subtitle: string | null;
  accent_color: string | null;
  metadata: {
    highlights?: Array<{ title: string; description: string }>;
    [key: string]: unknown;
  };
  seo: SeoOverride | null;
  created_at: string;
  updated_at: string;
}

const EVENT_WITH_SCOPE_SELECT = [
  "id, title, slug, tag, description, start_date, end_date, location, map_url, registration_link",
  "card_photo_url, has_detail_page, album_id, event_type, club_id",
  "sort_order, status, scope_type, is_featured, subtitle, accent_color, metadata, created_at, updated_at",
  "college:colleges(name, slug), department:departments(name, code)",
  "club:student_clubs(name, slug, has_detail_page)",
  SEO_OVERRIDE_SELECT,
].join(", ");

/**
 * Fetch all published events newest-first by start_date, across every scope
 * (institute, college, department and club — one table per ADR 0002) for the
 * public events listing.
 */
export async function getAllEvents() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_WITH_SCOPE_SELECT)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("start_date", { ascending: false });

  if (error) throw error;
  return data as unknown as CampusEvent[];
}

/**
 * Fetch a global, college or club event (department_id IS NULL) by slug.
 * These slugs are unique (unique_event_slug_global); department events are
 * only unique per department, so they're fetched by getDepartmentEventBySlug.
 */
export async function getEventBySlug(slug: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_WITH_SCOPE_SELECT)
    .eq("slug", slug)
    .is("department_id", null)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as CampusEvent | null;
}

/** Fetch a department's event by slug (unique per department). */
export async function getDepartmentEventBySlug(departmentId: string, slug: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_WITH_SCOPE_SELECT)
    .eq("slug", slug)
    .eq("department_id", departmentId)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as CampusEvent | null;
}

/**
 * Department codes of the published department events with this slug, oldest event first. Used to
 * redirect old /campus-life/events/[slug] links, which predate per-department
 * event URLs.
 */
export async function getDepartmentCodesForEventSlug(slug: string): Promise<string[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select("department:departments!inner(code)")
    .eq("slug", slug)
    .not("department_id", "is", null)
    .eq("status", "published")
    .is("deleted_at", null)
    .is("departments.deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return (data ?? []).map((r) => r.department.code);
}
