"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Edit2,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { STAFF_POST_COLUMNS, postsForIds } from "@/lib/staff-posts";
import { compareByMuster } from "@/lib/staff-order";
import {
  DEFAULT_ADMIN_FAQS,
  cleanAdminFaq,
  parseAdminFaqs,
  type AdminFaqItem,
} from "@/lib/administration-info";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none";
const labelCls = "text-xs font-semibold text-slate-600 uppercase";
const primaryBtn =
  "inline-flex items-center gap-2 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 transition disabled:opacity-60";
const secondaryBtn =
  "inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition disabled:opacity-60";
const cardCls = "rounded-xl border border-slate-200 bg-white p-6 shadow-sm";

interface AdminStaffRow {
  assignmentId: string;
  id: string;
  name: string;
  designation: string | null;
  roleTitle: string;
  roleDescription: string;
  metadata: Record<string, unknown>;
  roles: string[];
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  musterNumber: number | null;
}

interface AdminDeptState {
  id: string;
  name: string;
  about: string;
  metadata: Record<string, unknown>;
}

const EMPTY_FAQ: AdminFaqItem = {
  q: "",
  a: "",
};

export function AdminAdministrationPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dept, setDept] = useState<AdminDeptState | null>(null);
  const [about, setAbout] = useState("");
  const [staff, setStaff] = useState<AdminStaffRow[]>([]);
  const [editingRoleFor, setEditingRoleFor] = useState<string | null>(null);
  const [draftRole, setDraftRole] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [savingRole, setSavingRole] = useState(false);
  const [faqs, setFaqs] = useState<AdminFaqItem[]>([]);
  const [faqsUsingDefaults, setFaqsUsingDefaults] = useState(false);
  const [editingFaqIdx, setEditingFaqIdx] = useState<number | null>(null);
  const [showFaqForm, setShowFaqForm] = useState(false);
  const [draftFaq, setDraftFaq] = useState<AdminFaqItem>(EMPTY_FAQ);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("departments")
        .select("id, name, about, overview, metadata")
        .eq("code", "ADMINISTRATOR")
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        setDept(null);
        return;
      }

      const metadata =
        data.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)
          ? (data.metadata as Record<string, unknown>)
          : {};
      const parsedFaqs = parseAdminFaqs(metadata.faqs);

      setDept({
        id: data.id,
        name: data.name,
        about: data.about ?? data.overview ?? "",
        metadata,
      });
      setAbout(data.about ?? data.overview ?? "");
      setFaqs(parsedFaqs ?? []);
      setFaqsUsingDefaults(parsedFaqs === null);

      const [{ data: assignments, error: staffErr }, { data: posts, error: postsErr }] =
        await Promise.all([
          supabase
            .from("staff_department_assignments")
            .select(
              `
              id,
              muster_number,
              post_ids,
              designation_override,
              metadata,
              designations ( title ),
              staff_profiles ( id, title, first_name, last_name, designation, email, phone, status, deleted_at, muster_number, photo_url )
            `,
            )
            .eq("department_id", data.id)
            .eq("status", "published")
            .is("deleted_at", null)
            .eq("designations.status", "published")
            .is("designations.deleted_at", null),
          supabase
            .from("staff_posts")
            .select(STAFF_POST_COLUMNS)
            .eq("status", "published")
            .is("deleted_at", null),
        ]);
      if (staffErr) throw staffErr;
      if (postsErr) throw postsErr;

      const allPosts = posts ?? [];
      const rows: AdminStaffRow[] = (assignments ?? [])
        .filter((a) => a.staff_profiles?.status === "published" && !a.staff_profiles?.deleted_at)
        .map((a) => {
          const s = a.staff_profiles!;
          const heldPosts = postsForIds(a.post_ids, allPosts);
          const designation =
            a.designation_override?.trim() || a.designations?.title || s.designation?.trim() || null;
          const meta =
            a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
              ? (a.metadata as Record<string, unknown>)
              : {};
          return {
            assignmentId: a.id,
            id: s.id,
            name: `${s.title ? s.title + " " : ""}${s.first_name} ${s.last_name}`.trim(),
            designation,
            roleTitle: typeof meta.admin_role === "string" ? meta.admin_role : "",
            roleDescription:
              typeof meta.admin_role_description === "string" ? meta.admin_role_description : "",
            metadata: meta,
            roles: heldPosts.map((p) => p.title),
            email: s.email ?? null,
            phone: s.phone ?? null,
            avatarUrl: s.photo_url ?? null,
            musterNumber: a.muster_number ?? s.muster_number ?? null,
          };
        })
        .sort(compareByMuster);

      setStaff(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load Administration data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveOverview() {
    if (!dept) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const trimmed = about.trim();
      const { error } = await supabase
        .from("departments")
        .update({ about: trimmed || null })
        .eq("id", dept.id);
      if (error) throw error;

      setDept({ ...dept, about: trimmed });
      toast.success("Office overview saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function saveDeptMetadata(patch: Record<string, unknown>, successMsg: string) {
    if (!dept) return false;
    setSaving(true);
    try {
      const supabase = createClient();
      const nextMeta: Record<string, unknown> = { ...dept.metadata };
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === null || v === "") delete nextMeta[k];
        else nextMeta[k] = v;
      }
      const { error } = await supabase
        .from("departments")
        .update({ metadata: nextMeta as Json })
        .eq("id", dept.id);
      if (error) throw error;

      setDept({ ...dept, metadata: nextMeta });
      toast.success(successMsg);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveFaqsList(nextList: AdminFaqItem[], msg: string) {
    const cleaned = nextList.map(cleanAdminFaq);
    const ok = await saveDeptMetadata({ faqs: cleaned.length > 0 ? cleaned : null }, msg);
    if (ok) {
      setFaqs(cleaned);
      setFaqsUsingDefaults(cleaned.length === 0);
    }
    return ok;
  }

  function openAddFaq() {
    setEditingFaqIdx(null);
    setDraftFaq(EMPTY_FAQ);
    setShowFaqForm(true);
  }

  function openEditFaq(index: number) {
    setEditingFaqIdx(index);
    setDraftFaq({ ...faqs[index] });
    setShowFaqForm(true);
  }

  function closeFaqForm() {
    setShowFaqForm(false);
    setEditingFaqIdx(null);
    setDraftFaq(EMPTY_FAQ);
  }

  async function submitFaq() {
    if (!draftFaq.q.trim() || !draftFaq.a.trim()) {
      toast.error("Both question and answer are required.");
      return;
    }
    const next = [...faqs];
    if (editingFaqIdx === null) next.push(draftFaq);
    else next[editingFaqIdx] = draftFaq;
    const ok = await saveFaqsList(next, editingFaqIdx === null ? "FAQ added." : "FAQ updated.");
    if (ok) closeFaqForm();
  }

  async function deleteFaq(index: number) {
    const target = faqs[index];
    if (!window.confirm(`Delete FAQ "${target.q}"?`)) return;
    const next = faqs.filter((_, i) => i !== index);
    await saveFaqsList(next, "FAQ deleted.");
    if (editingFaqIdx === index) closeFaqForm();
  }

  async function moveFaq(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= faqs.length) return;
    const next = [...faqs];
    [next[index], next[target]] = [next[target], next[index]];
    await saveFaqsList(next, "FAQ order updated.");
  }

  function openRoleEditor(member: AdminStaffRow) {
    if (editingRoleFor === member.assignmentId) {
      setEditingRoleFor(null);
      return;
    }
    setEditingRoleFor(member.assignmentId);
    setDraftRole(member.roleTitle);
    setDraftDesc(member.roleDescription);
  }

  async function saveRole(member: AdminStaffRow) {
    setSavingRole(true);
    try {
      const supabase = createClient();
      const nextMeta: Record<string, unknown> = { ...member.metadata };
      const roleTrimmed = draftRole.trim();
      const descTrimmed = draftDesc.trim();
      if (roleTrimmed) nextMeta.admin_role = roleTrimmed;
      else delete nextMeta.admin_role;
      if (descTrimmed) nextMeta.admin_role_description = descTrimmed;
      else delete nextMeta.admin_role_description;

      const { error } = await supabase
        .from("staff_department_assignments")
        .update({ metadata: nextMeta as Json })
        .eq("id", member.assignmentId);
      if (error) throw error;

      setStaff((prev) =>
        prev.map((m) =>
          m.assignmentId === member.assignmentId
            ? {
                ...m,
                roleTitle: roleTrimmed,
                roleDescription: descTrimmed,
                metadata: nextMeta,
              }
            : m,
        ),
      );
      setEditingRoleFor(null);
      toast.success("Role details saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save role details");
    } finally {
      setSavingRole(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading Administration page…
      </div>
    );
  }

  if (!dept) {
    return (
      <div className={cardCls}>
        <div className="flex items-start gap-3 text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">ADMINISTRATOR department record not found.</p>
            <p className="mt-1 text-slate-600">
              Ensure a published department with code <code>ADMINISTRATOR</code> exists in{" "}
              <Link href="/admin/tables/departments" className="text-crimson underline">
                Departments
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-crimson" />
            <h1 className="text-2xl font-bold text-slate-900">Administration Page</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Manage the overview and staff roles shown on{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/administration</code>.
          </p>
        </div>
        <a href="/administration" target="_blank" rel="noreferrer" className={secondaryBtn}>
          View live page
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      {/* Quick links */}
      <div className="flex flex-wrap gap-2 text-xs">
        <Link
          href="/admin/staff-wizards"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          Manage Administration Staff →
        </Link>
        <Link
          href="/admin/settings"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          Main Phone, Email, Address &amp; Hours →
        </Link>
      </div>

      {/* Office Overview */}
      <section className={cardCls}>
        <h2 className="text-base font-semibold text-slate-900">Office Overview</h2>
        <p className="mt-1 text-xs text-slate-500">
          Displayed at the top of <code>/administration</code>. Saved to the{" "}
          <code>ADMINISTRATOR</code> department&apos;s <code>about</code> field.
        </p>
        <div className="mt-4 space-y-3">
          <textarea
            rows={4}
            className={inputCls}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            placeholder="Describe the central Administration Office and how it supports students and staff…"
          />
          <button type="button" disabled={saving} onClick={saveOverview} className={primaryBtn}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Overview
          </button>
        </div>
      </section>

      {/* Administration Staff & Roles */}
      <section className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-crimson" />
              <h2 className="text-base font-semibold text-slate-900">
                Administration Staff &amp; Roles ({staff.length})
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              All published staff currently assigned to the <code>ADMINISTRATOR</code> department.
              Enter a custom role and optional description for each member shown on{" "}
              <code>/administration</code>.
            </p>
          </div>
          <Link href="/admin/staff-wizards" className={secondaryBtn}>
            Manage Staff Profiles
          </Link>
        </div>

        {staff.length > 0 ? (
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Role &amp; Description</th>
                  <th className="px-4 py-3">Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {staff.map((member) => (
                  <tr key={member.id} className="align-top">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-3">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                            {member.name
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((p) => p[0])
                              .join("")
                              .toUpperCase()}
                          </div>
                        )}
                        <span>{member.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{member.designation ?? "—"}</td>
                    <td className="px-4 py-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {member.roleTitle && (
                            <span className="inline-block rounded border border-crimson/30 bg-crimson/5 px-2 py-0.5 text-xs font-medium text-crimson">
                              {member.roleTitle}
                            </span>
                          )}
                          {member.roles.map((role) => (
                            <span
                              key={role}
                              className="inline-block rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                            >
                              {role}
                            </span>
                          ))}
                          {!member.roleTitle && member.roles.length === 0 && (
                            <span className="text-slate-400">None</span>
                          )}
                          <button
                            type="button"
                            onClick={() => openRoleEditor(member)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-crimson hover:bg-slate-50"
                          >
                            <Edit2 className="h-3 w-3" />
                            {editingRoleFor === member.assignmentId ? "Close" : "Edit Role"}
                          </button>
                        </div>

                        {member.roleDescription && editingRoleFor !== member.assignmentId && (
                          <p className="max-w-sm text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                            {member.roleDescription}
                          </p>
                        )}

                        {editingRoleFor === member.assignmentId && (
                          <div className="min-w-[260px] space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <div>
                              <label className={labelCls}>Role</label>
                              <input
                                type="text"
                                className={`${inputCls} mt-1`}
                                value={draftRole}
                                onChange={(e) => setDraftRole(e.target.value)}
                                placeholder="e.g. Accounts & Fee Section"
                              />
                            </div>
                            <div>
                              <label className={labelCls}>Description (optional)</label>
                              <textarea
                                rows={2}
                                className={`${inputCls} mt-1`}
                                value={draftDesc}
                                onChange={(e) => setDraftDesc(e.target.value)}
                                placeholder="e.g. Tuition fees, receipts, scholarships, and refunds."
                              />
                            </div>
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                disabled={savingRole}
                                onClick={() => saveRole(member)}
                                className="inline-flex items-center gap-1 rounded bg-crimson px-2.5 py-1 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-60"
                              >
                                {savingRole && <Loader2 className="h-3 w-3 animate-spin" />}
                                Save Role
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRoleFor(null)}
                                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {member.phone || member.email ? (
                        <div className="space-y-1">
                          {member.phone && (
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{member.phone}</span>
                            </div>
                          )}
                          {member.email && (
                            <div className="flex items-center gap-1.5 break-all">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{member.email}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            No staff members are currently assigned to the <code>ADMINISTRATOR</code> department.
            Assign them from{" "}
            <Link href="/admin/staff-wizards" className="text-crimson underline">
              Staff Profiles
            </Link>
            .
          </div>
        )}
      </section>

      {/* FAQs */}
      <section className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Frequently Asked Questions</h2>
            <p className="mt-1 text-xs text-slate-500">
              Add, edit, delete, or reorder FAQs shown below Administration Staff on{" "}
              <code>/administration</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {faqs.length === 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveFaqsList(DEFAULT_ADMIN_FAQS, "Default 4 FAQs loaded.")}
                className={secondaryBtn}
              >
                Load default FAQs
              </button>
            )}
            <button type="button" onClick={openAddFaq} className={primaryBtn}>
              <Plus className="h-4 w-4" />
              Add FAQ
            </button>
          </div>
        </div>

        {faqsUsingDefaults && faqs.length === 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            Currently showing the built-in 4 default FAQs on the website. Click{" "}
            <strong>Load default FAQs</strong> to customize them or add your own FAQ.
          </div>
        )}

        {showFaqForm && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <label className={labelCls}>Question *</label>
              <input
                type="text"
                className={`${inputCls} mt-1`}
                value={draftFaq.q}
                onChange={(e) => setDraftFaq({ ...draftFaq, q: e.target.value })}
                placeholder="e.g. How do I apply for a bonafide certificate?"
              />
            </div>
            <div>
              <label className={labelCls}>Answer *</label>
              <textarea
                rows={3}
                className={`${inputCls} mt-1`}
                value={draftFaq.a}
                onChange={(e) => setDraftFaq({ ...draftFaq, a: e.target.value })}
                placeholder="Write a clear, brief answer…"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={submitFaq} className={primaryBtn}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {editingFaqIdx === null ? "Add FAQ" : "Save Changes"}
              </button>
              <button type="button" onClick={closeFaqForm} className={secondaryBtn}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {faqs.length > 0 && (
          <div className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200">
            {faqs.map((item, idx) => (
              <div
                key={`${item.q}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-4 p-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">{item.q}</h3>
                  <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                    {item.a}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title="Move up"
                    disabled={saving || idx === 0}
                    onClick={() => moveFaq(idx, -1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Move down"
                    disabled={saving || idx === faqs.length - 1}
                    onClick={() => moveFaq(idx, 1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Edit"
                    disabled={saving}
                    onClick={() => openEditFaq(idx)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    disabled={saving}
                    onClick={() => deleteFaq(idx)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
