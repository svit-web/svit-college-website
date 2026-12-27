"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { Plus, Trash2, Edit2, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { MediaUploader } from "@/components/admin-next/MediaUploader";
import { EntryPhotosEditor } from "@/components/admin-next/EntryPhotosEditor";
import {
  INVALID_JSON_MESSAGE,
  MetadataEditor,
  fromDbJson,
  type JsonValue,
} from "@/components/admin-next/MetadataEditor";
import type { AdminUser } from "@/app/lib/auth/admin";
import { SPORT_CATEGORY_OPTIONS } from "@/lib/admin-option-sets";
import { Constants, type Enums, type Tables } from "@/integrations/supabase/types";
import { toJson } from "@/lib/json";
import { errorMessage } from "@/lib/errors";
import { mustChange } from "@/lib/admin-write";
import { EditConflictError, saveRecord } from "@/lib/save-record";
import { useUploading } from "@/hooks/useUploading";

type ContentStatus = Enums<"content_status">;

function isContentStatus(value: string): value is ContentStatus {
  return (Constants.public.Enums.content_status as readonly string[]).includes(value);
}

const SPORT_COLUMNS =
  "id, name, slug, category, description, card_photo_url, album_id, has_detail_page, players_count, coach_name, coach_image_url, is_active, sort_order, status, metadata" as const;

type SportRow = Pick<
  Tables<"sports">,
  | "id"
  | "name"
  | "slug"
  | "category"
  | "description"
  | "card_photo_url"
  | "album_id"
  | "has_detail_page"
  | "players_count"
  | "coach_name"
  | "coach_image_url"
  | "is_active"
  | "sort_order"
  | "status"
  | "metadata"
>;

// A type alias (not an interface) so it fits EntryPhotosEditor's Record<string, unknown> values.
type SportForm = {
  name: string;
  slug: string;
  category: string;
  description: string;
  card_photo_url: string;
  album_id: string | null;
  has_detail_page: boolean;
  players_count: number | "";
  coach_name: string;
  coach_image_url: string;
  is_active: boolean;
  sort_order: number;
  status: ContentStatus;
  metadata: JsonValue;
};

const EMPTY_SPORT: SportForm = {
  name: "",
  slug: "",
  category: "outdoor",
  description: "",
  card_photo_url: "",
  album_id: null,
  has_detail_page: false,
  players_count: "",
  coach_name: "",
  coach_image_url: "",
  is_active: true,
  sort_order: 10,
  status: "published",
  // The public site reads subtitle, venue_name and highlights from here
  // (SportsSection) — edited via the typed MetadataEditor, not raw JSON.
  metadata: {},
};

const WHITESPACE_REGEX = /\s+/g;
const NON_SLUG_CHAR_REGEX = /[^a-z0-9-]/g;

function toSlug(name: string) {
  return name.toLowerCase().replace(WHITESPACE_REGEX, "-").replace(NON_SLUG_CHAR_REGEX, "");
}

// Sports achievements (level/position/date, one per sport) now live in the
// main `achievements` table (category='sports') since sports_achievements was
// dropped — see docs/adr/0001-entry-card-photo-and-album.md. Edit them via the
// achievements admin, not here.
export function AdminSportsPage({ admin }: { admin: AdminUser }) {
  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="font-display text-2xl font-bold text-navy flex items-center gap-2">
            <Trophy className="h-6 w-6 text-gold" /> Sports &amp; Athletics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage sports disciplines shown on the Campus Life page. Sports achievements are edited
            on the Achievements page.
          </p>
        </div>

        <SportsManager userId={admin.id} />
      </div>
    </div>
  );
}

