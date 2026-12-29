"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Sparkles,
  ExternalLink,
  Eye,
  EyeOff,
  Save,
  Plus,
  Trash2,
  Pencil,
  GraduationCap,
  ShieldCheck,
  UserCircle2,
  BarChart3,
  FileText,
  LayoutDashboard,
} from "lucide-react";
import { AdminLoadError } from "@/components/admin-next/AdminLoadError";
import { MediaUploader } from "@/components/admin-next/MediaUploader";
import { useUploading } from "@/hooks/useUploading";
import { errorMessage } from "@/lib/errors";
import {
  comparePlacedStudents,
  getPlacementContent,
  getPlacementColleges,
  savePlacementContent,
  EMPTY_PLACEMENT_DATA,
  type CollegeOption,
  type FullPlacementData,
  type PlacementHighlight,
  type PlacementYearPoint,
  type PlacedStudent,
  type RecruiterItem,
  type SectionVisibility,
} from "@/lib/placement.functions";

const ICON_OPTIONS = [
  "Target",
  "MessagesSquare",
  "Briefcase",
  "CalendarCheck",
  "UserCheck",
  "Award",
  "BookOpen",
  "GraduationCap",
  "Building2",
  "Sparkles",
  "CheckCircle2",
  "TrendingUp",
];

