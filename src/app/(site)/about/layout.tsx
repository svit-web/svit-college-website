import type { Metadata } from "next";
import { PageHero } from "@/components/site-next/PageHero";
import { SectionAmbientSvg } from "@/components/site-next/SectionAmbientSvg";
import { getAboutPage } from "@/lib/pages.functions";
import { getMainNavigation } from "@/lib/menus.functions";
import { AboutNav } from "./AboutNav";

export const metadata: Metadata = {
  title: "About SVIT Vasad - Legacy, Vision, Leadership & Campus",
  description:
    "Established 1997 by NEST. SVIT Vasad's story, history, vision, leadership, accreditation, committees and campus facilities.",
};

export default async function AboutLayout({ children }: { children: React.ReactNode }) {
  const [aboutPage, mainNav] = await Promise.all([
    getAboutPage().catch(() => null),
    getMainNavigation().catch(() => []),
  ]);
  const c = aboutPage;
  const aboutLinks =
    mainNav.find((item) => item.menu_type === "links_mega" && item.title === "About SVIT")
      ?.children ?? [];

  return (
    <div>
      <PageHero
        flushBottom
        fullWidth
        title={c?.hero?.title ?? "About SVIT"}
        accent={c?.hero?.accent}
        subtitle={c?.hero?.introText}
        crumbs={[{ label: "Home", to: "/" }, { label: "About" }]}
      />

      {/* Sticky until the content ends, so the tabs scroll off before the
          footer; mobile navbar is fixed (h-16), the desktop one scrolls away.
          container-nav-aligned(-inner) lines this up with the navbar, same
          as PageHero. */}
      <div className="sticky top-16 z-30 border-b border-line bg-paper lg:top-0">
        <div className="container-nav-aligned py-3">
          <div className="container-nav-aligned-inner">
            <AboutNav items={aboutLinks} />
          </div>
        </div>
      </div>

      <div className="relative overflow-x-clip bg-paper">
        <SectionAmbientSvg variant={3} />
        <div className="container-nav-aligned relative z-10 py-10">
          <div className="container-nav-aligned-inner">
            <div className="mx-auto max-w-[1060px]">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
