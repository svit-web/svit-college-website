// Training & Placement Cell — Supabase-backed data layer.
//
// Storage map for the unified placement page:
//   hero / about / officer          → placement_cells row where college_code = 'overview'
//   packages, section config,
//   highlights, trend               → placement_cells.metadata (jsonb) on that same row
//   placed student cards            → placed_students table (FK → colleges)
//   recruiter logo wall             → recruiters table
//
// Reads run through server functions so the page renders correctly under SSR.
// Writes run in the browser with the admin's session so RLS sees `authenticated`.
import { createClient as createNextBrowserClient } from "@/app/lib/supabase/client";
import { publicSupabase } from "@/lib/supabase-public";
import { toJson } from "@/lib/json";
import { sameJson } from "@/lib/merge-metadata";

/** The single placement_cells row that backs the unified page. */
export const OVERVIEW_CODE = "overview";

function serverClient() {
  return publicSupabase();
}

// ── Types ───────────────────────────────────────────────────────────

export interface PlacementHighlight {
  id: string;
  icon: string; // key into ICON_MAP in PlacementPage
  label: string;
}

export interface SectionVisibility {
  about: boolean;
  trend: boolean;
  placedStudents: boolean;
  recruiters: boolean;
  officer: boolean;
}

export interface SectionConfig {
  sections: SectionVisibility;
  order: string[];
  highlights: PlacementHighlight[];
}

export interface PlacedStudent {
  id: string;
  studentName: string;
  companyName: string;
  batchYear: string;
  photo: string | null;
  /**
   * Optional manual display order. When set, cards with a lower number appear
   * first; when null/undefined, cards sort automatically by latest batch year
   * and creation time.
   */
  sortOrder?: number | null;
  /** Used client-side to keep auto-sorted cards ordered by latest on edit. */
  createdAt?: string;
  /**
   * placed_students.status (draft/published). Only the admin hub sets it
   * (a "Draft" toggle on the card form); the public page always reads
   * published rows only. Optional so older callers that never think about
   * status keep working — the save RPC defaults a missing value to
   * 'published'.
   */
  status?: "draft" | "published";
  /**
   * colleges.slug — resolved to colleges.id on write. Required because
   * placed_students.college_id is NOT NULL (every row needs an owning
   * college for RLS/scoping), but the unified /placement page intentionally
   * never surfaces which college a student came from — that distinction
   * was deliberately dropped when the per-college pages were merged into
   * one hub. Not a bug: keep the field for the write path, don't add UI
   * to display it.
   */
  collegeId: string;
}

export interface RecruiterItem {
  id: string;
  companyName: string;
  company_name?: string;
  logo: string | null;
  sortOrder?: number;
}

export type Recruiter = RecruiterItem;

export interface PlacementOfficer {
  name: string;
  designation: string;
  phone: string;
  email: string;
  photo: string | null;
}

export interface PlacementYearPoint {
  year: string;
  studentsPlaced: number;
  placementPercentage: number;
}

export interface CollegeOption {
  slug: string;
  name: string;
  code: string;
}

export interface FullPlacementData {
  heroTitle: string;
  heroSubtitle: string;
  highestPackage: string;
  averagePackage: string;
  aboutText: string;
  sectionConfig: SectionConfig;
  officer: PlacementOfficer;
  placedStudents: PlacedStudent[];
  recruiters: RecruiterItem[];
  graphicalData: PlacementYearPoint[];
}

// ── Fallbacks ───────────────────────────────────────────────────────
// Used only until an admin saves the overview row for the first time.

