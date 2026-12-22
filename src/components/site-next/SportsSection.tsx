"use client";

// Client component: the sports grid owns the Entry viewer state (CONTEXT.md:
// Entry viewer), so one viewer serves every sport Card on the page.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { eyebrow, sectionH2, sectionSpacing } from "./site-styles";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
import { EntryCard } from "./EntryCard";
import { EntryViewer } from "./EntryViewer";
import type { EntryAlbum, EntryCardData } from "@/lib/entry";
import type { Sport } from "@/lib/sports.functions";

const CATEGORY_LABEL: Record<string, string> = {
  outdoor: "Outdoor",
  indoor: "Indoor",
  aquatic: "Aquatic",
  combat: "Combat",
};

const WHITESPACE_REGEX = /\s+/g;

function sportAnchor(sport: Sport): string {
  return sport.slug ?? sport.name.toLowerCase().replace(WHITESPACE_REGEX, "-");
}

/** Eyebrow: category, plus the squad size when one is set. */
function sportEyebrow(sport: Sport): string {
  const category = CATEGORY_LABEL[sport.category] ?? sport.category;
  return sport.players_count ? `${category} · ${sport.players_count} players` : category;
}

/**
 * The Entry description: the sport's own text, then (for sports merged in from
 * the old facilities list) the venue and highlights, then the coach. Plain
 * text; the Card clamps it and the Entry viewer shows the whole thing.
 */
function sportDescription(sport: Sport): string {
  const parts: string[] = [];
  if (sport.description?.trim()) parts.push(sport.description.trim());

  const { venue_name, highlights } = sport.metadata ?? {};
  if (venue_name) parts.push(`Venue: ${venue_name}`);
  const highlightLines = (Array.isArray(highlights) ? highlights : [])
    .filter((h) => h?.title)
    .map((h) => (h.description ? `${h.title}: ${h.description}` : h.title));
  if (highlightLines.length) parts.push(highlightLines.join("\n"));

  if (sport.coach_name) parts.push(`Coach: ${sport.coach_name}`);
  return parts.join("\n\n");
}

function toEntry(sport: Sport, album: EntryAlbum | undefined): EntryCardData {
  return {
    id: sport.id,
    slug: sport.slug,
    title: sport.name,
    subtitle: sport.metadata?.subtitle ?? null,
    description: sportDescription(sport) || null,
    cardPhotoUrl: album?.coverUrl ?? null,
    hasDetailPage: sport.has_detail_page,
    // No sport Detail page route exists yet, so Cards never link out; a sport
    // with more to show opens the Entry viewer instead.
    detailHref: null,
    album: album ?? null,
  };
}

