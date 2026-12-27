import { cache } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventDetail, eventMetadata } from "@/components/site-next/EventDetail";
import {
  getAllEvents,
  getDepartmentCodesForEventSlug,
  getEventBySlug,
} from "@/lib/events.functions";
import { getEntryAlbum } from "@/lib/gallery.functions";
import { eventHref } from "@/lib/event-links";

// ISR: this page reads from Supabase (not Next's fetch()), so without this
// it re-queries the DB on every single request. Caching the render for 5
// minutes removes that from the hot path; admin writes still show up
// immediately via revalidatePublicSite()'s revalidatePath('/', 'layout')
// (src/app/admin/actions.ts), which invalidates this on-demand regardless
// of the window below. See optimization_plan.md A3/A4.
export const revalidate = 300; // seconds

// Only global, college and club events live here. Department events are
// under /departments/[dept]/events/[slug] because their slugs are only unique
// within a department.
export async function generateStaticParams() {
  const events = await getAllEvents().catch(() => []);
  return events.filter((e) => !e.department).map((e) => ({ slug: e.slug }));
}

// Per-request dedupe between generateMetadata and the page.
const loadEvent = cache(async (slug: string) => {
  const event = await getEventBySlug(slug);
  if (!event || !event.has_detail_page) return null;
  const album = await getEntryAlbum(event.album_id);
  return { event, album };
});

// Old links pointed department events here too. Send them to the new URL.
// When several departments have the slug, the oldest event wins: the others were
// copied from it later, so an old link meant that one.
async function redirectDepartmentEvent(slug: string) {
  const codes = await getDepartmentCodesForEventSlug(slug);
  if (codes.length > 0) permanentRedirect(eventHref(slug, codes[0]));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await loadEvent(slug);
  if (!result) return { title: "Event - SVIT Vasad", robots: { index: false } };
  return eventMetadata(result.event, result.album);
}

export default async function EventLeaf({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadEvent(slug);
  if (!result) {
    await redirectDepartmentEvent(slug);
    notFound();
  }

  return (
    <EventDetail
      event={result.event}
      album={result.album}
      back={{ href: "/campus-life/events", label: "All events" }}
    />
  );
}
