import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventDetail, eventMetadata } from "@/components/site-next/EventDetail";
import { getDepartmentByCode } from "@/lib/departments.functions";
import { getAllEvents, getDepartmentEventBySlug } from "@/lib/events.functions";
import { getEntryAlbum } from "@/lib/gallery.functions";

// ISR: see campus-life/events/[slug]/page.tsx. Admin writes revalidate this
// on demand via revalidatePublicSite().
export const revalidate = 300; // seconds

// Department event slugs are unique per department (unique_event_slug_dept),
// so the department code is part of the URL.
export async function generateStaticParams() {
  const events = await getAllEvents().catch(() => []);
  return events
    .filter((e) => e.department && e.has_detail_page)
    .map((e) => ({ dept: e.department!.code, slug: e.slug }));
}

// Per-request dedupe between generateMetadata and the page.
const loadEvent = cache(async (dept: string, slug: string) => {
  const department = await getDepartmentByCode(dept.toUpperCase()).catch(() => null);
  if (!department) return null;
  const event = await getDepartmentEventBySlug(department.id, slug);
  if (!event || !event.has_detail_page) return null;
  const album = await getEntryAlbum(event.album_id);
  return { event, album, department };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ dept: string; slug: string }>;
}): Promise<Metadata> {
  const { dept, slug } = await params;
  const result = await loadEvent(dept, slug);
  if (!result) return { title: "Event - SVIT Vasad", robots: { index: false } };
  return eventMetadata(result.event, result.album);
}

export default async function DepartmentEventPage({
  params,
}: {
  params: Promise<{ dept: string; slug: string }>;
}) {
  const { dept, slug } = await params;
  const result = await loadEvent(dept, slug);
  if (!result) notFound();

  return (
    <EventDetail
      event={result.event}
      album={result.album}
      back={{
        href: `/departments/${result.department.code}/activities`,
        label: "Departmental events",
      }}
    />
  );
}
