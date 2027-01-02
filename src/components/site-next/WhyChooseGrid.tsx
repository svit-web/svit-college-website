import type { LucideIcon } from "lucide-react";
import {
  Award,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Building2,
  Code2,
  Compass,
  GraduationCap,
  HeartPulse,
  Hospital,
  Laptop,
  Lightbulb,
  Ruler,
  ShieldCheck,
  Stethoscope,
  Trees,
  Users,
} from "lucide-react";
import { Reveal } from "@/components/site-next/Reveal";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { sectionSpacing } from "@/components/site-next/site-styles";
import { cn } from "@/lib/utils";

export interface WhyChooseItem {
  title: string;
  desc: string;
  icon?: string | null;
}

const iconMap: Record<string, LucideIcon> = {
  BadgeCheck,
  GraduationCap,
  Briefcase,
  Building2,
  Users,
  Lightbulb,
  Award,
  Trees,
  ShieldCheck,
  HeartPulse,
  Stethoscope,
  Hospital,
  Compass,
  Ruler,
  Laptop,
  Code2,
  BookOpen,
};

/**
 * Displays "Why SVIT / Why <College>" value-proposition cards in the shared
 * two-tone Bento theme with framed icons and subtle corner watermarks.
 */
export function WhyChooseGrid({
  items,
  eyebrow,
  title,
  subtitle,
}: {
  items: WhyChooseItem[];
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  if (items.length === 0) return null;

  return (
    <section className={`border-y border-line bg-paper ${sectionSpacing}`}>
      <div className="container-page">
        <SectionHeading center eyebrow={eyebrow} title={title} subtitle={subtitle} />
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((w, i) => {
            const Icon = (w.icon && iconMap[w.icon]) || BadgeCheck;
            const isPrimaryTheme = i % 2 === 0;

            return (
              <Reveal key={w.title} delay={i * 0.04} className="h-full">
                <div
                  className={cn(
                    "group relative flex h-full flex-col justify-between overflow-hidden rounded-none border p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-md md:p-7",
                    isPrimaryTheme
                      ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                      : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
                  )}
                >
                  {/* Soft top-right corner wave */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none -right-8 -top-8 absolute h-32 w-36 rounded-bl-[64px] rounded-full transition-transform duration-500 group-hover:scale-105",
                      isPrimaryTheme ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
                    )}
                  />

                  {/* Subtle icon watermark */}
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.35}
                    className={cn(
                      "pointer-events-none select-none absolute -bottom-4 -right-3 h-28 w-28 -rotate-6 opacity-[0.06] transition-transform duration-500 group-hover:scale-105 group-hover:opacity-[0.1]",
                      isPrimaryTheme ? "text-crimson" : "text-navy",
                    )}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-none border bg-surface shadow-2xs transition-colors",
                        isPrimaryTheme
                          ? "border-crimson/20 text-crimson"
                          : "border-navy/15 text-navy",
                      )}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.7} />
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider",
                        isPrimaryTheme ? "bg-crimson/10 text-crimson" : "bg-navy/10 text-navy",
                      )}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="relative z-10 mt-6">
                    <h3 className="font-display text-xl font-semibold leading-snug text-navy">
                      {w.title}
                    </h3>
                    {w.desc && (
                      <p className="mt-2.5 text-justify text-sm leading-relaxed text-ink-soft">
                        {w.desc}
                      </p>
                    )}
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