function SportsManager({ userId }: { userId: string | undefined }) {
  const supabase = useMemo(() => createClient(), []);
  const [sports, setSports] = useState<SportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  // The sport as it was when the form was opened.
  const [editing, setEditing] = useState<SportRow | null>(null);
  const [saving, setSaving] = useState(false);
  const uploading = useUploading();
  const [form, setForm] = useState<SportForm>({ ...EMPTY_SPORT });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    loadSports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadSports() {
    setLoading(true);
    const { data, error } = await supabase
      .from("sports")
      .select(SPORT_COLUMNS)
      .is("deleted_at", null)
      .order("sort_order", { ascending: true });
    if (error) toast.error(errorMessage(error));
    else setSports(data ?? []);
    setLoading(false);
  }

  function openAdd() {
    setEditing(null);
    setForm({ ...EMPTY_SPORT });
    setModalOpen(true);
  }

  function openEdit(s: SportRow) {
    setEditing(s);
    setForm({
      name: s.name ?? "",
      slug: s.slug ?? "",
      category: s.category ?? "outdoor",
      description: s.description ?? "",
      card_photo_url: s.card_photo_url ?? "",
      album_id: s.album_id ?? null,
      has_detail_page: s.has_detail_page ?? false,
      players_count: s.players_count ?? "",
      coach_name: s.coach_name ?? "",
      coach_image_url: s.coach_image_url ?? "",
      is_active: s.is_active ?? true,
      sort_order: s.sort_order ?? 10,
      status: s.status ?? "published",
      metadata: s.metadata == null ? {} : fromDbJson(s.metadata),
    });
    setModalOpen(true);
  }

  function buildPayload() {
    // The JSON view keeps text it can't parse as a string. Saving it would replace the
    // sport's extra fields with that text.
    if (typeof form.metadata === "string") throw new Error(INVALID_JSON_MESSAGE);
    // album_id belongs to the Photos section, which links the album itself. Sending the
    // form's copy could unlink an album that was just created.
    const { album_id: _albumId, ...fields } = form;
    return {
      ...fields,
      players_count: form.players_count === "" ? null : Number(form.players_count),
      metadata: toJson(form.metadata),
    };
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = buildPayload();
      if (editing) {
        await saveRecord(supabase, "sports", {
          id: editing.id,
          loaded: editing,
          edited: payload,
          stamp: { updated_by: userId },
        });
        toast.success("Sport updated!");
      } else {
        const { error } = await supabase.from("sports").insert({ ...payload, created_by: userId });
        if (error) throw error;
        toast.success("Sport added!");
      }
      setModalOpen(false);
      loadSports();
    } catch (err) {
      toast.error(errorMessage(err), { duration: 8000 });
      if (err instanceof EditConflictError) loadSports();
    } finally {
      setSaving(false);
    }
  }

  // Passed to EntryPhotosEditor as onRequireSave: called when an admin drops
  // a photo onto a brand-new, not-yet-saved sport. Same "native
  // required-field validation, then silent insert" pattern as
  // AdminCrudManager's ensureSaved.
  async function ensureSaved(): Promise<string> {
    if (editing) return editing.id;
    if (formRef.current && !formRef.current.reportValidity()) {
      throw new Error("Fill in the required fields above first.");
    }
    const payload = buildPayload();
    const { data, error } = await supabase
      .from("sports")
      .insert({ ...payload, created_by: userId })
      .select(SPORT_COLUMNS)
      .single();
    if (error) throw error;
    setEditing(data);
    loadSports();
    return data.id;
  }

  async function handleDelete(s: SportRow) {
    if (!confirm(`Delete "${s.name}"?`)) return;
    try {
      await mustChange(
        supabase
          .from("sports")
          .update({ deleted_at: new Date().toISOString(), deleted_by: userId })
          .eq("id", s.id)
          .select("id"),
      );
      toast.success("Moved to trash.");
      loadSports();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const f = <K extends keyof SportForm>(key: K, val: SportForm[K]) =>
    setForm((p) => ({ ...p, [key]: val }));

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <span className="text-xs font-bold uppercase tracking-wider text-navy">
            Sports Disciplines ({sports.length})
          </span>
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded bg-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90"
          >
            <Plus className="h-3.5 w-3.5" /> Add Sport
          </button>
        </div>

        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-crimson" />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sports.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition"
              >
                {s.card_photo_url && (
                  <img
                    src={s.card_photo_url}
                    alt={s.name}
                    className="h-10 w-16 rounded object-cover shrink-0 border border-slate-200"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{s.name}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 capitalize">
                      {s.category}
                    </span>
                    {!s.is_active && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                        Inactive
                      </span>
                    )}
                  </div>
                  {s.description && (
                    <p className="text-xs text-slate-400 truncate mt-0.5">{s.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEdit(s)}
                    className="rounded p-1 text-slate-400 hover:text-navy hover:bg-slate-100 transition"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(s)}
                    className="rounded p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            {sports.length === 0 && (
              <div className="py-12 text-center text-sm text-slate-400">
                No sports yet. Click &quot;Add Sport&quot; to get started.
              </div>
            )}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="mb-4 font-display text-lg font-bold text-navy">
              {editing ? "Edit Sport" : "Add Sport"}
            </h3>
            <form
              ref={formRef}
              onSubmit={handleSave}
              className="space-y-4 max-h-[75vh] overflow-y-auto pr-1"
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => {
                      f("name", e.target.value);
                      if (!editing) f("slug", toSlug(e.target.value));
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">Slug *</label>
                  <input
                    required
                    value={form.slug}
                    onChange={(e) => f("slug", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-800 focus:border-crimson focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-slate-600">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => f("category", e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none"
                >
                  {SPORT_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => f("description", e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
                />
              </div>

              <EntryPhotosEditor
                tableId="sports"
                recordId={editing?.id ?? null}
                values={form}
                onChange={(name, value) => {
                  if (name === "album_id" && (typeof value === "string" || value === null)) {
                    f("album_id", value);
                  } else if (name === "has_detail_page" && typeof value === "boolean") {
                    f("has_detail_page", value);
                  }
                }}
                hasDetailPageField
                onRequireSave={ensureSaved}
                onAlbumLinked={loadSports}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">Players</label>
                  <input
                    type="number"
                    value={form.players_count}
                    onChange={(e) =>
                      f("players_count", e.target.value === "" ? "" : Number(e.target.value))
                    }
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Coach Name
                  </label>
                  <input
                    value={form.coach_name}
                    onChange={(e) => f("coach_name", e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Coach Photo
                </label>
                <MediaUploader
                  value={form.coach_image_url}
                  onChange={(url) => f("coach_image_url", url)}
                  bucketName="media"
                />
              </div>

              <MetadataEditor value={form.metadata} onChange={(v) => f("metadata", v)} />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => f("sort_order", Number(e.target.value))}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase text-slate-600">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => {
                      if (isContentStatus(e.target.value)) f("status", e.target.value);
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="sport_active"
                  checked={form.is_active}
                  onChange={(e) => f("is_active", e.target.checked)}
                  className="h-4 w-4 rounded border-slate-200 text-crimson"
                />
                <label htmlFor="sport_active" className="text-sm text-slate-600">
                  Active
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-slate-200 px-4 py-2 text-xs text-slate-500 hover:text-navy"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="rounded bg-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50"
                >
                  {uploading
                    ? "Uploading..."
                    : saving
                      ? "Saving..."
                      : editing
                        ? "Save Changes"
                        : "Add Sport"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
