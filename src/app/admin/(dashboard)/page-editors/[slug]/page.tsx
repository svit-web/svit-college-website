import { notFound, redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { AdminPageEditor } from "@/components/admin-next/pages/AdminPageEditor";
import type { MetadataEditorGroup } from "@/components/admin-next/MetadataEditor";
import type { PageMetadataValidator } from "@/lib/page-metadata-validation";

interface PageEditorConfig {
  heading: string;
  description: string;
  groups: MetadataEditorGroup[];
  /** Top-level metadata keys hidden from the form view (kept on save). */
  omitKeys?: string[];
  // A key, not the function: functions can't cross the server → client
  // component boundary.
  validator?: PageMetadataValidator;
}

// The `pages` singletons whose metadata IS the public page (ADR 0003). Each
// gets a dedicated, sectioned editor instead of the generic tables screen.
const EDITORS: Record<string, PageEditorConfig> = {
  about: {
    heading: "About Page",
    description:
      "Content for the public About SVIT pages — hero banner, history, vision, mission and leadership messages. Accreditation & Disclosures moved to Accreditations.",
    validator: "about",
    // Top-level sections that are unrendered or edited on dedicated screens
    // ("accreditation" moved to /admin/tables/accreditations).
    omitKeys: ["quickFacts", "coreValues", "facilities", "media", "contact", "accreditation"],
    groups: [
      {
        title: "Hero",
        description: "Opening banner: accent word, title and intro paragraph.",
        keys: ["hero"],
        hiddenFields: ["portraitUrl"],
      },
      {
        title: "History",
        description: "Story intro, milestone timeline and closing text.",
        keys: ["history"],
      },
      { title: "Vision", description: "The vision statement.", keys: ["vision"] },
      { title: "Mission", description: "The mission points list.", keys: ["mission"] },
      // "leadership" is deliberately absent here — AdminPageEditor renders it
      // with the dedicated LeadershipMessagesEditor instead of the generic
      // JSON form, so it's excluded from this group list.
    ],
  },
  admissions: {
    heading: "Admissions Page",
    description: "The how-to-apply steps and FAQs shown on the public Admissions page.",
    validator: "admissions",
    groups: [
      {
        title: "Process Steps",
        description: "The numbered how-to-apply steps (n, title, desc).",
        keys: ["steps"],
      },
      { title: "FAQs", description: "Question & answer pairs (q, a).", keys: ["faqs"] },
    ],
  },
};

export default async function PageEditorRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = EDITORS[slug];
  if (!config) notFound();

  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      `/admin/page-editors/${slug}`,
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  return (
    <AdminPageEditor
      slug={slug}
      heading={config.heading}
      description={config.description}
      groups={config.groups}
      omitKeys={config.omitKeys}
      validator={config.validator}
      admin={admin}
    />
  );
}
