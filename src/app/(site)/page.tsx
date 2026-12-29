import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeCarousel, type CarouselSlide } from "@/components/site-next/Carousel";
import { CTABanner } from "@/components/site-next/CTABanner";
import { Reveal } from "@/components/site-next/Reveal";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { InstitutesBentoGrid } from "@/components/site-next/InstitutesBentoGrid";
import { CampusLifeGrid } from "@/components/site-next/CampusLifeGrid";
import { NewsEventsSection } from "@/components/site-next/NewsEventsSection";
import { RecruitersMarquee } from "@/components/site-next/RecruitersMarquee";
import { HeroNew } from "@/components/site-next/HeroNew";
import { SectionAmbientSvg } from "@/components/site-next/SectionAmbientSvg";
import { TrustBand as SharedTrustBand } from "@/components/site-next/TrustBand";
import { StatsBentoGrid } from "@/components/site-next/StatsBentoGrid";
import { WhyChooseGrid } from "@/components/site-next/WhyChooseGrid";
import {
  byType,
  promoBySlot,
  type HomepageItem,
  type CollegeRow,
  type RecruiterRow,
} from "@/lib/homepage";
import {
  getGlobalHomepageItems,
  getCollegesGrid,
  getRecruiterLogos,
  getLatestEvents,
  getUpcomingEvents,
  resolveCampusLifeTileLinks,
} from "@/lib/homepage.functions";
import { getFeaturedPosts } from "@/lib/posts.functions";
import { getHeroAppearance, DEFAULT_HERO_APPEARANCE } from "@/lib/theme.functions";
import { DEFAULT_MISC, getMiscSettings, type MiscSettings } from "@/lib/site-settings.functions";
import { getLiveStats, type LiveStats } from "@/lib/stats.functions";
import { getDisplayedPlacementPercentage } from "@/lib/placement.functions";
import { getHomePopup } from "@/lib/home-popup.functions";
import { getHomepageLayout } from "@/lib/homepage-layout.functions";
import { DEFAULT_HOMEPAGE_LAYOUT, type HomepageSectionId } from "@/lib/homepage-layout";
import { HomePopup } from "@/components/site-next/HomePopup";
import { sectionSpacing } from "@/components/site-next/site-styles";
import { siteOpenGraph } from "@/lib/seo";

// Title/description come from the root layout; the home page adds the
// admin-set social description (Settings → OG / Social Description).
export async function generateMetadata(): Promise<Metadata> {
  const misc = await getMiscSettings().catch(() => DEFAULT_MISC);
  return {
    alternates: { canonical: "/" },
    openGraph: {
      ...(await siteOpenGraph(misc)),
      url: "/",
      ...(misc.og_description && { description: misc.og_description }),
    },
  };
}

