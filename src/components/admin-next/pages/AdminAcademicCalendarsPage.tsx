"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Edit2,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AdminUser } from "@/app/lib/auth/admin";
import { useUserScope } from "@/hooks/useUserScope";
import { formatCalendarFileSize, type AcademicCalendar } from "@/lib/academic-calendars.functions";
import {
  deleteAcademicCalendar,
  getAcademicCalendarFormLookups,
  getAllAcademicCalendarsAdmin,
  markAcademicCalendarAsLatest,
  uploadAcademicCalendarPdf,
  upsertAcademicCalendar,
  type AdminCalendarCollegeOption,
  type AdminCalendarCourseOption,
} from "@/lib/academic-calendars-next";
import { errorMessage } from "@/lib/errors";
import { EditConflictError } from "@/lib/save-record";

const HTTP_URL_REGEX = /^https?:\/\//i;

interface EffectiveRights {
  isGlobal: boolean;
  canWriteCollegeWide: boolean;
  allowedTrustIds: Set<string>;
  allowedInstituteIds: Set<string>;
  allowedCollegeIds: Set<string>;
  allowedDepartmentIds: Set<string>;
  summaryLabel: string;
}

function buildDefaultAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed: June (5) onwards starts next academic year
  const start = month >= 5 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

interface FormState {
  id?: string;
  /** The calendar as it was when the form was opened. */
  opened?: AcademicCalendar;
  college_id: string;
  course_id: string; // "" represents college-wide (NULL)
  title: string;
  academic_year: string;
  term: string;
  effective_from: string;
  pdf_url: string;
  file_name: string;
  file_size: number | null;
  is_latest: boolean;
  sort_order: string;
  status: "draft" | "published" | "archived";
}

function computeEffectiveRights(
  admin: AdminUser,
  userScope: ReturnType<typeof useUserScope>,
): EffectiveRights {
  const calendarSections = admin.sections.filter((s) => s.code === "academic_calendars");

  const isGlobal =
    userScope.level === "global" || calendarSections.some((s) => s.scope_type === "global");

  const allowedTrustIds = new Set<string>(userScope.trustIds);
  const allowedInstituteIds = new Set<string>(userScope.instituteIds);
  const allowedCollegeIds = new Set<string>(userScope.collegeIds);
  const allowedDepartmentIds = new Set<string>(userScope.departmentIds);

  for (const grant of calendarSections) {
    if (grant.scope_type === "institute" && grant.institute_id) {
      allowedInstituteIds.add(grant.institute_id);
    } else if (grant.scope_type === "college" && grant.college_id) {
      allowedCollegeIds.add(grant.college_id);
    } else if (grant.scope_type === "department" && grant.department_id) {
      allowedDepartmentIds.add(grant.department_id);
    }
  }

  const hasCollegeOrAbove =
    isGlobal ||
    allowedTrustIds.size > 0 ||
    allowedInstituteIds.size > 0 ||
    allowedCollegeIds.size > 0;

  let summaryLabel = "Department Admin — course-specific calendars in your assigned department(s)";
  if (isGlobal) {
    summaryLabel = "Global Access — upload calendars for any college or course";
  } else if (allowedTrustIds.size > 0 || allowedInstituteIds.size > 0) {
    summaryLabel = "Institute / Trust Scope — upload calendars across colleges under your scope";
  } else if (allowedCollegeIds.size > 0) {
    summaryLabel =
      "College Scope — upload college-wide & course calendars for your assigned college(s)";
  }

  return {
    isGlobal,
    canWriteCollegeWide: hasCollegeOrAbove,
    allowedTrustIds,
    allowedInstituteIds,
    allowedCollegeIds,
    allowedDepartmentIds,
    summaryLabel,
  };
}

