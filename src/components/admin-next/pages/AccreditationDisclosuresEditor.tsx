"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { AlertTriangle, FileText, Link2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { MetadataEditor, type MetadataEditorGroup } from "@/components/admin-next/MetadataEditor";
import type { AdminUser } from "@/app/lib/auth/admin";
import { validateAboutPageMetadata } from "@/lib/page-metadata-validation";
import { RELATED_DOC_LABEL_KEY, getMappedRelatedDocLabel } from "@/lib/accreditation-anchors";
import type { Json } from "@/integrations/supabase/types";

const DISCLOSURES_GROUPS: MetadataEditorGroup[] = [
  {
    title: "Academic Regulations, Disclosures & Documents",
    description:
      "Academic regulations (GTU), mandatory disclosure, code of conduct and related documents shown on /about/accreditation.",
    keys: ["accreditation"],
    // Legacy keys no longer rendered on /about/accreditation (Recognitions now comes from public.accreditations).
    hiddenFields: ["nbaText", "nirfText", "aicteText", "recognitions"],
  },
];

interface AboutPageRow {
  id: string;
  slug: string;
  status: string;
  metadata: Record<string, unknown> | null;
}

interface AccreditationRow {
  id: string;
  organization: string;
  accreditation_body: string | null;
  value: string;
  metadata: Record<string, unknown> | null;
}

function readRelatedDocLabels(accreditation: Record<string, unknown> | string): string[] {
  if (typeof accreditation === "string") return [];
  const list = accreditation.relatedDocuments;
  if (!Array.isArray(list)) return [];
  const labels: string[] = [];
  for (const item of list) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const label = (item as Record<string, unknown>).label;
      if (typeof label === "string" && label.trim() && !labels.includes(label.trim())) {
        labels.push(label.trim());
      }
    }
  }
  return labels;
}

