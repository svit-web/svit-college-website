// Classifies admin routes as either "global-only" (only scope_type ===
// "global" users may see or write to them — covers the Website CMS, Campus
// Life, and System sidebar groups in full, plus the Admissions group's
// Scholarships and Details items — both also unlockable via the
// 'admissions' section grant, see ROUTE_SECTION_MAP below) or
// "scope-following" (a college/department-scoped user gets a filtered view
// of the same section). Mirrors the RLS classification applied in
// supabase/migrations/*_scope_aware_*_rls.sql and *_global_only_write_rls.sql
// — keep the two in sync. Used by both the admin.tsx route guard (direct URL
// navigation) and AdminSidebar (link visibility).
export const GLOBAL_ONLY_ROUTE_PREFIXES = [
  "/admin/homepage",
  "/admin/careers",
  "/admin/tables/homepage_items",
  "/admin/tables/pages",
  "/admin/page-editors",
  "/admin/menus",
  "/admin/tables/menu_items",
  "/admin/posts",
  "/admin/tables/posts",
  "/admin/tables/content_categories",
  "/admin/tnp-hub",
  "/admin/recruiters",
  "/admin/tables/board_members",
  "/admin/tables/principal_messages",
  "/admin/tables/accreditations",
  "/admin/tables/downloads",
  "/admin/library",
  "/admin/tables/library_resources",
  "/admin/tables/library_info_items",
  "/admin/coe",
  "/admin/nss-ncc",
  "/admin/tables/center_equipment",
  "/admin/tables/center_programs",
  "/admin/tables/center_members",
  "/admin/media",
  "/admin/tables/media_files",
  "/admin/tables/media_folders",
  "/admin/sports",
  "/admin/tables/gallery_albums",
  "/admin/tables/gallery_media",
  "/admin/inquiries",
  "/admin/user-management",
  "/admin/tables/user_profiles",
  "/admin/tables/user_roles",
  "/admin/tables/audit_logs",
  "/admin/trash",
  "/admin/settings",
  "/admin/scholarships",
  "/admin/tables/placed_students",
  "/admin/tables/designations",
  "/admin/tables/staff_posts",
  "/admin/tables/trusts",
  "/admin/admissions-details",
  "/admin/administration",
] as const;

