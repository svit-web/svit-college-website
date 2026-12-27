// Browser-side admin reads, PDF upload, and writes for Academic Calendars.
// Runs with the signed-in admin's Supabase session so RLS enforces college,
// department, trust, institute, and section-grant write permissions.
import { createClient } from "@/app/lib/supabase/client";
import { uploadMediaFile } from "@/lib/upload-media-next";
import type { AcademicCalendar } from "@/lib/academic-calendars.functions";
import { mustChange } from "@/lib/admin-write";

export interface AdminCalendarCollegeOption {
  id: string;
  name: string;
  code: string;
  slug: string;
  institute_id: string | null;
  trust_id: string | null;
  sort_order: number;
}

export interface AdminCalendarCourseOption {
  id: string;
  name: string;
  code: string;
  short_name: string | null;
  degree_level: string;
  department_id: string | null;
  department_name: string | null;
  college_id: string | null;
}

export interface UpsertAcademicCalendarInput {
  id?: string;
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
}

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

const ADMIN_CALENDAR_SELECT = `
  id, college_id, course_id, title, academic_year, term, effective_from,
  pdf_url, file_name, file_size, is_latest, sort_order, status, created_at, updated_at,
  college:colleges ( id, name, code, slug, sort_order ),
  course:courses ( id, name, code, short_name, department_id, degree_level )
`;

function normalizeAdminCalendarRow(raw: Record<string, unknown>): AcademicCalendar {
  const collegeRaw = raw.college;
  const courseRaw = raw.course;
  const college = Array.isArray(collegeRaw)
    ? ((collegeRaw[0] as AcademicCalendar["college"] | undefined) ?? null)
    : ((collegeRaw as AcademicCalendar["college"]) ?? null);
  const course = Array.isArray(courseRaw)
    ? ((courseRaw[0] as AcademicCalendar["course"] | undefined) ?? null)
    : ((courseRaw as AcademicCalendar["course"]) ?? null);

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

export async function getAcademicCalendarFormLookups(): Promise<{
  colleges: AdminCalendarCollegeOption[];
  courses: AdminCalendarCourseOption[];
}> {
  const supabase = createClient();

  const [collegesRes, coursesRes] = await Promise.all([
    supabase
      .from("colleges")
      .select("id, name, code, slug, institute_id, sort_order, institute:institutes(trust_id)")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("courses")
      .select(
        "id, name, code, short_name, degree_level, department_id, department:departments(name, college_id)",
      )
      .is("deleted_at", null)
      .eq("is_programme", false)
      .not("department_id", "is", null)
      .order("name", { ascending: true }),
  ]);

  if (collegesRes.error) throw collegesRes.error;
  if (coursesRes.error) throw coursesRes.error;

  const colleges: AdminCalendarCollegeOption[] = (collegesRes.data ?? []).map((c) => {
    const inst = c.institute as unknown as { trust_id?: string | null } | null;
    return {
      id: c.id,
      name: c.name,
      code: c.code,
      slug: c.slug,
      institute_id: c.institute_id ?? null,
      trust_id: inst?.trust_id ?? null,
      sort_order: c.sort_order ?? 0,
    };
  });

  const courses: AdminCalendarCourseOption[] = (coursesRes.data ?? []).map((crs) => {
    const dept = crs.department as unknown as {
      name?: string | null;
      college_id?: string | null;
    } | null;
    return {
      id: crs.id,
      name: crs.name,
      code: crs.code,
      short_name: crs.short_name ?? null,
      degree_level: crs.degree_level,
      department_id: crs.department_id ?? null,
      department_name: dept?.name ?? null,
      college_id: dept?.college_id ?? null,
    };
  });

  return { colleges, courses };
}

export async function getAllAcademicCalendarsAdmin(): Promise<AcademicCalendar[]> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from("academic_calendars")
    .select(ADMIN_CALENDAR_SELECT)
    .is("deleted_at", null)
    .order("is_latest", { ascending: false })
    .order("academic_year", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map(normalizeAdminCalendarRow);
}

/**
 * Validate and upload an Academic Calendar PDF to the `media` bucket under
 * `academic-calendars/`. Rejects non-PDF files and oversized documents.
 */
export async function uploadAcademicCalendarPdf(file: File): Promise<{
  publicUrl: string;
  fileName: string;
  fileSize: number;
}> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  const isPdfMime = file.type === "application/pdf";
  if (!isPdfMime && ext !== "pdf") {
    throw new Error("Only PDF files (.pdf) are allowed for Academic Calendars.");
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("PDF exceeds the 15 MB size limit. Please compress the file first.");
  }

  const { publicUrl, size } = await uploadMediaFile(file, {
    bucketName: "media",
    folderPrefix: "academic-calendars/",
  });

  return {
    publicUrl,
    fileName: file.name,
    fileSize: size,
  };
}

export async function upsertAcademicCalendar(
  input: UpsertAcademicCalendarInput,
): Promise<AcademicCalendar> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { id, ...fields } = input;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = (supabase as any).from("academic_calendars");

  if (id) {
    const { data, error } = await table
      .update({
        ...fields,
        updated_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select(ADMIN_CALENDAR_SELECT)
      .single();
    if (error) throw error;
    return normalizeAdminCalendarRow(data as Record<string, unknown>);
  }

  const { data, error } = await table
    .insert({
      ...fields,
      created_by: user?.id ?? null,
      updated_by: user?.id ?? null,
    })
    .select(ADMIN_CALENDAR_SELECT)
    .single();
  if (error) throw error;
  return normalizeAdminCalendarRow(data as Record<string, unknown>);
}

export async function markAcademicCalendarAsLatest(id: string): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Trigger academic_calendars_before_write automatically demotes previous is_latest siblings
  await mustChange(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("academic_calendars")
      .update({
        is_latest: true,
        status: "published",
        updated_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id"),
  );
}

export async function deleteAcademicCalendar(id: string): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  await mustChange(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("academic_calendars")
      .update({
        is_latest: false,
        deleted_at: new Date().toISOString(),
        deleted_by: user?.id ?? null,
      })
      .eq("id", id)
      .select("id"),
  );
}
