import type { Metadata } from "next";
import { getSports, getSportsAchievements, getSportsEvents } from "@/lib/sports.functions";
import { getEntryAlbums } from "@/lib/gallery.functions";
import type { EntryAlbum, EntryCardData } from "@/lib/entry";
import { formatEventDates } from "@/lib/event-types";
import { eventHref } from "@/lib/event-links";
import { achievementDetailHref } from "@/lib/achievements.functions";
import { SportsSection, type SportsFeedItem } from "@/components/site-next/SportsSection";

export const metadata: Metadata = {
  title: "Sports & Athletics - Campus Life - SVIT Vasad",
  description: "Sports disciplines, tournaments, achievements, grounds and courts at SVIT Vasad.",
  alternates: { canonical: "/campus-life/sports-and-athletics" },
};

function formatAchievementDate(iso: string | null): string {
  if (!iso) return "Sports Achievement";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sports Achievement";
  return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export default async function SportsAndAthleticsPage() {
  const [sports, sportsEvents, sportsAchievements] = await Promise.all([
    getSports().catch(() => []),
    getSportsEvents().catch(() => []),
    getSportsAchievements().catch(() => []),
  ]);

  const albumIds = [
    ...sports.map((s) => s.album_id),
    ...sportsEvents.map((e) => e.album_id),
    ...sportsAchievements.map((a) => a.album_id),
  ];
  const albumMap = await getEntryAlbums(albumIds).catch(() => new Map<string, EntryAlbum>());

  const albums: Record<string, EntryAlbum> = {};
  for (const s of sports) {
    if (s.album_id && albumMap.has(s.album_id)) {
      albums[s.id] = albumMap.get(s.album_id)!;
    }
  }

  const eventItems: SportsFeedItem[] = sportsEvents.map((ev) => {
    const album = ev.album_id ? (albumMap.get(ev.album_id) ?? null) : null;
    const entry: EntryCardData = {
      id: ev.id,
      slug: ev.slug,
      title: ev.title,
      subtitle: ev.subtitle ?? ev.accent_color ?? ev.tag ?? null,
      description: ev.description,
      cardPhotoUrl: album?.coverUrl ?? null,
      hasDetailPage: ev.has_detail_page,
      detailHref: ev.has_detail_page ? eventHref(ev.slug, ev.department?.code) : null,
      album,
    };
    return {
      eyebrow: formatEventDates(ev.start_date, ev.end_date),
      entry,
    };
  });

  const achievementItems: SportsFeedItem[] = sportsAchievements.map((ach) => {
    const album = ach.album_id ? (albumMap.get(ach.album_id) ?? null) : null;
    const entry: EntryCardData = {
      id: ach.id,
      slug: ach.slug,
      title: ach.title,
      subtitle: null,
      description: ach.description,
      cardPhotoUrl: album?.coverUrl ?? null,
      hasDetailPage: ach.has_detail_page,
      detailHref: ach.has_detail_page ? achievementDetailHref(ach.slug) : null,
      album,
    };
    return {
      eyebrow: formatAchievementDate(ach.date),
      entry,
    };
  });

  return (
    <SportsSection
      sports={sports}
      albums={albums}
      events={eventItems}
      achievements={achievementItems}
      variant="embedded"
    />
  );
}
