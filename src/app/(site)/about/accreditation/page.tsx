import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { ArrowRight, ShieldCheck, FileText, ExternalLink } from "lucide-react";
import { getAboutPage } from "@/lib/pages.functions";
import { getAllAccreditations } from "@/lib/accreditations.functions";
import { getAllMOUs } from "@/lib/mous.functions";

export const metadata: Metadata = {
  title: "AICTE & Accreditation - SVIT Vasad",
  description:
    "SVIT Vasad's accreditations, approvals, academic regulations, mandatory disclosures and industry MOUs.",
  alternates: { canonical: "/about/accreditation" },
};

export default async function AccreditationPage() {
  const [aboutPage, accreditations, mous] = await Promise.all([
    getAboutPage().catch(() => null),
    getAllAccreditations().catch(() => []),
    getAllMOUs().catch(() => []),
  ]);
  const c = aboutPage;

  return (
    <>
      <section className="bg-paper-deep py-16 md:py-20">
        <div className="container-page">
          <SectionHeading
            eyebrow="Standards & Compliance"
            title="AICTE & Accreditation"
            variant="eyebrow"
          />

          <div className="mt-10 overflow-hidden border border-line bg-surface">
            <div className="flex items-center gap-2 border-b border-line bg-paper-deep px-5 py-3 text-xs font-medium text-navy">
              <ShieldCheck className="h-4 w-4" /> Recognitions
            </div>
            <ul className="divide-y divide-line">
              {accreditations.map((acc) => (
                <li key={acc.id} className="px-5 py-4 md:px-6 md:py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-medium text-navy md:text-base">
                      {acc.accreditation_body || `${acc.organization} (${acc.value})`}
                    </h3>
                    <span className="text-xs font-medium text-crimson">{acc.value}</span>
                  </div>
                  {acc.description && (
                    <p className="mt-2 text-justify text-sm leading-relaxed text-ink-soft">
                      {acc.description}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="border border-line bg-surface p-6">
              <div className="text-xs font-medium uppercase tracking-wider text-crimson">
                Academic Regulations (GTU)
              </div>
              <p className="mt-2 text-justify text-sm text-ink-soft leading-relaxed">
                {c?.accreditation?.academicRegulationsText}
              </p>
              <ul className="mt-4 space-y-2">
                {(c?.accreditation?.regulationPoints ?? []).map((p, i) => (
                  <li key={i} className="flex gap-2 text-sm text-navy">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border border-line bg-surface p-6">
              <div className="text-xs font-medium uppercase tracking-wider text-crimson">
                Mandatory Disclosure &amp; Code of Conduct
              </div>
              <p className="mt-2 text-justify text-sm text-ink-soft leading-relaxed">
                {c?.accreditation?.mandatoryDisclosureText}
              </p>
              <ul className="mt-4 space-y-2">
                {(c?.accreditation?.codeOfConductPoints ?? []).map((p, i) => (
                  <li key={i} className="flex gap-2 text-sm text-navy">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Related documents */}
          <div className="mt-8">
            <h3 className="text-sm font-medium text-navy">Related Documents</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(c?.accreditation?.relatedDocuments ?? []).map((d) => (
                <li key={d.label}>
                  <a
                    href={d.fileUrl}
                    className="group flex items-center justify-between gap-3 border border-line bg-surface p-4 hover:border-navy transition-colors"
                  >
                    <span className="flex items-center gap-3 text-sm font-medium text-navy">
                      <FileText className="h-4 w-4 text-gold" />
                      {d.label}
                    </span>
                    <ExternalLink className="h-4 w-4 text-ink-soft group-hover:text-crimson" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* The full list lives with Placement; reviewers still get here from this page. */}
      <section className="py-16 md:py-20">
        <div className="container-page">
          <SectionHeading
            eyebrow="Industry Partnerships"
            title="Memoranda of Understanding"
            variant="eyebrow"
          />
          <p className="mt-4 max-w-3xl text-ink-soft">
            SVIT has signed {mous.length > 0 ? `${mous.length} ` : ""}MOUs with leading industries
            and organizations to provide students with internships, expert lectures, and hands-on
            training opportunities.
          </p>
          <Link
            href="/placement/mous"
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-crimson hover:underline"
          >
            View all MoUs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
