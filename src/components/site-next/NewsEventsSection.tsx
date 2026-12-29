"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { motion } from "framer-motion";
import { PillLink } from "./PillLink";
import { Reveal } from "./Reveal";
import { CurtainImage } from "./CurtainImage";
import { SplitHeading } from "./SplitHeading";
import type { EventRow, PostRow } from "@/lib/homepage";
import { eventHref } from "@/lib/event-links";
import { todayInIndia } from "@/lib/india-date";
import { cn } from "@/lib/utils";

function BentoActionPill({ isPrimary }: { isPrimary: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-none border bg-surface/90 px-3 py-1 text-xs font-medium text-navy transition-colors group-hover:bg-surface group-hover:text-crimson",
        isPrimary ? "border-crimson/25" : "border-navy/20",
      )}
    >
      Read more
      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
    </span>
  );
}

// Makes the whole card clickable, not just the "Read more" pill. Renders a
// plain div when there's no href (e.g. an event without a Detail page).
function CardLink({
  href,
  className,
  children,
}: {
  href: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateRange(start: string, end: string | null): string {
  if (!end || end === start) return formatDate(start);
  const s = new Date(start);
  const e = new Date(end);
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
  if (sameMonth) {
    return `${s.getDate()}–${e.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return `${formatDate(start)} – ${formatDate(end)}`;
}

function detailHref(event: {
  slug: string | null;
  has_detail_page?: boolean;
  department?: { code: string } | null;
}) {
  return event.has_detail_page && event.slug ? eventHref(event.slug, event.department?.code) : null;
}

const MAX_LATEST_EVENTS_SHOWN = 5;
const MAX_UPCOMING_EVENTS_SHOWN = 4;
const MAX_NEWS_SHOWN_BESIDE_EVENTS = 2;
const MAX_NEWS_SHOWN_ALONE = 2;

function upcomingGridCols(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 sm:grid-cols-2";
  if (count === 3) return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
}

function CompactEventCard({
  event,
  isPrimary,
  highlightDate = false,
  compact = false,
}: {
  event: EventRow;
  isPrimary: boolean;
  highlightDate?: boolean;
  compact?: boolean;
}) {
  const href = detailHref(event);
  return (
    <CardLink
      href={href}
      className={cn(
        "group relative grid h-full items-center gap-3.5 overflow-hidden rounded-none border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-md",
        compact ? "grid-cols-[4rem_1fr] p-3.5" : "grid-cols-[4.5rem_1fr] p-4",
        isPrimary
          ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
          : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none -right-8 -top-8 absolute h-24 w-28 rounded-bl-[52px] rounded-full transition-transform duration-500 group-hover:scale-105",
          isPrimary ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
        )}
      />

      {event.card_photo_url ? (
        <CurtainImage
          src={event.card_photo_url}
          alt={event.title}
          className="relative z-10 aspect-square w-full overflow-hidden rounded-none border border-line/60"
        />
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            "relative z-10 flex aspect-square w-full items-center justify-center rounded-none border bg-surface/90",
            isPrimary ? "border-crimson/20 text-crimson" : "border-navy/15 text-navy",
          )}
        >
          <CalendarDays className="h-5 w-5" strokeWidth={1.6} />
        </div>
      )}

      <div className="relative z-10 grid min-w-0 gap-1.5">
        <h4 className="line-clamp-2 font-display text-[1.02rem] font-semibold leading-snug text-navy transition-colors group-hover:text-crimson">
          {event.title}
        </h4>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <time
            className={cn("text-xs font-medium", highlightDate ? "text-crimson" : "text-ink-soft")}
          >
            {formatDateRange(event.start_date, event.end_date)}
          </time>
          {href && <BentoActionPill isPrimary={isPrimary} />}
        </div>
      </div>
    </CardLink>
  );
}

export function NewsEventsSection({
  events,
  upcomingEvents = [],
  posts,
}: {
  events: EventRow[];
  upcomingEvents?: EventRow[];
  posts: PostRow[];
}) {
  const todayISO = todayInIndia();

  // Separate strictly by event date: past events -> Latest Events (5),
  // today/future events -> Upcoming Events (up to 4).
  const latestEvents = [...(events ?? [])]
    .filter((e) => (e.end_date ?? e.start_date).slice(0, 10) < todayISO)
    .sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime())
    .slice(0, MAX_LATEST_EVENTS_SHOWN);

  const hasEventsColumn = latestEvents.length > 0;
  const newsItems = (posts ?? []).slice(
    0,
    hasEventsColumn ? MAX_NEWS_SHOWN_BESIDE_EVENTS : MAX_NEWS_SHOWN_ALONE,
  );

  const upcoming = [...(upcomingEvents ?? [])]
    .filter((e) => (e.end_date ?? e.start_date).slice(0, 10) >= todayISO)
    .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())
    .slice(0, MAX_UPCOMING_EVENTS_SHOWN);

  if (newsItems.length === 0 && !hasEventsColumn && upcoming.length === 0) return null;

  return (
    <section className="container-page py-7 md:py-9">
      <div className="relative pb-5">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-crimson">
          Latest from campus
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
          <SplitHeading
            parts={[{ text: "News &" }, { text: "Events", className: "font-display font-medium" }]}
            className="font-display text-[clamp(2.1rem,4.6vw,3.6rem)] font-medium leading-[1.04] tracking-[-0.035em] text-navy"
          />
          <PillLink href="/campus-life/events">All news &amp; events</PillLink>
        </div>
        <motion.span
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.9 }}
          transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
          style={{ transformOrigin: "0 50%" }}
          className="absolute inset-x-0 bottom-0 h-px bg-border"
        />
      </div>

      {/* Top row: 2 columns — News (left) + Uniform-height Latest Events (right) */}
      {(newsItems.length > 0 || hasEventsColumn) && (
        <div
          className={
            hasEventsColumn
              ? "mt-6 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]"
              : "mt-6 grid grid-cols-1 gap-6"
          }
        >
          {/* News column */}
          <div className="flex h-full flex-col">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-display text-2xl font-medium tracking-[-0.02em] text-navy">
                Latest <em className="font-medium">News</em>
              </h3>
              <span className="inline-flex rounded-full bg-crimson/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-crimson">
                Featured
              </span>
            </div>

            {newsItems.length === 0 ? (
              <p className="py-10 text-sm text-muted-foreground">No news posted yet</p>
            ) : (
              <div
                className={cn(
                  "grid flex-1 gap-5",
                  hasEventsColumn ? "auto-rows-fr" : newsItems.length > 1 && "sm:grid-cols-2",
                )}
              >
                {newsItems.map((item, i) => {
                  const isPrimary = i % 2 === 0;
                  return (
                    <Reveal key={item.id} delay={i * 0.05} className="h-full">
                      <CardLink
                        href={`/news/${item.slug}`}
                        className={cn(
                          "group relative grid h-full gap-4 overflow-hidden rounded-none border p-5 md:p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-md",
                          isPrimary
                            ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                            : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
                        )}
                      >
                        <div
                          aria-hidden="true"
                          className={cn(
                            "pointer-events-none -right-10 -top-10 absolute h-32 w-36 rounded-bl-[64px] rounded-full transition-transform duration-500 group-hover:scale-105",
                            isPrimary ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
                          )}
                        />

                        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                          <span
                            className={cn(
                              "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                              isPrimary ? "bg-crimson/10 text-crimson" : "bg-navy/10 text-navy",
                            )}
                          >
                            {item.category?.name ?? "Campus News"}
                          </span>
                          {item.published_at && (
                            <time className="whitespace-nowrap text-xs font-medium text-ink-soft">
                              {formatDate(item.published_at)}
                            </time>
                          )}
                        </div>

                        <div className="relative z-10 grid grid-cols-1 items-center gap-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
                          <div className="grid content-start justify-items-start gap-3">
                            <h3 className="font-display text-[clamp(1.15rem,1.8vw,1.45rem)] font-semibold leading-snug text-navy transition-colors group-hover:text-crimson">
                              {item.title}
                            </h3>
                            {item.summary && (
                              <p className="line-clamp-3 text-sm leading-relaxed text-ink-soft">
                                {item.summary}
                              </p>
                            )}
                            <div className="pt-1">
                              <BentoActionPill isPrimary={isPrimary} />
                            </div>
                          </div>

                          {item.card_photo_url ? (
                            <CurtainImage
                              src={item.card_photo_url}
                              alt={item.title}
                              className="aspect-video w-full overflow-hidden rounded-none border border-line/60"
                            />
                          ) : (
                            <div
                              aria-hidden="true"
                              className="aspect-video w-full rounded-none border border-line/50 bg-surface/60"
                            />
                          )}
                        </div>
                      </CardLink>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </div>

          {/* Latest Events column — 5 uniform compact Bento cards */}
          {hasEventsColumn && (
            <aside>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-2xl font-medium tracking-[-0.02em] text-navy">
                  Latest <em className="font-medium">Events</em>
                </h3>
                <span className="inline-flex rounded-full bg-navy/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-navy">
                  Recent
                </span>
              </div>

              <ul className="space-y-3">
                {latestEvents.map((event, i) => (
                  <Reveal key={event.id} delay={i * 0.04}>
                    <li>
                      <CompactEventCard event={event} isPrimary={i % 2 === 0} compact />
                    </li>
                  </Reveal>
                ))}
              </ul>
            </aside>
          )}
        </div>
      )}

      {/* Second row below News & Latest Events: Upcoming Events if any */}
      {upcoming.length > 0 && (
        <div className="mt-10 border-t border-border pt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-2xl font-medium tracking-[-0.02em] text-navy">
              Upcoming <em className="font-medium">Events</em>
            </h3>
            <span className="inline-flex rounded-full bg-crimson/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-crimson">
              Save the date
            </span>
          </div>

          <ul className={`grid gap-4 ${upcomingGridCols(upcoming.length)}`}>
            {upcoming.map((event, i) => (
              <Reveal key={event.id} delay={i * 0.04} className="h-full">
                <li className="h-full">
                  <CompactEventCard event={event} isPrimary={i % 2 === 0} highlightDate />
                </li>
              </Reveal>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
