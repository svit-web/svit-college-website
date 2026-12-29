/**
 * Build-time search index generator — see docs/design/SEARCH_PLAN.md.
 *
 * Builds entries directly from Supabase content (no live-server HTML crawl —
 * that approach couldn't run inside Vercel's build step, since Vercel's build
 * sandbox doesn't produce a self-hostable server to crawl; see the standalone
 * output being disabled on Vercel in next.config.ts). Static informational
 * pages get curated title/description below instead of scraped metadata.
 *
 * Runs automatically as part of `pnpm run build` (chained explicitly, not via
 * an npm postbuild lifecycle hook, so it doesn't depend on pnpm's pre/post
 * script support being enabled in Vercel's build image). Any error here
 * propagates and fails the whole build on purpose — a broken index should
 * block deploys, not degrade silently.
 *
 * Usage: pnpm run search:index (local) — same command runs during `build`.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";

// Loads local .env for `pnpm run search:index` outside `next build` (which
// loads it internally). No-ops on Vercel, where env vars are already in
// process.env and no .env file is deployed.
try {
  process.loadEnvFile(".env");
} catch {
  // missing file (e.g. on Vercel) — process.env is already populated there
}

import { publicSupabase } from "../src/lib/supabase-public";
import { DEFAULT_CONTACT, getContactInfo } from "../src/lib/site-settings.functions";
import { getAllColleges, type College } from "../src/lib/colleges.functions";
import { getAllDepartments, type Department } from "../src/lib/departments.functions";
import { getAllProgrammes, type Programme } from "../src/lib/programmes.functions";
import { getAllGalleryAlbums, type GalleryAlbum } from "../src/lib/gallery.functions";
import { getAllStudentClubs, type StudentClub } from "../src/lib/clubs.functions";
import { getAllEvents, type CampusEvent } from "../src/lib/events.functions";
import { eventHref } from "../src/lib/event-links";
import { getAllAchievements, type AchievementSummary } from "../src/lib/achievements.functions";
import { CENTERS_WITH_OWN_PAGE, getAllCenters, type Center } from "../src/lib/centers.functions";
import { getAllPosts, type Post } from "../src/lib/posts.functions";
import { getAllFacilities, type Facility } from "../src/lib/facilities.functions";
import { facilityHref } from "../src/lib/library-paths";
import type { SearchEntry } from "../src/lib/search-index";

const OUTPUT_PATH = path.join(process.cwd(), "public", "search-index.json");

// Static, DB-independent informational pages, curated by hand since there's
// no live page to crawl for their title/description. Routes that aren't
// real "content" a search result should land on — forms, auth,
// redirect-only pages like /placement/[college] and
// /courses/engineering/[dept] (superseded by /departments/[dept]) — are
// deliberately left out, same as before.
const staticEntries = (fullName: string): SearchEntry[] => [
  {
    url: "/",
    type: "Page",
    college: null,
    title: "Home",
    description: `SVIT Vasad — ${fullName}.`,
  },
  {
    url: "/about",
    type: "Page",
    college: null,
    title: "About SVIT Vasad",
    description: "Legacy, vision, leadership and campus overview.",
  },
  {
    url: "/about/accreditation",
    type: "Page",
    college: null,
    title: "AICTE & Accreditation",
    description:
      "Accreditations, approvals, academic regulations, mandatory disclosures and industry MOUs.",
  },
  {
    url: "/about/board-of-management",
    type: "Page",
    college: null,
    title: "Board of Management",
    description: "SVIT Vasad's governing board and management committee.",
  },
  {
    url: "/about/chairman-message",
    type: "Page",
    college: null,
    title: "Chairman's Message",
    description: "A message from the chairman of SVIT Vasad.",
  },
  {
    url: "/about/committees",
    type: "Page",
    college: null,
    title: "Committees",
    description: "Institutional committees at SVIT Vasad.",
  },
  {
    url: "/about/history-vision-mission",
    type: "Page",
    college: null,
    title: "History, Vision & Mission",
    description: "SVIT Vasad's history, vision and mission since 1997.",
  },
  {
    url: "/about/media",
    type: "Page",
    college: null,
    title: "Media",
    description: "News coverage and media mentions of SVIT Vasad.",
  },
  {
    url: "/about/principal-message",
    type: "Page",
    college: null,
    title: "Principal's Message",
    description: "A message from the principal of SVIT Vasad.",
  },
  {
    url: "/admissions/intake-fees",
    type: "Page",
    college: null,
    title: "Intake & Fees",
    description: "Programme intake capacity and fee structure.",
  },
  {
    url: "/admissions/scholarships",
    type: "Page",
    college: null,
    title: "Scholarships",
    description: "Scholarship schemes available to students.",
  },
  {
    url: "/academic-calendar",
    type: "Page",
    college: null,
    title: "Academic Calendar",
    description: "Latest college-wise and course-wise academic calendar PDFs for SVIT Vasad.",
  },
  {
    url: "/alumni",
    type: "Page",
    college: null,
    title: "Alumni",
    description: "SVIT Vasad's alumni network.",
  },
  {
    url: "/anti-ragging",
    type: "Page",
    college: null,
    title: "Anti-Ragging",
    description: "Anti-ragging policy and helpline information.",
  },
  {
    url: "/campus-life",
    type: "Page",
    college: null,
    title: "Campus Life",
    description: "Student life, clubs, events and facilities.",
  },
  {
    url: "/campus-life/central-library",
    type: "Page",
    college: null,
    title: "Central Library",
    description: "Central Library: collections, timings and resources.",
  },
  {
    url: "/campus-life/centre-of-excellence",
    type: "Page",
    college: null,
    title: "Centre of Excellence",
    description: "Centre of Excellence at SVIT Vasad.",
  },
  {
    url: "/campus-life/nss-ncc",
    type: "Page",
    college: null,
    title: "NSS / NCC",
    description: "National Service Scheme and National Cadet Corps at SVIT Vasad.",
  },
  {
    url: "/campus-life/events",
    type: "Page",
    college: null,
    title: "Events",
    description: "Campus events and activities.",
  },
  {
    url: "/campus-life/achievements",
    type: "Page",
    college: null,
    title: "Achievements",
    description: "Student, faculty, department, college and sports achievements at SVIT Vasad.",
  },
  {
    url: "/campus-life/facilities",
    type: "Page",
    college: null,
    title: "Campus Facilities",
    description: "Facilities available to students on campus.",
  },
  {
    url: "/campus-life/sports-and-athletics",
    type: "Page",
    college: null,
    title: "Sports & Athletics",
    description: "Sports facilities, teams and athletic achievements at SVIT Vasad.",
  },
  {
    url: "/campus-life/student-groups",
    type: "Page",
    college: null,
    title: "Student's Clubs",
    description: "Student clubs and hobby groups at SVIT Vasad.",
  },
  {
    url: "/campus-life/societies",
    type: "Page",
    college: null,
    title: "Centre & Cells",
    description: "Centres, cells, professional societies and chapters at SVIT Vasad.",
  },
  {
    url: "/careers",
    type: "Page",
    college: null,
    title: "Careers",
    description: "Career opportunities at SVIT Vasad.",
  },
  {
    url: "/colleges",
    type: "Page",
    college: null,
    title: "Colleges",
    description: "Institutes under SVIT Vasad.",
  },
  {
    url: "/courses",
    type: "Page",
    college: null,
    title: "Courses",
    description: "Programmes offered at SVIT Vasad.",
  },
  {
    url: "/gallery",
    type: "Page",
    college: null,
    title: "Gallery",
    description: "Photo and video gallery.",
  },
  {
    url: "/grievance",
    type: "Page",
    college: null,
    title: "Grievance",
    description: "Student grievance redressal.",
  },
  {
    url: "/news",
    type: "Page",
    college: null,
    title: "News",
    description: "Latest news and announcements.",
  },
  {
    url: "/parents",
    type: "Page",
    college: null,
    title: "Parents",
    description: "Information for parents.",
  },
  {
    url: "/placement",
    type: "Page",
    college: null,
    title: "Placement",
    description: "Placement cell and recruitment activities.",
  },
  {
    url: "/placement/mous",
    type: "Page",
    college: null,
    title: "Industry Partners & MoUs",
    description: "Memoranda of Understanding with industry partners, by department.",
  },
];

interface DeptCourseRow {
  id: string;
  name: string;
  department: { id: string; name: string } | null;
}

// Department-level courses (/programs/[id]); programme-level ones are /courses/[code].
async function getDepartmentCourses(): Promise<DeptCourseRow[]> {
  const { data, error } = await publicSupabase()
    .from("courses")
    .select("id, name, department:departments(id, name)")
    .not("department_id", "is", null)
    .eq("status", "published")
    .is("deleted_at", null);
  if (error) throw new Error(`[search-index] department courses query failed: ${error.message}`);
  return (data ?? []) as DeptCourseRow[];
}

async function getStaffEntries(
  collegeNameByDeptId: Map<string, string | null>,
): Promise<SearchEntry[]> {
  const supabase = publicSupabase();

  interface StaffRow {
    id: string;
    employee_code: string | null;
    title: string | null;
    first_name: string;
    last_name: string;
    designation: string | null;
  }
  interface AssignmentRow {
    staff_id: string;
    department_id: string | null;
  }

  const staffResult = await supabase
    .from("staff_profiles")
    .select("id, employee_code, title, first_name, last_name, designation")
    .eq("status", "published")
    .is("deleted_at", null)
    .not("employee_code", "is", null);
  if (staffResult.error || !staffResult.data) {
    throw new Error(`[search-index] staff query failed: ${staffResult.error?.message}`);
  }
  const staff = staffResult.data as StaffRow[];

  const assignmentResult = await supabase
    .from("staff_department_assignments")
    .select("staff_id, department_id")
    .eq("status", "published")
    .is("deleted_at", null)
    // Last one wins in the map below, so the main department comes last.
    .order("is_primary", { ascending: true })
    .order("created_at", { ascending: false });
  if (assignmentResult.error) {
    throw new Error(
      `[search-index] staff department assignment query failed: ${assignmentResult.error.message}`,
    );
  }
  const assignments = (assignmentResult.data ?? []) as AssignmentRow[];

  const deptIdByStaffId = new Map<string, string>(
    assignments
      .filter((a): a is AssignmentRow & { department_id: string } => !!a.department_id)
      .map((a) => [a.staff_id, a.department_id]),
  );

  return staff
    .filter((s): s is StaffRow & { employee_code: string } => !!s.employee_code)
    .map((s) => ({
      url: `/staff/${s.employee_code}`,
      type: "Staff" as const,
      college: collegeNameByDeptId.get(deptIdByStaffId.get(s.id) ?? "") ?? null,
      title: [s.title, s.first_name, s.last_name].filter(Boolean).join(" "),
      description: s.designation ?? "",
    }));
}

async function buildContentEntries(): Promise<SearchEntry[]> {
  const [
    colleges,
    departments,
    programmes,
    albums,
    clubs,
    events,
    achievements,
    centers,
    facilities,
    posts,
    deptCourses,
  ]: [
    College[],
    Department[],
    Programme[],
    GalleryAlbum[],
    StudentClub[],
    CampusEvent[],
    AchievementSummary[],
    Center[],
    Facility[],
    Post[],
    DeptCourseRow[],
  ] = await Promise.all([
    getAllColleges(),
    getAllDepartments(),
    getAllProgrammes(),
    getAllGalleryAlbums(),
    getAllStudentClubs(),
    getAllEvents(),
    getAllAchievements(),
    getAllCenters(),
    getAllFacilities(),
    getAllPosts(),
    getDepartmentCourses(),
  ]);

  const collegeNameBySlug = new Map(colleges.map((c) => [c.slug, c.name] as const));
  const collegeNameByDeptId = new Map(
    departments.map((d) => [d.id, collegeNameBySlug.get(d.college_slug) ?? null] as const),
  );

  const entries: SearchEntry[] = [];

  for (const c of colleges) {
    // college: null, not c.name — for every other type, `college` names a
    // *different* owning entity (a department's college, a staff member's
    // college), which is useful context. For a College entry itself it would
    // just repeat the title as a redundant second line.
    entries.push({
      url: `/colleges/${c.slug}`,
      type: "College",
      college: null,
      title: c.name,
      description: c.tagline ?? "",
    });
  }
  for (const d of departments) {
    entries.push({
      url: `/departments/${d.code}`,
      type: "Department",
      college: collegeNameBySlug.get(d.college_slug) ?? null,
      title: d.name,
      description: d.overview ?? "",
    });
  }
  for (const p of programmes) {
    entries.push({
      url: `/courses/${p.code}`,
      type: "Course",
      college: null,
      title: p.name,
      description: p.description ?? "",
    });
  }
  for (const a of albums) {
    entries.push({
      url: `/gallery/${a.slug}`,
      type: "Gallery",
      college: null,
      title: a.title,
      description: a.description ?? "",
    });
  }
  // Clubs, events and centres without a detail page have no URL to land on.
  for (const c of clubs.filter((cl) => cl.has_detail_page)) {
    entries.push({
      url: `/campus-life/clubs/${c.slug}`,
      type: "Club",
      college: null,
      title: c.name,
      description: c.description ?? "",
    });
  }
  for (const e of events.filter((ev) => ev.has_detail_page)) {
    entries.push({
      url: eventHref(e.slug, e.department?.code),
      type: "Event",
      college: null,
      title: e.title,
      description: e.description ?? "",
    });
  }
  for (const a of achievements) {
    entries.push({
      url: `/achievements/${a.slug}`,
      type: "Achievement",
      college: null,
      title: a.title,
      description: a.description ?? "",
    });
  }
  // CoE and NSS / NCC have their own Campus Life pages (static entries above).
  for (const c of centers.filter(
    (ce) => ce.has_detail_page && !CENTERS_WITH_OWN_PAGE.has(ce.slug),
  )) {
    entries.push({
      url: `/student-corner/${c.slug}`,
      type: "Centre",
      college: null,
      title: c.name,
      description: c.description ?? "",
    });
  }
  for (const f of facilities) {
    entries.push({
      url: facilityHref(f.slug),
      type: "Facility",
      college: null,
      title: f.name,
      description: f.description ?? "",
    });
  }

  for (const p of posts) {
    entries.push({
      url: `/news/${p.slug}`,
      type: "News",
      college: null,
      title: p.title,
      description: p.summary ?? "",
    });
  }
  for (const c of deptCourses) {
    entries.push({
      url: `/programs/${c.id}`,
      type: "Course",
      college: c.department ? (collegeNameByDeptId.get(c.department.id) ?? null) : null,
      title: c.name,
      description: c.department ? `Department of ${c.department.name}` : "",
    });
  }

  entries.push(...(await getStaffEntries(collegeNameByDeptId)));

  return entries;
}

async function main() {
  console.log("[search-index] fetching content from Supabase...");
  const [contentEntries, contactInfo] = await Promise.all([
    buildContentEntries(),
    getContactInfo().catch(() => DEFAULT_CONTACT),
  ]);

  // De-dupe: a handful of entities can legitimately resolve to the same URL
  // (e.g. two draft rows sharing a slug during content editing).
  const seen = new Set<string>();
  const entries = [...staticEntries(contactInfo.full_name), ...contentEntries]
    .filter((e) => !!e.title)
    .filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)));

  await writeFile(OUTPUT_PATH, JSON.stringify(entries), "utf-8");
  console.log(`[search-index] wrote ${entries.length} entries to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error("[search-index] failed:", err);
  process.exit(1);
});
