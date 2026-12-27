"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { MediaUploader } from "./MediaUploader";
import { Globe, Settings2, Image as ImageIcon, Loader2, Sparkles } from "lucide-react";
import { mustChange } from "@/lib/admin-write";
import { errorMessage } from "@/lib/errors";
import type { TablesInsert } from "@/integrations/supabase/types";

const EMPTY_SEO = {
  meta_title: "",
  meta_description: "",
  meta_keywords: "",
  canonical_url: "",
  og_title: "",
  og_description: "",
  og_image_url: "",
  twitter_card: "summary_large_image",
  robots_directives: "index, follow",
};

export type SeoDraft = typeof EMPTY_SEO;

/** Saves the SEO fields of a record. Creates the row when `seoId` is null. Returns its id. */
export async function saveSeo(seoId: string | null, draft: SeoDraft): Promise<string> {
  const payload: TablesInsert<"seo_metadata"> = {
    meta_title: draft.meta_title || null,
    meta_description: draft.meta_description || null,
    meta_keywords: draft.meta_keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean),
    canonical_url: draft.canonical_url || null,
    og_title: draft.og_title || null,
    og_description: draft.og_description || null,
    og_image_url: draft.og_image_url || null,
    twitter_card: draft.twitter_card,
    robots_directives: draft.robots_directives,
    status: "published",
  };
  const table = createClient().from("seo_metadata");
  const [row] = await mustChange(
    seoId ? table.update(payload).eq("id", seoId).select("id") : table.insert(payload).select("id"),
  );
  return row.id;
}

interface SeoEditorProps {
  seoId: string | null;
  // Every edit is handed to the form, which saves it together with the record.
  onDraftChange: (draft: SeoDraft) => void;
}

export function SeoEditor({ seoId, onDraftChange }: SeoEditorProps) {
  const [loading, setLoading] = useState(!!seoId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [formValues, setFormValues] = useState<SeoDraft>(EMPTY_SEO);

  useEffect(() => {
    if (!seoId) return;
    let cancelled = false;
    createClient()
      .from("seo_metadata")
      .select("*")
      .eq("id", seoId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setLoading(false);
        if (error) {
          setLoadError(errorMessage(error));
          return;
        }
        if (!data) return;
        setFormValues({
          meta_title: data.meta_title || "",
          meta_description: data.meta_description || "",
          meta_keywords: Array.isArray(data.meta_keywords) ? data.meta_keywords.join(", ") : "",
          canonical_url: data.canonical_url || "",
          og_title: data.og_title || "",
          og_description: data.og_description || "",
          og_image_url: data.og_image_url || "",
          twitter_card: data.twitter_card || EMPTY_SEO.twitter_card,
          robots_directives: data.robots_directives || EMPTY_SEO.robots_directives,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [seoId]);

  const handleFieldChange = (key: keyof SeoDraft, value: string) => {
    const next = { ...formValues, [key]: value };
    setFormValues(next);
    onDraftChange(next);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between px-4 py-3 bg-white text-left hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-crimson" />
          <span className="text-sm font-semibold text-navy">SEO Headers & OpenGraph Settings</span>
          {seoId && (
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 border border-emerald-200">
              Configured
            </span>
          )}
        </div>
        <Settings2
          className={`h-4 w-4 text-slate-500 transform transition ${isOpen ? "rotate-90 text-navy" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="p-4 border-t border-slate-200 bg-white space-y-4">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-crimson" />
            </div>
          ) : loadError ? (
            <p className="text-xs text-rose-700">
              The SEO settings could not be loaded, so they cannot be edited now. {loadError}
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                    Meta Title
                  </label>
                  <input
                    type="text"
                    placeholder="Page Title — SVIT Vasad"
                    value={formValues.meta_title}
                    onChange={(e) => handleFieldChange("meta_title", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                    Robots Directives
                  </label>
                  <select
                    value={formValues.robots_directives}
                    onChange={(e) => handleFieldChange("robots_directives", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                  >
                    <option value="index, follow">Index, Follow (Standard)</option>
                    <option value="noindex, nofollow">Noindex, Nofollow (Hidden Page)</option>
                    <option value="noindex, follow">Noindex, Follow</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                  Meta Description
                </label>
                <textarea
                  placeholder="Enter page summary description for Google search snippet (recommended under 160 characters)..."
                  value={formValues.meta_description}
                  onChange={(e) => handleFieldChange("meta_description", e.target.value)}
                  rows={2}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                    Meta Keywords
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. engineering, college, vasad, admissions"
                    value={formValues.meta_keywords}
                    onChange={(e) => handleFieldChange("meta_keywords", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                  />
                  <p className="text-[9px] text-slate-500">Comma-separated keywords.</p>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                    Canonical Link URL
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. https://svitvasad.ac.in/about"
                    value={formValues.canonical_url}
                    onChange={(e) => handleFieldChange("canonical_url", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-crimson" /> OpenGraph Social Sharing Card
                  Preview
                </h4>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-600 uppercase">
                      OG Card Title
                    </label>
                    <input
                      type="text"
                      placeholder="Title for WhatsApp / Twitter / LinkedIn sharing card"
                      value={formValues.og_title}
                      onChange={(e) => handleFieldChange("og_title", e.target.value)}
                      className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-600 uppercase">
                      Twitter Card Size
                    </label>
                    <select
                      value={formValues.twitter_card}
                      onChange={(e) => handleFieldChange("twitter_card", e.target.value)}
                      className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                    >
                      <option value="summary_large_image">Large Image Preview card</option>
                      <option value="summary">Small Icon Summary card</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-600 uppercase">
                    OG Card Description
                  </label>
                  <textarea
                    placeholder="Description displayed on WhatsApp/Facebook sharing card..."
                    value={formValues.og_description}
                    onChange={(e) => handleFieldChange("og_description", e.target.value)}
                    rows={2}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-crimson/50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-600 uppercase flex items-center gap-1">
                    <ImageIcon className="h-3 w-3" /> OG Image Banner URL
                  </label>
                  <MediaUploader
                    value={formValues.og_image_url}
                    onChange={(url) => handleFieldChange("og_image_url", url)}
                    type="image"
                  />
                </div>
              </div>

              <p className="border-t border-slate-200 pt-3 text-xs text-slate-500">
                Saved together with the record.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
