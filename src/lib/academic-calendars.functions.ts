// Server-side public reads for college- and course-wise Academic Calendars.
import { publicSupabase } from "@/lib/supabase-public";

export interface AcademicCalendarCollegeRef {
  id: string;
  name: string;
  code: string;
  slug: string;
  sort_order?: number;
}

export interface AcademicCalendarCourseRef {
  id: string;
  name: string;
  code: string;
  short_name: string | null;
  department_id: string | null;
  degree_level: string | null;
}

export interface AcademicCalendar {
  id: string;
  college_id: string;
  course_id: string | null;
  title: string;
  academic_year: string;
  term: string | null;
  effective_from: string | null;
  pdf_url: string;
  file_name: string | null;
  file_size: number | null;
  is_latest: boolean;
  sort_order: number;
  status: "draft" | "published" | "archived";
  created_at: string;
  updated_at: string;
  college: AcademicCalendarCollegeRef | null;
  course: AcademicCalendarCourseRef | null;
}

const CALENDAR_SELECT = `
  id, college_id, course_id, title, academic_year, term, effective_from,
  pdf_url, file_name, file_size, is_latest, sort_order, status, created_at, updated_at,
  college:colleges ( id, name, code, slug, sort_order ),
  course:courses ( id, name, code, short_name, department_id, degree_level )
`;

/**
 * Normalize single-or-array PostgREST relation embeds on academic_calendars rows.
 */
function normalizeCalendarRow(raw: Record<string, unknown>): AcademicCalendar {
  const collegeRaw = raw.college;
  const courseRaw = raw.course;
  const college = Array.isArray(collegeRaw)
    ? ((collegeRaw[0] as AcademicCalendarCollegeRef | undefined) ?? null)
    : ((collegeRaw as AcademicCalendarCollegeRef | null) ?? null);
  const course = Array.isArray(courseRaw)
    ? ((courseRaw[0] as AcademicCalendarCourseRef | undefined) ?? null)
    : ((courseRaw as AcademicCalendarCourseRef | null) ?? null);

  return {
    id: String(raw.id),
    college_id: String(raw.college_id),
    course_id: raw.course_id ? String(raw.course_id) : null,
    title: String(raw.title),
    academic_year: String(raw.academic_year),
    term: raw.term ? String(raw.term) : null,
    effective_from: raw.effective_from ? String(raw.effective_from) : null,
    pdf_url: String(raw.pdf_url),
    file_name: raw.file_name ? String(raw.file_name) : null,
    file_size: typeof raw.file_size === "number" ? raw.file_size : null,
    is_latest: Boolean(raw.is_latest),
    sort_order: typeof raw.sort_order === "number" ? raw.sort_order : 0,
    status: (raw.status as AcademicCalendar["status"]) ?? "published",
    created_at: String(raw.created_at),
    updated_at: String(raw.updated_at),
    college,
    course,
  };
}

/**
 * Fetch published Academic Calendars for public pages, ordered with latest &
 * newest academic years first.
 */
export async function getPublishedAcademicCalendars(options?: {
  latestOnly?: boolean;
  collegeId?: string;
  collegeSlug?: string;
  courseIds?: string[];
}): Promise<AcademicCalendar[]> {
  const supabase = publicSupabase();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from("academic_calendars")
    .select(CALENDAR_SELECT)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("is_latest", { ascending: false })
    .order("academic_year", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("effective_from", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false });

  if (options?.latestOnly) {
    query = query.eq("is_latest", true);
  }
  if (options?.collegeId) {
    query = query.eq("college_id", options.collegeId);
  }

  const { data, error } = await query;
  if (error) {
    // Gracefully return empty until the migration has been applied on Supabase
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw error;
  }

  let rows = ((data ?? []) as Record<string, unknown>[]).map(normalizeCalendarRow);

  if (options?.collegeSlug) {
    rows = rows.filter((r) => r.college?.slug === options.collegeSlug);
  }
  if (options?.courseIds && options.courseIds.length > 0) {
    const idSet = new Set(options.courseIds);
    rows = rows.filter((r) => r.course_id !== null && idSet.has(r.course_id));
  }

  return rows;
}

/**
 * Fetch latest published Academic Calendars relevant to a specific college
 * (both college-wide calendars and any course-specific calendars under it).
 */
export async function getLatestCalendarsForCollegeSlug(
  collegeSlug: string,
): Promise<AcademicCalendar[]> {
  const all = await getPublishedAcademicCalendars({ latestOnly: true, collegeSlug }).catch(
    () => [],
  );
  // College-wide calendars first, then course-specific alphabetically
  return [...all].sort((a, b) => {
    if (!a.course_id && b.course_id) return -1;
    if (a.course_id && !b.course_id) return 1;
    return (a.course?.name ?? a.title).localeCompare(b.course?.name ?? b.title);
  });
}

export function formatCalendarFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
