import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  GraduationCap,
  Lightbulb,
  ShieldCheck,
  Trees,
  Users,
  type LucideIcon,
} from "lucide-react";
import { HomeCarousel, type CarouselSlide } from "@/components/site-next/Carousel";
import { CTABanner } from "@/components/site-next/CTABanner";
import { Reveal } from "@/components/site-next/Reveal";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { CollegeLogo } from "@/components/site-next/CollegeLogo";
import { NewsEventsSection } from "@/components/site-next/NewsEventsSection";
import { RecruitersMarquee } from "@/components/site-next/RecruitersMarquee";
import { HeroNew } from "@/components/site-next/HeroNew";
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
  const [items, colleges, recruiters, events, posts, appearance, misc, liveStats, popup, layout] =
    await Promise.all([
      getGlobalHomepageItems().catch(() => []),
      getCollegesGrid().catch(() => []),
      getRecruiterLogos().catch(() => []),
      getLatestEvents().catch(() => []),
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
    news_events: <NewsEventsSection events={events} posts={posts} />,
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
        .map((entry) => (
          <Fragment key={entry.id}>{sections[entry.id]}</Fragment>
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

  return (
    <section className="bg-paper py-10 md:py-14">
      {/* Hairlines via gap-px over a bg-line grid; an odd last figure spans the
          row on phones. From lg the figures sit in one divided row. */}
      <div className="container-page">
        <div className="grid grid-cols-2 gap-px bg-line lg:flex lg:gap-0 lg:divide-x lg:divide-line lg:bg-transparent">
          {stats.map((s) => (
            <div
              key={s.id}
              className="bg-paper px-3 py-6 text-center last:odd:col-span-2 lg:flex-1 lg:px-2 lg:py-2"
            >
              <div className="font-display tabular-nums text-3xl font-medium text-navy md:text-4xl lg:text-3xl 2xl:text-4xl">
                {s.title}
              </div>
              <div className="mt-2 text-xs font-medium text-ink-mute">
                {s.subtitle ?? ""}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Column count follows the number of colleges so rows fill evenly (5-6 -> 3 per
// row, 4 or 7+ -> 4 per row). Joined grid like "Why SVIT": the frame draws
// top/left and each cell its right/bottom, so a partial last row stays clean.
// Full class strings, not interpolated, so Tailwind can see them.
function collegeGridCols(count: number): string {
  if (count <= 1) return "";
  if (count === 2) return "md:grid-cols-2";
  if (count === 4 || count > 6) return "md:grid-cols-2 lg:grid-cols-4";
  return "md:grid-cols-2 lg:grid-cols-3";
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
          tagline: (c as any).tagline ?? "",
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
      <div className={`mt-12 grid border-t border-l border-line ${collegeGridCols(rows.length)}`}>
        {rows.map((c, i) => (
          <Reveal key={c.id} delay={i * 0.05} className="border-r border-b border-line">
            {/* Phones: logo beside the text to keep the stack short; md+: logo on top. */}
            <Link
              href={`/colleges/${c.id}`}
              className="group flex h-full gap-4 p-5 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-paper-deep active:bg-paper-deep md:flex-col md:gap-5 md:p-8"
            >
              <CollegeLogo
                shortCode={c.shortCode}
                src={c.logo}
                className="h-14 w-14 shrink-0 border border-line bg-surface p-1.5 text-navy md:h-16 md:w-16"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
                  {c.shortCode}
                </div>
                <h3 className="mt-1 font-display text-lg font-medium leading-tight text-navy md:text-xl">
                  {c.name}
                </h3>
                {c.tagline && <p className="mt-2 text-sm text-ink-soft">{c.tagline}</p>}
                <div className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-navy transition-colors group-hover:text-crimson md:pt-5">
                  Explore {c.shortCode}
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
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

// Hand-placed span/pattern pairing ported verbatim from the reference mosaic
// (1.html #campus), position-indexed since the tile count is fixed at 11 with
// no add/delete in the admin panel.
const TILE_LAYOUT: { span: string; pattern: keyof typeof TILE_PATTERNS }[] = [
  { span: "lg:col-span-3", pattern: "lines" },
  { span: "lg:col-span-3", pattern: "dots" },
  { span: "lg:col-span-3", pattern: "grid" },
  { span: "lg:col-span-3", pattern: "arc" },
  { span: "lg:col-span-4", pattern: "diag" },
  { span: "lg:col-span-4", pattern: "dots" },
  { span: "lg:col-span-4", pattern: "lines" },
  { span: "lg:col-span-3", pattern: "arc" },
  { span: "lg:col-span-3", pattern: "grid" },
  { span: "lg:col-span-3", pattern: "diag" },
  { span: "lg:col-span-3", pattern: "dots" },
];

// rgba(43,47,94,*) = the site's --navy at the reference's exact color-mix opacities.
const TILE_PATTERNS: Record<string, React.CSSProperties> = {
  lines: {
    backgroundImage:
      "repeating-linear-gradient(45deg, rgba(43,47,94,0.13) 0px, rgba(43,47,94,0.13) 1px, transparent 1px, transparent 11px)",
  },
  dots: {
    backgroundImage: "radial-gradient(rgba(43,47,94,0.22) 1.1px, transparent 1.6px)",
    backgroundSize: "15px 15px",
  },
  grid: {
    backgroundImage:
      "linear-gradient(rgba(43,47,94,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(43,47,94,0.10) 1px, transparent 1px)",
    backgroundSize: "26px 26px",
  },
  arc: {
    backgroundImage:
      "radial-gradient(circle at 50% 120%, transparent 54%, rgba(43,47,94,0.16) 55%, transparent 56.5%)",
    backgroundSize: "120px 120px",
  },
  diag: {
    backgroundImage:
      "repeating-linear-gradient(-45deg, rgba(43,47,94,0.13) 0px, rgba(43,47,94,0.13) 1px, transparent 1px, transparent 11px)",
  },
};

function CampusLifeSection({
  tiles,
  tileLinks,
}: {
  tiles: HomepageItem[];
  tileLinks: Map<string, string | null>;
}) {
  if (tiles.length === 0) return null;

  return (
    <section className="bg-paper py-[clamp(84px,11vw,144px)]">
      <div className="container-page">
        <Reveal>
          <h2 className="mb-[clamp(40px,5vw,64px)] max-w-[16em] font-display text-[clamp(2rem,4.2vw,3.3rem)] font-medium leading-[1.12] tracking-[-0.01em] text-navy">
            Life beyond the classroom<span className="text-crimson">.</span>
          </h2>
        </Reveal>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
          {tiles.map((tile, i) => {
            const layout = TILE_LAYOUT[i % TILE_LAYOUT.length];
            const pattern = TILE_PATTERNS[layout.pattern];
            const href = tileLinks.get(tile.id) ?? null;
            const card = (
              <div className="group relative flex min-h-[172px] flex-col overflow-hidden border border-border bg-paper p-[20px_22px] transition-[background-color,border-color] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-navy hover:bg-navy">
                {tile.image_url ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={tile.image_url}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/35 to-navy/5" />
                  </>
                ) : (
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-300 group-hover:opacity-0"
                    style={pattern}
                  />
                )}
                <span
                  className={`relative text-xs font-medium transition-colors duration-300 group-hover:text-gold ${
                    tile.image_url ? "text-gold" : "text-muted-foreground"
                  }`}
                >
                  {tile.eyebrow}
                </span>
                <span
                  className={`relative mt-auto pt-5 font-display text-[clamp(1.15rem,1.6vw,1.45rem)] font-medium leading-[1.2] transition-colors duration-300 group-hover:text-paper ${
                    tile.image_url ? "text-paper" : "text-navy"
                  }`}
                >
                  {tile.title}
                </span>
                {href && (
                  <span className="pointer-events-none absolute bottom-4 right-4 -translate-x-2 translate-y-2 text-base text-gold opacity-0 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100">
                    →
                  </span>
                )}
              </div>
            );
            return (
              <Reveal key={tile.id} delay={i * 0.03} className={layout.span}>
                {href ? (
                  <Link href={href} className="block h-full">
                    {card}
                  </Link>
                ) : (
                  card
                )}
              </Reveal>
            );
          })}
        </div>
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
    <section className={`border-y border-line bg-paper-deep ${sectionSpacing}`}>
      <div className="container-page">
        <SectionHeading
          center
          eyebrow="Why SVIT"
          title="A Place to Grow, Not Just Study"
          subtitle="Faculty, infrastructure, research and industry links at SVIT Vasad"
        />
        {/* Joined grid: the frame draws top/left, each cell its right/bottom, so a
            partial last row stays clean. */}
        <div className="mt-12 grid border-t border-l border-line md:grid-cols-2 lg:grid-cols-3">
          {rows.map((w, i) => {
            const Icon = iconMap[w.icon] ?? BadgeCheck;
            return (
              <Reveal key={w.title} delay={i * 0.05} className="border-r border-b border-line">
                <div className="h-full p-6 md:p-8">
                  <Icon className="h-6 w-6 text-navy" strokeWidth={1.5} />
                  <h3 className="mt-5 font-display text-xl font-medium text-navy">{w.title}</h3>
                  <p className="mt-2 text-justify text-sm leading-relaxed text-ink-soft">{w.desc}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function TrustBand({ items }: { items: HomepageItem[] }) {
  const badges = byType(items, "trust_badge");
  const seen = new Set<string>();
  const uniqueBadges = badges.filter((b) => {
    if (seen.has(b.title)) return false;
    seen.add(b.title);
    return true;
  });
  return (
    <section className="container-page py-14">
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-line py-7 md:grid-cols-4 md:gap-y-6">
        {uniqueBadges.map((b) => (
          <div key={b.id} className="flex items-center justify-center gap-2 text-center text-navy">
            <BadgeCheck className="h-5 w-5 shrink-0 text-gold" />
            <span className="text-xs font-medium md:text-sm">
              {b.title}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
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
    <section className="container-page pb-20">
      <Reveal>
        <div className="text-center text-sm font-medium text-muted-foreground">
          Our Recruiters
        </div>
        <RecruitersMarquee recruiters={recruiters} />
      </Reveal>
    </section>
  );
}