export const DEFAULT_HIGHLIGHTS: PlacementHighlight[] = [
  { id: "h1", icon: "Target", label: "Industry-aligned Skill Bootcamps & Aptitude Training" },
  { id: "h2", icon: "MessagesSquare", label: "Mock Technical & HR Interview Practice" },
  { id: "h3", icon: "Briefcase", label: "200+ Top Recruiting Partners Nationwide" },
  { id: "h4", icon: "Award", label: "Paid Internships & Pre-Placement Offers (PPOs)" },
  { id: "h5", icon: "CalendarCheck", label: "Structured Annual On-Campus Drive Schedule" },
  { id: "h6", icon: "UserCheck", label: "Dedicated Branch-Wise Student Mentorship" },
];

export const DEFAULT_SECTION_CONFIG: SectionConfig = {
  sections: {
    about: true,
    trend: true,
    placedStudents: true,
    recruiters: true,
    officer: true,
  },
  order: ["about", "trend", "placedStudents", "recruiters", "officer"],
  highlights: DEFAULT_HIGHLIGHTS,
};

export const EMPTY_PLACEMENT_DATA: FullPlacementData = {
  heroTitle: "Training & Placement Cell",
  heroSubtitle: "Career training, industry mentorship and campus recruitment for SVIT graduates",
  highestPackage: "—",
  averagePackage: "—",
  aboutText: "",
  sectionConfig: DEFAULT_SECTION_CONFIG,
  officer: { name: "", designation: "", phone: "", email: "", photo: null },
  placedStudents: [],
  recruiters: [],
  graphicalData: [],
};

// ── Shape helpers ───────────────────────────────────────────────────

type OverviewMeta = {
  highestPackage?: string;
  averagePackage?: string;
  sectionConfig?: Partial<SectionConfig>;
  graphicalData?: PlacementYearPoint[];
};

function readMeta(raw: unknown): OverviewMeta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as OverviewMeta;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for ids that came back from Postgres (as opposed to client-minted `s_123`). */
export function isPersistedId(id: string): boolean {
  return UUID_REGEX.test(id);
}

// ── Reads ───────────────────────────────────────────────────────────

/**
 * The one read for both the public /placement page and the admin TnP hub.
 * The public page uses the default (published rows only); the admin hub
 * passes `{ includeDrafts: true }` so draft student cards stay visible and
 * editable there (marked with a badge) instead of vanishing until someone
 * re-publishes them from the generic table editor.
 */
/**
 * Orders placed students: entries with an explicit manual `sortOrder` appear
 * first (lowest number first), followed by unnumbered entries ordered by latest
 * `batchYear` descending, then `createdAt` descending, then `studentName`.
 */
export function comparePlacedStudents(a: PlacedStudent, b: PlacedStudent): number {
  const aManual = a.sortOrder !== null && a.sortOrder !== undefined;
  const bManual = b.sortOrder !== null && b.sortOrder !== undefined;
  if (aManual !== bManual) return aManual ? -1 : 1;
  if (aManual && bManual && a.sortOrder !== b.sortOrder) {
    return (a.sortOrder as number) - (b.sortOrder as number);
  }
  const batchCmp = (b.batchYear || "").localeCompare(a.batchYear || "", undefined, {
    numeric: true,
  });
  if (batchCmp !== 0) return batchCmp;
  const createdCmp = (b.createdAt || "").localeCompare(a.createdAt || "");
  if (createdCmp !== 0) return createdCmp;
  return a.studentName.localeCompare(b.studentName);
}

const STUDENT_COLUMNS_WITH_ORDER =
  "id, student_name, company_name, batch_year, photo_url, sort_order, created_at, status, colleges(slug)";
const STUDENT_COLUMNS_FALLBACK =
  "id, student_name, company_name, batch_year, photo_url, created_at, status, colleges(slug)";
const STUDENT_PAGE = 1000;

interface RawStudentRow {
  id: string;
  student_name: string;
  company_name: string;
  batch_year: string | null;
  photo_url: string | null;
  sort_order?: number | null;
  created_at: string;
  status: string;
  colleges: { slug: string } | null;
}

