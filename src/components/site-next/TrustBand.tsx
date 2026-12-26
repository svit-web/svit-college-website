import type { LucideIcon } from "lucide-react";
import {
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  GraduationCap,
  Lightbulb,
  ShieldCheck,
  Trees,
  Users,
} from "lucide-react";

export interface TrustBadgeItem {
  label: string;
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
};

function resolveBadgeIcon(item: TrustBadgeItem): LucideIcon {
  if (item.icon && iconMap[item.icon]) return iconMap[item.icon];
  const label = item.label.toLowerCase();
  if (label.includes("aicte") || label.includes("approved") || label.includes("recognis")) {
    return ShieldCheck;
  }
  if (label.includes("gtu") || label.includes("affiliated") || label.includes("alumni")) {
    return GraduationCap;
  }
  if (label.includes("student")) return Users;
  if (label.includes("acre") || label.includes("campus")) return Trees;
  if (label.includes("recruiter") || label.includes("placement")) return Briefcase;
  if (label.includes("research") || label.includes("innovation")) return Lightbulb;
  if (label.includes("established") || label.includes("year") || label.includes("excellence")) {
    return Award;
  }
  if (label.includes("institute") || label.includes("lab")) return Building2;
  return BadgeCheck;
}

/**
 * Displays institutional recognition and trust badges in a centered,
 * wrapped two-tone Bento pill band shared by the homepage and college pages.
 */
export function TrustBand({ items }: { items: TrustBadgeItem[] }) {
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    if (!item.label || seen.has(item.label)) return false;
    seen.add(item.label);
    return true;
  });

  if (unique.length === 0) return null;

  return (
    <section className="container-page py-3 md:py-4">
      <div className="border-y border-line/80 py-4 md:py-5">
        <div className="flex flex-wrap items-center justify-center gap-3 md:gap-3.5">
          {unique.map((item, i) => {
            const Icon = resolveBadgeIcon(item);
            const isCrimson = i % 2 === 0;
            return (
              <div
                key={item.label}
                className={`inline-flex items-center gap-2.5 rounded-none border px-4 py-2.5 ${
                  isCrimson
                    ? "border-crimson/20 bg-crimson/[0.04]"
                    : "border-navy/15 bg-paper-deep/80"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-none border bg-surface ${
                    isCrimson ? "border-crimson/20 text-crimson" : "border-navy/15 text-navy"
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <span className="text-xs font-semibold tracking-[0.01em] text-navy md:text-sm">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
