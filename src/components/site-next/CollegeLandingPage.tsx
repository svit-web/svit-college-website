import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, FileText, Quote } from "lucide-react";
import type { AcademicCalendar } from "@/lib/academic-calendars.functions";
import {
  heroTextVars,
  HOMEPAGE_ROTATE_MS,
  DEFAULT_HERO_APPEARANCE,
  type HeroAppearance,
} from "@/lib/theme";
import { sectionSpacing } from "@/components/site-next/site-styles";
import { Reveal } from "@/components/site-next/Reveal";
import { HeroPhotoLayer } from "@/components/site-next/HeroPhotoLayer";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { TrustBand } from "@/components/site-next/TrustBand";
import { StatsBentoGrid } from "@/components/site-next/StatsBentoGrid";
import { WhyChooseGrid } from "@/components/site-next/WhyChooseGrid";
import { DeptBranchCard } from "@/components/site-next/DeptBranchCard";
import { RecruitersMarquee } from "@/components/site-next/RecruitersMarquee";
import type { RecruiterRow } from "@/lib/homepage";

export interface CollegeDept {
  id: string;
  name: string;
  code: string;
  logo_url?: string | null;
  metadata: { degree_type?: string | null; [key: string]: unknown };
}

export interface College {
  id: string;
  name: string;
  shortCode: string;
  tagline: string;
  logo: string;
  route: string;
  hero: { kicker: string; subhead: string; photos: string[] };
  visionMission: { vision: string; missionPoints: string[] } | null;
  stats: { value: string; label: string }[] | null;
  whyChoose: { title: string; desc: string; icon: string }[] | null;
  trustBadges: { label: string; icon: string }[];
  principal: { name: string; title: string; message: string; photoUrl: string | null } | null;
  recruiters: RecruiterRow[];
  departments: CollegeDept[];
  academicCalendars?: AcademicCalendar[];
}

const events: { title: string; tag: string; date: string }[] = [];

/**
 * Shared landing page template for every college under the SVIT Group.
 * Reuses the exact section order, components, and design tokens from the
 * homepage — only text/logo/links change per college.
 */
export function CollegeLandingPage({
  college,
  appearance,
}: {
  college: College;
  appearance: HeroAppearance | null;
  ctaLabel?: string;
}) {
  const displayStats = college.stats ?? [];
  const displayWhy = college.whyChoose ?? [];
  const displayRecruiters = college.recruiters;

  return (
    <>
      <Hero college={college} appearance={appearance ?? DEFAULT_HERO_APPEARANCE} />
      <StatsStrip data={displayStats} />
      <ProgramsSection college={college} />
      <AcademicCalendarsSection
        college={college}
        calendars={college.academicCalendars ?? []}
      />
      <VisionMissionSection college={college} />
      <TrustBand items={college.trustBadges} />
      <WhySection college={college} data={displayWhy} />
      <PrincipalSection college={college} />
      <Events />
      <RecruitersStrip data={displayRecruiters} />
    </>
  );
}