async function fetchPlacedStudentPage(
  sb: ReturnType<typeof serverClient> | ReturnType<typeof createNextBrowserClient>,
  statuses: string[],
  from: number,
  includeSortOrder: boolean,
): Promise<RawStudentRow[]> {
  let query = sb
    .from("placed_students")
    .select(includeSortOrder ? STUDENT_COLUMNS_WITH_ORDER : STUDENT_COLUMNS_FALLBACK)
    .in("status", statuses)
    .is("deleted_at", null);

  if (includeSortOrder) {
    query = query.order("sort_order", { ascending: true, nullsFirst: false });
  }

  const { data, error } = await query
    .order("batch_year", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("student_name", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + STUDENT_PAGE - 1);

  if (error) {
    // Graceful fallback if the DB migration adding sort_order hasn't run yet.
    if (includeSortOrder && error.message.includes("sort_order")) {
      return fetchPlacedStudentPage(sb, statuses, from, false);
    }
    throw new Error(error.message);
  }
  return (data ?? []) as unknown as RawStudentRow[];
}

/**
 * All non-deleted placed students with the given statuses, read page by page.
 * The hub editor saves the whole list back and the save soft-deletes any
 * draft/published row missing from it, so a list cut short by the API's row
 * limit would trash the rest.
 */
async function getPlacedStudents(
  sb: ReturnType<typeof serverClient> | ReturnType<typeof createNextBrowserClient>,
  statuses: string[],
): Promise<RawStudentRow[]> {
  const rows: RawStudentRow[] = [];
  for (let from = 0; ; from += STUDENT_PAGE) {
    const pageRows = await fetchPlacedStudentPage(sb, statuses, from, true);
    rows.push(...pageRows);
    if (pageRows.length < STUDENT_PAGE) return rows;
  }
}

export async function getPlacementContent(opts?: {
  includeDrafts?: boolean;
}): Promise<FullPlacementData> {
  // Drafts are for the admin editor only, which runs in the browser. Anon can
  // read published rows only, so drafts need the admin's session (RLS policy
  // "Admins read placed_students").
  const sb = opts?.includeDrafts ? createNextBrowserClient() : serverClient();

  const [cellRes, students, recruitersRes] = await Promise.all([
    sb
      .from("placement_cells")
      .select(
        "about_text, hero_title, hero_subtitle, officer_name, officer_designation, officer_phone, officer_email, officer_photo_url, metadata",
      )
      .eq("college_code", OVERVIEW_CODE)
      .maybeSingle(),
    getPlacedStudents(sb, opts?.includeDrafts ? ["published", "draft"] : ["published"]),
    sb
      .from("recruiters")
      .select("id, company_name, logo_url, sort_order")
      .eq("status", "published")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true }),
  ]);

  if (cellRes.error) throw new Error(cellRes.error.message);
  if (recruitersRes.error) throw new Error(recruitersRes.error.message);

  const cell = cellRes.data;
  const meta = readMeta(cell?.metadata);

  return {
    heroTitle: cell?.hero_title || EMPTY_PLACEMENT_DATA.heroTitle,
    heroSubtitle: cell?.hero_subtitle || EMPTY_PLACEMENT_DATA.heroSubtitle,
    highestPackage: meta.highestPackage || EMPTY_PLACEMENT_DATA.highestPackage,
    averagePackage: meta.averagePackage || EMPTY_PLACEMENT_DATA.averagePackage,
    aboutText: cell?.about_text || "",
    sectionConfig: {
      sections: { ...DEFAULT_SECTION_CONFIG.sections, ...meta.sectionConfig?.sections },
      order: meta.sectionConfig?.order || DEFAULT_SECTION_CONFIG.order,
      highlights: meta.sectionConfig?.highlights || DEFAULT_HIGHLIGHTS,
    },
    officer: {
      name: cell?.officer_name || "",
      designation: cell?.officer_designation || "",
      phone: cell?.officer_phone || "",
      email: cell?.officer_email || "",
      photo: cell?.officer_photo_url || null,
    },
    placedStudents: students.map((s) => ({
      id: s.id,
      studentName: s.student_name,
      companyName: s.company_name,
      batchYear: s.batch_year ?? "",
      photo: s.photo_url ?? null,
      sortOrder: s.sort_order ?? null,
      createdAt: s.created_at,
      collegeId: s.colleges?.slug ?? "",
      status: s.status === "draft" ? "draft" : "published",
    })),
    recruiters: (recruitersRes.data ?? []).map((r) => ({
      id: r.id,
      companyName: r.company_name,
      company_name: r.company_name,
      logo: r.logo_url ?? null,
      sortOrder: r.sort_order ?? 0,
    })),
    graphicalData: meta.graphicalData ?? [],
  };
}

