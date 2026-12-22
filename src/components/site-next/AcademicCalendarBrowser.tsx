"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, ExternalLink, FileText, History } from "lucide-react";
import { formatCalendarFileSize, type AcademicCalendar } from "@/lib/academic-calendars.functions";

interface CollegeTab {
  id: string;
  code: string;
  name: string;
  slug: string;
}

export function AcademicCalendarBrowser({ calendars }: { calendars: AcademicCalendar[] }) {
  const [selectedCollegeSlug, setSelectedCollegeSlug] = useState<string>("all");
  const [showArchive, setShowArchive] = useState<boolean>(false);

  // Sync optional ?college=<slug> query param without breaking static ISR hydration
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("college");
    if (param && calendars.some((c) => c.college?.slug === param)) {
      setSelectedCollegeSlug(param);
    }
  }, [calendars]);

  const colleges = useMemo<CollegeTab[]>(() => {
    const seen = new Map<string, CollegeTab & { sortOrder: number }>();
    for (const cal of calendars) {
      if (!cal.college) continue;
      if (!seen.has(cal.college.id)) {
        seen.set(cal.college.id, {
          id: cal.college.id,
          code: cal.college.code,
          name: cal.college.name,
          slug: cal.college.slug,
          sortOrder: cal.college.sort_order ?? 999,
        });
      }
    }
    return Array.from(seen.values()).sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
    );
  }, [calendars]);

  const hasArchived = useMemo(() => calendars.some((c) => !c.is_latest), [calendars]);

  const visibleCalendars = useMemo(() => {
    return calendars.filter((cal) => {
      if (!showArchive && !cal.is_latest) return false;
      if (selectedCollegeSlug !== "all" && cal.college?.slug !== selectedCollegeSlug) {
        return false;
      }
      return true;
    });
  }, [calendars, selectedCollegeSlug, showArchive]);

  // Group visible calendars by college for clear scannability
  const groupedByCollege = useMemo(() => {
    const groups = new Map<
      string,
      {
        collegeId: string;
        collegeName: string;
        collegeCode: string;
        sortOrder: number;
        items: AcademicCalendar[];
      }
    >();

    for (const cal of visibleCalendars) {
      const colId = cal.college_id;
      if (!groups.has(colId)) {
        groups.set(colId, {
          collegeId: colId,
          collegeName: cal.college?.name ?? "College",
          collegeCode: cal.college?.code ?? "",
          sortOrder: cal.college?.sort_order ?? 999,
          items: [],
        });
      }
      groups.get(colId)!.items.push(cal);
    }

    return Array.from(groups.values())
      .sort((a, b) => a.sortOrder - b.sortOrder || a.collegeName.localeCompare(b.collegeName))
      .map((g) => ({
        ...g,
        items: [...g.items].sort((a, b) => {
          if (a.is_latest !== b.is_latest) return a.is_latest ? -1 : 1;
          if (!a.course_id && b.course_id) return -1;
          if (a.course_id && !b.course_id) return 1;
          return (
            b.academic_year.localeCompare(a.academic_year) ||
            (a.course?.name ?? a.title).localeCompare(b.course?.name ?? b.title)
          );
        }),
      }));
  }, [visibleCalendars]);

  if (calendars.length === 0) {
    return (
      <div className="border border-line bg-surface py-20 text-center">
        <CalendarDays className="mx-auto h-12 w-12 text-ink-soft/30 mb-4" />
        <p className="text-base font-medium text-navy">Academic Calendars Coming Soon</p>
        <p className="mt-1 text-sm text-ink-soft">
          College and course academic calendars will be published here once uploaded.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCollegeSlug("all")}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
              selectedCollegeSlug === "all"
                ? "bg-navy text-white"
                : "border border-line bg-surface text-ink-soft hover:border-navy hover:text-navy"
            }`}
          >
            All Colleges
          </button>
          {colleges.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => setSelectedCollegeSlug(col.slug)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                selectedCollegeSlug === col.slug
                  ? "bg-navy text-white"
                  : "border border-line bg-surface text-ink-soft hover:border-navy hover:text-navy"
              }`}
            >
              {col.code}
            </button>
          ))}
        </div>

        {hasArchived && (
          <button
            type="button"
            onClick={() => setShowArchive((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              showArchive
                ? "border-crimson bg-crimson/10 text-crimson"
                : "border-line bg-surface text-ink-soft hover:border-navy hover:text-navy"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {showArchive ? "Showing All (Incl. Previous)" : "Show Previous Years"}
          </button>
        )}
      </div>

      {/* Grouped cards */}
      {groupedByCollege.length === 0 ? (
        <div className="border border-line bg-surface py-16 text-center text-sm text-ink-soft">
          No calendars match the current filter.
        </div>
      ) : (
        <div className="space-y-12">
          {groupedByCollege.map((group) => (
            <section key={group.collegeId} className="space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
                <div>
                  {group.collegeCode && (
                    <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-crimson">
                      {group.collegeCode}
                    </span>
                  )}
                  <h2 className="font-display text-2xl font-medium text-navy">
                    {group.collegeName}
                  </h2>
                </div>
                <span className="text-xs text-ink-soft">
                  {group.items.length} calendar{group.items.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((cal) => {
                  const sizeLabel = formatCalendarFileSize(cal.file_size);
                  return (
                    <div
                      key={cal.id}
                      className="flex flex-col justify-between gap-5 border border-line bg-surface p-6 transition-colors hover:border-navy/40"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-[6px] bg-paper-deep px-2.5 py-1 text-xs font-medium text-navy">
                            {cal.academic_year}
                            {cal.term ? ` · ${cal.term}` : ""}
                          </span>
                          {cal.is_latest && (
                            <span className="rounded-[6px] border border-crimson/20 bg-crimson/10 px-2.5 py-0.5 text-[11px] font-semibold text-crimson">
                              Latest
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="font-display text-lg font-medium leading-snug text-navy">
                            {cal.title}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-ink-soft">
                            {cal.course
                              ? `${cal.course.name} (${cal.course.code})`
                              : "All Courses · College-wide Calendar"}
                          </p>
                        </div>

                        {(cal.effective_from || sizeLabel) && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-mute">
                            {cal.effective_from && (
                              <span>
                                Effective:{" "}
                                {new Date(cal.effective_from).toLocaleDateString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </span>
                            )}
                            {sizeLabel && <span>PDF · {sizeLabel}</span>}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 border-t border-line pt-4">
                        <a
                          href={cal.pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-medium text-white transition hover:bg-navy/90"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View PDF
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                          href={cal.pdf_url}
                          download={cal.file_name || undefined}
                          className="inline-flex items-center justify-center rounded-full border border-line px-3 py-2 text-xs font-medium text-navy transition hover:border-navy hover:bg-paper-deep"
                          title="Download PDF"
                          aria-label={`Download ${cal.title}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
