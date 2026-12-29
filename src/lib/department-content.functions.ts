// Server functions for a department's Staff / Achievements & Clubs / Industry
// Interaction tabs. Split out from departments.functions.ts since these query
// different tables (staff_department_assignments, achievements,
// department_activities) keyed off a department's real id.
import { selectInBatches } from "@/lib/batch";
import { publicSupabase } from "@/lib/supabase-public";
import { compareByMuster } from "@/lib/staff-order";
import { getEntryAlbums } from "@/lib/gallery.functions";
import type { EntryAlbum } from "@/lib/entry";
import { compareEventsBySortOrder, type EventType } from "@/lib/event-types";
import { STAFF_POST_COLUMNS, formatDesignationWithPosts, postsForIds } from "@/lib/staff-posts";
import { eventHref } from "@/lib/event-links";

const HEAD_TITLE_REGEX = /head|hod/i;
const TEACHING_TITLE_REGEX = /professor|lecturer|assistant/i;

export interface DeptStaffMember {
  id: string;
  name: string;
  designation: string;
  rankGroup: "HOD" | "Faculty" | "Support";
  email: string | null;
  avatarUrl: string | null;
  employeeCode: string | null;
  industryYears: number | null;
  teachingYears: number | null;
  musterNumber: number | null;
}

// A work-experience entry's length in whole years, counted to the current
// month for a "Currently Working" entry. Entries aren't deduplicated across
// overlaps — matches how a LinkedIn-style list is totalled.
function experienceYears(w: {
  start_month: number;
  start_year: number;
  end_month: number | null;
  end_year: number | null;
  is_current: boolean;
}) {
  const now = new Date();
  const endMonths = w.is_current
    ? now.getFullYear() * 12 + now.getMonth()
    : (w.end_year ?? w.start_year) * 12 + ((w.end_month ?? w.start_month) - 1);
  const startMonths = w.start_year * 12 + (w.start_month - 1);
  return Math.max(0, (endMonths - startMonths) / 12);
}

export async function getStaffByDepartmentId(departmentId: string) {
  const supabase = publicSupabase();
  const [{ data, error }, { data: posts }] = await Promise.all([
    supabase
      .from("staff_department_assignments")
      .select(
        `
        is_primary,
        muster_number,
        post_ids,
        rank_group,
        designations ( title, category ),
        staff_profiles ( id, title, first_name, last_name, email, status, deleted_at, employee_code, muster_number, photo_url )
      `,
      )
      .eq("department_id", departmentId)
      .eq("status", "published")
      .is("deleted_at", null)
      .eq("designations.status", "published")
      .is("designations.deleted_at", null),
    supabase
      .from("staff_posts")
      .select(STAFF_POST_COLUMNS)
      .eq("status", "published")
      .is("deleted_at", null),
  ]);

  if (error) {
    console.error("Error fetching department staff:", error);
    throw error;
  }

  const staffIds = [...new Set((data ?? []).map((a) => a.staff_profiles?.id).filter(Boolean))];
  // Batched: the largest department has ~80 staff, right at the .in() URL limit.
  const workExp = await selectInBatches(staffIds, (batch) =>
    supabase
      .from("staff_work_experience")
      .select("staff_id, category, start_month, start_year, end_month, end_year, is_current")
      .in("staff_id", batch)
      .is("deleted_at", null),
  ).catch(() => []);

  const yearsByStaff = new Map<string, { industry: number | null; teaching: number | null }>();
  for (const w of workExp ?? []) {
    const bucket = yearsByStaff.get(w.staff_id) ?? { industry: null, teaching: null };
    const key = w.category as "industry" | "teaching";
    bucket[key] = (bucket[key] ?? 0) + experienceYears(w);
    yearsByStaff.set(w.staff_id, bucket);
  }

  const members = (data ?? [])
    .filter((a) => a.staff_profiles?.status === "published" && !a.staff_profiles?.deleted_at)
    .map((a): DeptStaffMember => {
      const s = a.staff_profiles;
      const designationTitle = a.designations?.title ?? "Faculty";
      const heldPosts = postsForIds(a.post_ids, posts ?? []);
      // Legacy combined titles ("Professor & Head of Department") still mark the head.
      const isHead =
        heldPosts.some((p) => p.is_department_head) ||
        (a.is_primary && HEAD_TITLE_REGEX.test(designationTitle));
      // Respect explicit per-assignment rank_group flag first ("Support" / "Faculty").
      // When unset, trust designations.category; fall back to the title regex only
      // for legacy uncategorized titles (category = null).
      const isTeaching = a.designations?.category
        ? a.designations.category === "teaching"
        : TEACHING_TITLE_REGEX.test(designationTitle);
      const rankGroup: DeptStaffMember["rankGroup"] = isHead
        ? "HOD"
        : a.rank_group === "Support"
          ? "Support"
          : a.rank_group === "Faculty"
            ? "Faculty"
            : isTeaching
              ? "Faculty"
              : "Support";
      const years = yearsByStaff.get(s.id);
      return {
        id: s.id,
        name: `${s.title ? s.title + " " : ""}${s.first_name} ${s.last_name}`.trim(),
        designation: formatDesignationWithPosts(designationTitle, heldPosts),
        rankGroup,
        email: s.email ?? null,
        avatarUrl: s.photo_url ?? null,
        employeeCode: s.employee_code ?? null,
        industryYears: years?.industry != null ? Math.round(years.industry) : null,
        teachingYears: years?.teaching != null ? Math.round(years.teaching) : null,
        musterNumber: a.muster_number ?? s.muster_number ?? null,
      };
    });

  return members.sort(compareByMuster);
}