export function AccreditationDisclosuresEditor({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<AboutPageRow | null>(null);
  const [accreditation, setAccreditation] = useState<Record<string, unknown> | string>({});
  const [accRows, setAccRows] = useState<AccreditationRow[]>([]);
  const [docLinks, setDocLinks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savingLinks, setSavingLinks] = useState(false);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    setLoading(true);
    try {
      const [{ data, error }, { data: accData, error: accError }] = await Promise.all([
        supabase
          .from("pages")
          .select("id, slug, status, metadata")
          .eq("slug", "about")
          .maybeSingle(),
        supabase
          .from("accreditations")
          .select("id, organization, accreditation_body, value, metadata")
          .is("deleted_at", null)
          .order("organization", { ascending: true }),
      ]);
      if (error) throw error;
      if (accError) throw accError;
      const typed = data as AboutPageRow | null;
      setRow(typed);
      const raw = typed?.metadata?.accreditation;
      setAccreditation(
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? (raw as Record<string, unknown>)
          : {},
      );
      const rows = (accData ?? []) as AccreditationRow[];
      setAccRows(rows);
      setDocLinks(
        Object.fromEntries(rows.map((r) => [r.id, getMappedRelatedDocLabel(r.metadata)])),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to load disclosures: ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveLinks() {
    setSavingLinks(true);
    try {
      const changed = accRows.filter(
        (r) => (docLinks[r.id] ?? "") !== getMappedRelatedDocLabel(r.metadata),
      );
      if (changed.length === 0) {
        toast.info("No link changes to save.");
        return;
      }

      for (const r of changed) {
        const nextMeta: Record<string, unknown> = {
          ...(r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
            ? r.metadata
            : {}),
        };
        const selected = (docLinks[r.id] ?? "").trim();
        if (selected) {
          nextMeta[RELATED_DOC_LABEL_KEY] = selected;
        } else {
          delete nextMeta[RELATED_DOC_LABEL_KEY];
        }

        const { error } = await supabase
          .from("accreditations")
          .update({ metadata: nextMeta as Json, updated_by: admin.id })
          .eq("id", r.id);
        if (error) throw error;
      }

      toast.success("Recognition document links saved!");
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to save links: ${msg}`);
    } finally {
      setSavingLinks(false);
    }
  }

  async function handleSave() {
    if (!row) return;
    if (typeof accreditation === "string") {
      toast.error("The JSON view has invalid JSON — fix the highlighted error before saving.");
      return;
    }

    const baseMetadata =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? row.metadata
        : {};
    const nextMetadata = { ...baseMetadata, accreditation };
    const validationError = validateAboutPageMetadata(nextMetadata);
    if (validationError) {
      toast.error(`Invalid content — ${validationError}`);
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("pages")
        .update({
          metadata: nextMetadata as never,
          updated_by: admin.id,
        })
        .eq("id", row.id);
      if (error) throw error;

      // Best-effort audit trail, same as AdminPageEditor.
      try {
        await supabase.from("audit_logs").insert({
          user_id: admin.id,
          action: "UPDATE",
          table_name: "pages",
          record_id: row.id,
          old_values: baseMetadata as never,
          new_values: nextMetadata as never,
        });
      } catch (err) {
        console.error("Failed to write to audit_logs:", err);
      }

      toast.success("Disclosures saved!");
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Save failed: ${msg}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 border-t border-slate-200 pt-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-navy">
            <FileText className="h-5 w-5 text-crimson" />
            Accreditation &amp; Disclosures
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Managed alongside the recognitions table above and shown below it on{" "}
            <code className="rounded bg-slate-100 px-1 font-mono text-xs">
              /about/accreditation
            </code>
            .
          </p>
        </div>

        {row && (
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase ${
                row.status === "published"
                  ? "border-emerald-300 bg-emerald-100 text-emerald-700"
                  : "border-amber-300 bg-amber-100 text-amber-700"
              }`}
            >
              {row.status}
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 rounded bg-crimson px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-crimson/20 hover:bg-crimson/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Disclosures
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex h-32 items-center justify-center rounded-lg border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-crimson" />
        </div>
      ) : !row ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm text-slate-600">
            No <code className="rounded bg-slate-100 px-1 font-mono text-xs">about</code> row found
            in the <code className="rounded bg-slate-100 px-1 font-mono text-xs">pages</code> table.
          </p>
        </div>
      ) : (
        <MetadataEditor
          value={
            (typeof accreditation === "string"
              ? accreditation
              : { accreditation }) as Parameters<typeof MetadataEditor>[0]["value"]
          }
          onChange={(next) => {
            if (typeof next === "string") {
              setAccreditation(next);
              return;
            }
            const nextObj = next as Record<string, unknown>;
            const inner = nextObj.accreditation;
            setAccreditation(
              inner && typeof inner === "object" && !Array.isArray(inner)
                ? (inner as Record<string, unknown>)
                : nextObj,
            );
          }}
          defaultOpen
          groups={DISCLOSURES_GROUPS}
        />
      )}

      {!loading && accRows.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-navy">
                <Link2 className="h-4 w-4 text-crimson" />
                Recognition → Related Document Links
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Choose which Related Document each recognition row scrolls to when clicked on{" "}
                <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                  /about/accreditation
                </code>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveLinks}
              disabled={savingLinks}
              className="flex items-center gap-1.5 rounded bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
            >
              {savingLinks ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Links
            </button>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {accRows.map((r) => {
              const docLabels = readRelatedDocLabels(accreditation);
              const current = docLinks[r.id] ?? "";
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-navy">
                      {r.accreditation_body || r.organization}
                    </div>
                    <div className="text-[11px] text-slate-500">{r.value}</div>
                  </div>
                  <select
                    value={current}
                    onChange={(e) =>
                      setDocLinks((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    className="w-full max-w-xs rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-navy focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/40"
                  >
                    <option value="">— No link —</option>
                    {docLabels.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                    {current && !docLabels.includes(current) && (
                      <option value={current}>{current} (missing)</option>
                    )}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