export function AdminAcademicCalendarsPage({ admin }: { admin: AdminUser }) {
  const userScope = useUserScope(admin.roles);
  const rights = useMemo(() => computeEffectiveRights(admin, userScope), [admin, userScope]);

  const [calendars, setCalendars] = useState<AcademicCalendar[]>([]);
  const [colleges, setColleges] = useState<AdminCalendarCollegeOption[]>([]);
  const [courses, setCourses] = useState<AdminCalendarCourseOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterCollegeId, setFilterCollegeId] = useState<string>("all");
  const [filterYear, setFilterYear] = useState<string>("all");
  const [filterLatestOnly, setFilterLatestOnly] = useState<boolean>(false);

  // Modal / Form state
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadMode, setUploadMode] = useState<"upload" | "url">("upload");
  const [urlDraft, setUrlDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [calData, lookups] = await Promise.all([
        getAllAcademicCalendarsAdmin(),
        getAcademicCalendarFormLookups(),
      ]);
      setCalendars(calData);
      setColleges(lookups.colleges);
      setCourses(lookups.courses);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load academic calendars"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter colleges & courses to only those the signed-in admin can write to
  const writableCourses = useMemo(() => {
    if (rights.isGlobal) return courses;
    return courses.filter((crs) => {
      if (crs.department_id && rights.allowedDepartmentIds.has(crs.department_id)) return true;
      if (crs.college_id && rights.allowedCollegeIds.has(crs.college_id)) return true;
      const col = colleges.find((c) => c.id === crs.college_id);
      if (!col) return false;
      if (col.institute_id && rights.allowedInstituteIds.has(col.institute_id)) return true;
      if (col.trust_id && rights.allowedTrustIds.has(col.trust_id)) return true;
      return false;
    });
  }, [courses, colleges, rights]);

  const writableColleges = useMemo(() => {
    if (rights.isGlobal) return colleges;
    const deptCourseCollegeIds = new Set(
      writableCourses.map((c) => c.college_id).filter((id): id is string => !!id),
    );
    return colleges.filter((col) => {
      if (rights.allowedCollegeIds.has(col.id)) return true;
      if (col.institute_id && rights.allowedInstituteIds.has(col.institute_id)) return true;
      if (col.trust_id && rights.allowedTrustIds.has(col.trust_id)) return true;
      return deptCourseCollegeIds.has(col.id);
    });
  }, [colleges, writableCourses, rights]);

  const canWriteCalendarRow = useCallback(
    (row: AcademicCalendar): boolean => {
      if (rights.isGlobal) return true;
      const col = colleges.find((c) => c.id === row.college_id);
      if (rights.allowedCollegeIds.has(row.college_id)) return true;
      if (col?.institute_id && rights.allowedInstituteIds.has(col.institute_id)) return true;
      if (col?.trust_id && rights.allowedTrustIds.has(col.trust_id)) return true;
      if (row.course?.department_id && rights.allowedDepartmentIds.has(row.course.department_id)) {
        return true;
      }
      return false;
    },
    [colleges, rights],
  );

  // Courses belonging to the currently selected college in the modal
  const coursesForSelectedCollege = useMemo(() => {
    if (!form?.college_id) return [];
    return writableCourses.filter((c) => c.college_id === form.college_id);
  }, [writableCourses, form?.college_id]);

  // Distinct years for table filter
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(calendars.map((c) => c.academic_year))).sort((a, b) =>
      b.localeCompare(a),
    );
    return years;
  }, [calendars]);

  const filteredCalendars = useMemo(() => {
    return calendars.filter((item) => {
      if (filterCollegeId !== "all" && item.college_id !== filterCollegeId) return false;
      if (filterYear !== "all" && item.academic_year !== filterYear) return false;
      if (filterLatestOnly && !item.is_latest) return false;
      return true;
    });
  }, [calendars, filterCollegeId, filterYear, filterLatestOnly]);

  function openCreateModal() {
    const defaultCollegeId = writableColleges[0]?.id ?? "";
    const firstWritableCourse =
      writableCourses.find((c) => c.college_id === defaultCollegeId)?.id ?? "";
    setForm({
      college_id: defaultCollegeId,
      course_id: rights.canWriteCollegeWide ? "" : firstWritableCourse,
      title: "",
      academic_year: buildDefaultAcademicYear(),
      term: "",
      effective_from: "",
      pdf_url: "",
      file_name: "",
      file_size: null,
      is_latest: true,
      sort_order: "0",
      status: "published",
    });
    setUploadMode("upload");
    setUrlDraft("");
    setFormOpen(true);
  }

  function openEditModal(row: AcademicCalendar) {
    setForm({
      id: row.id,
      opened: row,
      college_id: row.college_id,
      course_id: row.course_id ?? "",
      title: row.title,
      academic_year: row.academic_year,
      term: row.term ?? "",
      effective_from: row.effective_from ?? "",
      pdf_url: row.pdf_url,
      file_name: row.file_name ?? "",
      file_size: row.file_size,
      is_latest: row.is_latest,
      sort_order: String(row.sort_order ?? 0),
      status: row.status,
    });
    setUploadMode("upload");
    setUrlDraft(row.pdf_url);
    setFormOpen(true);
  }

  function handleCollegeChange(newCollegeId: string) {
    if (!form) return;
    const availableCourses = writableCourses.filter((c) => c.college_id === newCollegeId);
    const keepCurrentCourse = availableCourses.some((c) => c.id === form.course_id);
    const nextCourseId = keepCurrentCourse
      ? form.course_id
      : rights.canWriteCollegeWide
        ? ""
        : (availableCourses[0]?.id ?? "");
    setForm({ ...form, college_id: newCollegeId, course_id: nextCourseId });
  }

  function applySuggestedTitle() {
    if (!form) return;
    const col = colleges.find((c) => c.id === form.college_id);
    const crs = courses.find((c) => c.id === form.course_id);
    const scopeLabel = crs ? crs.short_name || crs.name : col?.code || col?.name || "";
    const parts = [scopeLabel, "Academic Calendar", form.academic_year.trim()];
    if (form.term.trim()) parts.push(`(${form.term.trim()})`);
    setForm({ ...form, title: parts.filter(Boolean).join(" ") });
  }

  async function handlePdfFileSelected(file: File) {
    if (!form) return;
    setUploadingPdf(true);
    try {
      const uploaded = await uploadAcademicCalendarPdf(file);
      setForm((prev) =>
        prev
          ? {
              ...prev,
              pdf_url: uploaded.publicUrl,
              file_name: uploaded.fileName,
              file_size: uploaded.fileSize,
            }
          : prev,
      );
      toast.success("Academic Calendar PDF uploaded!");
    } catch (err) {
      toast.error(errorMessage(err, "PDF upload failed"));
    } finally {
      setUploadingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleApplyUrl() {
    if (!form) return;
    const trimmed = urlDraft.trim();
    if (!HTTP_URL_REGEX.test(trimmed)) {
      toast.error("Please enter a valid https:// or http:// PDF URL");
      return;
    }
    const derivedName = trimmed.split("/").pop()?.split("?")[0] || "academic-calendar.pdf";
    setForm({
      ...form,
      pdf_url: trimmed,
      file_name: form.file_name || derivedName,
      file_size: null,
    });
    toast.success("PDF link attached");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;

    if (!form.college_id) {
      toast.error("Please select a college");
      return;
    }
    if (!rights.canWriteCollegeWide && !form.course_id) {
      toast.error("Department-scoped users must select a specific course in their department");
      return;
    }
    if (!form.title.trim()) {
      toast.error("Please enter a title");
      return;
    }
    if (!form.academic_year.trim()) {
      toast.error("Please enter an academic year (e.g. 2026-27)");
      return;
    }
    if (!form.pdf_url.trim()) {
      toast.error("Please upload an Academic Calendar PDF or paste a PDF URL");
      return;
    }

    setSaving(true);
    try {
      await upsertAcademicCalendar(
        {
          id: form.id,
          college_id: form.college_id,
          course_id: form.course_id || null,
          title: form.title.trim(),
          academic_year: form.academic_year.trim(),
          term: form.term.trim() || null,
          effective_from: form.effective_from || null,
          pdf_url: form.pdf_url.trim(),
          file_name: form.file_name.trim() || null,
          file_size: form.file_size,
          is_latest: form.is_latest,
          sort_order: Number(form.sort_order) || 0,
          status: form.status,
        },
        form.opened,
      );
      toast.success(form.id ? "Academic calendar updated" : "Academic calendar published");
      setFormOpen(false);
      setForm(null);
      await loadData();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save academic calendar"), { duration: 8000 });
      if (err instanceof EditConflictError) loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleSetLatest(id: string) {
    try {
      await markAcademicCalendarAsLatest(id);
      toast.success("Marked as latest calendar");
      await loadData();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update latest flag"));
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteAcademicCalendar(id);
      toast.success("Academic calendar removed");
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete academic calendar"));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-crimson" />
            Academic Calendars
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Upload and manage college-wide and course-wise Academic Calendar PDFs shown dynamically
            on the public website.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          disabled={writableColleges.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-crimson/90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Upload Calendar PDF
        </button>
      </div>

      {/* Explicit scope/rights banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <ShieldCheck className="h-4 w-4 shrink-0 text-navy mt-0.5" />
        <div>
          <span className="font-semibold text-navy">Your Permissions:</span> {rights.summaryLabel}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <select
          value={filterCollegeId}
          onChange={(e) => setFilterCollegeId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-navy"
          aria-label="Filter by college"
        >
          <option value="all">All Colleges</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>

        <select
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-navy"
          aria-label="Filter by academic year"
        >
          <option value="all">All Academic Years</option>
          {availableYears.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer ml-1">
          <input
            type="checkbox"
            checked={filterLatestOnly}
            onChange={(e) => setFilterLatestOnly(e.target.checked)}
            className="rounded border-slate-300 text-crimson focus:ring-crimson"
          />
          Latest only
        </label>

        <span className="ml-auto text-xs text-slate-400">
          {filteredCalendars.length} calendar{filteredCalendars.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-crimson" />
            Loading academic calendars...
          </div>
        ) : filteredCalendars.length === 0 ? (
          <div className="py-16 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No academic calendars found</p>
            <p className="mt-1 text-xs text-slate-400">
              Click &ldquo;Upload Calendar PDF&rdquo; to publish a college or course calendar.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Calendar</th>
                  <th className="px-4 py-3 text-left">College</th>
                  <th className="px-4 py-3 text-left">Course</th>
                  <th className="px-4 py-3 text-left">Year / Term</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCalendars.map((row) => {
                  const editable = canWriteCalendarRow(row);
                  const sizeLabel = formatCalendarFileSize(row.file_size);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <FileText className="h-4 w-4 text-crimson shrink-0 mt-0.5" />
                          <div>
                            <div className="font-medium text-navy flex items-center gap-2 flex-wrap">
                              <span>{row.title}</span>
                              {row.is_latest && row.status === "published" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                  <Star className="h-2.5 w-2.5 fill-emerald-600" />
                                  Latest
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                              <a
                                href={row.pdf_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-crimson hover:underline"
                              >
                                {row.file_name || "View PDF"}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              {sizeLabel && <span>({sizeLabel})</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <span className="font-medium">{row.college?.code ?? "—"}</span>
                        {row.college?.name && (
                          <div className="text-xs text-slate-400 max-w-[180px] truncate">
                            {row.college.name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {row.course ? (
                          <span>{row.course.short_name || row.course.name}</span>
                        ) : (
                          <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            All Courses (College-wide)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">{row.academic_year}</div>
                        {row.term && <div className="text-xs text-slate-400">{row.term}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            row.status === "published"
                              ? "bg-emerald-50 text-emerald-700"
                              : row.status === "draft"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {editable ? (
                          <div className="inline-flex items-center gap-1.5">
                            {(!row.is_latest || row.status !== "published") && (
                              <button
                                type="button"
                                onClick={() => handleSetLatest(row.id)}
                                title="Publish & mark as Latest"
                                className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-navy hover:bg-slate-100"
                              >
                                Set Latest
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy"
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            {confirmDeleteId === row.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(row.id)}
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
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formOpen && form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-navy">
                {form.id ? "Edit Academic Calendar" : "Upload Academic Calendar PDF"}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">
                    College <span className="text-crimson">*</span>
                  </label>
                  <select
                    value={form.college_id}
                    onChange={(e) => handleCollegeChange(e.target.value)}
                    disabled={writableColleges.length === 1}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy disabled:bg-slate-100"
                    required
                  >
                    <option value="">Select college...</option>
                    {writableColleges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">
                    Course {rights.canWriteCollegeWide ? "(Optional)" : "*"}
                  </label>
                  <select
                    value={form.course_id}
                    onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy"
                    required={!rights.canWriteCollegeWide}
                  >
                    {rights.canWriteCollegeWide && (
                      <option value="">All Courses (College-wide)</option>
                    )}
                    {coursesForSelectedCollege.map((crs) => (
                      <option key={crs.id} value={crs.id}>
                        {crs.name} ({crs.code})
                      </option>
                    ))}
                  </select>
                  {!rights.canWriteCollegeWide && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Department scope allows course-specific calendars in your department.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">
                    Academic Year <span className="text-crimson">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.academic_year}
                    onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                    placeholder="2026-27"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">
                    Term / Semester
                  </label>
                  <input
                    type="text"
                    value={form.term}
                    onChange={(e) => setForm({ ...form, term: e.target.value })}
                    placeholder="Odd Semester / Annual"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">
                    Effective From
                  </label>
                  <input
                    type="date"
                    value={form.effective_from}
                    onChange={(e) => setForm({ ...form, effective_from: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-navy">
                    Calendar Title <span className="text-crimson">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={applySuggestedTitle}
                    className="inline-flex items-center gap-1 text-xs font-medium text-crimson hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-fill title
                  </button>
                </div>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. SVIT Academic Calendar 2026-27 (Odd Semester)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                  required
                />
              </div>

              {/* PDF Upload Section */}
              <div>
                <label className="block text-xs font-semibold text-navy mb-1.5">
                  Academic Calendar PDF <span className="text-crimson">*</span>
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePdfFileSelected(f);
                  }}
                  className="hidden"
                />

                {form.pdf_url ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-5 w-5 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <a
                          href={form.pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-sm font-medium text-navy hover:text-crimson hover:underline"
                        >
                          {form.file_name || "Uploaded Academic Calendar.pdf"}
                        </a>
                        {formatCalendarFileSize(form.file_size) && (
                          <span className="text-xs text-slate-500">
                            {formatCalendarFileSize(form.file_size)}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, pdf_url: "", file_name: "", file_size: null })
                      }
                      className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Replace
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setUploadMode("upload")}
                        className={`rounded-md px-3 py-1 transition ${
                          uploadMode === "upload"
                            ? "bg-white text-navy shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Upload PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadMode("url")}
                        className={`rounded-md px-3 py-1 transition ${
                          uploadMode === "url"
                            ? "bg-white text-navy shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Paste PDF URL
                      </button>
                    </div>

                    {uploadMode === "upload" ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPdf}
                        className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-slate-400 hover:bg-slate-100 disabled:opacity-60"
                      >
                        {uploadingPdf ? (
                          <>
                            <Loader2 className="h-7 w-7 animate-spin text-crimson mb-1.5" />
                            <span className="text-sm font-medium text-slate-600">
                              Uploading PDF...
                            </span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-6 w-6 text-slate-500 mb-1.5" />
                            <span className="text-sm font-semibold text-navy">
                              Click to choose Academic Calendar PDF
                            </span>
                            <span className="mt-0.5 text-xs text-slate-500">
                              PDF only, up to 15 MB
                            </span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={urlDraft}
                          onChange={(e) => setUrlDraft(e.target.value)}
                          placeholder="https://example.com/academic-calendar.pdf"
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy"
                        />
                        <button
                          type="button"
                          onClick={handleApplyUrl}
                          className="rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy/90"
                        >
                          Use URL
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as FormState["status"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-navy mb-1">Sort Order</label>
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
                      checked={form.is_latest}
                      onChange={(e) => setForm({ ...form, is_latest: e.target.checked })}
                      className="rounded border-slate-300 text-crimson focus:ring-crimson"
                    />
                    <span className="font-medium">Mark as Latest</span>
                  </label>
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                When &ldquo;Mark as Latest&rdquo; and &ldquo;Published&rdquo; are enabled, any
                previous latest calendar for the same College &amp; Course automatically becomes an
                archived/non-latest history entry.
              </p>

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
                  disabled={saving || uploadingPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-5 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {form.id ? "Save Changes" : "Publish Calendar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