export interface AdminOfficeStaffMember {
  id: string;
  name: string;
  designation: string | null;
  roleTitle: string | null;
  roleDescription: string | null;
  roles: string[];
  email: string | null;
  avatarUrl: string | null;
  employeeCode: string | null;
  musterNumber: number | null;
}

/**
 * Staff assigned to the institute-wide Administration department, including
 * their designation, custom role/description (assignment metadata), assigned
 * posts, and public office email.
 * Note: staff_profiles.phone is withheld from the anon role by column grant,
 * so it must not be selected here.
 */
export async function getAdministrationStaff(
  departmentId: string,
): Promise<AdminOfficeStaffMember[]> {
  const supabase = publicSupabase();
  const [{ data, error }, { data: posts }] = await Promise.all([
    supabase
      .from("staff_department_assignments")
      .select(
        `
        muster_number,
        post_ids,
        designation_override,
        metadata,
        designations ( title ),
        staff_profiles ( id, title, first_name, last_name, designation, email, status, deleted_at, employee_code, muster_number, photo_url )
      `,
      )
      .eq("department_id", departmentId)
      .eq("status", "published")
      .is("deleted_at", null)
      .eq("designations.status", "published")
      .is("designations.deleted_at", null),
    supabase
      .from("staff_posts")
      .select(STAFF_POST_COLUMNS)
      .eq("status", "published")
      .is("deleted_at", null),
  ]);

  if (error) {
    console.error("Error fetching administration staff:", error);
    throw error;
  }

  return (data ?? [])
    .filter((a) => a.staff_profiles?.status === "published" && !a.staff_profiles?.deleted_at)
    .map((a): AdminOfficeStaffMember => {
      const s = a.staff_profiles;
      const heldPosts = postsForIds(a.post_ids, posts ?? []);
      const designationTitle =
        a.designation_override?.trim() || a.designations?.title || s.designation?.trim() || null;
      const meta =
        a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
          ? (a.metadata as Record<string, unknown>)
          : {};
      const roleTitle =
        typeof meta.admin_role === "string" && meta.admin_role.trim()
          ? meta.admin_role.trim()
          : null;
      const roleDescription =
        typeof meta.admin_role_description === "string" && meta.admin_role_description.trim()
          ? meta.admin_role_description.trim()
          : null;
      return {
        id: s.id,
        name: `${s.title ? s.title + " " : ""}${s.first_name} ${s.last_name}`.trim(),
        designation: designationTitle,
        roleTitle,
        roleDescription,
        roles: heldPosts.map((p) => p.title),
        email: s.email ?? null,
        avatarUrl: s.photo_url ?? null,
        employeeCode: s.employee_code ?? null,
        musterNumber: a.muster_number ?? s.muster_number ?? null,
      };
    })
    .sort(compareByMuster);
}

export interface DeptAchievement {
  id: string;
  slug: string;
  title: string;
  date: string;
  category: string;
  description: string | null;
  cardPhotoUrl: string | null;
  hasDetailPage: boolean;
  album: EntryAlbum | null;
  /** A college record shown here through getInheritedCollegeId. */
  collegeWide?: boolean;
}

function achievementsQuery() {
  return publicSupabase()
    .from("achievements")
    .select(
      "id, slug, title, date, category, description, card_photo_url, has_detail_page, album_id",
    )
    .eq("status", "published")
    .is("deleted_at", null)
    .order("date", { ascending: false });
}

