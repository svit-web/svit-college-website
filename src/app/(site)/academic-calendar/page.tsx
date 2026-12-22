import type { Metadata } from "next";
import { PageHero } from "@/components/site-next/PageHero";
import { AcademicCalendarBrowser } from "@/components/site-next/AcademicCalendarBrowser";
import { getPublishedAcademicCalendars } from "@/lib/academic-calendars.functions";

export const revalidate = 300; // seconds — also revalidated on demand via revalidatePublicSite()

export const metadata: Metadata = {
  title: "Academic Calendar - SVIT Vasad",
  description:
    "Download the latest college-wise and course-wise Academic Calendar PDFs for SVIT Vasad constituent institutes.",
  alternates: { canonical: "/academic-calendar" },
};

export default async function AcademicCalendarPage() {
  const calendars = await getPublishedAcademicCalendars().catch(() => []);

  return (
    <>
      <PageHero
        title="Academic"
        accent="Calendar"
        subtitle="Term schedules, examination windows, holidays and important academic dates across our constituent colleges and courses."
        crumbs={[
          { label: "Home", to: "/" },
          { label: "Programmes", to: "/courses" },
          { label: "Academic Calendar" },
        ]}
      />

      <section className="container-page py-16">
        <AcademicCalendarBrowser calendars={calendars} />
      </section>
    </>
  );
}
