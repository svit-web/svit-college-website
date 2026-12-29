import { facilityHref } from "@/lib/library-paths";
import { clubBlurb } from "@/lib/club-blurb";
import Link from "next/link";
import NextImage from "next/image";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
import type { Department, DeptCourse } from "@/lib/departments.functions";
import type {
  DeptStaffMember,
  DeptAchievement,
  DeptClub,
} from "@/lib/department-content.functions";
import type { FacilityListItem } from "@/lib/facilities.functions";
import type { EntryCardData } from "@/lib/entry";
import { achievementCategoryLabel, achievementDetailHref } from "@/lib/achievements.functions";
import { AchievementsGrid } from "./AchievementsGrid";
import { EntryEventsGrid } from "./EntryEventsGrid";
import type { EntryAlbum } from "@/lib/entry";
import { GraduationCap, Mail } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  department: Department;
  courses?: DeptCourse[];
  staff?: DeptStaffMember[];
  achievements?: DeptAchievement[];
  clubs?: DeptClub[];
  labs?: FacilityListItem[];
  collegeFacilities?: FacilityListItem[];
  labAlbums?: Map<string, EntryAlbum>;
}

const TITLE_PREFIX_REGEX = /^(dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i;
const WHITESPACE_REGEX = /\s+/;

export function initials(name: string): string {
  const clean = name.replace(TITLE_PREFIX_REGEX, "").trim();
  const parts = clean.split(WHITESPACE_REGEX);
  return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase();
}

function AvatarPlaceholder({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg"
      ? "h-24 w-24 text-2xl"
      : size === "sm"
        ? "h-10 w-10 text-xs"
        : "h-16 w-16 text-lg";
  const imgSizes = size === "lg" ? "96px" : size === "sm" ? "40px" : "64px";

  if (src) {
    return (
      <div className={cn("relative shrink-0 overflow-hidden rounded-full border border-line", dim)}>
        <NextImage src={src} alt={name} fill sizes={imgSizes} className="object-cover object-top" />
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-line bg-paper-deep font-display font-medium text-navy",
        dim,
      )}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

export function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

const DEGREE_LABEL: Record<string, string> = {
  undergraduate: "UG",
  graduate: "PG",
  certificate: "Diploma",
  "Minor/Hons.": "Minor/Hons.",
};

// -------- About + Programs --------
export function DeptAboutView({ department, courses = [] }: Props) {
  // Admin edits the real columns (about/vision/mission/…); the metadata keys
  // are the pre-20260917 location, kept as fallback for departments whose
  // content was never migrated out of metadata.
  const m = department.metadata;
  const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? v : undefined);
  const aboutText = department.about ?? text(m.about) ?? text(m.description);
  const vision = department.vision ?? text(m.vision);
  const mission: unknown = department.mission ?? m.mission;
  const missionLines = Array.isArray(mission)
    ? mission.map(text).filter((l) => l !== undefined)
    : text(mission) !== undefined
      ? [text(mission)]
      : [];
  const intakeUg = department.intake_ug ?? text(m.intake_ug);
  const intakePg = department.intake_pg ?? text(m.intake_pg);
  const established = department.established_year ?? text(m.established);
  const mainCourses = courses.filter((c) => c.degree_level !== "Minor/Hons.");
  const minorCourses = courses.filter((c) => c.degree_level === "Minor/Hons.");

  return (
    <div className="space-y-12">
      <section>
        <SectionHeading eyebrow="About Us" title={`About the Department of ${department.name}`} />
        <div className="mt-6 space-y-6">
          <Reveal>
            <p className="text-justify text-base leading-relaxed text-ink">
              {aboutText ??
                `The Department of ${department.name} is committed to delivering quality education, cultivating research aptitude and preparing students for meaningful careers in industry and academia.`}
            </p>
          </Reveal>
          {(vision || missionLines.length > 0) && (
            <div className="grid border-t border-l border-line sm:grid-cols-2">
              {vision && (
                <div className="border-r border-b border-line bg-paper-deep p-5 md:p-6">
                  <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
                    Vision
                  </div>
                  <p className="mt-2 text-justify text-sm leading-relaxed text-ink">{vision}</p>
                </div>
              )}
              {missionLines.length > 0 && (
                <div className="border-r border-b border-line bg-paper-deep p-5 md:p-6">
                  <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
                    Mission
                  </div>
                  {missionLines.length === 1 ? (
                    <p className="mt-2 text-justify text-sm leading-relaxed text-ink">
                      {missionLines[0]}
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink list-disc list-inside">
                      {missionLines.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          {(intakeUg || intakePg || established) && (
            <div className="grid auto-cols-fr grid-flow-col divide-x divide-line border-y border-line">
              {intakeUg && (
                <div className="px-3 py-5 text-center">
                  <div className="font-display tabular-nums text-2xl font-medium text-navy md:text-3xl">
                    {intakeUg}
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink-mute">UG Intake</div>
                </div>
              )}
              {intakePg && (
                <div className="px-3 py-5 text-center">
                  <div className="font-display tabular-nums text-2xl font-medium text-navy md:text-3xl">
                    {intakePg}
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink-mute">PG Intake</div>
                </div>
              )}
              {established && (
                <div className="px-3 py-5 text-center">
                  <div className="font-display tabular-nums text-2xl font-medium text-navy md:text-3xl">
                    {established}
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink-mute">Established</div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="Programs" title="Programs Offered" />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {mainCourses.map((c, i) => (
            <Reveal key={c.id} delay={i * 0.04}>
              <Link
                href={`/programs/${c.id}`}
                className="group flex h-full flex-col border border-line bg-surface p-6 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-navy hover:bg-paper-deep active:border-navy active:bg-paper-deep"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-[6px] border border-navy/30 px-3 py-1 text-xs font-medium text-navy">
                    {DEGREE_LABEL[c.degree_level] ?? c.degree_level}
                  </span>
                  {c.year_started && (
                    <span className="text-xs font-medium text-ink-soft">
                      Since {c.year_started}
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-lg font-medium leading-snug text-navy">
                  {c.short_name ?? c.name}
                </h3>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-ink-soft">Intake</dt>
                    <dd className="font-medium text-navy">{c.intake ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Duration</dt>
                    <dd className="font-medium text-navy">
                      {c.duration_years ? `${c.duration_years} yrs` : "—"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-auto pt-4 text-xs font-medium text-navy transition-colors group-hover:text-crimson">
                  View program →
                </div>
              </Link>
            </Reveal>
          ))}
          {mainCourses.length === 0 && (
            <p className="text-sm text-ink-soft col-span-full">
              Program details will be published soon.
            </p>
          )}
        </div>
      </section>

      {minorCourses.length > 0 && (
        <section>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
              Add-On Specializations
            </div>
            <h3 className="mt-1 font-display text-lg font-medium text-navy md:text-xl">
              Minor / Honours Courses
            </h3>
          </div>
          <ul className="mt-4 flex flex-wrap gap-2.5">
            {minorCourses.map((c) => (
              <li
                key={c.id}
                className="inline-flex items-center gap-2 rounded-full border border-navy/20 bg-surface px-4 py-2 text-sm font-medium text-navy"
              >
                <GraduationCap className="h-4 w-4 text-crimson" />
                {c.short_name ?? c.name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// -------- Staff --------
export function StaffCard({
  member,
  featured = false,
}: {
  member: DeptStaffMember;
  featured?: boolean;
}) {
  const linked = !!member.employeeCode;
  const cardClass = cn(
    "group flex gap-5 border",
    featured
      ? "items-center border-line-strong bg-paper-deep p-6"
      : "items-start border-line bg-surface p-4",
    linked &&
      "transition-colors duration-300 hover:border-navy hover:bg-paper-deep active:border-navy active:bg-paper-deep",
  );

  const inner = (
    <>
      {/* Photo */}
      <div className="shrink-0">
        {member.avatarUrl ? (
          <div className={cn("relative border border-line", featured ? "h-36 w-28" : "h-28 w-22")}>
            <NextImage
              src={member.avatarUrl}
              alt={member.name}
              fill
              sizes="150px"
              className="object-cover object-top"
            />
          </div>
        ) : (
          <div
            className={cn(
              "flex items-center justify-center border border-line bg-paper-deep font-display font-medium text-navy",
              featured ? "h-36 w-28 text-3xl" : "h-28 w-22 text-2xl",
            )}
          >
            {initials(member.name)}
          </div>
        )}
      </div>

      {/* Details */}
      <div className="min-w-0 flex-1 py-1">
        {featured && (
          <div className="mb-2 inline-flex items-center rounded-[6px] border border-crimson/30 px-3 py-0.5 text-xs font-semibold text-crimson">
            Head of Department
          </div>
        )}
        <h3
          className={cn(
            "font-display font-medium leading-tight text-navy",
            featured ? "text-xl" : "text-base",
          )}
        >
          {member.name}
        </h3>
        {member.designation && (
          <div className="mt-1 text-sm font-medium text-crimson">{member.designation}</div>
        )}
        {(!!member.industryYears || !!member.teachingYears) && (
          <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-ink-soft">
            {!!member.industryYears && (
              <span>
                <span className="font-medium text-navy">{member.industryYears}</span> yrs industry
              </span>
            )}
            {!!member.teachingYears && (
              <span>
                <span className="font-medium text-navy">{member.teachingYears}</span> yrs teaching
              </span>
            )}
          </div>
        )}
        {member.email && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-ink-soft">
            <Mail className="h-3.5 w-3.5 shrink-0 text-ink-mute" />
            <span className="truncate">{member.email}</span>
          </div>
        )}
        {member.employeeCode && (
          <div className="mt-3 text-xs font-medium text-navy transition-colors group-hover:text-crimson">
            View full profile →
          </div>
        )}
      </div>
    </>
  );

  if (member.employeeCode) {
    return (
      <Link href={`/staff/${member.employeeCode}`} className={cardClass}>
        {inner}
      </Link>
    );
  }
  return <div className={cardClass}>{inner}</div>;
}

export function DeptStaffView({ staff = [] }: Props) {
  const heads = staff.filter((s) => s.rankGroup === "HOD");
  const faculty = staff.filter((s) => s.rankGroup === "Faculty");
  const support = staff.filter((s) => s.rankGroup === "Support");

  return (
    <div>
      <SectionHeading
        eyebrow="Staff"
        title="Meet the Team"
        subtitle="Faculty and support staff who lead teaching, research and lab operations. Data sourced from the official employee register."
      />

      {heads.length > 0 && (
        <div className="mt-8 max-w-xl space-y-4">
          {heads.map((m) => (
            <StaffCard key={m.id} member={m} featured />
          ))}
        </div>
      )}

      {faculty.length > 0 && (
        <div className="mt-10">
          <h3 className="mb-4 text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
            Faculty ({faculty.length})
          </h3>
          {/* minmax(0,1fr): truncated emails must not widen the track past the screen. */}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            {faculty.map((m, i) => (
              <Reveal key={m.id} delay={i * 0.03}>
                <StaffCard member={m} />
              </Reveal>
            ))}
          </div>
        </div>
      )}

      {support.length > 0 && (
        <div className="mt-12">
          <h3 className="mb-4 text-xs font-medium text-ink-mute">
            Support Staff ({support.length})
          </h3>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {support.map((m) => (
              <li key={m.id} className="flex items-center gap-3 border border-line bg-surface p-3">
                <AvatarPlaceholder name={m.name} src={m.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-navy">{m.name}</div>
                  <div className="truncate text-xs text-ink-soft">{m.designation}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {staff.length === 0 && (
        <p className="mt-10 text-center text-ink-soft">Staff information will be published soon.</p>
      )}
    </div>
  );
}

// -------- Achievements & Clubs --------
const COLLEGE_WIDE_LABEL = "College-wide";

function toAchievementCard(a: DeptAchievement): EntryCardData {
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    subtitle: [
      a.collegeWide && COLLEGE_WIDE_LABEL,
      achievementCategoryLabel(a.category),
      formatDate(a.date),
    ]
      .filter(Boolean)
      .join(" · "),
    description: a.description,
    cardPhotoUrl: a.cardPhotoUrl,
    hasDetailPage: a.hasDetailPage,
    detailHref: a.hasDetailPage ? achievementDetailHref(a.slug) : null,
    album: a.album,
  };
}

export function DeptAchievementsView({ achievements = [], clubs = [] }: Props) {
  // Newest first, the department's own ahead of the college's.
  const sorted = [...achievements].sort(
    (a, b) => Number(!!a.collegeWide) - Number(!!b.collegeWide) || (a.date < b.date ? 1 : -1),
  );
  return (
    <div>
      <div className="mt-8 grid gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h3 className="mb-4 text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
            Achievements
          </h3>
          {sorted.length === 0 ? (
            <p className="text-sm text-ink-soft">No achievements published yet.</p>
          ) : (
            <AchievementsGrid entries={sorted.map(toAchievementCard)} />
          )}
        </div>

        <div>
          <h3 className="mb-4 text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
            Clubs
          </h3>
          {clubs.length === 0 ? (
            <p className="text-sm text-ink-soft">No clubs listed yet.</p>
          ) : (
            <ul className="space-y-3">
              {clubs.map((c) => {
                // Clubs without their own page (has_detail_page off) must not
                // link to /campus-life/clubs/[slug] — that route 404s for them.
                const blurb = clubBlurb(c);
                const body = (
                  <>
                    <div className="flex items-center gap-3">
                      {c.logoUrl ? (
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden border border-line bg-surface p-1">
                          <NextImage
                            src={c.logoUrl}
                            alt=""
                            fill
                            sizes="40px"
                            className="object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-line bg-paper-deep text-navy">
                          <GraduationCap className="h-5 w-5" />
                        </div>
                      )}
                      <div className="font-display font-medium text-navy">{c.name}</div>
                    </div>
                    {blurb.text && (
                      <p
                        className={`mt-2 text-justify text-xs text-ink-soft leading-relaxed ${blurb.isFallback ? "line-clamp-2" : ""}`}
                      >
                        {blurb.text}
                      </p>
                    )}
                  </>
                );
                const cardClass =
                  "group block border border-line bg-surface p-4 transition-colors duration-300";
                return (
                  <li key={c.id}>
                    {c.hasDetailPage ? (
                      <Link
                        href={`/campus-life/clubs/${c.slug}`}
                        className={`${cardClass} hover:border-navy hover:bg-paper-deep active:border-navy active:bg-paper-deep`}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className={cardClass}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// -------- Labs & Facilities --------
function toLabCard(
  lab: FacilityListItem,
  deptCode: string,
  album: EntryAlbum | null,
): EntryCardData {
  return {
    id: lab.id,
    slug: lab.slug,
    title: lab.name,
    subtitle: lab.accent_color,
    description: lab.description,
    cardPhotoUrl: album?.coverUrl ?? null,
    hasDetailPage: lab.has_detail_page && !!lab.slug,
    detailHref:
      lab.has_detail_page && lab.slug ? `/departments/${deptCode}/labs/${lab.slug}` : null,
    album,
  };
}

function toCollegeFacilityCard(
  facility: FacilityListItem,
  album: EntryAlbum | null,
): EntryCardData {
  return {
    id: facility.id,
    slug: facility.slug,
    title: facility.name,
    subtitle: COLLEGE_WIDE_LABEL,
    description: facility.description,
    cardPhotoUrl: album?.coverUrl ?? null,
    hasDetailPage: facility.has_detail_page,
    detailHref: facility.has_detail_page ? facilityHref(facility.slug) : null,
    album,
  };
}

export function DeptLabsView({ department, labs = [], collegeFacilities = [], labAlbums }: Props) {
  const albumFor = (f: FacilityListItem) =>
    f.album_id ? (labAlbums?.get(f.album_id) ?? null) : null;

  return (
    <div>
      <SectionHeading eyebrow="Labs & Facilities" title="Our Laboratories" />
      {labs.length > 0 ? (
        <EntryEventsGrid
          entries={labs.map((lab) => toLabCard(lab, department.code, albumFor(lab)))}
        />
      ) : (
        <p className="mt-10 text-center text-ink-soft">Lab information will be published soon.</p>
      )}
      {collegeFacilities.length > 0 && (
        <div className="mt-14">
          <SectionHeading eyebrow="College-wide" title="College Facilities" />
          <EntryEventsGrid
            entries={collegeFacilities.map((f) => toCollegeFacilityCard(f, albumFor(f)))}
          />
        </div>
      )}
    </div>
  );
}
