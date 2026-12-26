import type { LucideIcon } from "lucide-react";
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  GraduationCap,
  Trees,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { Reveal } from "@/components/site-next/Reveal";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { sectionSpacing } from "@/components/site-next/site-styles";
import { cn } from "@/lib/utils";

export interface StatBentoItem {
  id?: string;
  value: string;
  label: string;
}

function resolveStatIcon(label: string): LucideIcon {
  const text = label.toLowerCase();
  if (text.includes("year") || text.includes("excellence")) return Award;
  if (text.includes("acre") || text.includes("campus")) return Trees;
  if (text.includes("placement") || text.includes("record")) return TrendingUp;
  if (text.includes("recruiter") || text.includes("partner")) return Briefcase;
  if (text.includes("placed")) return GraduationCap;
  if (text.includes("faculty")) return UserCheck;
  if (text.includes("programme") || text.includes("course")) return BookOpen;
  if (text.includes("alumni")) return GraduationCap;
  if (text.includes("student")) return Users;
  return Building2;
}

/**
 * Compute responsive grid spans for a 4-column desktop layout (12-column base)
 * so any remainder row spans full width without leaving trailing gaps.
 */
function computeStatSpans(total: number): { spanClass: string; isFullRow: boolean }[] {
  if (total <= 1) return [{ spanClass: "sm:col-span-2 lg:col-span-12", isFullRow: true }];
  if (total === 2) {
    return Array.from({ length: 2 }, () => ({
      spanClass: "sm:col-span-1 lg:col-span-6",
      isFullRow: false,
    }));
  }
  if (total === 3) {
    return Array.from({ length: 3 }, (_, i) => ({
      spanClass: i === 2 ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-1 lg:col-span-4",
      isFullRow: false,
    }));
  }

  const remainder = total % 4;
  const fullRowCount = remainder === 0 ? total : total - remainder;

  return Array.from({ length: total }, (_, i) => {
    const isLast = i === total - 1;
    const isOddTotal = total % 2 === 1;
    const tabletOddSpan = isOddTotal && isLast ? "sm:col-span-2" : "sm:col-span-1";

    if (i < fullRowCount) {
      return { spanClass: `${tabletOddSpan} lg:col-span-3`, isFullRow: false };
    }
    if (remainder === 1) {
      return { spanClass: "sm:col-span-2 lg:col-span-12", isFullRow: true };
    }
    if (remainder === 2) {
      return { spanClass: `${tabletOddSpan} lg:col-span-6`, isFullRow: false };
    }
    return { spanClass: `${tabletOddSpan} lg:col-span-4`, isFullRow: false };
  });
}

/**
 * Displays institutional metrics as two-tone Bento stat tiles in a 4-column
 * desktop grid, shared by the homepage and college landing pages.
 */
export function StatsBentoGrid({
  items,
  eyebrow,
  title,
  subtitle,
  className,
}: {
  items: StatBentoItem[];
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  className?: string;
}) {
  if (items.length === 0) return null;

  const spans = computeStatSpans(items.length);

  return (
    <section className={cn(`bg-paper ${sectionSpacing}`, className)}>
      <div className="container-page">
        {title && (
          <div className="mb-5">
            <SectionHeading center eyebrow={eyebrow} title={title} subtitle={subtitle} />
          </div>
        )}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:gap-4 lg:grid-cols-12">
          {items.map((stat, i) => {
            const Icon = resolveStatIcon(stat.label);
            const isPrimaryTheme = i % 2 === 0;
            const { spanClass, isFullRow } = spans[i] ?? {
              spanClass: "lg:col-span-3",
              isFullRow: false,
            };

            return (
              <Reveal key={stat.id ?? stat.label} delay={i * 0.03} className={spanClass}>
                <div
                  className={cn(
                    "group relative flex h-full items-center gap-3.5 overflow-hidden rounded-none border px-4 py-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-md md:px-5 md:py-4.5",
                    isFullRow && "sm:justify-center",
                    isPrimaryTheme
                      ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                      : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
                  )}
                >
                  {/* Soft top-right corner wave */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none -right-6 -top-6 absolute h-20 w-24 rounded-bl-[44px] rounded-full transition-transform duration-500 group-hover:scale-105",
                      isPrimaryTheme ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
                    )}
                  />

                  {/* Subtle background icon watermark */}
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.4}
                    className={cn(
                      "pointer-events-none select-none absolute -bottom-3 -right-2 h-16 w-16 -rotate-6 opacity-[0.06] transition-transform duration-500 group-hover:scale-105 group-hover:opacity-[0.1]",
                      isPrimaryTheme ? "text-crimson" : "text-navy",
                    )}
                  />

                  {/* Framed icon box */}
                  <span
                    className={cn(
                      "relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-none border bg-surface shadow-2xs transition-colors",
                      isPrimaryTheme
                        ? "border-crimson/20 text-crimson"
                        : "border-navy/15 text-navy",
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>

                  {/* Value and label */}
                  <div className="relative z-10 min-w-0">
                    <div className="font-display tabular-nums text-2xl font-semibold leading-none tracking-tight text-navy md:text-[1.7rem]">
                      {stat.value}
                    </div>
                    <div className="mt-1.5 text-xs font-medium leading-snug tracking-[0.01em] text-ink-soft md:text-[13px]">
                      {stat.label}
                    </div>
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