export function isGlobalOnlyRoute(pathname: string): boolean {
  return GLOBAL_ONLY_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// Routes that require at least "college" scope. A department-scoped admin
// manages only their own department's content -- they have no reason to
// browse the full Colleges list or college-wide Societies entries, even
// though those sections aren't global-only (a college-scoped admin does
// need them). RLS already returns zero rows for a department-scoped user
// here (can_write_scoped_record never matches a department scope_type when
// the department param is null), but the UI should hide the dead-end link
// rather than route them to an empty read-only page.
export const COLLEGE_OR_ABOVE_ROUTE_PREFIXES = [
  "/admin/colleges",
  "/admin/tables/centers",
  "/admin/tables/contact_numbers",
] as const;

export function isCollegeOrAboveRoute(pathname: string): boolean {
  return COLLEGE_OR_ABOVE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// Role codes that carry the ordinary global/trust/institute/college/
// department scope-tier semantics. Users whose roles are all outside this
// list ('sports_secretary', 'librarian') are section-only users: they get
// scope level "section" and see only the routes their section grants
// unlock. Keep in sync with the role-code lists hardcoded in the SQL RLS
// helpers (is_global_admin / can_write_scoped_record / is_any_admin — see
// supabase/migrations/20260806065601_global_only_write_rls.sql,
// 20260805051746_scope_aware_write_rls.sql, 20261008140000_sports_secretary_role.sql).
export const FULL_ACCESS_ROLE_CODES = [
  "admin",
  "editor",
  "department_admin",
  "college_admin",
] as const;

// Single source of truth for "can this scope level reach this route at
// all" -- shared by the admin.tsx route guard (direct navigation) and
// AdminSidebar (link visibility) so the two can never drift apart.
export function isRouteAllowedForScope(pathname: string, level: string): boolean {
  if (level === "global") return true;
  if (isGlobalOnlyRoute(pathname)) return false;
  if (level === "department" && isCollegeOrAboveRoute(pathname)) return false;
  return true;
}

// Generic-table ids (used by AdminCrudManager via /admin/tables/:tableId)
// that must stay locked to global admins regardless of whether the table
// happens to carry a college_id/department_id column.
export const GLOBAL_ONLY_TABLE_IDS = new Set([
  "pages",
  "homepage_items",
  "posts",
  "menu_items",
  "content_categories",
  "board_members",
  "principal_messages",
  "accreditations",
  "downloads",
  "library_resources",
  "library_info_items",
  "center_equipment",
  "center_programs",
  "center_members",
  "gallery_albums",
  "gallery_media",
  "media_files",
  "media_folders",
  "user_profiles",
  "user_roles",
  "audit_logs",
  "placed_students",
  "recruiters",
  "designations",
  "staff_posts",
  "trusts",
]);

// Maps a route (still gated global-only by the checks above) to the
// content-section codes that can also unlock it, per
// supabase/migrations/*_admin_section_*.sql. A user with a matching
// user_section_grants row gets write access to that route even without
// global/college/department scope. Keep in sync with the RLS policies —
// each table listed in a migration's section bucket should have its owning
// route(s) listed here under the same section code. A route can list
// several codes when a dedicated section carves out part of a broader one
// (e.g. 'sports' unlocks /admin/sports and sports-category achievements
// alongside the pre-existing 'campus_life' grant).
export const ROUTE_SECTION_MAP: Record<string, string[]> = {
  "/admin/homepage": ["home_page"],
  "/admin/careers": ["home_page"],
  "/admin/posts": ["news_events"],
  "/admin/tables/content_categories": ["news_events"],
  "/admin/events": ["news_events", "campus_life", "sports", "nss_ncc"],
  "/admin/inquiries": ["admissions"],
  "/admin/admissions-details": ["admissions"],
  "/admin/scholarships": ["admissions"],
  "/admin/academic-calendars": ["academic_calendars"],
  "/admin/tnp-hub": ["placement"],
  "/admin/recruiters": ["placement"],
  "/admin/tables/placed_students": ["placement"],
  "/admin/tables/mous": ["placement"],
  "/admin/tables/board_members": ["about_us"],
  "/admin/tables/committees": ["about_us"],
  "/admin/tables/committee_members": ["about_us"],
  "/admin/tables/accreditations": ["about_us"],
  "/admin/page-editors/about": ["about_us"],
  "/admin/sports": ["campus_life", "sports"],
  "/admin/tables/achievements": ["campus_life", "sports", "nss_ncc"],
  "/admin/tables/gallery_albums": ["campus_life"],
  "/admin/tables/gallery_media": ["campus_life"],
  "/admin/tables/student_clubs": ["campus_life"],
  "/admin/coe": ["campus_life"],
  "/admin/nss-ncc": ["campus_life", "sports", "nss_ncc"],
  "/admin/tables/center_equipment": ["campus_life"],
  "/admin/tables/center_programs": ["campus_life"],
  "/admin/tables/center_members": ["campus_life"],
  "/admin/tables/downloads": ["library"],
  "/admin/library": ["library"],
  "/admin/tables/library_resources": ["library"],
  "/admin/tables/library_info_items": ["library"],
};

// Pages where a section grant limited to a department or college can save. The write policies
// of these tables look at the row's own department or college. The other section pages edit
// records that belong to nobody in particular, so such a grant does not open them.
const DEPARTMENT_SECTION_ROUTES = [
  "/admin/posts",
  "/admin/events",
  "/admin/academic-calendars",
  "/admin/tables/mous",
];
const SECTION_ROUTES_BY_SCOPE: Record<string, readonly string[]> = {
  department: DEPARTMENT_SECTION_ROUTES,
  college: [
    ...DEPARTMENT_SECTION_ROUTES,
    "/admin/tables/committees",
    "/admin/tables/committee_members",
    "/admin/coe",
    "/admin/nss-ncc",
  ],
};

export interface SectionGrant {
  code: string;
  scope_type: string;
}

/** Does one of the user's section grants open this page, and let them save on it? */
export function hasRouteSectionGrant(pathname: string, grants: readonly SectionGrant[]): boolean {
  const prefix = routeSectionPrefix(pathname);
  if (!prefix) return false;
  return grants.some((grant) => {
    if (!ROUTE_SECTION_MAP[prefix].includes(grant.code)) return false;
    const limitedTo = SECTION_ROUTES_BY_SCOPE[grant.scope_type];
    if (!limitedTo) return true;
    // Events: only News & Events looks at the event's department.
    if (prefix === "/admin/events") return grant.code === "news_events";
    return limitedTo.includes(prefix);
  });
}

// Longest-prefix match so a route like "/admin/tables/board_members/new"
// still resolves to the same sections as its list page.
function routeSectionPrefix(pathname: string): string | null {
  let bestMatch: string | null = null;
  for (const prefix of Object.keys(ROUTE_SECTION_MAP)) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      if (!bestMatch || prefix.length > bestMatch.length) bestMatch = prefix;
    }
  }
  return bestMatch;
}

// Combined route guard: a section grant can unlock a route that would
// otherwise be global-only, but it never takes away access the ordinary
// scope-tier logic already grants (e.g. a college_admin reaching a
// scope-aware table like committees without needing an explicit grant).
// Takes the scope level + section grants (not an AdminUser) so this
// stays importable from client components without pulling in server-only
// auth code.
//
// The "section" level covers section-only users — accounts whose roles are
// all outside FULL_ACCESS_ROLE_CODES (currently a Sports Secretary). Their
// reach comes exclusively from section grants, so everything beyond the
// dashboard home is off-limits unless a grant unlocks it above.
export function isRouteAllowedForUser(
  pathname: string,
  level: string,
  sectionGrants: readonly SectionGrant[],
): boolean {
  if (hasRouteSectionGrant(pathname, sectionGrants)) return true;

  if (level === "global") return true;
  if (level === "section") return pathname === "/admin";

  return isRouteAllowedForScope(pathname, level);
}
