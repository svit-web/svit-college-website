"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { HomepageItem } from "@/lib/homepage";
import type { MiscSettings } from "@/lib/site-settings.functions";
import { HeroPhotoLayer } from "@/components/site-next/HeroPhotoLayer";
import {
  HOMEPAGE_ROTATE_MS,
  heroTextVars,
  type HeroAppearance,
} from "@/lib/theme.functions";

const DEFAULT_IMAGE_URL =
  "https://db.svitvasad.ac.in/storage/v1/object/public/media/images/1785967226472-1d6hzb.webp";

interface HeroNewProps {
  items: HomepageItem[];
  misc: MiscSettings | null;
  appearance: HeroAppearance;
  /** Resolved by getDisplayedPlacementPercentage(); null hides the figure. */
  placementPct: number | null;
  /** True when the figure is the latest trend year rather than the admin-set one. */
  placementIsActual: boolean;
}

/**
 * Homepage hero: full-bleed photo marquee with the text on a paper fade down
 * the left side. Photo Visibility and the overlay tint apply via
 * HeroPhotoLayer; the whole-photo Background Blur does not (overlayBlur off) —
 * the fade carries its own masked blur (Homepage Blur).
 */
export function HeroNew({
  items,
  misc,
  appearance,
  placementPct,
  placementIsActual,
}: HeroNewProps) {
  const hero = items.find((item) => item.item_type === "hero");

  const eyebrow =
    hero?.eyebrow ||
    (misc?.year_established ? `Est. ${misc.year_established} · Vasad, Gujarat` : "Vasad, Gujarat");
  const title = hero?.title || "Sardar Vallabhbhai Institute of";
  const titleAccent = hero?.title_accent || "Technology";
  const subtitle =
    hero?.subtitle ||
    `An AICTE-approved institute on the banks of the Mahi River, training engineers, technologists, architects and nurses since ${misc?.year_established ?? 1997}`;
  const secondaryLabel = "Explore Courses";
  const secondaryHref = "/colleges";
  const heroNote = [
    placementPct != null && `${placementPct}%${placementIsActual ? "" : "+"} placement record`,
    misc?.recruiter_count && `${misc.recruiter_count}+ recruiting partners`,
  ]
    .filter(Boolean)
    .join(" · ");
  const imageAlt =
    (hero?.metadata as { image_alt?: string })?.image_alt ||
    "The SVIT Vasad campus on the banks of the Mahi River";
  const photos =
    appearance.homepagePhotos.length > 0
      ? appearance.homepagePhotos
      : [hero?.image_url || DEFAULT_IMAGE_URL];
  const [photoLoaded, setPhotoLoaded] = useState(false);

  return (
    <section
      className="relative min-h-[640px] w-full overflow-hidden lg:h-[100vh]"
      style={{ ["--hero-offset" as never]: "clamp(150px,18vh,200px)", ...heroTextVars(appearance) }}
    >
      {/* Full-bleed photo with layered mineral earth scrim (slate-violet, steel blue, ochre gold, terracotta). */}
      <div className="absolute inset-0 bg-[#433f5c]">
        <HeroPhotoLayer
          photos={photos}
          appearance={appearance}
          rotateMs={HOMEPAGE_ROTATE_MS}
          overlay={false}
          overlayBlur={false}
          transition="marquee"
          alt={imageAlt}
          onLoad={() => setPhotoLoaded(true)}
        />
        {photoLoaded && (
          <>
            {/* Subtle left-only blur that clears cleanly before the center so middle & right stay sharp. */}
            <div
              aria-hidden
              className="absolute inset-0 backdrop-blur-[2px]"
              style={{
                WebkitMaskImage: "linear-gradient(90deg, black 0%, black 26%, transparent 52%)",
                maskImage: "linear-gradient(90deg, black 0%, black 26%, transparent 52%)",
              }}
            />
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(128deg, rgba(67,63,92,0.78) 0%, rgba(96,118,138,0.42) 34%, rgba(184,140,62,0.22) 64%, rgba(156,75,52,0.16) 100%)",
              }}
            />
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(90deg, rgba(45,42,62,0.68) 0%, rgba(45,42,62,0.34) 36%, rgba(45,42,62,0) 60%)",
              }}
            />
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 h-28 lg:h-36"
              style={{
                background:
                  "linear-gradient(180deg, rgba(67,63,92,0.42) 0%, rgba(67,63,92,0) 100%)",
              }}
            />
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-24"
              style={{
                background:
                  "linear-gradient(0deg, rgba(156,75,52,0.38) 0%, rgba(156,75,52,0) 100%)",
              }}
            />
          </>
        )}
      </div>

      <div className="container-page relative flex h-full flex-col justify-between pb-[clamp(1.6rem,4vw,2.75rem)] pt-[88px] lg:pt-[var(--hero-offset)]">
        <div className="mr-auto max-w-[36ch] pt-[1.5rem] text-left lg:pt-[2.5rem]">
          <p className="inline-block text-[11px] font-medium uppercase tracking-[0.22em] text-[#f3d18a]">
            {eyebrow}
          </p>
          <h1 className="mt-4 text-[clamp(1.9rem,3.6vw,3.3rem)] font-medium leading-[1.02] tracking-[-0.035em] text-white">
            {title} <span className="text-[#f0c27b]">{titleAccent}</span>
          </h1>
        </div>

        <div className="mr-auto grid max-w-[36ch] justify-items-start gap-6 text-left">
          <p className="text-justify text-[clamp(1rem,1.35vw,1.18rem)] font-medium leading-[1.55] text-white/95">
            {subtitle}
          </p>
          <div className="flex flex-wrap justify-start gap-3">
            <Link
              href={secondaryHref}
              className="group inline-flex min-h-11 items-center gap-2 border border-white bg-white px-6 py-2.5 text-sm font-semibold text-[#433f5c] transition-colors hover:bg-[#faf2ee]"
            >
              {secondaryLabel}
              <ArrowRight className="h-[14px] w-[14px] shrink-0 transition-transform group-hover:translate-x-[3px]" />
            </Link>
          </div>
          {heroNote && <p className="text-xs tabular-nums text-white/75">{heroNote}</p>}
        </div>

        <div className="flex shrink-0 justify-between gap-4 text-xs font-medium text-white/70">
          <span>Main Academic Block, 15+ acre green campus</span>
          <span className="hidden sm:inline">Vasad · Anand District · Gujarat</span>
        </div>
      </div>
    </section>
  );
}
