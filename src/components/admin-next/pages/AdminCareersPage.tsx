"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Briefcase, Edit2, ExternalLink, Loader2, MapPin, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/app/lib/supabase/client";
import type { AdminUser } from "@/app/lib/auth/admin";
import { errorMessage } from "@/lib/errors";
import { mustChange } from "@/lib/admin-write";
import { EditConflictError, saveRecord } from "@/lib/save-record";

interface CareerJobItem {
  id: string;
  title: string;
  subtitle: string | null;
  body: string | null;
  sort_order: number;
  is_active: boolean;
  status: "published" | "draft" | "archived";
}

interface CareerFormState {
  id?: string;
  /** The job as it was when the form was opened. */
  opened?: CareerJobItem;
  title: string;
  subtitle: string;
  body: string;
  sort_order: string;
  is_active: boolean;
  status: "published" | "draft" | "archived";
}

export function AdminCareersPage({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const [jobs, setJobs] = useState<CareerJobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CareerFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from("homepage_items")
        .select("id, title, subtitle, body, sort_order, is_active, status")
        .eq("item_type", "job")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setJobs((data ?? []) as CareerJobItem[]);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load career listings"));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  function openCreate() {
    setForm({
      title: "",
      subtitle: "",
      body: "",
      sort_order: String(jobs.length + 1),
      is_active: true,
      status: "published",
    });
    setFormOpen(true);
  }

  function openEdit(job: CareerJobItem) {
    setForm({
      id: job.id,
      opened: job,
      title: job.title ?? "",
      subtitle: job.subtitle ?? "",
      body: job.body ?? "",
      sort_order: String(job.sort_order ?? 0),
      is_active: job.is_active ?? true,
      status: job.status ?? "published",
    });
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.title.trim()) {
      toast.error("Please enter a job title");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        item_type: "job",
        scope_type: "global" as const,
        college_id: null,
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        body: form.body.trim() || null,
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
        status: form.status,
      };

      if (form.id) {
        await saveRecord(supabase, "homepage_items", {
          id: form.id,
          loaded: form.opened ?? {},
          edited: payload,
          stamp: { updated_by: admin.id },
        });
        toast.success("Job opening updated");
      } else {
        const { error } = await supabase.from("homepage_items").insert({
          ...payload,
          created_by: admin.id,
          updated_by: admin.id,
        });
        if (error) throw error;
        toast.success("Job opening added");
      }

      setFormOpen(false);
      setForm(null);
      await loadJobs();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save job opening"), { duration: 8000 });
      if (err instanceof EditConflictError) loadJobs();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await mustChange(
        supabase
          .from("homepage_items")
          .update({
            deleted_at: new Date().toISOString(),
            deleted_by: admin.id,
          })
          .eq("id", id)
          .select("id"),
      );
      toast.success("Job opening moved to trash");
      setConfirmDeleteId(null);
      await loadJobs();
    } catch (err) {
      toast.error(errorMessage(err, "Delete failed"));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-crimson" />
            Careers &amp; Job Openings
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage faculty, research, and staff openings displayed on the public{" "}
            <Link
              href="/careers"
              target="_blank"
              className="inline-flex items-center gap-1 font-medium text-crimson hover:underline"
            >
              /careers <ExternalLink className="h-3 w-3" />
            </Link>{" "}
            page.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-crimson/90"
        >
          <Plus className="h-4 w-4" />
          Add Job Opening
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-crimson" />
            Loading job openings...
          </div>
        ) : jobs.length === 0 ? (
          <div className="py-16 text-center">
            <Briefcase className="mx-auto h-10 w-10 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No job openings listed</p>
            <p className="mt-1 text-xs text-slate-400">
              Click &ldquo;Add Job Opening&rdquo; to publish a vacancy on /careers.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Position / Title</th>
                  <th className="px-4 py-3 text-left">Department / Type</th>
                  <th className="px-4 py-3 text-left">Location / Details</th>
                  <th className="px-4 py-3 text-center">Order</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-navy">{job.title}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {job.subtitle ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Briefcase className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {job.subtitle}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {job.body ? (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{job.body}</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums text-slate-600">
                      {job.sort_order ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            job.status === "published"
                              ? "bg-emerald-50 text-emerald-700"
                              : job.status === "draft"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {job.status}
                        </span>
                        {!job.is_active && (
                          <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            Hidden
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(job)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy"
                          title="Edit"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {confirmDeleteId === job.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(job.id)}
                              className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(job.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-navy">
                {form.id ? "Edit Job Opening" : "Add Job Opening"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setForm(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy">
                  Position / Job Title <span className="text-crimson">*</span>
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Assistant Professor — Computer Engineering"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-navy">
                  Department / Role Type
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="e.g. Engineering · Full-Time Teaching"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-navy">
                  Location / Qualification Details
                </label>
                <textarea
                  rows={3}
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                  placeholder="e.g. SVIT Vasad Campus · Qualification & pay scale as per AICTE / GTU norms"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as CareerFormState["status"] })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy">Sort Order</label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                  />
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-sm text-navy cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="rounded border-slate-300 text-crimson focus:ring-crimson"
                    />
                    <span className="font-medium">Active on site</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setForm(null);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-5 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {form.id ? "Save Changes" : "Add Job Opening"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
