"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CollegeLogo } from "@/components/site-next/CollegeLogo";
import { Reveal } from "@/components/site-next/Reveal";
import { cn } from "@/lib/utils";

export interface InstituteCardItem {
  id: string; // slug
  shortCode: string;
  name: string;
  tagline: string;
  logo?: string;
}

function resolveDisciplineLabel(college: InstituteCardItem): string {
  const key = `${college.id} ${college.shortCode} ${college.name}`.toLowerCase();
  if (key.includes("diploma") || key.includes("polytechnic")) return "POLYTECHNIC";
  if (key.includes("mba") || key.includes("business administration")) {
    return "BUSINESS ADMINISTRATION";
  }
  if (key.includes("nursing") || key.includes("svion")) return "NURSING";
  if (key.includes("computer") || key.includes("svica")) return "COMPUTER APPLICATIONS";
  if (key.includes("architecture") || key.includes("coa")) return "ARCHITECTURE";
  if (key.includes("pharm") || key.includes("svip")) return "PHARMACY";
  if (key.includes("commerce") || key.includes("management") || key.includes("svim")) {
    return "COMMERCE & MANAGEMENT";
  }
  return "ENGINEERING";
}

function bentoGridClass(count: number): string {
  if (count <= 1) return "grid gap-5 max-w-sm mx-auto";
  if (count === 2) return "grid gap-5 sm:grid-cols-2 auto-rows-fr max-w-3xl mx-auto";
  if (count <= 6 && count !== 4) return "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr";
  return "grid gap-5 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr";
}

function LogoWatermark({
  src,
  shortCode,
  isPrimary,
}: {
  src?: string;
  shortCode: string;
  isPrimary: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
        className="pointer-events-none select-none absolute -bottom-3 -right-3 h-36 w-36 object-contain opacity-[0.09] -rotate-6 grayscale contrast-125 mix-blend-multiply transition-transform duration-500 group-hover:scale-105 group-hover:opacity-[0.13]"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none select-none absolute -bottom-3 right-3 font-display text-5xl font-bold uppercase tracking-wider opacity-[0.07] -rotate-6",
        isPrimary ? "text-crimson" : "text-navy",
      )}
    >
      {shortCode}
    </span>
  );
}

export function InstitutesBentoGrid({ colleges }: { colleges: InstituteCardItem[] }) {
  return (
    <div className={`mt-8 ${bentoGridClass(colleges.length)}`}>
      {colleges.map((c, i) => {
        const discipline = resolveDisciplineLabel(c);
        const isPrimaryTheme = i % 2 === 0;

        return (
          <Reveal key={c.id} delay={i * 0.04} className="h-full">
            <Link
              href={`/colleges/${c.id}`}
              className={cn(
                "group relative flex h-full min-h-[236px] flex-col justify-between overflow-hidden rounded-none border p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-md",
                isPrimaryTheme
                  ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                  : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
              )}
            >
              {/* Soft organic top-right theme wave */}
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none -right-10 -top-10 absolute h-36 w-40 rounded-bl-[72px] rounded-full transition-transform duration-500 group-hover:scale-105",
                  isPrimaryTheme ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
                )}
              />

              {/* Faint college logo watermark behind card content */}
              <LogoWatermark src={c.logo} shortCode={c.shortCode} isPrimary={isPrimaryTheme} />

              <div className="relative flex flex-col">
                <span
                  className={cn(
                    "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    isPrimaryTheme ? "bg-crimson/10 text-crimson" : "bg-navy/10 text-navy",
                  )}
                >
                  {c.shortCode} · {discipline}
                </span>

                <div className="mt-4 w-fit">
                  <CollegeLogo
                    shortCode={c.shortCode}
                    src={c.logo}
                    className="h-16 w-16 mix-blend-multiply brightness-[1.03] contrast-[1.06] text-navy"
                  />
                </div>

                <h3 className="mt-4 font-display text-lg font-semibold leading-snug text-navy">
                  {c.name}
                </h3>
              </div>

              <div className="relative z-10 mt-6">
                <span
                  className={cn(
                    "inline-flex w-fit items-center gap-1.5 rounded-none border bg-surface/90 px-3.5 py-1.5 text-xs font-medium text-navy transition-colors group-hover:bg-surface group-hover:text-crimson",
                    isPrimaryTheme ? "border-crimson/25" : "border-navy/20",
                  )}
                >
                  Explore {c.shortCode}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          </Reveal>
        );
      })}
    </div>
  );
}
