// Server functions for student clubs data from Supabase
import type { Tables } from "@/integrations/supabase/types";
import { compareEventsBySortOrder } from "@/lib/event-types";
import { publicSupabase } from "@/lib/supabase-public";
import { getEntryAlbums } from "@/lib/gallery.functions";
import { eventHref } from "@/lib/event-links";

export interface StudentClub {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  card_photo_url: string | null;
  has_detail_page: boolean;
  album_id: string | null;
  coordinator_id: string | null;
  student_coordinator_name: string | null;
  featured: boolean;
  status: "draft" | "published" | "archived";
  department_id: string | null;
  departmentName: string | null;
  subtitle: string | null;
  accent_color: string | null;
  metadata: {
    highlights?: Array<{ title: string; description: string }>;
    [key: string]: unknown;
  };
  created_at: string;
  updated_at: string;
}

const CLUB_SELECT_WITH_DEPARTMENT = "*, departments(name)";

type ClubRow = Tables<"student_clubs"> & {
  departments: { name: string } | { name: string }[] | null;
};

function mapClubRow(row: ClubRow): StudentClub {
  const dept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
  return {
    ...row,
    departmentName: dept?.name ?? null,
    departments: undefined,
  } as StudentClub;
}

/**
 * Fetch all published student clubs
 */
export async function getAllStudentClubs() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("student_clubs")
    .select(CLUB_SELECT_WITH_DEPARTMENT)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching student clubs:", error);
    throw error;
  }

  return (data ?? []).map(mapClubRow);
}

/**
 * Fetch only featured student clubs (for menu bar, home page, etc.)
 */
export async function getFeaturedStudentClubs() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("student_clubs")
    .select(CLUB_SELECT_WITH_DEPARTMENT)
    .eq("status", "published")
    .eq("featured", true)
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching featured student clubs:", error);
    throw error;
  }

  return (data ?? []).map(mapClubRow);
}

/**
 * Fetch a single student club by slug
 */
export async function getStudentClubBySlug(slug: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("student_clubs")
    .select(CLUB_SELECT_WITH_DEPARTMENT)
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;

  return data ? mapClubRow(data) : null;
}

export interface ClubEvent {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  eventDate: string;
  imageUrl: string | null;
  hasDetailPage: boolean;
  albumId: string | null;
  /** Public detail URL; null when the event has no detail page. */
  detailHref: string | null;
}

type ClubEventRow = Pick<
  Tables<"events">,
  "id" | "slug" | "title" | "description" | "start_date" | "has_detail_page" | "album_id"
> & { department: { code: string } | null };

function mapClubEventRow(e: ClubEventRow, coverUrl: string | null): ClubEvent {
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    eventDate: e.start_date,
    imageUrl: coverUrl,
    hasDetailPage: !!e.has_detail_page,
    albumId: e.album_id ?? null,
    detailHref: e.has_detail_page ? eventHref(e.slug, e.department?.code) : null,
  };
}

/**
 * Fetch a club's own events — events.club_id (club_events was merged into
 * events, see docs/adr/0002-one-events-table.md). This preview is capped at
 * the 3 most recent for the slider, plus the true total so callers know
 * whether to show "View more".
 */
export async function getClubEvents(clubId: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, slug, title, description, start_date, card_photo_url, has_detail_page, album_id, sort_order, department:departments(code)",
    )
    .eq("club_id", clubId)
    .eq("status", "published")
    .is("deleted_at", null);

  if (error) {
    console.error("Error fetching club events:", error);
    throw error;
  }

  // The order can't be expressed in the query ("0 last"), so the cap is applied here.
  const all = [...(data ?? [])].sort(compareEventsBySortOrder);
  const rows = all.slice(0, 3);
  const albums = await getEntryAlbums(rows.map((r) => r.album_id));
  return {
    events: rows.map((r) => mapClubEventRow(r, albums.get(r.album_id ?? "")?.coverUrl ?? null)),
    total: all.length,
  };
}

/**
 * Fetch all of a club's published events (no cap) — backs the "View more"
 * destination linked from the club page's events preview.
 */
export async function getAllClubEvents(clubId: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, slug, title, description, start_date, card_photo_url, has_detail_page, album_id, sort_order, department:departments(code)",
    )
    .eq("club_id", clubId)
    .eq("status", "published")
    .is("deleted_at", null);

  if (error) {
    console.error("Error fetching all club events:", error);
    throw error;
  }

  const rows = [...(data ?? [])].sort(compareEventsBySortOrder);
  const albums = await getEntryAlbums(rows.map((r) => r.album_id));
  return rows.map((r) => mapClubEventRow(r, albums.get(r.album_id ?? "")?.coverUrl ?? null));
}
