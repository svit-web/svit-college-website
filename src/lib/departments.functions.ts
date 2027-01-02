// Server functions for departments data from Supabase
import type { Tables } from "@/integrations/supabase/types";
import { publicSupabase } from "@/lib/supabase-public";
import { showsCollegeContent } from "@/lib/college-content-setting";

export interface Department {
  id: string;
  college_id: string | null;
  college_slug: string; // from joined colleges table
  department_type?: "academic" | "administrative" | "support";
  name: string;
  code: string;
  head_of_department_id: string | null;
  logo_url: string | null;
  status: "draft" | "published" | "archived";
  show_in_menu: boolean;
  about: string | null;
  vision: string | null;
  mission: string | null;
  intake_ug: number | null;
  intake_pg: number | null;
  established_year: number | null;
  level: string | null;
  degree_type: string | null;
  short_name: string | null;
  theme_color: string | null;
  overview: string | null;
  metadata: {
    labs?: string[];
    careers?: string[];
    [key: string]: unknown;
  };
  created_at: string;
  updated_at: string;
}

type DepartmentRow = Tables<"departments"> & {
  colleges: { slug: string } | { slug: string }[] | null;
};

function mapRow(row: DepartmentRow): Department {
  const { colleges, ...rest } = row; // strip the joined sub-object
  const college = Array.isArray(colleges) ? colleges[0] : colleges;
  // status and metadata are plain text / jsonb in the generated types.
  return { ...rest, college_slug: college?.slug ?? "" } as Department;
}

/**
 * Fetch all published departments
 */
export async function getAllDepartments() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("departments")
    .select("*, colleges(slug)")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching departments:", error);
    throw error;
  }

  return (data ?? []).map(mapRow);
}

/**
 * Fetch departments by college
 */
export async function getDepartmentsByCollege(collegeId: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("departments")
    .select("*, colleges(slug)")
    .eq("college_id", collegeId)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching departments by college:", error);
    throw error;
  }

  return (data ?? []).map(mapRow);
}

/**
 * Fetch a single department by code
 */
export async function getDepartmentByCode(code: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("departments")
    .select("*, colleges(slug)")
    .eq("code", code)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    console.error("Error fetching department by code:", error);
    throw error;
  }

  return data ? mapRow(data) : null;
}

/**
 * The college whose own content this department's pages should also show, or
 * null when the college keeps it to its own page.
 */
export async function getInheritedCollegeId(collegeId: string | null) {
  if (!collegeId) return null;
  const supabase = publicSupabase();
  const [{ data: college, error }, { count, error: countError }] = await Promise.all([
    supabase.from("colleges").select("metadata").eq("id", collegeId).maybeSingle(),
    supabase
      .from("departments")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId)
      .eq("status", "published")
      .is("deleted_at", null),
  ]);
  if (error) throw error;
  if (countError) throw countError;

  const metadata = college?.metadata as Record<string, unknown> | null | undefined;
  return showsCollegeContent(metadata, count ?? 0) ? collegeId : null;
}

export interface DeptCourse {
  id: string;
  name: string;
  code: string;
  degree_level: "undergraduate" | "graduate" | "certificate" | "Minor/Hons.";
  short_name: string | null;
  year_started: number | null;
  duration_years: number | null;
  intake: number | null;
  sort_order: number;
  metadata: { [key: string]: unknown };
}

/**
 * Fetch courses linked to a department
 */
export async function getCoursesByDepartmentId(departmentId: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("courses")
    .select(
      "id, name, code, degree_level, metadata, short_name, year_started, duration_years, intake, sort_order",
    )
    .eq("department_id", departmentId)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("degree_level", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as DeptCourse[];
}

/**
 * Fetch a single course by ID
 */
export async function getCourseById(id: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("courses")
    .select(
      "id, name, code, degree_level, metadata, department_id, short_name, year_started, duration_years, intake",
    )
    .eq("id", id)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  return data as (DeptCourse & { department_id: string }) | null;
}

/**
 * Fetch a course by ID with its department info
 */
export async function getCourseWithDept(id: string) {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("courses")
    .select(
      "id, name, code, degree_level, metadata, department_id, short_name, year_started, duration_years, duration, intake, fees_per_semester, description, eligibility, brochure_file_url, tagline, departments(id, name, code)",
    )
    .eq("id", id)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const dept = Array.isArray(data.departments) ? data.departments[0] : data.departments;
  return {
    id: data.id,
    name: data.name,
    code: data.code,
    degree_level: data.degree_level as DeptCourse["degree_level"],
    metadata: data.metadata as DeptCourse["metadata"],
    short_name: data.short_name,
    year_started: data.year_started,
    duration_years: data.duration_years,
    duration: data.duration,
    intake: data.intake,
    fees_per_semester: data.fees_per_semester,
    description: data.description,
    eligibility: data.eligibility,
    brochure_file_url: data.brochure_file_url,
    tagline: data.tagline,
    dept: dept ? { name: dept.name, code: dept.code } : null,
  };
}
