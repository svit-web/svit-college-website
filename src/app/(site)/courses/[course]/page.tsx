import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHero } from "@/components/site-next/PageHero";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import {
  getAllProgrammes,
  getBranchesByProgrammeCode,
  getProgrammeBySlug,
} from "@/lib/programmes.functions";
import { getAllRecruiters, type Recruiter } from "@/lib/placement.functions";
import { getPublishedAcademicCalendars } from "@/lib/academic-calendars.functions";
import { ArrowRight, CalendarDays, Check, ExternalLink } from "lucide-react";
import { metaDescription } from "@/lib/seo";

// ISR: this page reads from Supabase (not Next's fetch()), so without this
// it re-queries the DB on every single request. Caching the render for 5
// minutes removes that from the hot path; admin writes still show up
// immediately via revalidatePublicSite()'s revalidatePath('/', 'layout')
// (src/app/admin/actions.ts), which invalidates this on-demand regardless
// of the window below. See optimization_plan.md A3/A4.
export const revalidate = 300; // seconds

export async function generateStaticParams() {
  const programmes = await getAllProgrammes().catch(() => []);
  // The [course] segment matches on `code`, not a `slug` field — see
  // getProgrammeBySlug below, which (despite its name) looks up by `code`.
  return programmes.map((p) => ({ course: p.code }));
}

async function loadCourse(slug: string) {
  const programme = await getProgrammeBySlug(slug);
  if (!programme) return null;
  const [branches, recruitersData, allLatestCalendars] = await Promise.all([
    getBranchesByProgrammeCode(programme.code).catch(() => []),
    getAllRecruiters(),
    getPublishedAcademicCalendars({ latestOnly: true }).catch(() => []),
  ]);
  const branchIds = new Set(branches.map((b) => b.id));
  const branchCollegeSlugs = new Set(
    branches.map((b) => b.department?.college_slug).filter((s): s is string => !!s),
  );
  const relevantCalendars = allLatestCalendars.filter(
    (cal) =>
      (cal.course_id !== null && branchIds.has(cal.course_id)) ||
      (cal.course_id === null && cal.college?.slug && branchCollegeSlugs.has(cal.college.slug)),
  );
  return {
    course: programme,
    branches,
    recruiters: recruitersData.map((r: Recruiter) => r.company_name),
    calendars: relevantCalendars,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ course: string }>;
}): Promise<Metadata> {
  const { course: slug } = await params;
  const result = await loadCourse(slug);
  if (!result) return { title: "Course - SVIT Vasad" };
  return {
    title: `${result.course.name} - SVIT Vasad`,
    description:
      metaDescription(result.course.description) ?? `${result.course.name} at SVIT Vasad.`,
    alternates: { canonical: `/courses/${result.course.code}` },
  };
}

export default async function CoursePage({ params }: { params: Promise<{ course: string }> }) {
  const { course: slug } = await params;
  const result = await loadCourse(slug);
  if (!result) notFound();

  const { course, branches, recruiters, calendars } = result;
  const highlights = (course.metadata?.highlights ?? []).filter(Boolean);
  const outcomes = (course.metadata?.outcomes ?? []).filter(Boolean);
  const totalIntake = branches.reduce((sum, branch) => sum + (branch.intake ?? 0), 0);

  return (
    <>
      <PageHero
        title={course.name}
        accent={course.tagline}
        subtitle={course.description}
        crumbs={[
          { label: "Home", to: "/" },
          { label: "Courses", to: "/courses" },
          { label: course.name },
        ]}
      />

      {(highlights.length > 0 || outcomes.length > 0) && (
        <section className="container-page py-20">
          <div className="space-y-14">
            {highlights.length > 0 && (
              <div>
                <SectionHeading eyebrow="Programme Highlights" title="What makes it different" />
                <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {highlights.map((h: string) => (
                    <li
                      key={h}
                      className="flex items-start gap-3 border border-line bg-surface p-4"
                    >
                      <Check className="mt-0.5 h-4 w-4 text-gold shrink-0" />
                      <span className="text-sm">{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {outcomes.length > 0 && (
              <div>
                <SectionHeading eyebrow="Outcomes" title="Learning outcomes" />
                <ul className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2">
                  {outcomes.map((o: string) => (
                    <li key={o} className="flex items-start gap-3">
                      <div className="mt-1.5 h-1.5 w-1.5 rounded-full bg-crimson shrink-0" />
                      <span className="text-sm text-ink-soft">{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {branches.length > 0 && (
        <section className="bg-paper-deep py-16">
          <div className="container-page">
            <SectionHeading
              eyebrow="Specializations"
              title={`Branches under ${course.name}`}
              subtitle={`${branches.length} ${branches.length === 1 ? "branch" : "branches"} offered across our departments.`}
            />
            <div className="mt-8 overflow-x-auto border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="border-b border-line bg-paper-deep text-xs text-navy">
                  <tr>
                    <th className="p-4 text-left">Branch</th>
                    <th className="p-4 text-left">Department</th>
                    <th className="p-4 text-left">Duration</th>
                    <th className="p-4 text-center">Annual Intake</th>
                    <th className="p-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch, i) => (
                    <tr
                      key={branch.id}
                      className={`border-t border-line ${i % 2 === 1 ? "bg-paper-deep" : ""}`}
                    >
                      <td className="p-4 font-medium text-navy">
                        <Link
                          href={`/programs/${branch.id}`}
                          className="hover:text-crimson transition-colors"
                        >
                          {branch.name}
                        </Link>
                      </td>
                      <td className="p-4 text-ink-soft">
                        {branch.department ? (
                          <Link
                            href={`/departments/${branch.department.code}`}
                            className="hover:text-crimson transition-colors"
                          >
                            {branch.department.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-4 text-ink-soft">
                        {branch.duration ??
                          (branch.duration_years ? `${branch.duration_years} Years` : "—")}
                      </td>
                      <td className="p-4 text-center font-medium tabular-nums text-navy">
                        {branch.intake ?? "—"}
                      </td>
                      <td className="p-4 text-right">
                        <Link
                          href={`/programs/${branch.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-navy hover:text-crimson"
                        >
                          View <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {branches.length > 1 && totalIntake > 0 && (
                  <tfoot className="bg-paper-deep">
                    <tr className="border-t border-line">
                      <td colSpan={3} className="p-4 text-xs font-medium text-ink-soft">
                        Total Annual Intake
                      </td>
                      <td className="p-4 text-center font-medium tabular-nums text-navy">
                        {totalIntake}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </section>
      )}

      {calendars.length > 0 && (
        <section className="container-page py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Schedules"
              title="Latest Academic Calendars"
              subtitle={`Published academic calendars relevant to ${course.name}`}
            />
            <Link
              href="/academic-calendar"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-crimson hover:underline"
            >
              All Academic Calendars <ArrowRight className="h-3.5 w-3.5" />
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
                    {cal.course
                      ? `${cal.course.name} (${cal.course.code})`
                      : `${cal.college?.name ?? "College"} (College-wide)`}
                  </p>
                </div>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-navy group-hover:border-navy group-hover:bg-navy group-hover:text-white transition-colors">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="sr-only">Open PDF</span>
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="container-page py-20">
        <SectionHeading center eyebrow="Recruiters" title="Where our graduates go" />
        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          {recruiters.map((r) => (
            <span
              key={r}
              className="font-display text-xl font-medium text-navy/50 hover:text-navy transition-colors"
            >
              {r}
            </span>
          ))}
        </div>
      </section>
    </>
  );
}