export function AdminTnpHubPage() {
  const [data, setData] = useState<FullPlacementData>(EMPTY_PLACEMENT_DATA);
  // What the database held when this screen loaded. A save sends only the differences.
  // Null means it never loaded, and then there is no editor and nothing to save.
  const [loaded, setLoaded] = useState<FullPlacementData | null>(null);
  const [colleges, setColleges] = useState<CollegeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const uploading = useUploading();
  const [activeTab, setActiveTab] = useState<
    "toggles" | "hero" | "about" | "trend" | "students" | "recruiters" | "officer"
  >("toggles");

  const load = useCallback(async () => {
    try {
      const [content, collegeList] = await Promise.all([
        getPlacementContent({ includeDrafts: true }),
        getPlacementColleges(),
      ]);
      setData(content);
      setLoaded(content);
      setColleges(collegeList);
    } catch (err) {
      setLoaded(null);
      toast.error(`Could not load placement content: ${errorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    setLoading(true);
    load();
  };

  const handleSave = async () => {
    if (!loaded) return;
    setSaving(true);
    try {
      const skipped = await savePlacementContent(data, loaded);
      toast.success("Training & Placement Cell content saved.");
      if (skipped.length > 0) {
        toast.warning(
          `Not updated, because someone moved them to the trash: ${skipped.join(", ")}. Restore them from Trash first if you still need them.`,
          { duration: 10000 },
        );
      }
      // Reload so new cards get their real ids. If that fails the editor closes, because
      // saving again from this copy would add the new cards twice.
      await load();
    } catch (err) {
      toast.error(errorMessage(err), { duration: 10000 });
    } finally {
      setSaving(false);
    }
  };

  const updateSections = (key: keyof SectionVisibility, val: boolean) => {
    setData((prev) => ({
      ...prev,
      sectionConfig: {
        ...prev.sectionConfig,
        sections: {
          ...prev.sectionConfig.sections,
          [key]: val,
        },
      },
    }));
  };

  const [newHighlightIcon, setNewHighlightIcon] = useState("Target");
  const [newHighlightLabel, setNewHighlightLabel] = useState("");

  const addHighlight = () => {
    if (!newHighlightLabel.trim()) {
      toast.error("Highlight label is required");
      return;
    }
    const item: PlacementHighlight = {
      id: `h_${Date.now()}`,
      icon: newHighlightIcon,
      label: newHighlightLabel.trim(),
    };
    setData((prev) => ({
      ...prev,
      sectionConfig: {
        ...prev.sectionConfig,
        highlights: [...(prev.sectionConfig?.highlights || []), item],
      },
    }));
    setNewHighlightLabel("");
    toast.success("Highlight added");
  };

  const deleteHighlight = (id: string) => {
    setData((prev) => ({
      ...prev,
      sectionConfig: {
        ...prev.sectionConfig,
        highlights: (prev.sectionConfig?.highlights || []).filter((h) => h.id !== id),
      },
    }));
  };

  const [newYear, setNewYear] = useState("2026");
  const [newPlaced, setNewPlaced] = useState("220");
  const [newPct, setNewPct] = useState("95");

  const addTrendYear = () => {
    if (!newYear.trim()) {
      toast.error("Year is required");
      return;
    }
    const point: PlacementYearPoint = {
      year: newYear.trim(),
      studentsPlaced: parseInt(newPlaced, 10) || 0,
      placementPercentage: parseFloat(newPct) || 0,
    };
    setData((prev) => ({
      ...prev,
      graphicalData: [...prev.graphicalData, point],
    }));
    setNewYear(`${parseInt(newYear, 10) + 1 || 2027}`);
    toast.success("Trend data point added");
  };

  const deleteTrendYear = (year: string) => {
    setData((prev) => ({
      ...prev,
      graphicalData: prev.graphicalData.filter((g) => g.year !== year),
    }));
  };

  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState<PlacedStudent>({
    id: "",
    studentName: "",
    companyName: "",
    batchYear: String(new Date().getFullYear()),
    photo: null,
    sortOrder: null,
    collegeId: "",
    status: "published",
  });

  const openAddStudent = () => {
    setEditingStudentId(null);
    setStudentForm({
      id: `s_${Date.now()}`,
      studentName: "",
      companyName: "",
      batchYear: String(new Date().getFullYear()),
      photo: null,
      sortOrder: null,
      collegeId: colleges[0]?.slug ?? "",
      status: "published",
    });
    setShowStudentModal(true);
  };

  const openEditStudent = (s: PlacedStudent) => {
    setEditingStudentId(s.id);
    setStudentForm({ ...s });
    setShowStudentModal(true);
  };

  const saveStudent = () => {
    if (!studentForm.studentName.trim() || !studentForm.companyName.trim()) {
      toast.error("Student name and company name are required");
      return;
    }
    if (!studentForm.collegeId) {
      toast.error("Pick the college this student belongs to");
      return;
    }

    if (editingStudentId) {
      setData((prev) => ({
        ...prev,
        placedStudents: prev.placedStudents
          .map((s) => (s.id === editingStudentId ? studentForm : s))
          .sort(comparePlacedStudents),
      }));
      toast.success("Student card updated");
    } else {
      const nextStudent: PlacedStudent = {
        ...studentForm,
        createdAt: studentForm.createdAt ?? new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        placedStudents: [nextStudent, ...prev.placedStudents].sort(comparePlacedStudents),
      }));
      toast.success("Student card added");
    }
    setShowStudentModal(false);
  };

  const deleteStudent = (id: string) => {
    setData((prev) => ({
      ...prev,
      placedStudents: prev.placedStudents.filter((s) => s.id !== id),
    }));
    toast.success("Student card deleted");
  };

  const [showRecruiterModal, setShowRecruiterModal] = useState(false);
  const [editingRecruiterId, setEditingRecruiterId] = useState<string | null>(null);
  const [recruiterForm, setRecruiterForm] = useState<RecruiterItem>({
    id: "",
    companyName: "",
    logo: null,
  });

  const openAddRecruiter = () => {
    setEditingRecruiterId(null);
    setRecruiterForm({ id: `r_${Date.now()}`, companyName: "", logo: null });
    setShowRecruiterModal(true);
  };

  const openEditRecruiter = (r: RecruiterItem) => {
    setEditingRecruiterId(r.id);
    setRecruiterForm({ ...r });
    setShowRecruiterModal(true);
  };

  const saveRecruiter = () => {
    if (!recruiterForm.companyName.trim()) {
      toast.error("Company name is required");
      return;
    }

    if (editingRecruiterId) {
      setData((prev) => ({
        ...prev,
        recruiters: prev.recruiters.map((r) => (r.id === editingRecruiterId ? recruiterForm : r)),
      }));
      toast.success("Recruiter logo updated");
    } else {
      setData((prev) => ({
        ...prev,
        recruiters: [...prev.recruiters, recruiterForm],
      }));
      toast.success("Recruiter logo added");
    }
    setShowRecruiterModal(false);
  };

  const deleteRecruiter = (id: string) => {
    setData((prev) => ({
      ...prev,
      recruiters: prev.recruiters.filter((r) => r.id !== id),
    }));
    toast.success("Recruiter deleted");
  };

  if (loading) {
    return (
      <div className="max-w-5xl py-20 text-center text-sm font-semibold text-slate-500">
        Loading Training &amp; Placement content…
      </div>
    );
  }

  if (!loaded) return <AdminLoadError what="Training & Placement content" onRetry={retry} />;

  return (
    <div className="max-w-5xl space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-crimson" />
            Training &amp; Placement Hub Manager
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Full control over /placement hero, metric ticker, about block, trend statistics, placed
            student showcase, recruiter wall, and officer contact card.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/placement"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            Preview Public /placement
          </a>
          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-1.5 text-xs font-bold text-white hover:bg-navy/90 transition shadow-xs disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5 text-gold" />
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: "toggles", label: "Section Toggles", icon: Eye },
            { id: "hero", label: "Hero & Ticker", icon: LayoutDashboard },
            { id: "about", label: "About & Services", icon: FileText },
            { id: "trend", label: "Trend Graph", icon: BarChart3 },
            { id: "students", label: "Placed Students", icon: GraduationCap },
            { id: "recruiters", label: "Recruiters", icon: ShieldCheck },
            { id: "officer", label: "TNP Officer", icon: UserCircle2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${isActive ? "bg-navy text-white shadow-xs" : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"}`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "toggles" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Public Section Toggles</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Toggle any of the body sections on or off. Disabled sections will be hidden on the
              public /placement page without code changes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {[
              {
                key: "about",
                label: "About T&P Cell Block",
                desc: "Highlights list & institutional overview card",
              },
              {
                key: "trend",
                label: "Year-on-Year Trend Chart",
                desc: "Interactive bar chart & summary stats",
              },
              {
                key: "placedStudents",
                label: "Placed Students Showcase",
                desc: "Student cards with photos & pagination",
              },
              {
                key: "recruiters",
                label: "Recruiting Partners Logo Wall",
                desc: "Partner logo grid with pagination",
              },
              {
                key: "officer",
                label: "T&P Officer Contact Card",
                desc: "Leadership details, phone & email",
              },
            ].map((s) => {
              const key = s.key as keyof SectionVisibility;
              const isEnabled = data.sectionConfig?.sections?.[key] ?? true;
              return (
                <div
                  key={s.key}
                  className={`flex items-start justify-between rounded-xl border p-4 transition ${isEnabled ? "border-navy/30 bg-navy/5" : "border-slate-200 bg-slate-50 opacity-60"}`}
                >
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-navy flex items-center gap-1.5">
                      {isEnabled ? (
                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      {s.label}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-tight">{s.desc}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateSections(key, !isEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${isEnabled ? "bg-navy" : "bg-slate-300"}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isEnabled ? "translate-x-5" : "translate-x-0"}`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "hero" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Hero Banner &amp; Metric Ticker Data</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Hero Title</label>
              <input
                type="text"
                value={data.heroTitle}
                onChange={(e) => setData({ ...data, heroTitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Hero Subtitle</label>
              <input
                type="text"
                value={data.heroSubtitle}
                onChange={(e) => setData({ ...data, heroSubtitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Highest Package (Free text)
              </label>
              <input
                type="text"
                value={data.highestPackage}
                onChange={(e) => setData({ ...data, highestPackage: e.target.value })}
                placeholder="e.g. ₹42 LPA"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Average Package (Free text)
              </label>
              <input
                type="text"
                value={data.averagePackage}
                onChange={(e) => setData({ ...data, averagePackage: e.target.value })}
                placeholder="e.g. ₹11.5 LPA"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "about" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Institutional About Paragraph</h2>
            <textarea
              rows={4}
              value={data.aboutText}
              onChange={(e) => setData({ ...data, aboutText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-800 focus:border-navy focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              Support Services &amp; Highlight Badges
            </h2>

            <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <select
                value={newHighlightIcon}
                onChange={(e) => setNewHighlightIcon(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-slate-800 focus:outline-none bg-white"
              >
                {ICON_OPTIONS.map((icon) => (
                  <option key={icon} value={icon}>
                    {icon}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={newHighlightLabel}
                onChange={(e) => setNewHighlightLabel(e.target.value)}
                placeholder="Highlight title/description..."
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:outline-none bg-white"
              />

              <button
                type="button"
                onClick={addHighlight}
                className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy/90 transition"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>

            <div className="space-y-2">
              {(data.sectionConfig?.highlights || []).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-navy/10 px-2 py-0.5 text-[10px] font-bold text-navy">
                      {h.icon}
                    </span>
                    <span className="text-xs font-semibold text-slate-800">{h.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteHighlight(h.id)}
                    className="text-rose-500 hover:text-rose-700 p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "trend" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Year-on-Year Trend Graph Points</h2>

          <div className="flex flex-wrap items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">Year</label>
              <input
                type="text"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                placeholder="2026"
                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-800 bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Students Placed
              </label>
              <input
                type="number"
                value={newPlaced}
                onChange={(e) => setNewPlaced(e.target.value)}
                placeholder="220"
                className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-800 bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">Placement %</label>
              <input
                type="number"
                value={newPct}
                onChange={(e) => setNewPct(e.target.value)}
                placeholder="95"
                className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-800 bg-white"
              />
            </div>
            <button
              type="button"
              onClick={addTrendYear}
              className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy/90 transition mt-4"
            >
              <Plus className="h-3.5 w-3.5" /> Add Year Point
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2">
            {data.graphicalData.map((pt) => (
              <div
                key={pt.year}
                className="relative flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-center"
              >
                <button
                  type="button"
                  onClick={() => deleteTrendYear(pt.year)}
                  className="absolute top-1.5 right-1.5 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
                <div className="font-display text-base font-extrabold text-navy">{pt.year}</div>
                <div className="text-xs font-bold text-emerald-600 mt-1">
                  {pt.placementPercentage}%
                </div>
                <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                  {pt.studentsPlaced} Placed
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "students" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Placed Student Cards</h2>
              <p className="text-xs text-slate-500">
                Cards with a manual Display Order appear first (lowest first); all others sort
                automatically by latest batch &amp; entry.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddStudent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy/90 transition"
            >
              <Plus className="h-3.5 w-3.5 text-gold" /> Add Student
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {data.placedStudents.map((s) => (
              <div
                key={s.id}
                className={`group relative flex flex-col items-center rounded-xl border p-3 text-center transition ${s.status === "draft" ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-white hover:border-navy"}`}
              >
                {s.sortOrder !== null && s.sortOrder !== undefined && (
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-navy/10 px-1.5 py-0.5 text-[9px] font-bold text-navy">
                    #{s.sortOrder}
                  </span>
                )}
                {s.status === "draft" && (
                  <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 border border-amber-300">
                    Draft
                  </span>
                )}
                <div className="h-14 w-14 rounded-full bg-navy/10 overflow-hidden flex items-center justify-center mb-2">
                  {s.photo ? (
                    <img src={s.photo} alt={s.studentName} className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-bold text-xs text-navy">
                      {s.studentName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold text-navy truncate w-full">{s.studentName}</div>
                <div className="text-[11px] font-semibold text-slate-600 truncate w-full">
                  {s.companyName}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Batch {s.batchYear}</div>

                <div className="mt-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => openEditStudent(s)}
                    className="p-1 text-slate-500 hover:text-navy"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteStudent(s.id)}
                    className="p-1 text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "recruiters" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recruiting Partner Logos</h2>
              <p className="text-xs text-slate-500">Manage corporate recruiter names and logos.</p>
            </div>
            <button
              type="button"
              onClick={openAddRecruiter}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy/90 transition"
            >
              <Plus className="h-3.5 w-3.5 text-gold" /> Add Recruiter
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {data.recruiters.map((r) => (
              <div
                key={r.id}
                className="group relative flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-center hover:border-navy transition"
              >
                <div className="h-10 w-full flex items-center justify-center">
                  {r.logo ? (
                    <img
                      src={r.logo}
                      alt={r.companyName}
                      className="max-h-8 max-w-[80%] object-contain"
                    />
                  ) : (
                    <span className="font-bold text-xs text-navy">{r.companyName}</span>
                  )}
                </div>
                <div className="text-xs font-bold text-slate-800 truncate w-full mt-2">
                  {r.companyName}
                </div>

                <div className="mt-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => openEditRecruiter(r)}
                    className="p-1 text-slate-500 hover:text-navy"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecruiter(r.id)}
                    className="p-1 text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "officer" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">
            Placement Officer &amp; Leadership Details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">Officer Photo</label>
              <MediaUploader
                value={data.officer.photo || ""}
                onChange={(url) =>
                  setData({ ...data, officer: { ...data.officer, photo: url || null } })
                }
                type="image"
              />
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Officer Name</label>
                <input
                  type="text"
                  value={data.officer.name}
                  onChange={(e) =>
                    setData({ ...data, officer: { ...data.officer, name: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Designation</label>
                <input
                  type="text"
                  value={data.officer.designation}
                  onChange={(e) =>
                    setData({ ...data, officer: { ...data.officer, designation: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={data.officer.phone}
                    onChange={(e) =>
                      setData({ ...data, officer: { ...data.officer, phone: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Email</label>
                  <input
                    type="text"
                    value={data.officer.email}
                    onChange={(e) =>
                      setData({ ...data, officer: { ...data.officer, email: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {editingStudentId ? "Edit Placed Student Card" : "Add Placed Student Card"}
            </h3>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Student Name</label>
                <input
                  type="text"
                  value={studentForm.studentName}
                  onChange={(e) => setStudentForm({ ...studentForm, studentName: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Company Name</label>
                <input
                  type="text"
                  value={studentForm.companyName}
                  onChange={(e) => setStudentForm({ ...studentForm, companyName: e.target.value })}
                  placeholder="e.g. Google"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Batch Year</label>
                  <input
                    type="text"
                    value={studentForm.batchYear}
                    onChange={(e) => setStudentForm({ ...studentForm, batchYear: e.target.value })}
                    placeholder="2024"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">College</label>
                  <select
                    value={studentForm.collegeId}
                    onChange={(e) => setStudentForm({ ...studentForm, collegeId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white"
                  >
                    <option value="">Select a college…</option>
                    {colleges.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Visibility</label>
                  <select
                    value={studentForm.status ?? "published"}
                    onChange={(e) =>
                      setStudentForm({
                        ...studentForm,
                        status: e.target.value as PlacedStudent["status"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white"
                  >
                    <option value="published">Published — shown on the Placement page</option>
                    <option value="draft">Draft — saved but hidden from the site</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Display Order (Optional)
                  </label>
                  <input
                    type="number"
                    value={studentForm.sortOrder ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      setStudentForm({
                        ...studentForm,
                        sortOrder:
                          parsed !== null && Number.isFinite(parsed) ? Math.trunc(parsed) : null,
                      });
                    }}
                    placeholder="Auto (latest first)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>
              <p className="-mt-1 text-[11px] text-slate-500">
                Leave Display Order blank to sort automatically by latest batch year &amp; entry.
              </p>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Student Photo</label>
                <MediaUploader
                  value={studentForm.photo || ""}
                  onChange={(url) => setStudentForm({ ...studentForm, photo: url || null })}
                  type="image"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveStudent}
                className="rounded-lg bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy/90"
              >
                Save Card
              </button>
            </div>
          </div>
        </div>
      )}

      {showRecruiterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {editingRecruiterId ? "Edit Recruiter Logo" : "Add Recruiter Logo"}
            </h3>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Company Name</label>
                <input
                  type="text"
                  value={recruiterForm.companyName}
                  onChange={(e) =>
                    setRecruiterForm({ ...recruiterForm, companyName: e.target.value })
                  }
                  placeholder="e.g. TCS"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Company Logo</label>
                <MediaUploader
                  value={recruiterForm.logo || ""}
                  onChange={(url) => setRecruiterForm({ ...recruiterForm, logo: url || null })}
                  type="image"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRecruiterModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveRecruiter}
                className="rounded-lg bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy/90"
              >
                Save Recruiter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