export async function getAchievementsByDepartmentId(departmentId: string) {
  return toDeptAchievements(achievementsQuery().eq("department_id", departmentId));
}

export async function getCollegeWideAchievements(collegeId: string) {
  const achievements = await toDeptAchievements(
    achievementsQuery()
      .eq("college_id", collegeId)
      .eq("scope_type", "college")
      .is("department_id", null),
  );
  return achievements.map((a) => ({ ...a, collegeWide: true }));
}

async function toDeptAchievements(query: ReturnType<typeof achievementsQuery>) {
  const { data, error } = await query;

  if (error) {
    console.error("Error fetching department achievements:", error);
    throw error;
  }

  const rows = data ?? [];
  // Every row needs its album fetched now — the Card photo itself comes from
  // the album's is_cover photo, not a separate column. `album` is still only
  // handed to the caller for rows without a Detail page (the Entry viewer is
  // the only other thing that needs the full photo list).
  const albums = await getEntryAlbums(rows.map((r) => r.album_id)).catch(
    () => new Map<string, EntryAlbum>(),
  );

  return rows.map((r): DeptAchievement => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    date: r.date,
    category: r.category,
    description: r.description,
    cardPhotoUrl: (r.album_id ? albums.get(r.album_id)?.coverUrl : null) ?? null,
    hasDetailPage: !!r.has_detail_page,
    album: (!r.has_detail_page && r.album_id ? albums.get(r.album_id) : null) ?? null,
  }));
}

export interface DeptClub {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  subtitle: string | null;
  logoUrl: string | null;
  hasDetailPage: boolean;
}

/**
 * Clubs mapped to this department via student_clubs.department_id.
 * Admin sets this on the club itself (/admin/tables/student_clubs) —
 * same row also powers /campus-life/clubs, so one edit updates both.
 */
export async function getClubsByDepartmentId(departmentId: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("student_clubs")
    .select("id, name, slug, description, subtitle, logo_url, has_detail_page")
    .eq("department_id", departmentId)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching department clubs:", error);
    throw error;
  }

  return (data ?? []).map((c): DeptClub => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    subtitle: c.subtitle,
    logoUrl: c.logo_url,
    hasDetailPage: !!c.has_detail_page,
  }));
}

// department_activities was merged into events (see docs/adr/0002); an
// "activity" is any event belonging to the department, whatever its type.
export interface DeptActivity {
  id: string;
  slug: string;
  type: EventType | null;
  title: string;
  startDate: string;
  endDate: string | null;
  notes: string | null;
  cardPhotoUrl: string | null;
  hasDetailPage: boolean;
  /** Public detail URL; null when the event has no detail page. */
  detailHref: string | null;
  /** A college record shown here through getInheritedCollegeId. */
  collegeWide?: boolean;
}

function activitiesQuery() {
  return publicSupabase()
    .from("events")
    .select(
      "id, slug, event_type, title, start_date, end_date, description, card_photo_url, has_detail_page, album_id, sort_order, department:departments(code)",
    )
    .eq("status", "published")
    .is("deleted_at", null);
}

export async function getDepartmentActivities(departmentId: string) {
  return toDeptActivities(activitiesQuery().eq("department_id", departmentId));
}

export async function getCollegeWideActivities(collegeId: string) {
  const activities = await toDeptActivities(
    activitiesQuery()
      .eq("college_id", collegeId)
      .eq("scope_type", "college")
      .is("department_id", null),
  );
  return activities.map((a) => ({ ...a, collegeWide: true }));
}

async function toDeptActivities(query: ReturnType<typeof activitiesQuery>) {
  const { data, error } = await query;

  if (error) {
    console.error("Error fetching department activities:", error);
    throw error;
  }

  const rows = [...(data ?? [])].sort(compareEventsBySortOrder);
  const albums = await getEntryAlbums(rows.map((r) => r.album_id)).catch(
    () => new Map<string, EntryAlbum>(),
  );

  return rows.map((a): DeptActivity => ({
    id: a.id,
    slug: a.slug,
    type: a.event_type,
    title: a.title,
    startDate: a.start_date,
    endDate: a.end_date,
    notes: a.description,
    cardPhotoUrl: albums.get(a.album_id ?? "")?.coverUrl ?? null,
    hasDetailPage: !!a.has_detail_page,
    detailHref: a.has_detail_page ? eventHref(a.slug, a.department?.code) : null,
  }));
}
