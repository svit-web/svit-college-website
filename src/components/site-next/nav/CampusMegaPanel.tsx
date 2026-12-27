"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  Building2,
  CalendarDays,
  ChevronRight,
  LibraryBig,
  Medal,
  Shield,
  Trophy,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FacilityListItem } from "@/lib/facilities.functions";
import type { StudentClub } from "@/lib/clubs.functions";
import type { CampusEvent } from "@/lib/events.functions";
import type { Sport } from "@/lib/sports.functions";
import type { CenterListItem } from "@/lib/centers.functions";

const WHITESPACE_REGEX = /\s+/g;
import { facilityHref, LIBRARY_FACILITY_SLUG, LIBRARY_PATH } from "@/lib/library-paths";
import { COE_PATH, NSS_NCC_PATH } from "@/lib/center-paths";
import { MENU_RECENT_EVENTS, MENU_RECENT_ITEMS } from "@/lib/nav-limits";
import { eventHref } from "@/lib/event-links";

type MegaItem = { label: string; to: string };
export type CampusMegaCategory = {
  key: string;
  title: string;
  icon: typeof Building2;
  allLabel: string;
  allTo: string;
  items: MegaItem[];
};

// The mega menu (and the mobile menu built from the same categories) shows only
// the most recent few of each category; its "View all" link covers the rest.

const newestFirst = (a: { created_at: string }, b: { created_at: string }) =>
  (b.created_at ?? "").localeCompare(a.created_at ?? "");

export function useCampusCategories({
  facilities,
  featuredClubs,
  events,
  sports,
  centers,
}: {
  facilities: FacilityListItem[];
  featuredClubs: StudentClub[];
  events: CampusEvent[];
  sports: Sport[];
  centers: CenterListItem[];
}): CampusMegaCategory[] {
  return useMemo(() => {
    return [
      {
        key: "facilities",
        title: "Facilities",
        icon: Building2,
        allLabel: "All facilities",
        allTo: "/campus-life/facilities",
        items: (facilities ?? [])
          .filter(
            (f) =>
              f.category !== "sports" &&
              (f.has_detail_page || f.slug === LIBRARY_FACILITY_SLUG),
          )
          .sort(newestFirst)
          .slice(0, MENU_RECENT_ITEMS)
          .map((f) => ({
            label: f.name,
            to: facilityHref(f.slug),
          })),
      },
      {
        key: "library",
        title: "Central Library",
        icon: LibraryBig,
        allLabel: "Central Library",
        allTo: LIBRARY_PATH,
        items: [],
      },
      {
        key: "sports",
        title: "Sports",
        icon: Trophy,
        allLabel: "Sports & Athletics",
        allTo: "/campus-life/sports-and-athletics",
        items: [...(sports ?? [])]
          .sort(newestFirst)
          .slice(0, MENU_RECENT_ITEMS)
          .map((s) => ({
            label: s.name,
            to: `/campus-life/sports-and-athletics#${s.slug ?? s.name.toLowerCase().replace(WHITESPACE_REGEX, "-")}`,
          })),
      },
      {
        key: "student-groups",
        title: "Student's Clubs",
        icon: Users,
        allLabel: "All student's clubs",
        allTo: "/campus-life/student-groups",
        items: (featuredClubs ?? [])
          .filter((c) => c.has_detail_page)
          .sort(newestFirst)
          .slice(0, MENU_RECENT_ITEMS)
          .map((c) => ({
            label: c.name,
            to: `/campus-life/clubs/${c.slug}`,
          })),
      },
      {
        key: "societies",
        title: "Centre & Cells",
        icon: UsersRound,
        allLabel: "All centre & cells",
        allTo: "/campus-life/societies",
        items: (centers ?? [])
          .filter((c) => c.has_detail_page)
          .sort(newestFirst)
          .slice(0, MENU_RECENT_ITEMS)
          .map((c) => ({
            label: c.name.split("(")[0].trim(),
            to: `/student-corner/${c.slug}`,
          })),
      },
      {
        key: "events",
        title: "Events",
        icon: CalendarDays,
        allLabel: "All events",
        allTo: "/campus-life/events",
        // Newest first by start date (as getAllEvents returns them), then capped.
        // Only events with a detail page; the rest would link to a 404.
        items: [...(events ?? [])]
          .filter((c) => c.has_detail_page)
          .sort((a, b) => (b.start_date ?? "").localeCompare(a.start_date ?? ""))
          .slice(0, MENU_RECENT_EVENTS)
          .map((c) => ({
            // Short name before the qualifier: "Malhar: Annual Day" → "Malhar".
            label: c.title.split(/: | — | - /)[0].trim(),
            to: eventHref(c.slug, c.department?.code),
          })),
      },
      {
        key: "achievements",
        title: "Achievements",
        icon: Medal,
        allLabel: "All achievements",
        allTo: "/campus-life/achievements",
        items: [],
      },
      {
        key: "coe",
        title: "Centre of Excellence",
        icon: Award,
        allLabel: "Centre of Excellence",
        allTo: COE_PATH,
        items: [],
      },
      {
        key: "nss-ncc",
        title: "NSS / NCC",
        icon: Shield,
        allLabel: "NSS / NCC",
        allTo: NSS_NCC_PATH,
        items: [],
      },
    ];
  }, [facilities, featuredClubs, events, sports, centers]);
}

export function CampusMegaPanel({ categories }: { categories: CampusMegaCategory[] }) {
  const [activeKey, setActiveKey] = useState(categories[0].key);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleActivate = (key: string) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setActiveKey(key), 30);
  };
  const cancelSchedule = () => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  };

  const active = categories.find((c) => c.key === activeKey) ?? categories[0];

  return (
    <div className="grid min-h-[300px] grid-cols-[260px_minmax(0,1fr)] gap-x-10 py-6">
      <ul className="border-r border-line pr-6" role="menu">
        {categories.map((c) => {
          const isActive = c.key === activeKey;
          const Icon = c.icon;
          return (
            <li key={c.key}>
              <Link
                href={c.allTo}
                onMouseEnter={() => scheduleActivate(c.key)}
                onMouseLeave={cancelSchedule}
                onFocus={() => setActiveKey(c.key)}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium transition-colors",
                  isActive ? "bg-paper-deep text-crimson" : "text-navy hover:bg-paper-deep",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{c.title}</span>
                <ChevronRight
                  className={cn(
                    "h-3.5 w-3.5 transition-opacity",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="min-w-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={active.key}
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.08 }}
          >
            <Link
              href={active.allTo}
              className="group mb-4 inline-flex items-center gap-2 border-b border-line pb-2 text-sm font-medium text-navy hover:text-crimson"
            >
              {active.allLabel}
              <span className="flex items-center gap-1 text-xs font-medium text-crimson">
                View all <ChevronRight className="h-3 w-3" />
              </span>
            </Link>
            <ul className="grid grid-cols-2 gap-x-8 gap-y-1">
              {active.items.map((it) => (
                <li key={it.to}>
                  <Link
                    href={it.to}
                    className="block py-1.5 text-[14px] text-ink/85 transition-colors hover:text-crimson"
                  >
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
