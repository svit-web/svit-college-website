// Server functions for programme-level data from Supabase
import { publicSupabase, unwrapAs } from "@/lib/supabase-public";

export interface Programme {
  id: string;
  code: string;
  name: string;
  status: "draft" | "published" | "archived";
  is_programme: boolean;
  degree_level: "undergraduate" | "graduate" | "doctorate" | "certificate" | "Minor/Hons.";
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

  return unwrapAs<Programme[]>(result, "programmes");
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

export interface ProgrammeBranch {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  degree_level: Programme["degree_level"];
  duration: string | null;
  duration_years: number | null;
  intake: number | null;
  year_started: number | null;
  fees_per_semester: string | null;
  department: {
    id: string;
    code: string;
    name: string;
    college_slug: string | null;
  } | null;
}

interface BranchMatchRule {
  codes?: readonly string[];
  prefixes?: readonly string[];
  degreeLevel?: Programme["degree_level"];
  collegeSlug?: string;
}

// Maps top-level programme `code` slugs (e.g. "engineering", "me", "diploma")
// to their branch rows in `courses` (`is_programme = false`).
const PROGRAMME_BRANCH_RULES: Record<string, BranchMatchRule> = {
  engineering: { prefixes: ["BE-"], degreeLevel: "undergraduate" },
  me: { prefixes: ["ME-"], degreeLevel: "graduate" },
  diploma: { prefixes: ["DIP-"], degreeLevel: "certificate", collegeSlug: "diploma" },
  architecture: { codes: ["B.ARCH"] },
  "interior-design": { codes: ["BID"] },
  bsc: { codes: ["BSC-IT"] },
  bca: { codes: ["BCA"] },
  bba: { codes: ["BBA"] },
  "bsc-nursing": { codes: ["BSC-NURSING"] },
  mba: { codes: ["MBA"] },
  mca: { codes: ["MCA"] },
  gnm: { codes: ["GNM"] },
};

function matchesProgrammeRule(
  programmeCode: string,
  row: {
    code: string;
    degree_level: string;
    metadata: unknown;
    department: ProgrammeBranch["department"];
  },
): boolean {
  const normalizedSlug = programmeCode.toLowerCase();
  const meta =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;
  if (
    typeof meta?.programme_code === "string" &&
    meta.programme_code.toLowerCase() === normalizedSlug
  ) {
    return true;
  }

  const rule = PROGRAMME_BRANCH_RULES[normalizedSlug];
  if (!rule) return false;
  if (rule.degreeLevel && row.degree_level !== rule.degreeLevel) return false;

  const upperCode = row.code.trim().toUpperCase();
  if (rule.codes?.includes(upperCode)) return true;
  if (rule.prefixes?.some((prefix) => upperCode.startsWith(prefix))) return true;
  if (rule.collegeSlug && row.department?.college_slug === rule.collegeSlug) return true;
  return false;
}

/**
 * Fetch department-scoped branch courses belonging to a top-level programme.
 */
export async function getBranchesByProgrammeCode(
  programmeCode: string,
): Promise<ProgrammeBranch[]> {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("courses")
    .select(
      `
      id, code, name, short_name, degree_level, duration, duration_years, intake, year_started, fees_per_semester, metadata,
      departments!inner (
        id, code, name,
        colleges!inner (
          slug
        )
      )
    `,
    )
    .eq("status", "published")
    .is("deleted_at", null)
    .eq("is_programme", false)
    .not("department_id", "is", null)
    .eq("departments.status", "published")
    .is("departments.deleted_at", null)
    .is("departments.colleges.deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw error;

  return (data ?? [])
    .map((row) => {
      const dept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
      const college = dept?.colleges
        ? Array.isArray(dept.colleges)
          ? dept.colleges[0]
          : dept.colleges
        : null;
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        short_name: row.short_name,
        degree_level: row.degree_level as Programme["degree_level"],
        duration: row.duration,
        duration_years: row.duration_years,
        intake: row.intake,
        year_started: row.year_started,
        fees_per_semester: row.fees_per_semester,
        metadata: row.metadata,
        department: dept
          ? {
              id: dept.id,
              code: dept.code,
              name: dept.name,
              college_slug: college?.slug ?? null,
            }
          : null,
      };
    })
    .filter((row) => matchesProgrammeRule(programmeCode, row))
    .map(({ metadata: _metadata, ...branch }) => branch);
}
