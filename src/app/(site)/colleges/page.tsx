import type { Metadata } from "next";
import { PageHero } from "@/components/site-next/PageHero";
import { InstitutesBentoGrid } from "@/components/site-next/InstitutesBentoGrid";
import { SectionAmbientSvg } from "@/components/site-next/SectionAmbientSvg";
import { getAllColleges } from "@/lib/colleges.functions";
import { getMiscSettings } from "@/lib/site-settings.functions";

export async function generateMetadata(): Promise<Metadata> {
  const misc = await getMiscSettings().catch(() => null);
  const label = misc?.colleges_label ?? "Colleges";
  return {
    title: `Our ${label} - SVIT Group`,
    description: `Explore the constituent ${label.toLowerCase()} of the SVIT Group on its 15-acre campus in Vasad, Gujarat.`,
    alternates: { canonical: "/colleges" },
  };
}

export default async function CollegesIndex() {
  const [colleges, misc] = await Promise.all([
    getAllColleges().catch(() => []),
    getMiscSettings().catch(() => null),
  ]);
  const collegesLabel = misc?.colleges_label ?? "Colleges";
  const rows = colleges.map((c) => ({
    id: c.slug,
    shortCode: c.code,
    name: c.name,
    tagline: c.tagline ?? "",
    logo: c.logo_url ?? undefined,
  }));

  return (
    <>
      <PageHero
        accent="SVIT Group"
        title={`Our ${collegesLabel}`}
        subtitle="Engineering, computer applications, nursing and architecture on one campus"
        crumbs={[{ label: "Home", to: "/" }, { label: collegesLabel }]}
      />
      <div className="relative overflow-x-clip bg-paper">
        <SectionAmbientSvg variant={0} />
        <section className="container-page relative z-10 py-16 md:py-20">
          <InstitutesBentoGrid colleges={rows} />
        </section>
      </div>
    </>
  );
}