export default async function Home() {
  const [
    items,
    colleges,
    recruiters,
    events,
    upcomingEvents,
    posts,
    appearance,
    misc,
    liveStats,
    popup,
    layout,
  ] = await Promise.all([
    getGlobalHomepageItems().catch(() => []),
    getCollegesGrid().catch(() => []),
    getRecruiterLogos().catch(() => []),
    getLatestEvents().catch(() => []),
    getUpcomingEvents().catch(() => []),
    getFeaturedPosts().catch(() => []),
    getHeroAppearance().catch(() => DEFAULT_HERO_APPEARANCE),
    getMiscSettings().catch(() => null),
    getLiveStats().catch(() => null),
    getHomePopup().catch(() => null),
    getHomepageLayout().catch(() => DEFAULT_HOMEPAGE_LAYOUT),
  ]);

  const campusLifeTiles = byType(items, "campus_life_tile");
  const [campusLifeTileLinks, placementPct] = await Promise.all([
    resolveCampusLifeTileLinks(campusLifeTiles).catch(() => new Map<string, string | null>()),
    getDisplayedPlacementPercentage(misc).catch(() => misc?.placement_percentage ?? null),
  ]);
  const useActualPlacement = misc?.placement_use_actual === true && placementPct != null;

  // Hero stays pinned first; the rest follow the admin-set order and visibility.
  const sections: Record<HomepageSectionId, React.ReactNode> = {
    colleges: <CollegesSection colleges={colleges} misc={misc} />,
    carousel: <HomeCarouselSection items={items} />,
    stats: (
      <StatsStrip
        items={items}
        liveStats={liveStats}
        actualPlacementPct={useActualPlacement ? placementPct : null}
      />
    ),
    campus_life: <CampusLifeSection tiles={campusLifeTiles} tileLinks={campusLifeTileLinks} />,
    why: <WhySection items={items} />,
    trust: <TrustBand items={items} />,
    news_events: (
      <NewsEventsSection events={events} upcomingEvents={upcomingEvents} posts={posts} />
    ),
    recruiters: <RecruitersSection recruiters={recruiters} />,
    cta: <CTABannerSection items={items} misc={misc} />,
  };

  return (
    <>
      <HeroNew
        items={items}
        misc={misc}
        appearance={appearance}
        placementPct={placementPct}
        placementIsActual={useActualPlacement}
      />
      {layout
        .filter((entry) => entry.visible)
        .map((entry, index) => (
          <div
            key={entry.id}
            className={
              index % 2 === 1
                ? "relative overflow-x-clip border-t border-[#e2e8f0] bg-[#fffdf4] [&>section]:relative [&>section]:z-10 [&>section]:!bg-transparent [&>section]:!border-y-0"
                : "relative overflow-x-clip border-t border-[#e2e8f0] bg-white [&>section]:relative [&>section]:z-10 [&>section]:!bg-transparent [&>section]:!border-y-0"
            }
          >
            {entry.id !== "cta" && <SectionAmbientSvg variant={index} />}
            {sections[entry.id]}
          </div>
        ))}
      {popup && <HomePopup popup={popup} />}
    </>
  );
}

function StatsStrip({
  items,
  liveStats,
  actualPlacementPct,
}: {
  items: HomepageItem[];
  liveStats: LiveStats | null;
  /** Set only when Settings → "Show the actual placement %" is on. */
  actualPlacementPct: number | null;
}) {
  const curated = byType(items, "stat");
  const find = (subtitle: string) => curated.find((s) => s.subtitle === subtitle);
  const placementRecord = find("Placement Record");

  const stats = [
    liveStats && {
      id: "live-years",
      title: `${liveStats.yearsOfExcellence}`,
      subtitle: "Years of Excellence",
    },
    find("Students"),
    find("Acre Green Campus"),
    placementRecord && actualPlacementPct != null
      ? { ...placementRecord, title: `${actualPlacementPct}%` }
      : placementRecord,
    liveStats && {
      id: "live-recruiters",
      title: `${liveStats.recruitersCount}+`,
      subtitle: "Recruiting Partners",
    },
    liveStats && {
      id: "live-placed",
      title: `${liveStats.placedStudentsCount}+`,
      subtitle: "Students Placed",
    },
    find("Alumni"),
    liveStats && { id: "live-faculty", title: `${liveStats.facultyCount}+`, subtitle: "Faculty" },
    liveStats && {
      id: "live-programmes",
      title: `${liveStats.programmesCount}`,
      subtitle: "Programmes",
    },
  ].filter((s): s is { id: string; title: string; subtitle: string } => Boolean(s));

  const mapped = stats.map((s) => ({
    id: s.id,
    value: s.title,
    label: s.subtitle ?? "",
  }));

  return (
    <StatsBentoGrid
      items={mapped}
      eyebrow="Impact & Scale"
      title="SVIT at a Glance"
      subtitle="Almost three decades of academic excellence, campus life and placements"
    />
  );
}