/** Recruiter list for pages outside the placement hub (e.g. course pages). */
export async function getAllRecruiters(): Promise<RecruiterItem[]> {
  const sb = serverClient();
  const { data, error } = await sb
    .from("recruiters")
    .select("id, company_name, logo_url, sort_order")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    companyName: r.company_name,
    company_name: r.company_name,
    logo: r.logo_url ?? null,
    sortOrder: r.sort_order ?? 0,
  }));
}

/**
 * The placement % public pages display. Normally the admin-set figure
 * (Settings → Placement %); when "use actual" is on, the most recent year of
 * the Placement trend chart, falling back to the admin figure if the trend
 * is empty or unreadable.
 */
export async function getDisplayedPlacementPercentage(
  misc: { placement_percentage: number; placement_use_actual: boolean } | null,
): Promise<number | null> {
  if (!misc) return null;
  if (!misc.placement_use_actual) return misc.placement_percentage;
  const { data, error } = await serverClient()
    .from("placement_cells")
    .select("metadata")
    .eq("college_code", OVERVIEW_CODE)
    .maybeSingle();
  if (error) return misc.placement_percentage;
  const latest = [...(readMeta(data?.metadata).graphicalData ?? [])]
    .filter((p) => Number.isFinite(Number(p.placementPercentage)))
    .sort((a, b) => String(b.year).localeCompare(String(a.year), undefined, { numeric: true }))[0];
  return latest ? Number(latest.placementPercentage) : misc.placement_percentage;
}

/** Colleges available to tag a placed student against. */
export async function getPlacementColleges(): Promise<CollegeOption[]> {
  const sb = serverClient();
  const { data, error } = await sb
    .from("colleges")
    .select("slug, name, code")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ slug: c.slug, name: c.name, code: c.code }));
}

// ── Write ───────────────────────────────────────────────────────────

/**
 * Saves what changed since `loaded` was read, in one transaction. Runs in the
 * browser so the admin's Supabase session supplies the `authenticated` role
 * that RLS requires. Throws on failure; callers show the message.
 *
 * Only changed cards and the exact ids removed on this screen are sent, so a
 * tab opened earlier can't trash or overwrite what others added since.
 * Returns the names of cards that were edited here but had been moved to the
 * trash by someone else, so they were not saved.
 *
 * Note on the recruiters table specifically: it's also reachable directly
 * at /admin/recruiters (a generic AdminCrudManager table editor exposing
 * every column, including website_url, which this hub's recruiters tab
 * does not). This is an intentional split, not duplication to merge —
 * /admin/tnp-hub's "Recruiting Partners" tab is the quick logo-wall curator
 * (name + logo, reordered by drag position) that most admins want, while
 * /admin/recruiters is the full-schema fallback for fields the hub doesn't
 * surface. Both write the same `recruiters` table. The hub sets sort_order
 * from the position in its list.
 *
 * Placed-student status is passed through per card (draft/published,
 * validated in the function; missing or unrecognized → 'published').
 */
