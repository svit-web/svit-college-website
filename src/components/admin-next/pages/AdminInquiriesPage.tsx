"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import {
  FileText,
  Download,
  Search,
  Plus,
  Trash2,
  Edit2,
  Loader2,
  Inbox,
  Settings,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import type { AdminUser } from "@/app/lib/auth/admin";
import {
  Constants,
  type Enums,
  type Json,
  type Tables,
  type TablesInsert,
} from "@/integrations/supabase/types";
import { errorMessage } from "@/lib/errors";
import { mustChange } from "@/lib/admin-write";
import { EditConflictError, saveRecord } from "@/lib/save-record";
import { fetchAll } from "@/lib/fetch-all";

const WHITESPACE_REGEX = /\s+/g;
const DOUBLE_QUOTE_REGEX = /"/g;
const FORMULA_START_REGEX = /^[\s]*[=+\-@]/;
const PLAIN_NUMBER_REGEX = /^[+-]?\d[\d ]*(\.\d+)?$/;
const UNDERSCORE_REGEX = /_/g;

type SubmissionStatus = Enums<"submission_status">;

function isSubmissionStatus(value: string): value is SubmissionStatus {
  return (Constants.public.Enums.submission_status as readonly string[]).includes(value);
}

type InquiryFormNode = Pick<
  Tables<"inquiry_forms">,
  "id" | "form_name" | "slug" | "fields_config" | "recipient_emails" | "status"
>;

/** Field name to submitted value, as stored in the jsonb submitted_data column. */
type SubmittedData = { [key: string]: Json | undefined };

type SubmissionNode = Pick<
  Tables<"inquiry_submissions">,
  "id" | "form_id" | "status" | "notes" | "created_at"
> & { submitted_data: SubmittedData | null };

/**
 * One quoted CSV cell. Excel runs text starting with = + - @ as a formula, and visitors type
 * this text, so such cells get a leading apostrophe. Plain numbers such as +91 98… stay as is.
 */
function csvCell(value: unknown): string {
  const text = String(value);
  const safe = FORMULA_START_REGEX.test(text) && !PLAIN_NUMBER_REGEX.test(text) ? `'${text}` : text;
  return `"${safe.replace(DOUBLE_QUOTE_REGEX, '""')}"`;
}

function toSubmittedData(value: Json): SubmittedData | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}

