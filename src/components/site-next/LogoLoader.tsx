"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useSiteLogo } from "./SiteLogoContext";

const MOTIVATIONAL_LINES = [
  "Shaping engineers, innovators and leaders of tomorrow.",
  "Every great journey begins with curiosity.",
  "Learn with purpose. Lead with integrity.",
  "Building futures through knowledge and innovation.",
  "Dream big. Work hard. Make an impact.",
  "Excellence is a habit, not an act.",
];

/**
 * Full-screen blurred loader with a large blur-in/out blinking college logo,
 * dual spinning accent rings, and a short motivational line. Used across
 * public-site navigation (PageTransition wait + all public loading.tsx fallbacks).
 */
export function LogoLoader({ logoUrl }: { logoUrl?: string | null }) {
  const ctxLogo = useSiteLogo();
  const src = logoUrl ?? ctxLogo;
  // Hydrate with index 0 to match SSR, then pick a fresh line on the client.
  const [line, setLine] = useState(MOTIVATIONAL_LINES[0]);

  useEffect(() => {
    const idx = Math.floor(Math.random() * MOTIVATIONAL_LINES.length);
    setLine(MOTIVATIONAL_LINES[idx]);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-paper/75 backdrop-blur-md px-6 text-center"
    >
      <div className="relative flex h-44 w-44 items-center justify-center md:h-52 md:w-52">
        {/* Soft ambient halo */}
        <span
          aria-hidden
          className="absolute inset-2 rounded-full bg-crimson/10 blur-2xl animate-pulse motion-reduce:hidden"
        />

        {/* Crisp rotating dual-tone ring */}
        <span
          aria-hidden
          className="absolute inset-0 rounded-full border-[3px] border-navy/10 border-t-crimson border-r-navy animate-[spin_1.4s_linear_infinite] motion-reduce:hidden"
        />

        {/* Counter-rotating subtle inner ring */}
        <span
          aria-hidden
          className="absolute inset-3 rounded-full border border-dashed border-navy/20 animate-[spin_8s_linear_infinite_reverse] motion-reduce:hidden"
        />

        {/* Large blur-in/blur-out blinking college logo (transparent background) */}
        <div className="relative flex h-32 w-32 items-center justify-center animate-[logo-breathe_2.6s_ease-in-out_infinite] motion-reduce:animate-none md:h-40 md:w-40">
          {src ? (
            <div className="relative h-full w-full">
              <Image
                src={src}
                alt="SVIT Vasad"
                fill
                priority
                sizes="(min-width: 768px) 160px, 128px"
                className="object-contain"
              />
            </div>
          ) : (
            <span className="font-display text-3xl font-medium text-navy md:text-4xl">SVIT</span>
          )}
        </div>
      </div>

      {/* Title, shimmer bar & motivational line */}
      <div className="mt-7 flex flex-col items-center gap-3">
        <span className="font-display text-base font-medium tracking-wide text-navy md:text-lg">
          SVIT Vasad
        </span>
        <div className="h-[3px] w-44 overflow-hidden rounded-full bg-navy/10">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-navy via-crimson to-navy animate-[loader-bar_1.3s_ease-in-out_infinite] motion-reduce:hidden" />
        </div>
        <p className="max-w-sm text-xs font-medium italic tracking-wide text-ink-soft md:text-sm">
          &ldquo;{line}&rdquo;
        </p>
      </div>
    </div>
  );
}
