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

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="border border-line bg-surface overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-paper-deep px-5 py-3 text-xs font-medium text-navy">
                <ShieldCheck className="h-4 w-4" /> Recognitions
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {accreditations.map((acc) => (
                    <tr key={acc.id} className="border-t border-line first:border-t-0">
                      <td className="px-4 py-3 text-navy">
                        {acc.accreditation_body || `${acc.organization} (${acc.value})`}
                        {acc.document_url && (
                          <a
                            href={acc.document_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 flex w-fit items-center gap-1.5 py-1 text-xs font-medium text-ink-soft hover:text-crimson"
                          >
                            <FileText className="h-3.5 w-3.5" /> View document (PDF)
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-medium text-crimson">
                        {acc.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              {accreditations
                .filter((acc) => acc.description)
                .slice(0, 3)
                .map((acc) => (
                  <div key={acc.id} className="border border-line bg-surface p-5">
                    <div className="text-xs font-medium uppercase tracking-wider text-crimson">
                      {acc.organization}
                    </div>
                    <p className="mt-2 text-justify text-sm text-ink-soft leading-relaxed">
                      {acc.description}
                    </p>
                  </div>
                ))}
            </div>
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
