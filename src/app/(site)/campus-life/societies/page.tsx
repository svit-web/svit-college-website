import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/site-next/Reveal";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { getVisibleCenters, type CenterListItem } from "@/lib/centers.functions";

export const metadata: Metadata = {
  title: "Centre & Cells - Campus Life - SVIT Vasad",
  description: "Centres, cells, professional societies and chapters at SVIT Vasad.",
  alternates: { canonical: "/campus-life/societies" },
};

function groupByCategory(centers: CenterListItem[]): [string, CenterListItem[]][] {
  const map = new Map<string, CenterListItem[]>();
  for (const c of centers) {
    const category = (c.accent_color ?? "").trim() || "Centre";
    const list = map.get(category) ?? [];
    list.push(c);
    map.set(category, list);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export default async function SocietiesIndexPage() {
  const centers = await getVisibleCenters().catch(() => []);
  const groups = groupByCategory(centers);

  return (
    <div className="space-y-12">
      <SectionHeading eyebrow="Centre & Cells" title="Centres, cells and chapters" />

      {groups.map(([category, items]) => (
        <section key={category}>
          <h3 className="mb-4 text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
            {category} ({items.length})
          </h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((c, i) => {
              const body = (
                <>
                  <div className="text-xs font-medium uppercase tracking-widest text-crimson">
                    {category}
                  </div>
                  <h4 className="mt-1 font-display font-medium text-navy">{c.name}</h4>
                  <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{c.subtitle || ""}</p>
                </>
              );
              return (
                <Reveal key={c.slug} delay={i * 0.03}>
                  {c.has_detail_page ? (
                    <Link
                      href={`/student-corner/${c.slug}`}
                      className="block h-full border border-line bg-surface p-5 transition-colors duration-300 hover:border-navy hover:bg-paper-deep active:border-navy active:bg-paper-deep"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="block h-full border border-line bg-surface p-5">{body}</div>
                  )}
                </Reveal>
              );
            })}
          </div>
        </section>
      ))}

      {groups.length === 0 && (
        <p className="text-sm text-ink-soft">Centre &amp; cells details will be published soon.</p>
      )}
    </div>
  );
}
