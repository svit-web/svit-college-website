"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { AlertTriangle, FileText, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { MetadataEditor, type MetadataEditorGroup } from "@/components/admin-next/MetadataEditor";
import type { AdminUser } from "@/app/lib/auth/admin";
import { validateAboutPageMetadata } from "@/lib/page-metadata-validation";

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

export function AccreditationDisclosuresEditor({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<AboutPageRow | null>(null);
  const [accreditation, setAccreditation] = useState<Record<string, unknown> | string>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("pages")
        .select("id, slug, status, metadata")
        .eq("slug", "about")
        .maybeSingle();
      if (error) throw error;
      const typed = data as AboutPageRow | null;
      setRow(typed);
      const raw = typed?.metadata?.accreditation;
      setAccreditation(
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? (raw as Record<string, unknown>)
          : {},
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to load disclosures: ${msg}`);
    } finally {
      setLoading(false);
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
    </section>
  );
}
