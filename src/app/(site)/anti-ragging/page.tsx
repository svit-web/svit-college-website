import type { Metadata } from "next";
import { PageHero } from "@/components/site-next/PageHero";
import { AlertTriangle, Mail, Phone } from "lucide-react";
import { pillOutline, pillPrimary } from "@/components/site-next/site-styles";
import { getMiscSettings } from "@/lib/site-settings.functions";

export const metadata: Metadata = {
  title: "Anti-Ragging - SVIT Vasad",
  description:
    "SVIT Vasad maintains a strict anti-ragging policy in compliance with UGC regulations.",
  alternates: { canonical: "/anti-ragging" },
};

export default async function AntiRagging() {
  const misc = await getMiscSettings().catch(() => null);
  const antiraggingEmail = misc?.antiragging_email ?? "antiragging@svitvasad.ac.in";
  const ugcHelpline = misc?.ugc_helpline ?? "1800-180-5522";
  return (
    <>
      <PageHero
        title="Anti-Ragging"
        accent="Zero Tolerance"
        subtitle="SVIT Vasad maintains a strict anti-ragging policy in compliance with UGC regulations."
        crumbs={[{ label: "Home", to: "/" }, { label: "Anti-Ragging" }]}
      />

      <section className="container-page py-20">
        <div className="max-w-3xl">
          <div className="flex items-start gap-3 border border-crimson/20 bg-crimson/5 p-6">
            <AlertTriangle className="h-6 w-6 text-crimson shrink-0" />
            <div>
              <h3 className="font-display font-medium text-crimson">
                Ragging is a criminal offence
              </h3>
              <p className="mt-1 text-sm text-justify">
                Any act of physical or mental abuse, targeted at another student, is punishable
                under Indian law and SVIT's Code of Conduct.
              </p>
            </div>
          </div>

          <h2 className="mt-10 font-display text-2xl font-medium text-navy">Our Policy</h2>
          <ul className="mt-4 space-y-3 text-sm text-ink-soft leading-relaxed">
            <li>• 24×7 anti-ragging monitoring across classrooms and campus areas.</li>
            <li>
              • Every student signs an anti-ragging undertaking at the start of the academic year.
            </li>
            <li>
              • Confidential complaints handled by the Anti-Ragging Committee within 48 hours.
            </li>
            <li>• Penalties range from suspension to police FIR.</li>
          </ul>

          <div className="mt-12 border border-line bg-paper-deep p-6 md:p-8">
            <h3 className="font-display text-xl font-medium text-navy">Report Ragging</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Reach out anonymously or with full details. All complaints are kept strictly
              confidential.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={`tel:${ugcHelpline}`}
                className={`max-w-full whitespace-normal text-left ${pillOutline}`}
              >
                <Phone className="h-4 w-4 shrink-0" /> UGC Anti-Ragging Helpline: {ugcHelpline}
              </a>
              <a
                href={`mailto:${antiraggingEmail}`}
                className={`max-w-full whitespace-normal text-left ${pillOutline}`}
              >
                <Mail className="h-4 w-4 shrink-0" /> {antiraggingEmail}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
