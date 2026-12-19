import { notFound, permanentRedirect } from "next/navigation";
import { getFacilityBySlug } from "@/lib/facilities.functions";
import { facilityHref, LIBRARY_FACILITY_SLUG, LIBRARY_PATH } from "@/lib/library-paths";

// Separate per-facility detail pages have been consolidated onto /campus-life/facilities#<slug>
// (and /campus-life/central-library for the Central Library). Redirect old/bookmarked URLs cleanly.
export default async function FacilityLeaf({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const lastSegment = slug[slug.length - 1];
  if (lastSegment === LIBRARY_FACILITY_SLUG) {
    permanentRedirect(LIBRARY_PATH);
  }
  const facility = await getFacilityBySlug(lastSegment).catch(() => null);
  if (!facility) notFound();
  permanentRedirect(facilityHref(facility.slug));
}