function CollegesSection({
  colleges,
  misc,
}: {
  colleges: CollegeRow[];
  misc: MiscSettings | null;
}) {
  const collegesLabel = misc?.colleges_label || "Colleges";
  const rows =
    colleges && colleges.length > 0
      ? colleges.map((c) => ({
          id: c.slug,
          shortCode: c.code,
          name: c.name,
          tagline: c.tagline ?? "",
          logo: c.logo_url ?? undefined,
        }))
      : [];

  return (
    <section className={`container-page ${sectionSpacing}`}>
      <SectionHeading
        center
        eyebrow="SVIT Group"
        title={`Our ${collegesLabel}`}
        subtitle="Institutes on one campus, each with its own faculty and programmes"
      />
      <InstitutesBentoGrid colleges={rows} />
    </section>
  );
}

function HomeCarouselSection({ items }: { items: HomepageItem[] }) {
  const slides = byType(items, "carousel_slide");
  const mapped: CarouselSlide[] | undefined =
    slides.length > 0
      ? slides.map((s) => ({
          image: s.image_url ?? "",
          eyebrow: s.eyebrow ?? "",
          title: s.title,
          subtitle: s.subtitle ?? "",
          cta: { label: s.link_label ?? "Learn More", to: s.link_href ?? "#" },
        }))
      : undefined;
  return <HomeCarousel slides={mapped} />;
}

function CampusLifeSection({
  tiles,
  tileLinks,
}: {
  tiles: HomepageItem[];
  tileLinks: Map<string, string | null>;
}) {
  if (tiles.length === 0) return null;

  return (
    <section className={`border-t border-line/70 bg-paper ${sectionSpacing}`}>
      <div className="container-page">
        <Reveal>
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end md:mb-6">
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
                Student Experience
              </p>
              <h2 className="max-w-[16em] font-display text-[clamp(2rem,4.2vw,3.3rem)] font-medium leading-[1.12] tracking-[-0.01em] text-navy">
                Life beyond the classroom<span className="text-crimson">.</span>
              </h2>
            </div>
            <Link
              href="/campus-life"
              className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-navy/20 bg-surface px-4 py-2 text-xs font-semibold text-navy transition-colors hover:border-crimson/35 hover:text-crimson"
            >
              <span>Explore Campus Life</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Reveal>
        <CampusLifeGrid tiles={tiles} tileLinks={tileLinks} />
      </div>
    </section>
  );
}

function WhySection({ items }: { items: HomepageItem[] }) {
  const cards = byType(items, "why_choose");
  const rows = cards.map((c) => ({
    title: c.title,
    desc: c.body ?? "",
    icon: c.icon_name ?? "BadgeCheck",
  }));
  return (
    <WhyChooseGrid
      items={rows}
      eyebrow="Why SVIT"
      title="A Place to Grow, Not Just Study"
      subtitle="Faculty, infrastructure, research and industry links at SVIT Vasad"
    />
  );
}

function TrustBand({ items }: { items: HomepageItem[] }) {
  const badges = byType(items, "trust_badge").map((b) => ({
    label: b.title,
    icon: b.icon_name,
  }));
  return <SharedTrustBand items={badges} />;
}

function CTABannerSection({ items, misc }: { items: HomepageItem[]; misc: MiscSettings | null }) {
  const promo = promoBySlot(items, "home_cta_banner") ?? null;
  return (
    <CTABanner
      misc={misc}
      eyebrow={promo?.eyebrow ?? undefined}
      title={promo?.title ?? undefined}
      subtitle={promo?.subtitle ?? promo?.body ?? undefined}
      primaryActionLabel={misc?.cta_button_label}
      primaryActionTo={promo?.link_href ?? undefined}
      secondaryActionLabel={promo?.secondary_link_label ?? undefined}
      secondaryActionTo={promo?.secondary_link_href ?? undefined}
    />
  );
}

function RecruitersSection({ recruiters }: { recruiters: RecruiterRow[] }) {
  if (recruiters.length === 0) return null;
  return (
    <section className={`container-page ${sectionSpacing}`}>
      <Reveal>
        <SectionHeading
          center
          eyebrow="Industry Partners"
          title="Our Recruiters"
          subtitle="Leading organizations hiring talent across engineering, design and management"
        />
        <RecruitersMarquee recruiters={recruiters} />
      </Reveal>
    </section>
  );
}
