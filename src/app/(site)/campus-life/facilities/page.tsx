import type { Metadata } from "next";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { EntryEventsGrid } from "@/components/site-next/EntryEventsGrid";
import { getAllFacilities } from "@/lib/facilities.functions";
import type { FacilityListItem } from "@/lib/facilities.functions";
import { getEntryAlbums } from "@/lib/gallery.functions";
import type { EntryCardData } from "@/lib/entry";
import { LIBRARY_FACILITY_SLUG, LIBRARY_PATH } from "@/lib/library-paths";

export const metadata: Metadata = {
  title: "Facilities - Campus Life - SVIT Vasad",
  description: "Academic and sports facilities across the SVIT Vasad campus.",
  alternates: { canonical: "/campus-life/facilities" },
};

function toCard(
  facility: FacilityListItem,
  albums: Map<string, EntryCardData["album"]>,
): EntryCardData {
  const isLibrary = facility.slug === LIBRARY_FACILITY_SLUG;
  return {
    id: facility.id,
    slug: facility.slug,
    title: facility.name,
    subtitle: facility.subtitle,
    description: facility.description,
    cardPhotoUrl: facility.album_id ? (albums.get(facility.album_id)?.coverUrl ?? null) : null,
    // Central Library has a dedicated page; all other facilities open inline in EntryViewer.
    hasDetailPage: isLibrary,
    detailHref: isLibrary ? LIBRARY_PATH : null,
    album: facility.album_id ? (albums.get(facility.album_id) ?? null) : null,
  };
}

function FacilitySection({
  id,
  eyebrow,
  title,
  entries,
}: {
  id: string;
  eyebrow: string;
  title: string;
  entries: EntryCardData[];
}) {
  if (entries.length === 0) return null;
  return (
    <section id={id} className="scroll-mt-24">
      <SectionHeading eyebrow={eyebrow} title={title} />
      <EntryEventsGrid entries={entries} />
    </section>
  );
}

export default async function FacilitiesIndex() {
  const facilities = await getAllFacilities().catch(() => []);
  const albums = await getEntryAlbums(facilities.map((f) => f.album_id));

  const academic = facilities
    .filter((f) => f.category === "academic")
    .map((f) => toCard(f, albums));
  const amenities = facilities
    .filter((f) => f.category !== "academic" && f.category !== "sports")
    .map((f) => toCard(f, albums));

  return (
    <div className="space-y-12">
      <FacilitySection
        id="academic"
        eyebrow="Academic"
        title="Academic Facilities"
        entries={academic}
      />
      <FacilitySection
        id="amenities"
        eyebrow="Amenities"
        title="Campus Amenities"
        entries={amenities}
      />
    </div>
  );
}