// Photo hero in the homepage style: full-bleed college photo slideshow (Photo
// Visibility, overlay tint and whole-photo Background Blur apply; several
// photos crossfade like the homepage) with the shared paper fade down the left
// for the text. No photo → a plain paper banner.
function Hero({
  college,
  appearance,
}: {
  college: College;
  appearance: HeroAppearance;
}) {
  const photos = college.hero.photos;

  return (
    <section
      className="relative overflow-hidden border-b border-white/10 bg-[#433f5c]"
      style={heroTextVars(appearance)}
    >
      {photos.length > 0 && (
        <div className="absolute inset-0">
          <HeroPhotoLayer
            photos={photos}
            appearance={appearance}
            overlay={false}
            overlayBlur={false}
            rotateMs={appearance.heroSliderEnabled ? HOMEPAGE_ROTATE_MS : undefined}
          />
          <div
            aria-hidden
            className="absolute inset-0 backdrop-blur-[2px]"
            style={{
              WebkitMaskImage: "linear-gradient(90deg, black 0%, black 26%, transparent 52%)",
              maskImage: "linear-gradient(90deg, black 0%, black 26%, transparent 52%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(128deg, rgba(67,63,92,0.78) 0%, rgba(96,118,138,0.42) 34%, rgba(184,140,62,0.22) 64%, rgba(156,75,52,0.16) 100%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(45,42,62,0.68) 0%, rgba(45,42,62,0.34) 36%, rgba(45,42,62,0) 60%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-28 lg:h-36"
            style={{
              background:
                "linear-gradient(180deg, rgba(67,63,92,0.42) 0%, rgba(67,63,92,0) 100%)",
            }}
          />
          {/* Phones: text spans the full width, so deepen the scrim. */}
          <div className="absolute inset-0 bg-[#433f5c]/55 md:hidden" />
        </div>
      )}
      <div className="container-page relative flex min-h-[560px] flex-col justify-end pb-[clamp(2.5rem,6vw,4.5rem)] pt-[clamp(112px,16vh,180px)] lg:min-h-[86vh] lg:pt-[clamp(156px,18vh,188px)]">
        <div className="max-w-[34rem]">
          {college.hero.kicker && (
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#f3d18a]">
              {college.hero.kicker}
            </p>
          )}
          <h1 className="mt-4 text-[clamp(2rem,3.9vw,3.4rem)] font-medium leading-[1.02] tracking-[-0.035em] text-white">
            {college.name} <span className="text-[#f0c27b]">({college.shortCode})</span>
          </h1>
          {college.tagline && (
            <p className="mt-5 font-display text-xl text-white/95 md:text-2xl">
              {college.tagline}
            </p>
          )}
          {college.hero.subhead && (
            <p className="mt-4 max-w-2xl text-[clamp(1rem,1.35vw,1.18rem)] font-medium leading-[1.55] text-white/90">
              {college.hero.subhead}
            </p>
          )}
          <div className="mt-8 flex flex-col gap-[0.7rem] sm:flex-row">
            <a
              href="#programmes"
              className="group inline-flex min-h-11 items-center justify-center gap-2 border border-white bg-white px-6 py-2.5 text-sm font-semibold text-[#433f5c] transition-colors hover:bg-[#faf2ee]"
            >
              Explore Programmes
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function VisionMissionSection({ college }: { college: College }) {
  const vm = college.visionMission;
  if (!vm) return null;
  return (
    <section className="border-y border-line bg-paper-deep">
      <div className={`container-page ${sectionSpacing}`}>
        <SectionHeading
          center
          eyebrow="Our purpose"
          title={`Vision & Mission of ${college.shortCode}`}
        />
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {vm.vision && (
            <Reveal className={vm.missionPoints.length === 0 ? "lg:col-span-2" : undefined}>
              <div className="h-full border border-line bg-surface p-8">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-crimson">
                  Vision
                </div>
                <blockquote className="mt-4 whitespace-pre-line text-justify font-display text-xl leading-snug text-navy md:text-2xl">
                  &quot;{vm.vision}&quot;
                </blockquote>
              </div>
            </Reveal>
          )}
          {vm.missionPoints.length > 0 && (
            <Reveal delay={0.05} className={!vm.vision ? "lg:col-span-2" : undefined}>
              <div className="h-full border border-line bg-surface p-8">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-crimson">
                  Mission
                </div>
                <ol className="mt-4 space-y-3">
                  {vm.missionPoints.map((p, i) => (
                    <li key={i} className="flex gap-3 text-sm leading-relaxed text-ink-soft">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-xs font-medium text-navy">
                        {i + 1}
                      </span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

function StatsStrip({ data }: { data: { value: string; label: string }[] }) {
  return <StatsBentoGrid items={data} className="border-b border-line py-8 md:py-10" />;
}

function ProgramsSection({ college }: { college: College }) {
  const allDepts = college.departments;
  return (
    <section id="programmes" className={`container-page scroll-mt-24 ${sectionSpacing}`}>
      <SectionHeading
        center
        eyebrow="What We Offer"
        title={`Programmes at ${college.shortCode}`}
        subtitle={`Programmes offered under ${college.shortCode}`}
      />
      {/* Joined hairline grid like the homepage's Our Institutes. */}
      <div className="mt-12 grid border-t border-l border-line md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {allDepts.map((dept, i) => (
          <Reveal key={dept.id} delay={i * 0.05} className="border-r border-b border-line">
            <DeptBranchCard
              variant="cell"
              name={dept.name}
              iconUrl={dept.logo_url}
              fallbackLabel={initials(dept.name)}
              href={`/departments/${dept.code}`}
            />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const WHITESPACE_REGEX = /\s+/;
const NON_LETTER_NUMBER_REGEX = /[^\p{L}\p{N}]/gu;

// First letter of the first two words, skipping punctuation ("B.Sc. (IT)" → "BI").
function initials(name: string): string {
  return name
    .split(WHITESPACE_REGEX)
    .map((w) => w.replace(NON_LETTER_NUMBER_REGEX, ""))
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function WhySection({
  college,
  data,
}: {
  college: College;
  data: { title: string; desc: string; icon: string }[];
}) {
  return (
    <WhyChooseGrid
      items={data}
      eyebrow={`Why ${college.shortCode}`}
      title="A Place to Grow, Not Just Study"
      subtitle={`Faculty, infrastructure, research and industry links at ${college.shortCode}`}
    />
  );
}

function PrincipalSection({ college }: { college: College }) {
  const p = college.principal;
  if (!p || !p.message) return null;
  return (
    <section className={`container-page ${sectionSpacing}`}>
      <SectionHeading
        center
        eyebrow={`Guiding ${college.shortCode}`}
        title="Principal's Message"
        variant="eyebrow"
      />
      <div className="mx-auto mt-10 max-w-3xl">
        <div className="flex flex-col gap-6 border border-line bg-surface p-8 sm:flex-row">
          {p.photoUrl && (
            <Image
              src={p.photoUrl}
              alt={p.name}
              width={96}
              height={128}
              className="aspect-[3/4] w-24 shrink-0 self-start border border-line object-cover object-top"
            />
          )}
          <div>
            <div className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-crimson">
              <Quote className="h-4 w-4" /> Principal&rsquo;s Message
            </div>
            <blockquote className="whitespace-pre-line text-justify text-navy leading-relaxed">
              {p.message}
            </blockquote>
            <div className="mt-4 text-sm font-medium text-navy">{p.name}</div>
            {p.title && <div className="text-xs text-ink-soft">{p.title}</div>}
          </div>
        </div>
      </div>
    </section>
  );
}

// `events` is a static placeholder (always empty today) — render nothing rather
// than an "Events & News" heading over a blank list.
function Events() {
  if (events.length === 0) return null;
  return (
    <section className={`container-page ${sectionSpacing}`}>
      <SectionHeading eyebrow="Latest" title="Events & News" variant="eyebrow" />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => (
          <li key={e.title} className="border border-line bg-surface p-5">
            <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
              {e.tag}
            </div>
            <div className="mt-1.5 font-display text-base font-medium text-navy">{e.title}</div>
            <div className="mt-1 text-xs text-ink-mute">{e.date}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecruitersStrip({ data }: { data: RecruiterRow[] }) {
  if (data.length === 0) return null;
  return (
    <section className={`container-page ${sectionSpacing}`}>
      <Reveal>
        <SectionHeading
          center
          eyebrow="Industry Partners"
          title="Our Recruiters"
          subtitle="Leading organizations hiring our graduates"
        />
        <RecruitersMarquee recruiters={data} />
      </Reveal>
    </section>
  );
}

function AcademicCalendarsSection({
  college,
  calendars,
}: {
  college: College;
  calendars: AcademicCalendar[];
}) {
  if (calendars.length === 0) return null;
  return (
    <section className={`container-page ${sectionSpacing}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          eyebrow="Schedules"
          title="Latest Academic Calendars"
          subtitle={`Term & examination schedules for ${college.shortCode}`}
        />
        <Link
          href={`/academic-calendar?college=${encodeURIComponent(college.id)}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-crimson hover:underline"
        >
          View all calendars <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {calendars.map((cal) => (
          <a
            key={cal.id}
            href={cal.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start justify-between gap-4 border border-line bg-surface p-5 transition-colors hover:border-navy/40"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-crimson">
                <CalendarDays className="h-3.5 w-3.5" />
                {cal.academic_year}
                {cal.term ? ` · ${cal.term}` : ""}
              </div>
              <h3 className="font-display text-base font-medium text-navy group-hover:text-crimson transition-colors">
                {cal.title}
              </h3>
              <p className="text-xs text-ink-soft">
                {cal.course ? `${cal.course.name} (${cal.course.code})` : "College-wide Calendar"}
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-navy group-hover:border-navy group-hover:bg-navy group-hover:text-white transition-colors">
              <FileText className="h-3.5 w-3.5" />
              <span className="sr-only">Open PDF</span>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
