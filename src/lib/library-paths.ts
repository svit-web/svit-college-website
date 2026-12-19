// Client-safe constants for the Central Library page (no data-layer imports,
// so nav components can use them without bundling Supabase code).

/** Slug of the facilities row that holds the library's core content. */
export const LIBRARY_FACILITY_SLUG = "library";
export const LIBRARY_PATH = "/campus-life/central-library";

/** Canonical destination for a facility: Central Library has its own page; others scroll to their card on /campus-life/facilities. */
export function facilityHref(slug: string): string {
  return slug === LIBRARY_FACILITY_SLUG ? LIBRARY_PATH : `/campus-life/facilities#${slug}`;
}