export function AdminInquiriesPage({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const userId = admin.id;

  const [activeTab, setActiveTab] = useState<"submissions" | "forms">("submissions");

  const [formsList, setFormsList] = useState<InquiryFormNode[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [loadingForms, setLoadingForms] = useState(true);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<InquiryFormNode | null>(null);
  const [formConfigFields, setFormConfigFields] = useState({
    form_name: "",
    slug: "",
    fields_config: "[]",
    recipient_emails: "",
  });

  const [submissions, setSubmissions] = useState<SubmissionNode[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadForms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedFormId) {
      loadSubmissions(selectedFormId);
    } else {
      setSubmissions([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFormId]);

  async function loadForms() {
    setLoadingForms(true);
    try {
      const { data, error } = await supabase
        .from("inquiry_forms")
        .select("id, form_name, slug, fields_config, recipient_emails, status")
        .is("deleted_at", null)
        .order("form_name", { ascending: true });

      if (error) throw error;
      setFormsList(data ?? []);
      if (data && data.length > 0) {
        setSelectedFormId((prev) => prev || data[0].id);
      }
    } catch (err) {
      toast.error(`Error loading forms list: ${errorMessage(err)}`);
    } finally {
      setLoadingForms(false);
    }
  }

  async function loadSubmissions(formId: string) {
    setLoadingSubmissions(true);
    try {
      const data = await fetchAll((from, to) =>
        supabase
          .from("inquiry_submissions")
          .select("id, form_id, submitted_data, status, notes, created_at")
          .eq("form_id", formId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      );
      setSubmissions(
        data.map((row) => ({
          ...row,
          submitted_data: toSubmittedData(row.submitted_data),
        })),
      );
    } catch (err) {
      toast.error(`Error loading submissions: ${errorMessage(err)}`);
    } finally {
      setLoadingSubmissions(false);
    }
  }

  const [savingForm, setSavingForm] = useState(false);

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForm(true);
    try {
      let parsedFields: Json = [];
      try {
        parsedFields = JSON.parse(formConfigFields.fields_config);
      } catch {
        throw new Error("Invalid Configuration JSON content");
      }

      const emailsArray = formConfigFields.recipient_emails
        ? formConfigFields.recipient_emails
            .split(",")
            .map((em) => em.trim())
            .filter(Boolean)
        : [];

      const payload: TablesInsert<"inquiry_forms"> = {
        form_name: formConfigFields.form_name,
        slug: formConfigFields.slug.trim().toLowerCase().replace(WHITESPACE_REGEX, "-"),
        fields_config: parsedFields,
        recipient_emails: emailsArray,
      };

      if (editingForm) {
        // The status is left alone, so editing a draft form does not publish it.
        await saveRecord(supabase, "inquiry_forms", {
          id: editingForm.id,
          loaded: editingForm,
          edited: payload,
        });
        toast.success("Form definition modified successfully!");
      } else {
        const { error } = await supabase
          .from("inquiry_forms")
          .insert({ ...payload, status: "published" });
        if (error) throw error;
        toast.success("New Form configuration created!");
      }

      setIsFormModalOpen(false);
      setEditingForm(null);
      loadForms();
    } catch (err) {
      toast.error(errorMessage(err), { duration: 8000 });
      if (err instanceof EditConflictError) loadForms();
    } finally {
      setSavingForm(false);
    }
  };

  const handleOpenEditForm = (form: InquiryFormNode) => {
    setEditingForm(form);
    setFormConfigFields({
      form_name: form.form_name || "",
      slug: form.slug || "",
      fields_config: JSON.stringify(form.fields_config || [], null, 2),
      recipient_emails: Array.isArray(form.recipient_emails)
        ? form.recipient_emails.join(", ")
        : "",
    });
    setIsFormModalOpen(true);
  };

  const handleDeleteForm = async (form: InquiryFormNode) => {
    const confirmed = window.confirm(
      "Move this form to the trash? Visitors can no longer send it. The submissions already received are kept, and the form can be restored from Trash.",
    );
    if (!confirmed) return;

    try {
      await mustChange(
        supabase
          .from("inquiry_forms")
          .update({ deleted_at: new Date().toISOString(), deleted_by: userId })
          .eq("id", form.id)
          .select("id"),
      );
      toast.success("Form moved to trash.");
      loadForms();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    const confirmed = window.confirm("Delete this submission record?");
    if (!confirmed) return;

    try {
      await mustChange(
        supabase
          .from("inquiry_submissions")
          .update({ deleted_at: new Date().toISOString(), deleted_by: userId })
          .eq("id", id)
          .select("id"),
      );
      toast.success("Submission record removed.");
      loadSubmissions(selectedFormId);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleUpdateSubmission = async (
    id: string,
    patch: { status?: SubmissionStatus; notes?: string },
  ) => {
    try {
      await mustChange(
        supabase.from("inquiry_submissions").update(patch).eq("id", id).select("id"),
      );
      setSubmissions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    } catch (err) {
      toast.error(`Could not save: ${errorMessage(err)}`);
    }
  };

  const dataKeys = useMemo(() => {
    const keys = new Set<string>();
    submissions.forEach((sub) => {
      if (sub.submitted_data && typeof sub.submitted_data === "object") {
        Object.keys(sub.submitted_data).forEach((k) => keys.add(k));
      }
    });
    return Array.from(keys);
  }, [submissions]);

  const handleExportCSV = () => {
    if (submissions.length === 0) {
      toast.error("No submissions found to export!");
      return;
    }

    const headers = ["Submission ID", "Submitted Date", ...dataKeys, "Notes"];
    const rows = submissions.map((sub) => [
      sub.id,
      new Date(sub.created_at).toLocaleString(),
      ...dataKeys.map((key) => sub.submitted_data?.[key] || ""),
      sub.notes || "",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((val) => csvCell(val)).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;

    const activeForm = formsList.find((f) => f.id === selectedFormId);
    const filename = `submissions_${activeForm?.form_name?.toLowerCase().replace(WHITESPACE_REGEX, "_") || "form"}_${new Date().toISOString().slice(0, 10)}.csv`;

    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success("CSV export download started!");
  };

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      if (!searchQuery) return true;
      const term = searchQuery.toLowerCase();

      if (sub.notes?.toLowerCase().includes(term)) return true;

      if (sub.submitted_data && typeof sub.submitted_data === "object") {
        return Object.values(sub.submitted_data).some((val) =>
          String(val).toLowerCase().includes(term),
        );
      }
      return false;
    });
  }, [submissions, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy md:text-3xl flex items-center gap-3">
            <FileText className="h-8 w-8 text-rose-500" />
            Inquiry Submission Suite
          </h1>
          <p className="text-sm text-slate-500">
            Export submissions to spreadsheet CSV logs and configure template dynamic fields.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingForm(null);
            setFormConfigFields({
              form_name: "",
              slug: "",
              fields_config: "[]",
              recipient_emails: "",
            });
            setIsFormModalOpen(true);
          }}
          className="flex items-center gap-2 rounded bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 shadow transition"
        >
          <Plus className="h-4 w-4" />
          <span>New Inquiry Form</span>
        </button>
      </div>

      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab("submissions")}
          className={`flex items-center gap-2 px-6 py-3 text-sm font-semibold border-b-2 transition ${activeTab === "submissions" ? "border-crimson text-navy" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          <Inbox className="h-4 w-4" />
          <span>Submissions Inbox</span>
        </button>

        <button
          onClick={() => setActiveTab("forms")}
          className={`flex items-center gap-2 px-6 py-3 text-sm font-semibold border-b-2 transition ${activeTab === "forms" ? "border-crimson text-navy" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          <Settings className="h-4 w-4" />
          <span>Configure Template Fields</span>
        </button>
      </div>

      <div className="space-y-6">
        {activeTab === "submissions" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-4 rounded-xl bg-white p-4 border border-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 flex-1">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-500 uppercase block">
                    Active Template
                  </span>
                  {loadingForms ? (
                    <Loader2 className="h-5 w-5 animate-spin text-crimson" />
                  ) : (
                    <select
                      value={selectedFormId}
                      onChange={(e) => setSelectedFormId(e.target.value)}
                      className="rounded border border-slate-200 bg-white font-mono px-3 py-2 text-sm text-slate-800 focus:outline-none"
                    >
                      {formsList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.form_name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1 flex-1 max-w-sm">
                  <span className="text-xs font-semibold text-slate-500 uppercase block">
                    Inbox Search
                  </span>
                  <div className="relative">
                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search messages, names, departments..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded border border-slate-200 bg-white font-mono py-1.5 pl-9 pr-4 text-sm text-slate-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={handleExportCSV}
                disabled={filteredSubmissions.length === 0}
                className="flex items-center gap-2 rounded bg-rose-600/10 px-4 py-2.5 text-sm font-semibold text-rose-400 border border-rose-500/25 hover:bg-rose-650/20 disabled:opacity-40 transition"
              >
                <Download className="h-4 w-4" />
                <span>Export Submissions to CSV</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white font-mono shadow-xl">
              {loadingSubmissions ? (
                <div className="flex h-64 items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-crimson" />
                </div>
              ) : filteredSubmissions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100">
                        <th className="px-6 py-4 text-xs font-bold uppercase text-slate-500">
                          Date Info
                        </th>
                        {dataKeys.map((key) => (
                          <th
                            key={key}
                            className="px-6 py-4 text-xs font-bold uppercase text-slate-500"
                          >
                            {key.replace(UNDERSCORE_REGEX, " ")}
                          </th>
                        ))}
                        <th className="px-6 py-4 text-xs font-bold uppercase text-slate-500">
                          Status
                        </th>
                        <th className="px-6 py-4 text-xs font-bold uppercase text-slate-500">
                          Staff Notes
                        </th>
                        <th className="px-6 py-4 text-right text-xs font-bold uppercase text-slate-500">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredSubmissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-100 transition">
                          <td className="px-6 py-4 text-xs text-slate-500 font-medium">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {new Date(sub.created_at).toLocaleDateString()}
                            </span>
                          </td>
                          {dataKeys.map((key) => (
                            <td key={key} className="px-6 py-4 text-xs text-slate-800">
                              {sub.submitted_data?.[key] ? (
                                String(sub.submitted_data[key])
                              ) : (
                                <span className="text-slate-500">-</span>
                              )}
                            </td>
                          ))}
                          <td className="px-6 py-4 text-xs">
                            <select
                              value={sub.status || "unread"}
                              onChange={(e) => {
                                if (isSubmissionStatus(e.target.value)) {
                                  handleUpdateSubmission(sub.id, { status: e.target.value });
                                }
                              }}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:outline-none"
                            >
                              <option value="unread">Unread</option>
                              <option value="read">Read</option>
                              <option value="replied">Replied</option>
                            </select>
                          </td>
                          <td className="px-6 py-4 text-xs text-slate-500">
                            <input
                              type="text"
                              defaultValue={sub.notes || ""}
                              placeholder="(No notes added)"
                              aria-label="Staff notes"
                              onBlur={(e) => {
                                const value = e.target.value;
                                if (value !== (sub.notes || ""))
                                  handleUpdateSubmission(sub.id, { notes: value });
                              }}
                              className="w-full min-w-[10rem] rounded border border-transparent bg-transparent px-1 py-0.5 italic focus:border-slate-200 focus:bg-white focus:not-italic focus:outline-none"
                            />
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => handleDeleteSubmission(sub.id)}
                              className="rounded p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-450 transition"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-16 text-center">
                  <Inbox className="h-14 w-14 text-slate-800" />
                  <h3 className="mt-4 text-base font-bold text-navy">No submissions found</h3>
                  <p className="mt-2 max-w-sm text-xs text-slate-500">
                    Submissions will display here once visitors submit forms on the college portal.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "forms" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white font-mono overflow-hidden">
              <div className="divide-y divide-slate-200">
                {formsList.map((form) => (
                  <div
                    key={form.id}
                    className="flex items-center justify-between p-5 hover:bg-slate-50 transition"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800">{form.form_name}</h4>
                      <p className="text-[10px] text-crimson font-mono mt-0.5">
                        FieldsCount:{" "}
                        {Array.isArray(form.fields_config) ? form.fields_config.length : 0}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenEditForm(form)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteForm(form)}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {isFormModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-950/80 p-4 z-50">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-navy mb-4">
              {editingForm ? "Edit Form Template Details" : "Create Inquiry Form Template"}
            </h3>

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 uppercase">
                  Form Template Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Admission Inquiries Form"
                  value={formConfigFields.form_name}
                  onChange={(e) =>
                    setFormConfigFields((p) => ({ ...p, form_name: e.target.value }))
                  }
                  className="w-full rounded border border-slate-200 bg-white font-mono px-3 py-2 text-xs text-slate-800 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 uppercase">
                  URL Identifier (slug)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. admission-inquiry — the code public forms submit under"
                  value={formConfigFields.slug}
                  onChange={(e) => setFormConfigFields((p) => ({ ...p, slug: e.target.value }))}
                  className="w-full rounded border border-slate-200 bg-white font-mono px-3 py-2 text-xs text-slate-800 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 uppercase">
                  Recipient Email Addresses (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g. registrar@svit.ac.in, admissions@svit.ac.in"
                  value={formConfigFields.recipient_emails}
                  onChange={(e) =>
                    setFormConfigFields((p) => ({ ...p, recipient_emails: e.target.value }))
                  }
                  className="w-full rounded border border-slate-200 bg-white font-mono px-3 py-2 text-xs text-slate-800 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
                  <span>Configuration structure JSON (fields collection)</span>
                </label>
                <textarea
                  required
                  rows={8}
                  value={formConfigFields.fields_config}
                  onChange={(e) =>
                    setFormConfigFields((p) => ({ ...p, fields_config: e.target.value }))
                  }
                  className="w-full rounded border border-slate-200 bg-white font-mono px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="rounded border border-slate-200 px-4 py-2 text-xs text-slate-500 hover:text-navy"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="rounded bg-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50"
                >
                  {savingForm ? "Saving..." : editingForm ? "Save Changes" : "Create Form"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