function SportsStats({
  sports,
  outdoorCount,
  indoorCount,
}: {
  sports: Sport[];
  outdoorCount: number;
  indoorCount: number;
}) {
  return (
    <div className="grid grid-cols-3 divide-x divide-line border-y border-line">
      {[
        { value: `${sports.length}`, label: "Sports Offered" },
        { value: `${outdoorCount}`, label: "Outdoor Disciplines" },
        { value: `${indoorCount}`, label: "Indoor Disciplines" },
      ].map((s) => (
        <div key={s.label} className="px-2 py-6 text-center">
          <div className="font-display tabular-nums text-3xl font-medium text-navy md:text-4xl">
            {s.value}
          </div>
          <div className="mt-2 text-xs font-medium text-ink-mute">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

export interface SportsFeedItem {
  eyebrow: string;
  entry: EntryCardData;
}

function SportsGrid({
  sports,
  albums,
  onOpenViewer,
}: {
  sports: Sport[];
  albums: Record<string, EntryAlbum>;
  onOpenViewer: (entry: EntryCardData) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {sports.map((sport, i) => (
        <Reveal key={sport.id} delay={i * 0.04}>
          {/* Anchor target for the Campus mega-panel's per-sport links. */}
          <div id={sportAnchor(sport)} className="h-full scroll-mt-24">
            <EntryCard
              entry={toEntry(sport, albums[sport.id])}
              eyebrow={sportEyebrow(sport)}
              onOpenViewer={onOpenViewer}
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
            />
          </div>
        </Reveal>
      ))}
    </div>
  );
}

function SportsFeedGrid({
  items,
  onOpenViewer,
}: {
  items: SportsFeedItem[];
  onOpenViewer: (entry: EntryCardData) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, i) => (
        <Reveal key={item.entry.id} delay={Math.min(i, 8) * 0.03}>
          <EntryCard
            entry={item.entry}
            eyebrow={item.eyebrow}
            onOpenViewer={onOpenViewer}
          />
        </Reveal>
      ))}
    </div>
  );
}

/**
 * "Sports & Athletics" content, sourced from the `sports` table (disciplines/
 * facilities), `events` (event_type = 'sports'), and `achievements`
 * (category = 'sports').
 */
export function SportsSection({
  sports,
  albums = {},
  events = [],
  achievements = [],
  variant = "standalone",
}: {
  sports: Sport[];
  /** Entry albums keyed by sport id. */
  albums?: Record<string, EntryAlbum>;
  events?: SportsFeedItem[];
  achievements?: SportsFeedItem[];
  variant?: "standalone" | "embedded";
}) {
  const [open, setOpen] = useState<EntryCardData | null>(null);
  const outdoorCount = sports.filter((s) => s.category === "outdoor").length;
  const indoorCount = sports.filter((s) => s.category === "indoor").length;

  if (variant === "embedded") {
    return (
      <div className="space-y-12">
        <section className="border border-line bg-paper-deep p-6 md:p-10">
          <div className={`mb-3 ${eyebrow}`}>Sports & Athletics</div>
          <h2 className={sectionH2}>Sports at SVIT</h2>
          <p className="mt-4 max-w-3xl text-justify text-sm leading-relaxed text-ink-soft md:text-base">
            Students train and compete on the campus grounds and courts in the sports listed below.
          </p>
          <div className="mt-10">
            <SportsStats sports={sports} outdoorCount={outdoorCount} indoorCount={indoorCount} />
          </div>
        </section>

        {sports.length > 0 && (
          <section>
            <SectionHeading eyebrow="Our Sports" title="Sports We Offer" />
            <div className="mt-6">
              <SportsGrid sports={sports} albums={albums} onOpenViewer={setOpen} />
            </div>
          </section>
        )}

        {events.length > 0 && (
          <section id="sports-events" className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading eyebrow="Events" title="Sports Events & Tournaments" />
              <Link
                href="/campus-life/events"
                className="inline-flex items-center gap-1 text-xs font-medium text-crimson hover:underline"
              >
                All Campus Events <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="mt-6">
              <SportsFeedGrid items={events} onOpenViewer={setOpen} />
            </div>
          </section>
        )}

        {achievements.length > 0 && (
          <section id="sports-achievements" className="scroll-mt-24">
            <SectionHeading eyebrow="Honours" title="Sports Achievements" />
            <div className="mt-6">
              <SportsFeedGrid items={achievements} onOpenViewer={setOpen} />
            </div>
          </section>
        )}

        <EntryViewer entry={open} onClose={() => setOpen(null)} />
      </div>
    );
  }

  return (
    <>
      <section className={`border-y border-line bg-paper-deep ${sectionSpacing}`}>
        <div className="container-page">
          <div>
            <div className={`mb-3 ${eyebrow}`}>Sports & Athletics</div>
            <h2 className={sectionH2}>Sports at SVIT</h2>
            <p className="mt-4 max-w-3xl text-justify text-base leading-relaxed text-ink-soft md:text-lg">
              Students train and compete on the campus grounds and courts in the sports listed
              below.
            </p>
          </div>

          <div className="mt-12">
            <SportsStats sports={sports} outdoorCount={outdoorCount} indoorCount={indoorCount} />
          </div>
        </div>
      </section>

      {sports.length > 0 && (
        <section className={`container-page ${sectionSpacing}`}>
          <SectionHeading center eyebrow="Our Sports" title="Sports We Offer" />
          <div className="mt-12">
            <SportsGrid sports={sports} albums={albums} onOpenViewer={setOpen} />
          </div>
        </section>
      )}

      {events.length > 0 && (
        <section className={`container-page ${sectionSpacing}`}>
          <SectionHeading center eyebrow="Events" title="Sports Events & Tournaments" />
          <div className="mt-12">
            <SportsFeedGrid items={events} onOpenViewer={setOpen} />
          </div>
        </section>
      )}

      {achievements.length > 0 && (
        <section className={`container-page ${sectionSpacing}`}>
          <SectionHeading center eyebrow="Honours" title="Sports Achievements" />
          <div className="mt-12">
            <SportsFeedGrid items={achievements} onOpenViewer={setOpen} />
          </div>
        </section>
      )}

      <EntryViewer entry={open} onClose={() => setOpen(null)} />
    </>
  );
}
