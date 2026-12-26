import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Cpu,
  FlaskConical,
  HeartPulse,
  LibraryBig,
  Music,
  Shield,
  Trophy,
  Users,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { Reveal } from "@/components/site-next/Reveal";
import type { HomepageItem } from "@/lib/homepage";
import { cn } from "@/lib/utils";

type TileIconComponent = LucideIcon | React.ComponentType<LucideProps>;

/**
 * Composite line icon for Engineering Labs combining Aero (top-left),
 * Electrical (top-right), Mechanical gear (bottom-left), and Computer/IT
 * monitor (bottom-right).
 */
function EngineeringLabsIcon({ className, strokeWidth = 1.65, ...props }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* Aero (top-left delta aircraft) */}
      <path d="M2.5 8.5L11 4.2L8.8 10L6.6 8.3L2.5 8.5Z" />
      <path d="M5.4 7L4.2 4.3L8.2 5.6" />

      {/* Electrical (top-right lightning bolt) */}
      <path d="M18.2 3L15.2 7.2H18.5L15.5 11.2" />

      {/* Mechanical (bottom-left gear) */}
      <circle cx="7" cy="17" r="2.7" />
      <circle cx="7" cy="17" r="0.8" />
      <path d="M7 13.2v1.1M7 19.7v1.1M3.2 17h1.1M9.7 17h1.1M4.3 14.3l.8.8M8.9 18.9l.8.8M9.7 14.3l-.8.8M5.1 18.9l-.8.8" />

      {/* Computer / IT (bottom-right monitor + prompt) */}
      <rect x="13" y="13.5" width="8.5" height="6" rx="1.2" />
      <path d="M15.4 21h3.7M17.25 19.5v1.5" />
      <path d="M14.9 15.8l1.2.8-1.2.8M17.3 17.4h1.7" />
    </svg>
  );
}

const ICON_BY_NAME: Record<string, TileIconComponent> = {
  Building2,
  CalendarDays,
  Cpu,
  EngineeringLabsIcon,
  FlaskConical,
  HeartPulse,
  LibraryBig,
  Music,
  Shield,
  Trophy,
  Users,
};

function resolveTileIcon(tile: HomepageItem): TileIconComponent {
  if (tile.icon_name && ICON_BY_NAME[tile.icon_name]) {
    return ICON_BY_NAME[tile.icon_name];
  }
  const text = `${tile.title} ${tile.eyebrow ?? ""}`.toLowerCase();
  if (text.includes("library")) return LibraryBig;
  if (text.includes("engineering") && text.includes("lab")) return EngineeringLabsIcon;
  if (text.includes("lab")) return EngineeringLabsIcon;
  if (text.includes("health") || text.includes("medical")) return HeartPulse;
  if (text.includes("robot") || text.includes("tech") || text.includes("computer")) return Cpu;
  if (text.includes("cricket") || text.includes("football") || text.includes("sport")) {
    return Trophy;
  }
  if (text.includes("nss") || text.includes("ncc") || text.includes("service")) return Shield;
  if (text.includes("spandan") || text.includes("music") || text.includes("cultur")) return Music;
  if (text.includes("event") || text.includes("prakarsh") || text.includes("fest")) {
    return CalendarDays;
  }
  if (text.includes("club") || text.includes("chapter") || text.includes("societ")) return Users;
  return Building2;
}

const SPAN_FOR_ROW_SIZE: Record<number, string> = {
  1: "sm:col-span-2 lg:col-span-12",
  2: "lg:col-span-6",
  3: "lg:col-span-4",
  4: "lg:col-span-3",
};

/**
 * Partition tiles into alternating 4-up / 3-up rows so every row spans all
 * 12 desktop columns cleanly without leaving ragged trailing gaps.
 */
function computeTileSpans(total: number): string[] {
  const spans: string[] = [];
  let remaining = total;
  let rowIdx = 0;

  while (remaining > 0) {
    let take: number;
    if (remaining === 4) {
      take = 4;
    } else if (remaining <= 3) {
      take = remaining;
    } else if (remaining === 5) {
      take = 3; // followed by 2
    } else if (remaining === 6) {
      take = 3; // 3 + 3
    } else {
      take = rowIdx % 2 === 0 ? 4 : 3;
      if (remaining - take === 1) take = 3;
    }

    const spanClass = SPAN_FOR_ROW_SIZE[take] ?? "lg:col-span-3";
    for (let i = 0; i < take; i++) spans.push(spanClass);
    remaining -= take;
    rowIdx += 1;
  }

  return spans;
}

export function CampusLifeGrid({
  tiles,
  tileLinks,
}: {
  tiles: HomepageItem[];
  tileLinks: Map<string, string | null>;
}) {
  const spans = computeTileSpans(tiles.length);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
      {tiles.map((tile, i) => {
        const href = tileLinks.get(tile.id) ?? null;
        const Icon = resolveTileIcon(tile);
        const isPrimaryTheme = i % 2 === 0;
        const spanClass = spans[i] ?? "lg:col-span-3";

        const card = (
          <div
            className={cn(
              "group relative flex min-h-[188px] h-full flex-col justify-between overflow-hidden rounded-none border p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-md",
              isPrimaryTheme
                ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
            )}
          >
            {/* Soft top-right corner wave matching Our Institutes cards */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none -right-8 -top-8 absolute h-32 w-36 rounded-bl-[64px] rounded-full transition-transform duration-500 group-hover:scale-105",
                isPrimaryTheme ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
              )}
            />

            {/* Faint background icon watermark */}
            <Icon
              aria-hidden="true"
              strokeWidth={1.4}
              className={cn(
                "pointer-events-none select-none absolute -bottom-4 -right-3 h-28 w-28 -rotate-6 opacity-[0.07] transition-transform duration-500 group-hover:scale-105 group-hover:opacity-[0.11]",
                isPrimaryTheme ? "text-crimson" : "text-navy",
              )}
            />

            {/* Top row: Category pill + Icon badge */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              {tile.eyebrow ? (
                <span
                  className={cn(
                    "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    isPrimaryTheme ? "bg-crimson/10 text-crimson" : "bg-navy/10 text-navy",
                  )}
                >
                  {tile.eyebrow}
                </span>
              ) : (
                <span />
              )}

              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-none border transition-colors",
                  isPrimaryTheme
                    ? "border-crimson/20 bg-surface text-crimson"
                    : "border-navy/15 bg-surface text-navy",
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
              </span>
            </div>

            {/* Bottom row: Title + arrow affordance */}
            <div className="relative z-10 mt-6 flex items-end justify-between gap-3">
              <h3 className="font-display text-lg font-semibold leading-snug text-navy md:text-xl">
                {tile.title}
              </h3>

              {href && (
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300",
                    isPrimaryTheme
                      ? "border-crimson/25 bg-surface/90 text-crimson group-hover:bg-crimson group-hover:text-white"
                      : "border-navy/20 bg-surface/90 text-navy group-hover:bg-navy group-hover:text-white",
                  )}
                >
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </div>
          </div>
        );

        return (
          <Reveal key={tile.id} delay={i * 0.03} className={spanClass}>
            {href ? (
              <Link href={href} className="block h-full">
                {card}
              </Link>
            ) : (
              card
            )}
          </Reveal>
        );
      })}
    </div>
  );
}
