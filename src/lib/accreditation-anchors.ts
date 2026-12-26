import { toSlug } from "@/lib/code-generator";

/** Metadata key on public.accreditations pointing at a Related Documents item label. */
export const RELATED_DOC_LABEL_KEY = "relatedDocumentLabel";

/** Stable HTML id for a Related Documents card on /about/accreditation. */
export function relatedDocAnchorId(label: string): string {
  return `doc-${toSlug(label) || "item"}`;
}

/** Reads the optional related-document label mapping from an accreditation's metadata. */
export function getMappedRelatedDocLabel(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return "";
  const val = (metadata as Record<string, unknown>)[RELATED_DOC_LABEL_KEY];
  return typeof val === "string" ? val : "";
}