export async function savePlacementContent(
  data: FullPlacementData,
  loaded: FullPlacementData,
): Promise<string[]> {
  const cell = overviewFields(data);
  const recruiters = withListOrder(data.recruiters);
  const students = changedRows(data.placedStudents, loaded.placedStudents);
  const changedRecruiters = changedRows(recruiters, loaded.recruiters);

  // Refuse to overwrite something another admin changed since this screen loaded.
  const latest = await getPlacementContent({ includeDrafts: true });
  const latestCell = overviewFields(latest);
  const loadedCell = overviewFields(loaded);
  const conflicts = [
    ...(!sameJson(cell, loadedCell) &&
    !sameJson(latestCell, loadedCell) &&
    !sameJson(latestCell, cell)
      ? ["the page texts and settings"]
      : []),
    ...changedElsewhere(students, loaded.placedStudents, latest.placedStudents).map(
      (s) => s.studentName,
    ),
    // The position changes for many logos at once when one is moved, so it is not compared.
    ...changedElsewhere(
      changedRecruiters.map(withoutOrder),
      loaded.recruiters.map(withoutOrder),
      latest.recruiters.map(withoutOrder),
    ).map((r) => r.companyName),
  ];
  if (conflicts.length > 0) {
    throw new Error(
      `Nothing was saved. Someone else changed ${conflicts.join(", ")} after you opened this page. Copy your text, reload the page and add your change again.`,
    );
  }

  const { data: skipped, error } = await createNextBrowserClient().rpc("save_placement_changes", {
    p_cell: sameJson(cell, loadedCell) ? null : toJson(cell),
    p_students: toJson(students),
    p_recruiters: toJson(changedRecruiters),
    p_removed_student_ids: removedIds(data.placedStudents, loaded.placedStudents),
    p_removed_recruiter_ids: removedIds(data.recruiters, loaded.recruiters),
  });
  if (error) throw new Error(error.message);
  return skipped ?? [];
}

function overviewFields(data: FullPlacementData) {
  return {
    heroTitle: data.heroTitle,
    heroSubtitle: data.heroSubtitle,
    aboutText: data.aboutText,
    officer: data.officer,
    highestPackage: data.highestPackage,
    averagePackage: data.averagePackage,
    sectionConfig: data.sectionConfig,
    graphicalData: data.graphicalData,
  };
}

/**
 * Numbers recruiters by their place in the list. Existing numbers are kept
 * while they already run in that order, so an untouched list has no changes.
 */
function withListOrder(recruiters: RecruiterItem[]): RecruiterItem[] {
  let previous = -1;
  return recruiters.map((r) => {
    const current = isPersistedId(r.id) ? r.sortOrder : undefined;
    const sortOrder = current !== undefined && current > previous ? current : previous + 1;
    previous = sortOrder;
    return sortOrder === r.sortOrder ? r : { ...r, sortOrder };
  });
}

function changedRows<T extends { id: string }>(rows: T[], loaded: T[]): T[] {
  const before = new Map(loaded.map((r) => [r.id, r]));
  return rows.filter((r) => !sameJson(r, before.get(r.id)));
}

const withoutOrder = ({ sortOrder: _sortOrder, ...recruiter }: RecruiterItem) => recruiter;

/** The edited rows whose stored version is no longer the one that was loaded here. */
function changedElsewhere<T extends { id: string }>(edited: T[], loaded: T[], latest: T[]): T[] {
  const before = new Map(loaded.map((r) => [r.id, r]));
  const now = new Map(latest.map((r) => [r.id, r]));
  return edited.filter((row) => {
    const was = before.get(row.id);
    const is = now.get(row.id);
    return was && is && !sameJson(row, was) && !sameJson(is, was) && !sameJson(is, row);
  });
}

function removedIds(rows: { id: string }[], loaded: { id: string }[]): string[] {
  const kept = new Set(rows.map((r) => r.id));
  return loaded.map((r) => r.id).filter((id) => isPersistedId(id) && !kept.has(id));
}
