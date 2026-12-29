"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { useUserScope } from "@/hooks/useUserScope";
import type { UserScope } from "@/hooks/useUserScope";
import { MediaUploader } from "@/components/admin-next/MediaUploader";
import {
  StaffMatchDialog,
  type StaffIdentityMatch,
} from "@/components/admin-next/StaffMatchDialog";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Save,
  Award,
  Search,
  X,
  Tag,
  School,
  UserCircle,
  Upload,
  FileUp,
  Briefcase,
  ChevronDown,
  ChevronUp,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Constants, type Database, type Json, type Tables } from "@/integrations/supabase/types";
import { mustChange } from "@/lib/admin-write";
import { saveRecord } from "@/lib/save-record";
import { useUploading } from "@/hooks/useUploading";
import { errorMessage } from "@/lib/errors";
import type { AdminUser } from "@/app/lib/auth/admin";
import {
  parseFacultyCsv,
  importFacultyCsv,
  buildFacultyTemplateCsv,
  undoNewStaff,
  EMPLOYEE_CODE_REGEX,
  type FacultyImportSummary,
} from "@/lib/faculty-import";
import { compareByMuster } from "@/lib/staff-order";
import { findMusterConflict, parseMusterNumber } from "@/lib/muster-check";
import {
  PICKER_DESIGNATION_CATEGORIES,
  STAFF_POST_COLUMNS,
  formatDesignationWithPosts,
  postsForIds,
  type StaffPost,
} from "@/lib/staff-posts";
import {
  parseAchievementsCsv,
  importAchievementsCsv,
  buildAchievementsTemplateCsv,
  type AchievementImportSummary,
} from "@/lib/staff-achievements-import";
import { normalizePhone } from "@/lib/phone";

const WHITESPACE_REGEX = /\s+/g;

type AchievementType =
  "award" | "patent" | "publication" | "research" | "qualification" | "activity";

const ACHIEVEMENT_TYPES: { value: AchievementType; label: string }[] = [
  { value: "qualification", label: "Qualification / Degree" },
  { value: "award", label: "Award / Honor" },
  { value: "patent", label: "Patent" },
  { value: "publication", label: "Publication" },
  { value: "research", label: "Research Project" },
  { value: "activity", label: "Activity" },
];

type WorkExperienceCategory = "industry" | "teaching";

const WORK_EXPERIENCE_CATEGORIES: { value: WorkExperienceCategory; label: string }[] = [
  { value: "industry", label: "Industry" },
  { value: "teaching", label: "Teaching / Academic" },
];

const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

type Tab = "general" | "department" | "experience" | "achievements" | "expertise";

type ContentStatus = Database["public"]["Enums"]["content_status"];

type DepartmentOption = Pick<Tables<"departments">, "id" | "name" | "code" | "college_id">;
type DesignationOption = Pick<
  Tables<"designations">,
  "id" | "title" | "category" | "is_selectable"
>;

/** A staff_department_assignments row as the staff list cards read it. */
type StaffListAssignment = Pick<
  Tables<"staff_department_assignments">,
  "is_primary" | "muster_number" | "post_ids" | "department_id"
> & {
  department: { name: string } | null;
  designation: { title: string } | null;
};

/** A staff list card. The fallback query (no join) leaves the assignments out. */
type StaffListItem = Pick<
  Tables<"staff_profiles">,
  | "id"
  | "title"
  | "first_name"
  | "last_name"
  | "email"
  | "status"
  | "expertise"
  | "metadata"
  | "muster_number"
  | "photo_url"
> & { staff_department_assignments?: StaffListAssignment[] };

/** An assignment in the profile panel's Department tab. */
type StaffAssignment = Pick<
  Tables<"staff_department_assignments">,
  | "id"
  | "department_id"
  | "designation_id"
  | "muster_number"
  | "post_ids"
  | "is_primary"
  | "rank_group"
> & {
  department: { name: string; code: string } | null;
  designation: { title: string } | null;
};

type UnassignedStaff = Database["public"]["Functions"]["list_unassigned_staff"]["Returns"][number];

type OfficeHour = { day: string; time: string };

/**
 * The General tab form: the profile row with office_hours and social_links
 * parsed out of jsonb, muster_number as typed (a string while edited), and
 * `_photoUrl` holding a newly uploaded photo until save.
 */
type GeneralForm = Partial<
  Omit<Tables<"staff_profiles">, "office_hours" | "social_links" | "muster_number">
> & {
  office_hours?: OfficeHour[];
  social_links?: Record<string, string>;
  muster_number?: number | string | null;
  _photoUrl?: string;
};

function isJsonObject(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// office_hours must be an array of {day, time}; older rows held {}.
function parseOfficeHours(value: Json): OfficeHour[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isJsonObject).map((oh) => ({
    day: typeof oh.day === "string" ? oh.day : "",
    time: typeof oh.time === "string" ? oh.time : "",
  }));
}

function parseSocialLinks(value: Json): Record<string, string> {
  if (!isJsonObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

/** The Postgres error code (e.g. "23505" for a unique violation) of a caught Supabase error. */
function errorCode(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    return err.code;
  }
  return undefined;
}

function toContentStatus(value: string): ContentStatus {
  return Constants.public.Enums.content_status.find((s) => s === value) ?? "published";
}

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "general", label: "General", icon: UserCircle },
  { id: "department", label: "Department", icon: School },
  { id: "experience", label: "Experience", icon: Briefcase },
  { id: "achievements", label: "Achievements", icon: Award },
  { id: "expertise", label: "Expertise", icon: Tag },
];

export function AdminStaffWizardsPage({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const userScope = useUserScope(admin.roles);

  const [staffList, setStaffList] = useState<StaffListItem[]>([]);
  const [sortBy, setSortBy] = useState<"name" | "muster">("name");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "not_archived" | "published" | "draft" | "archived"
  >("all");
  const [listLoading, setListLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [panelOpen, setPanelOpen] = useState(false);
  const [isNewMode, setIsNewMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("general");

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [designations, setDesignations] = useState<DesignationOption[]>([]);
  const [posts, setPosts] = useState<StaffPost[]>([]);

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [generalForm, setGeneralForm] = useState<GeneralForm>({});
  const [generalSaving, setGeneralSaving] = useState(false);
  // The profile as it was when the panel was opened, to notice changes by someone else.
  const [openedProfile, setOpenedProfile] = useState<Tables<"staff_profiles"> | null>(null);
  // One small form (department, achievement, tag) is being saved.
  const [adding, setAdding] = useState(false);
  const uploading = useUploading();
  const [assignments, setAssignments] = useState<StaffAssignment[]>([]);
  const [achievements, setAchievements] = useState<Tables<"staff_achievements">[]>([]);
  const [workExperience, setWorkExperience] = useState<Tables<"staff_work_experience">[]>([]);
  const [expertise, setExpertise] = useState<string[]>([]);

  const [newAssignment, setNewAssignment] = useState<{
    department_id: string;
    designation_id: string;
    muster_number: string;
    post_ids: string[];
    is_primary: boolean;
    is_support_staff: boolean;
  }>({
    department_id: "",
    designation_id: "",
    muster_number: "",
    post_ids: [],
    is_primary: false,
    is_support_staff: false,
  });
  const [editingPostsFor, setEditingPostsFor] = useState<string | null>(null);
  const [editingMusterFor, setEditingMusterFor] = useState<string | null>(null);
  const [musterDraft, setMusterDraft] = useState<string>("");
  const [newAchievement, setNewAchievement] = useState<{
    type: AchievementType;
    title: string;
    year: string;
    description: string;
  }>({
    type: "award",
    title: "",
    year: "",
    description: "",
  });
  const emptyWorkExperience = {
    category: "teaching" as WorkExperienceCategory,
    position: "",
    organization: "",
    start_month: "",
    start_year: "",
    end_month: "",
    end_year: "",
    is_current: false,
    description: "",
  };
  const [newWorkExperience, setNewWorkExperience] = useState(emptyWorkExperience);
  const [editingWorkExpId, setEditingWorkExpId] = useState<string | null>(null);
  const [convertingLegacyExpId, setConvertingLegacyExpId] = useState<string | null>(null);
  const [workExpSaving, setWorkExpSaving] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [newStaffForm, setNewStaffForm] = useState({
    title: "Dr.",
    first_name: "",
    middle_name: "",
    last_name: "",
    employee_code: "",
    email: "",
    phone: "",
    department_id: "",
    designation_id: "",
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [staffMatch, setStaffMatch] = useState<StaffIdentityMatch | null>(null);

  const [importFacultyOpen, setImportFacultyOpen] = useState(false);
  const [importAchievementsOpen, setImportAchievementsOpen] = useState(false);

  const [allUnassignedStaff, setAllUnassignedStaff] = useState<UnassignedStaff[]>([]);
  const [unassignedOpen, setUnassignedOpen] = useState(false);
  const [showDeletedUnassigned, setShowDeletedUnassigned] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimForm, setClaimForm] = useState({ department_id: "", designation_id: "" });
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const unassignedStaff = useMemo(
    () =>
      showDeletedUnassigned ? allUnassignedStaff : allUnassignedStaff.filter((s) => !s.deleted_at),
    [allUnassignedStaff, showDeletedUnassigned],
  );

  useEffect(() => {
    loadStaffList();
    loadMasters();
    loadUnassignedStaff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId && !isNewMode) {
      loadDetails(selectedId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function loadStaffList() {
    setListLoading(true);
    try {
      const { data, error } = await supabase
        .from("staff_profiles")
        .select(
          `
          id, title, first_name, last_name, email, status, expertise, metadata, muster_number, photo_url,
          staff_department_assignments(
            is_primary,
            muster_number,
            post_ids,
            department_id,
            department:department_id(name),
            designation:designation_id(title)
          )
        `,
        )
        .is("deleted_at", null)
        .is("staff_department_assignments.deleted_at", null)
        .order("first_name");
      if (error) throw error;
      setStaffList(data || []);
    } catch {
      try {
        const { data } = await supabase
          .from("staff_profiles")
          .select(
            "id, title, first_name, last_name, email, status, expertise, metadata, muster_number, photo_url",
          )
          .is("deleted_at", null)
          .order("first_name");
        setStaffList(data || []);
      } catch (err) {
        // Both the full and the reduced query failed — leave the list as-is,
        // but report why it did not load.
        console.error("Failed to load staff list", err);
      }
    } finally {
      setListLoading(false);
    }
  }

  async function loadMasters() {
    const [{ data: d }, { data: des }, { data: p }] = await Promise.all([
      supabase
        .from("departments")
        .select("id, name, code, college_id")
        .is("deleted_at", null)
        .order("name"),
      supabase
        .from("designations")
        .select("id, title, category, is_selectable")
        .is("deleted_at", null)
        .order("title"),
      supabase
        .from("staff_posts")
        .select(STAFF_POST_COLUMNS)
        .eq("status", "published")
        .is("deleted_at", null)
        .order("sort_order"),
    ]);
    setDepartments(d || []);
    setDesignations(des || []);
    setPosts(p || []);
  }

  async function loadUnassignedStaff() {
    try {
      const { data, error } = await supabase.rpc("list_unassigned_staff", {
        p_include_deleted: true,
      });
      if (error) throw error;
      setAllUnassignedStaff(data || []);
    } catch (err) {
      console.error("Failed to load unassigned staff", err);
    }
  }

  async function handleRestoreUnassigned(staffId: string) {
    setRestoringId(staffId);
    try {
      const { error } = await supabase.rpc("restore_unassigned_staff", {
        p_staff_id: staffId,
      });
      if (error) throw error;
      toast.success("Restored. Assign a department to bring them back into the main list.");
      await loadUnassignedStaff();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRestoringId(null);
    }
  }

  async function handleClaimUnassigned(staffId: string) {
    if (!claimForm.department_id || !claimForm.designation_id) {
      toast.error("Pick a department and designation.");
      return;
    }
    setAdding(true);
    try {
      const { error } = await supabase.from("staff_department_assignments").insert({
        staff_id: staffId,
        department_id: claimForm.department_id,
        designation_id: claimForm.designation_id,
        is_primary: true,
        status: "published",
      });
      if (error) throw error;
      toast.success("Faculty assigned to your department!");
      setClaimingId(null);
      setClaimForm({ department_id: "", designation_id: "" });
      await Promise.all([loadStaffList(), loadUnassignedStaff()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  async function handleDeleteUnassigned(staffId: string) {
    if (
      !confirm(
        "Delete this staff profile? It isn't linked to any department. Only a global admin can restore it from Trash.",
      )
    )
      return;
    try {
      const { error } = await supabase.rpc("delete_unassigned_staff", {
        p_staff_id: staffId,
      });
      if (error) throw error;
      toast.success("Removed.");
      await loadUnassignedStaff();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  /**
   * Loads one person into the panel. `listsOnly` refreshes the departments, experience and
   * achievements after one of them changed, and leaves everything typed in the panel alone.
   */
  async function loadDetails(staffId: string, { listsOnly = false } = {}) {
    if (!listsOnly) {
      setDetailsLoading(true);
      setEditingWorkExpId(null);
      setConvertingLegacyExpId(null);
      setNewWorkExperience(emptyWorkExperience);
    }
    try {
      const [
        { data: gen, error: genErr },
        { data: asgn, error: asgnErr },
        { data: achv, error: achvErr },
        { data: workExp, error: workExpErr },
      ] = await Promise.all([
        supabase.from("staff_profiles").select("*").eq("id", staffId).maybeSingle(),
        supabase
          .from("staff_department_assignments")
          .select(
            "id, department_id, designation_id, muster_number, post_ids, is_primary, rank_group, department:department_id(name,code), designation:designation_id(title)",
          )
          .eq("staff_id", staffId)
          .is("deleted_at", null),
        supabase
          .from("staff_achievements")
          .select("*")
          .eq("staff_id", staffId)
          .is("deleted_at", null)
          .order("year", { ascending: false }),
        supabase
          .from("staff_work_experience")
          .select("*")
          .eq("staff_id", staffId)
          .is("deleted_at", null)
          .order("is_current", { ascending: false })
          .order("start_year", { ascending: false })
          .order("start_month", { ascending: false }),
      ]);
      const firstErr = genErr || asgnErr || achvErr || workExpErr;
      if (firstErr) throw firstErr;
      if (!listsOnly) {
        setOpenedProfile(gen);
        setGeneralForm(
          gen
            ? {
                ...gen,
                office_hours: parseOfficeHours(gen.office_hours),
                social_links: parseSocialLinks(gen.social_links),
              }
            : {},
        );
        setExpertise(gen?.expertise || []);
      }
      setAssignments(asgn || []);
      setAchievements(achv || []);
      setWorkExperience(workExp || []);
    } catch (err) {
      toast.error(`Failed to load profile: ${errorMessage(err)}`);
    } finally {
      setDetailsLoading(false);
    }
  }

  function openCard(id: string) {
    setSelectedId(id);
    setIsNewMode(false);
    setActiveTab("general");
    setPanelOpen(true);
  }

  function openNew() {
    setSelectedId(null);
    setIsNewMode(true);
    setActiveTab("general");
    setNewStaffForm({
      title: "Dr.",
      first_name: "",
      middle_name: "",
      last_name: "",
      employee_code: "",
      email: "",
      phone: "",
      department_id: "",
      designation_id: "",
    });
    setPanelOpen(true);
  }

  function closePanel() {
    setPanelOpen(false);
    setSelectedId(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const employeeCode = newStaffForm.employee_code.trim();
    if (!EMPLOYEE_CODE_REGEX.test(employeeCode)) {
      toast.error(
        "Employee code is required, format: 1–4 digit number + hyphen + initials, e.g. 1265-NIC.",
      );
      return;
    }
    const phone = normalizePhone(newStaffForm.phone);
    if (phone.error) {
      toast.error(phone.error);
      return;
    }
    if (!newStaffForm.department_id || !newStaffForm.designation_id) {
      toast.error(
        "Department and designation are required — every faculty member must belong to at least one department.",
      );
      return;
    }
    setCreateLoading(true);
    try {
      const { data, error } = await supabase.rpc("find_staff_identity_matches", {
        p_employee_code: employeeCode,
        p_email: newStaffForm.email,
      });
      if (error) throw error;
      if (data.length > 0) {
        setStaffMatch(data[0]);
        return;
      }
      await createStaff();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreateLoading(false);
    }
  }

  /** Inserts the profile and its first department from the (already checked) new staff form. */
  async function createStaff() {
    const employeeCode = newStaffForm.employee_code.trim();
    const phone = normalizePhone(newStaffForm.phone);
    let createdId: string | null = null;
    try {
      const { department_id, designation_id, ...profileFields } = newStaffForm;
      const { data, error } = await supabase
        .from("staff_profiles")
        .insert({
          ...profileFields,
          phone: phone.value,
          employee_code: employeeCode,
          status: "published",
          created_by: admin.id,
        })
        .select()
        .single();
      if (error) throw error;
      createdId = data.id;
      const { error: assignmentError } = await supabase
        .from("staff_department_assignments")
        .insert({
          staff_id: data.id,
          department_id,
          designation_id,
          is_primary: true,
          status: "published",
        });
      if (assignmentError) throw assignmentError;
      toast.success("Staff profile created!");
      await loadStaffList();
      setSelectedId(data.id);
      setIsNewMode(false);
      setActiveTab("general");
    } catch (err) {
      if (createdId) await undoNewStaff(supabase, createdId, err);
      throw err;
    }
  }

  async function handleCreateAnyway() {
    setCreateLoading(true);
    try {
      await createStaff();
      setStaffMatch(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreateLoading(false);
    }
  }

  /** Opens the "Unassigned Faculty" panel on this person, keeping what was typed in the form. */
  function startAssigning(staffId: string) {
    setStaffMatch(null);
    closePanel();
    setUnassignedOpen(true);
    setClaimingId(staffId);
    setClaimForm({
      department_id: newStaffForm.department_id,
      designation_id: newStaffForm.designation_id,
    });
    requestAnimationFrame(() => {
      document
        .getElementById(`unassigned-${staffId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  /** The person already works in another department: add them to the one picked in the form. */
  async function handleAddMatchToDepartment(match: StaffIdentityMatch) {
    setCreateLoading(true);
    try {
      const { error } = await supabase.from("staff_department_assignments").insert({
        staff_id: match.id,
        department_id: newStaffForm.department_id,
        designation_id: newStaffForm.designation_id,
        is_primary: false,
        status: "published",
      });
      if (error) throw error;
      const department = departments.find((d) => d.id === newStaffForm.department_id);
      toast.success(`${match.full_name} was added to ${department?.name ?? "the department"}.`);
      await loadStaffList();
      setStaffMatch(null);
      openCard(match.id);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleRestoreMatch(match: StaffIdentityMatch) {
    setCreateLoading(true);
    try {
      if (match.has_department) {
        const { data, error } = await supabase
          .from("staff_profiles")
          .update({
            deleted_at: null,
            deleted_by: null,
            status: "published",
            updated_by: admin.id,
          })
          .eq("id", match.id)
          .select("id");
        if (error) throw error;
        if (!data.length) throw new Error("You don't have permission to restore this profile.");
        await loadStaffList();
        toast.success(`Restored ${match.full_name}. Check the details are up to date.`);
        setStaffMatch(null);
        openCard(match.id);
      } else {
        const { error } = await supabase.rpc("restore_unassigned_staff", {
          p_staff_id: match.id,
        });
        if (error) throw error;
        await loadUnassignedStaff();
        toast.success(`Restored ${match.full_name}. Save a department to finish.`);
        startAssigning(match.id);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setGeneralSaving(true);
    try {
      const currentMeta = generalForm.metadata ?? {};
      const employeeCode = (generalForm.employee_code || "").trim();
      if (!EMPLOYEE_CODE_REGEX.test(employeeCode)) {
        toast.error(
          "Employee code is required, format: 1–4 digit number + hyphen + initials, e.g. 1265-NIC.",
        );
        return;
      }
      const musterNumber = parseMusterNumber(generalForm.muster_number);
      if (musterNumber === undefined) {
        toast.error("Muster number must be a whole number (0 or higher).");
        return;
      }
      const phone = normalizePhone(generalForm.phone);
      if (phone.error) {
        toast.error(phone.error);
        return;
      }
      if (musterNumber !== null) {
        // Only check departments whose assignment falls back to the profile default.
        const departmentIds = [
          ...new Set(
            assignments
              .filter((a) => a.muster_number === null || a.muster_number === undefined)
              .map((a) => a.department_id)
              .filter(Boolean),
          ),
        ];
        const clash = await findMusterConflict(supabase, musterNumber, departmentIds, selectedId);
        if (clash) {
          toast.error(`Muster number ${musterNumber} is already assigned to ${clash}.`);
          return;
        }
      }
      const saved = await saveRecord<Tables<"staff_profiles">>(supabase, "staff_profiles", {
        id: selectedId,
        loaded: openedProfile ?? {},
        edited: {
          title: generalForm.title,
          first_name: generalForm.first_name,
          middle_name: generalForm.middle_name || null,
          last_name: generalForm.last_name,
          employee_code: employeeCode,
          email: generalForm.email,
          phone: phone.value,
          bio: generalForm.bio,
          qualification: generalForm.qualification || null,
          muster_number: musterNumber,
          photo_url: generalForm._photoUrl ?? generalForm.photo_url ?? null,
          office_hours: (generalForm.office_hours || []).filter(
            (oh) => oh.day.trim() && oh.time.trim(),
          ),
          social_links: Object.fromEntries(
            Object.entries(generalForm.social_links || {}).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string" && entry[1].trim() !== "",
            ),
          ),
          metadata: currentMeta,
          status: generalForm.status || "published",
        },
        stamp: { updated_by: admin.id },
      });
      setOpenedProfile(saved);
      toast.success("Profile saved!");
      loadStaffList();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setGeneralSaving(false);
    }
  }

  /** Every department this person is in, including ones this admin cannot see otherwise. */
  async function loadStaffDepartments(staffId: string) {
    const { data, error } = await supabase.rpc("list_staff_departments", {
      p_staff_id: staffId,
    });
    if (error) throw error;
    return data;
  }

  // A global admin moves the whole profile to the trash. Anyone else only takes the person out
  // of their own departments, unless there is no other department left. The database enforces
  // the same rule (staff_profiles_guard_trash).
  async function handleRemoveStaff(staff: StaffListItem) {
    const name = `${staff.first_name || ""} ${staff.last_name || ""}`.trim() || "this person";
    try {
      const staffDepartments = await loadStaffDepartments(staff.id);
      const names = (list: typeof staffDepartments) =>
        list.map((d) => d.department_name).join(", ");
      const own = staffDepartments.filter((d) => d.can_write);
      const others = staffDepartments.filter((d) => !d.can_write);

      if (others.length > 0) {
        if (own.length === 0) {
          toast.error(`${name} belongs to ${names(others)}. Only their admins can remove them.`);
          return;
        }
        if (!confirm(`Take ${name} out of ${names(own)}? They stay in ${names(others)}.`)) return;
        await mustChange(
          supabase
            .from("staff_department_assignments")
            .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
            .eq("staff_id", staff.id)
            .in(
              "department_id",
              own.map((d) => d.department_id),
            )
            .is("deleted_at", null)
            .select("id"),
          own.length,
        );
        toast.success(`${name} was taken out of ${names(own)}.`);
      } else {
        const everywhere =
          own.length > 1 ? ` This takes them out of all their departments: ${names(own)}.` : "";
        if (!confirm(`Move ${name}'s whole profile to the trash?${everywhere}`)) return;
        await mustChange(
          supabase
            .from("staff_profiles")
            .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
            .eq("id", staff.id)
            .select("id"),
        );
        toast.success("Moved to trash.");
      }
      if (selectedId === staff.id) closePanel();
      loadStaffList();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function handleAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setAdding(true);
    try {
      const parsedMuster = parseMusterNumber(newAssignment.muster_number);
      if (parsedMuster === undefined) {
        toast.error("Muster number must be a whole number (0 or higher).");
        return;
      }
      if (parsedMuster !== null && newAssignment.department_id) {
        const clash = await findMusterConflict(
          supabase,
          parsedMuster,
          [newAssignment.department_id],
          selectedId,
        );
        if (clash) {
          toast.error(`Muster number ${parsedMuster} is already assigned to ${clash}.`);
          return;
        }
      }
      const { error } = await supabase.from("staff_department_assignments").insert({
        staff_id: selectedId,
        department_id: newAssignment.department_id,
        designation_id: newAssignment.designation_id || null,
        muster_number: parsedMuster,
        post_ids: newAssignment.post_ids,
        is_primary: newAssignment.is_primary,
        rank_group: newAssignment.is_support_staff ? "Support" : null,
        status: "published",
      });
      if (error) throw error;
      toast.success("Assignment added!");
      setNewAssignment({
        department_id: "",
        designation_id: "",
        muster_number: "",
        post_ids: [],
        is_primary: false,
        is_support_staff: false,
      });
      loadDetails(selectedId, { listsOnly: true });
      loadStaffList();
    } catch (err) {
      const message = errorMessage(err);
      toast.error(
        message.includes("staff_assignments_dept_muster_unique")
          ? "This muster number is already assigned to another active staff member in that department."
          : message.includes("unique_faculty_dept")
            ? "This person is already in that department."
            : message,
      );
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdateAssignmentMuster(
    assignmentId: string,
    departmentId: string,
    rawValue: string,
  ) {
    if (!selectedId) return;
    const parsedMuster = parseMusterNumber(rawValue);
    if (parsedMuster === undefined) {
      toast.error("Muster number must be a whole number (0 or higher).");
      return;
    }
    try {
      if (parsedMuster !== null && departmentId) {
        const clash = await findMusterConflict(supabase, parsedMuster, [departmentId], selectedId);
        if (clash) {
          toast.error(`Muster number ${parsedMuster} is already assigned to ${clash}.`);
          return;
        }
      }
      await mustChange(
        supabase
          .from("staff_department_assignments")
          .update({ muster_number: parsedMuster, updated_by: admin.id })
          .eq("id", assignmentId)
          .select("id"),
      );
      setAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? { ...a, muster_number: parsedMuster } : a)),
      );
      setEditingMusterFor(null);
      toast.success(
        parsedMuster === null
          ? "Using default profile muster number."
          : `Department muster number set to #${parsedMuster}.`,
      );
      loadStaffList();
    } catch (err) {
      if (errorCode(err) === "23505") {
        toast.error(
          "This muster number is already assigned to another active staff member in that department.",
        );
      } else {
        toast.error(errorMessage(err));
      }
    }
  }

  async function handleToggleAssignmentSupport(assignmentId: string, isSupport: boolean) {
    const nextRankGroup = isSupport ? "Support" : null;
    try {
      await mustChange(
        supabase
          .from("staff_department_assignments")
          .update({ rank_group: nextRankGroup, updated_by: admin.id })
          .eq("id", assignmentId)
          .select("id"),
      );
      setAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? { ...a, rank_group: nextRankGroup } : a)),
      );
      toast.success(isSupport ? "Marked as Support staff." : "Support staff flag cleared.");
      loadStaffList();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function handleUpdateAssignmentPosts(assignmentId: string, postIds: string[]) {
    try {
      await mustChange(
        supabase
          .from("staff_department_assignments")
          .update({ post_ids: postIds, updated_by: admin.id })
          .eq("id", assignmentId)
          .select("id"),
      );
      setAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? { ...a, post_ids: postIds } : a)),
      );
      loadStaffList();
    } catch (err) {
      // The DB rejects a second HOD / I/C HOD in the same department and names the current head.
      toast.error(errorMessage(err));
    }
  }

  async function handleDeleteAssignment(id: string) {
    try {
      // The panel only shows the departments this admin may see, so count all of them.
      const all = await loadStaffDepartments(selectedId!);
      if (all.length <= 1) {
        toast.error(
          "Every faculty member must have at least one department. Add another department first, or remove the person from the staff list.",
        );
        return;
      }
      const removed = assignments.find((a) => a.id === id);
      const others = all.filter((d) => d.department_id !== removed?.department_id);
      if (
        !confirm(
          `Remove them from ${removed?.department?.name ?? "this department"}? They stay in ${others.map((d) => d.department_name).join(", ")}.`,
        )
      )
        return;
      await mustChange(
        supabase
          .from("staff_department_assignments")
          .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
          .eq("id", id)
          .select("id"),
      );
      toast.success("Removed.");
      loadStaffList();
      // Nothing left to show here once an admin has removed someone from their own department.
      if (assignments.length <= 1) closePanel();
      else loadDetails(selectedId!, { listsOnly: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function handleAddAchievement(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !newAchievement.title.trim()) return;
    setAdding(true);
    try {
      const { error } = await supabase.from("staff_achievements").insert({
        staff_id: selectedId,
        type: newAchievement.type,
        title: newAchievement.title.trim(),
        year: newAchievement.year ? Number(newAchievement.year) : null,
        description: newAchievement.description.trim() || null,
      });
      if (error) throw error;
      toast.success("Achievement added!");
      setNewAchievement({ type: "award", title: "", year: "", description: "" });
      loadDetails(selectedId, { listsOnly: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  async function handleDeleteAchievement(id: string) {
    try {
      await mustChange(
        supabase
          .from("staff_achievements")
          .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
          .eq("id", id)
          .select("id"),
      );
      toast.success("Removed.");
      loadDetails(selectedId!, { listsOnly: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  function validateWorkExperience(w: typeof newWorkExperience): string | null {
    const startMonth = Number(w.start_month);
    const startYear = Number(w.start_year);
    if (!w.position.trim() || !w.organization.trim())
      return "Position and Organization are required.";
    if (!startMonth || !startYear) return "Start month and year are required.";
    if (startYear < 1950) return "Start year looks like a typo — must be 1950 or later.";
    const now = new Date();
    if (startYear * 12 + startMonth > now.getFullYear() * 12 + now.getMonth() + 1) {
      return "Start date cannot be in the future.";
    }
    if (!w.is_current) {
      const endMonth = Number(w.end_month);
      const endYear = Number(w.end_year);
      if (!endMonth || !endYear)
        return 'End month and year are required unless "Currently Working" is checked.';
      if (endYear * 12 + endMonth < startYear * 12 + startMonth)
        return "End date cannot be before the start date.";
    }
    return null;
  }

  function startEditWorkExperience(w: Tables<"staff_work_experience">) {
    setEditingWorkExpId(w.id);
    setConvertingLegacyExpId(null);
    setNewWorkExperience({
      category: (w.category === "industry" ? "industry" : "teaching") as WorkExperienceCategory,
      position: w.position || "",
      organization: w.organization || "",
      start_month: w.start_month ? String(w.start_month) : "",
      start_year: w.start_year ? String(w.start_year) : "",
      end_month: w.end_month ? String(w.end_month) : "",
      end_year: w.end_year ? String(w.end_year) : "",
      is_current: Boolean(w.is_current),
      description: w.description || "",
    });
  }

  function startConvertLegacyExperience(a: Tables<"staff_achievements">) {
    const rawTitle = String(a.title || "").trim();
    const atMatch = rawTitle.match(/^(.*?)\s+at\s+(.*)$/i);
    const currentYear = new Date().getFullYear();
    const parsedYear =
      typeof a.year === "number" && a.year >= 1950 && a.year <= currentYear ? String(a.year) : "";
    setEditingWorkExpId(null);
    setConvertingLegacyExpId(a.id);
    setNewWorkExperience({
      category: "teaching",
      position: atMatch ? atMatch[1].trim() : rawTitle,
      organization: atMatch ? atMatch[2].trim() : "",
      start_month: "",
      start_year: parsedYear,
      end_month: "",
      end_year: "",
      is_current: false,
      description: a.description || "",
    });
  }

  function cancelEditWorkExperience() {
    setEditingWorkExpId(null);
    setConvertingLegacyExpId(null);
    setNewWorkExperience(emptyWorkExperience);
  }

  async function handleSaveWorkExperience(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    const error = validateWorkExperience(newWorkExperience);
    if (error) {
      toast.error(error);
      return;
    }
    setWorkExpSaving(true);
    try {
      const payload = {
        category: newWorkExperience.category,
        position: newWorkExperience.position.trim(),
        organization: newWorkExperience.organization.trim(),
        start_month: Number(newWorkExperience.start_month),
        start_year: Number(newWorkExperience.start_year),
        end_month: newWorkExperience.is_current ? null : Number(newWorkExperience.end_month),
        end_year: newWorkExperience.is_current ? null : Number(newWorkExperience.end_year),
        is_current: newWorkExperience.is_current,
        description: newWorkExperience.description.trim() || null,
      };
      if (editingWorkExpId) {
        await saveRecord(supabase, "staff_work_experience", {
          id: editingWorkExpId,
          loaded: workExperience.find((w) => w.id === editingWorkExpId) ?? {},
          edited: payload,
          stamp: { updated_by: admin.id },
        });
        toast.success("Work experience updated!");
      } else {
        const { error: insertErr } = await supabase.from("staff_work_experience").insert({
          ...payload,
          staff_id: selectedId,
          created_by: admin.id,
        });
        if (insertErr) throw insertErr;
        if (convertingLegacyExpId) {
          await mustChange(
            supabase
              .from("staff_achievements")
              .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
              .eq("id", convertingLegacyExpId)
              .select("id"),
          );
        }
        toast.success("Work experience added!");
      }
      cancelEditWorkExperience();
      await loadDetails(selectedId, { listsOnly: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setWorkExpSaving(false);
    }
  }

  async function handleDeleteWorkExperience(id: string) {
    try {
      await mustChange(
        supabase
          .from("staff_work_experience")
          .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id })
          .eq("id", id)
          .select("id"),
      );
      if (editingWorkExpId === id) cancelEditWorkExperience();
      toast.success("Removed.");
      await loadDetails(selectedId!, { listsOnly: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    const tag = newTag.trim();
    if (!tag || !selectedId) return;
    if (expertise.includes(tag)) {
      setNewTag("");
      return;
    }
    const updated = [...expertise, tag];
    setAdding(true);
    try {
      await saveRecord(supabase, "staff_profiles", {
        id: selectedId,
        loaded: { expertise },
        edited: { expertise: updated },
      });
      setExpertise(updated);
      setNewTag("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  async function handleRemoveTag(tag: string) {
    if (!selectedId) return;
    const updated = expertise.filter((t) => t !== tag);
    setAdding(true);
    try {
      await saveRecord(supabase, "staff_profiles", {
        id: selectedId,
        loaded: { expertise },
        edited: { expertise: updated },
      });
      setExpertise(updated);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  const scopedDepartmentIds = useMemo(() => {
    // A user can hold grants on more than one department/college — union
    // across every granted id, not just the first.
    if (userScope.level === "department" && userScope.departmentIds.length > 0) {
      return new Set(userScope.departmentIds);
    }
    if (userScope.level === "college" && userScope.collegeIds.length > 0) {
      return new Set(
        departments
          .filter((d) => d.college_id !== null && userScope.collegeIds.includes(d.college_id))
          .map((d) => d.id),
      );
    }
    return null;
  }, [userScope, departments]);

  const visibleStaffList = useMemo(() => {
    if (!scopedDepartmentIds) return staffList;
    return staffList.filter((s) =>
      (s.staff_department_assignments ?? []).some((a) => scopedDepartmentIds.has(a.department_id)),
    );
  }, [staffList, scopedDepartmentIds]);

  const scopedDepartments = useMemo(() => {
    if (!scopedDepartmentIds) return departments;
    return departments.filter((d) => scopedDepartmentIds.has(d.id));
  }, [departments, scopedDepartmentIds]);

  const ownDepartmentCode = useMemo(() => {
    if (userScope.level !== "department" || !userScope.departmentId) return undefined;
    return departments.find((d) => d.id === userScope.departmentId)?.code;
  }, [departments, userScope]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = visibleStaffList.filter((s) => {
      if (q) {
        const name = `${s.title || ""} ${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
        const email = (s.email || "").toLowerCase();
        if (!name.includes(q) && !email.includes(q)) return false;
      }

      if (departmentFilter !== "all") {
        const list = s.staff_department_assignments ?? [];
        if (departmentFilter === "__unassigned__") {
          if (list.length > 0) return false;
        } else if (!list.some((a) => a.department_id === departmentFilter)) {
          return false;
        }
      }

      const currentStatus = s.status || "draft";
      if (statusFilter === "not_archived" && currentStatus === "archived") return false;
      if (statusFilter === "published" && currentStatus !== "published") return false;
      if (statusFilter === "draft" && currentStatus !== "draft") return false;
      if (statusFilter === "archived" && currentStatus !== "archived") return false;

      return true;
    });

    if (sortBy !== "muster") return matched;
    const effectiveMuster = (staff: StaffListItem): number | null => {
      const list = staff.staff_department_assignments ?? [];
      const match =
        departmentFilter !== "all"
          ? list.find((a) => a.department_id === departmentFilter)
          : (list.find((a) => a.is_primary) ?? list[0]);
      return match?.muster_number ?? staff.muster_number ?? null;
    };
    return [...matched].sort((a, b) =>
      compareByMuster(
        {
          name: `${a.first_name || ""} ${a.last_name || ""}`.trim(),
          musterNumber: effectiveMuster(a),
        },
        {
          name: `${b.first_name || ""} ${b.last_name || ""}`.trim(),
          musterNumber: effectiveMuster(b),
        },
      ),
    );
  }, [visibleStaffList, searchQuery, departmentFilter, statusFilter, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== "" || departmentFilter !== "all" || statusFilter !== "all";

  const resetFilters = () => {
    setSearchQuery("");
    setDepartmentFilter("all");
    setStatusFilter("all");
  };

  const designationGroups = useMemo(
    () =>
      PICKER_DESIGNATION_CATEGORIES.map((c) => ({
        ...c,
        options: designations.filter((d) => d.is_selectable && d.category === c.value),
      })).filter((g) => g.options.length > 0),
    [designations],
  );

  const getPrimary = (staff: StaffListItem) => {
    const assignments = staff.staff_department_assignments;
    if (!assignments?.length) return null;
    return assignments.find((a) => a.is_primary) || assignments[0];
  };

  const achievementsByType = useMemo(() => {
    const groups: Record<string, Tables<"staff_achievements">[]> = {};
    achievements.forEach((a) => {
      if (!groups[a.type]) groups[a.type] = [];
      groups[a.type].push(a);
    });
    return groups;
  }, [achievements]);

  return (
    <div className="space-y-5">
      <StaffMatchDialog
        match={staffMatch}
        inScope={visibleStaffList.some((s) => s.id === staffMatch?.id)}
        departmentName={
          departments.find((d) => d.id === newStaffForm.department_id)?.name ?? "the department"
        }
        busy={createLoading}
        onClose={() => setStaffMatch(null)}
        onOpenProfile={(match) => {
          setStaffMatch(null);
          openCard(match.id);
        }}
        onAddToDepartment={handleAddMatchToDepartment}
        onAssignDepartment={(match) => startAssigning(match.id)}
        onRestore={handleRestoreMatch}
        onCreateAnyway={handleCreateAnyway}
      />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <Users className="h-5 w-5 text-crimson" />
            Faculty &amp; Staff
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {hasActiveFilters
              ? `Showing ${filteredStaff.length} of ${visibleStaffList.length} profiles`
              : `${visibleStaffList.length} profiles total`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setImportAchievementsOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 hover:border-crimson hover:text-crimson transition"
          >
            <FileUp className="h-4 w-4" />
            Import Achievements
          </button>
          <button
            onClick={() => setImportFacultyOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 hover:border-crimson hover:text-crimson transition"
          >
            <Upload className="h-4 w-4" />
            Import Faculty
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-1.5 rounded-lg bg-crimson px-3.5 py-2 text-sm font-semibold text-white hover:bg-crimson/90 transition shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Faculty
          </button>
        </div>
      </div>

      {allUnassignedStaff.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 overflow-hidden">
          <button
            type="button"
            onClick={() => setUnassignedOpen((o) => !o)}
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-amber-800 hover:bg-amber-100/60 transition"
          >
            <span className="flex items-center gap-2">
              <UserX className="h-4 w-4" />
              Unassigned Faculty — no department ({unassignedStaff.length})
            </span>
            {unassignedOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          {unassignedOpen && (
            <div className="divide-y divide-amber-200 border-t border-amber-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <p className="text-xs text-slate-500">
                  These profiles aren&apos;t linked to any department, so they don&apos;t show up
                  for department-scoped coordinators. Assign one to your department, or delete it if
                  it&apos;s a duplicate/test entry.
                </p>
                <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={showDeletedUnassigned}
                    onChange={(e) => setShowDeletedUnassigned(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-crimson focus:ring-crimson"
                  />
                  Show deleted
                </label>
              </div>
              {unassignedStaff.map((s) => (
                <div
                  key={s.id}
                  id={`unassigned-${s.id}`}
                  className="flex flex-wrap items-center gap-2 p-3 scroll-mt-20"
                >
                  <div className="min-w-[180px] flex-1">
                    <p className="text-sm font-medium text-slate-800">
                      {s.title} {s.first_name} {s.middle_name} {s.last_name}
                      {s.deleted_at && (
                        <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-600">
                          Deleted
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.employee_code || "—"} · {s.email || "no email"}
                    </p>
                  </div>
                  {s.deleted_at ? (
                    <button
                      type="button"
                      disabled={restoringId === s.id}
                      onClick={() => handleRestoreUnassigned(s.id)}
                      className="rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-50 transition disabled:opacity-50"
                    >
                      {restoringId === s.id ? "Restoring…" : "Restore"}
                    </button>
                  ) : claimingId === s.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleClaimUnassigned(s.id);
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <select
                        required
                        value={claimForm.department_id}
                        onChange={(e) =>
                          setClaimForm((p) => ({ ...p, department_id: e.target.value }))
                        }
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-800 focus:border-crimson focus:outline-none"
                      >
                        <option value="">Department…</option>
                        {scopedDepartments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <select
                        required
                        value={claimForm.designation_id}
                        onChange={(e) =>
                          setClaimForm((p) => ({ ...p, designation_id: e.target.value }))
                        }
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-800 focus:border-crimson focus:outline-none"
                      >
                        <option value="">Designation…</option>
                        {designationGroups.map((g) => (
                          <optgroup key={g.value} label={g.label}>
                            {g.options.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.title}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={adding}
                        className="rounded-lg bg-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setClaimingId(null)}
                        className="text-xs text-slate-400 hover:text-slate-600"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setClaimingId(s.id);
                          setClaimForm({ department_id: "", designation_id: "" });
                        }}
                        className="rounded-lg border border-crimson/30 px-3 py-1.5 text-xs font-semibold text-crimson hover:bg-crimson/5 transition"
                      >
                        Assign department
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUnassigned(s.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-4 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-crimson focus:outline-none"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label="Filter by department"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
        >
          <option value="all">All Departments</option>
          {scopedDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
          {!scopedDepartmentIds && <option value="__unassigned__">Unassigned (No Dept)</option>}
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as "all" | "not_archived" | "published" | "draft" | "archived",
            )
          }
          aria-label="Filter by status"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="not_archived">Not Archived</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "name" | "muster")}
          aria-label="Sort staff"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
        >
          <option value="name">Sort: Name</option>
          <option value="muster">Sort: Muster number</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-crimson hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {listLoading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-crimson" />
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center text-center rounded-xl border border-slate-200 bg-white">
          <Users className="h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-500">No faculty profiles found</p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 text-xs text-crimson hover:underline"
            >
              Reset filters
            </button>
          ) : (
            <button onClick={openNew} className="mt-3 text-xs text-crimson hover:underline">
              Add the first profile →
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredStaff.map((staff) => {
            const primary = getPrimary(staff);
            const initials = `${staff.first_name?.[0] || ""}${staff.last_name?.[0] || ""}`;
            const isSelected = staff.id === selectedId && panelOpen;

            return (
              <div
                key={staff.id}
                onClick={() => openCard(staff.id)}
                className={cn(
                  "group relative rounded-xl border bg-white p-4 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md",
                  isSelected
                    ? "border-crimson/50 ring-1 ring-crimson/20"
                    : "border-slate-200 hover:border-slate-300",
                )}
              >
                <div className="flex items-start gap-3">
                  {staff.photo_url ? (
                    <img
                      src={staff.photo_url}
                      alt=""
                      className="h-11 w-11 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-crimson/10 text-sm font-bold text-crimson border border-crimson/20">
                      {initials || "?"}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 text-sm leading-snug truncate">
                      {staff.title} {staff.first_name} {staff.last_name}
                    </p>
                    {primary && (
                      <p className="text-xs text-slate-600 truncate mt-0.5">
                        {formatDesignationWithPosts(
                          primary.designation?.title || "",
                          postsForIds(primary.post_ids, posts),
                        ) || "—"}
                      </p>
                    )}
                    {primary && (
                      <p className="text-[11px] text-slate-400 truncate">
                        {primary.department?.name || ""}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border",
                      staff.status === "published"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : staff.status === "archived"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-500 border-slate-200",
                    )}
                  >
                    {staff.status || "draft"}
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveStaff(staff);
                    }}
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {panelOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={closePanel} />

          <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-3xl flex-col bg-[#16181d] shadow-2xl border-l border-zinc-800 overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4 shrink-0">
              <h2 className="font-semibold text-white text-sm">
                {isNewMode
                  ? "New Faculty Profile"
                  : selectedId
                    ? `${generalForm.title || ""} ${generalForm.first_name || ""} ${generalForm.middle_name || ""} ${generalForm.last_name || ""}`
                        .replace(WHITESPACE_REGEX, " ")
                        .trim() || "Edit Profile"
                    : "Edit Profile"}
              </h2>
              <button
                onClick={closePanel}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isNewMode ? (
              <form
                onSubmit={handleCreate}
                className="flex-1 overflow-y-auto p-5 space-y-4 admin-scroll"
              >
                <p className="text-xs text-zinc-500">
                  Fill in the basics. You can add more details after creating.
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                      Title
                    </label>
                    <select
                      value={newStaffForm.title}
                      onChange={(e) => setNewStaffForm((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white focus:border-crimson focus:outline-none"
                    >
                      {["Dr.", "Prof.", "Mr.", "Ms.", "Mrs."].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                      First Name
                    </label>
                    <input
                      required
                      type="text"
                      value={newStaffForm.first_name}
                      onChange={(e) =>
                        setNewStaffForm((p) => ({ ...p, first_name: e.target.value }))
                      }
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                    Last Name
                  </label>
                  <input
                    required
                    type="text"
                    value={newStaffForm.last_name}
                    onChange={(e) => setNewStaffForm((p) => ({ ...p, last_name: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                    Middle Name (optional)
                  </label>
                  <input
                    type="text"
                    value={newStaffForm.middle_name}
                    onChange={(e) =>
                      setNewStaffForm((p) => ({ ...p, middle_name: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                    Employee Code
                  </label>
                  <input
                    required
                    type="text"
                    pattern={EMPLOYEE_CODE_REGEX.source}
                    title="Format: 1–4 digit number, hyphen, initials — e.g. 1265-NIC"
                    placeholder="e.g. 1265-NIC"
                    value={newStaffForm.employee_code}
                    onChange={(e) =>
                      setNewStaffForm((p) => ({ ...p, employee_code: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500">
                    1–4 digit number + hyphen + initials, e.g.{" "}
                    <span className="font-mono">1265-NIC</span>. Used to build the faculty's public
                    profile link.
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                    Email
                  </label>
                  <input
                    required
                    type="email"
                    value={newStaffForm.email}
                    onChange={(e) => setNewStaffForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                    Phone
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 9876543210"
                    value={newStaffForm.phone}
                    onChange={(e) => setNewStaffForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500">
                    Internal use only — never shown on the public site.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                      Department
                    </label>
                    <select
                      required
                      value={newStaffForm.department_id}
                      onChange={(e) =>
                        setNewStaffForm((p) => ({ ...p, department_id: e.target.value }))
                      }
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white focus:border-crimson focus:outline-none"
                    >
                      <option value="">Select department…</option>
                      {scopedDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                      Designation
                    </label>
                    <select
                      required
                      value={newStaffForm.designation_id}
                      onChange={(e) =>
                        setNewStaffForm((p) => ({ ...p, designation_id: e.target.value }))
                      }
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white focus:border-crimson focus:outline-none"
                    >
                      <option value="">Select designation…</option>
                      {designationGroups.map((g) => (
                        <optgroup key={g.value} label={g.label}>
                          {g.options.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.title}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Every faculty member must have at least one department. More assignments can be
                  added after creating the profile.
                </p>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closePanel}
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-400 hover:text-white transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createLoading}
                    className="flex items-center gap-2 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                  >
                    {createLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Create Profile
                  </button>
                </div>
              </form>
            ) : detailsLoading ? (
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-crimson" />
              </div>
            ) : (
              <>
                <div className="flex border-b border-zinc-800 shrink-0">
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          "flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-semibold transition flex-1 justify-center",
                          activeTab === tab.id
                            ? "border-crimson text-crimson"
                            : "border-transparent text-zinc-500 hover:text-zinc-300",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 overflow-y-auto admin-scroll p-5">
                  {activeTab === "general" && (
                    <form onSubmit={handleSaveGeneral} className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="field-label">Title</label>
                          <select
                            value={generalForm.title || "Dr."}
                            onChange={(e) =>
                              setGeneralForm((p) => ({ ...p, title: e.target.value }))
                            }
                            className="field-input"
                          >
                            {["Dr.", "Prof.", "Mr.", "Ms.", "Mrs."].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Status</label>
                          <select
                            value={generalForm.status || "published"}
                            onChange={(e) =>
                              setGeneralForm((p) => ({
                                ...p,
                                status: toContentStatus(e.target.value),
                              }))
                            }
                            className="field-input"
                          >
                            <option value="published">Published</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="field-label">First Name</label>
                          <input
                            type="text"
                            required
                            value={generalForm.first_name || ""}
                            onChange={(e) =>
                              setGeneralForm((p) => ({ ...p, first_name: e.target.value }))
                            }
                            className="field-input"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Last Name</label>
                          <input
                            type="text"
                            required
                            value={generalForm.last_name || ""}
                            onChange={(e) =>
                              setGeneralForm((p) => ({ ...p, last_name: e.target.value }))
                            }
                            className="field-input"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Middle Name (optional)</label>
                        <input
                          type="text"
                          value={generalForm.middle_name || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({ ...p, middle_name: e.target.value }))
                          }
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Employee Code</label>
                        <input
                          type="text"
                          required
                          pattern={EMPLOYEE_CODE_REGEX.source}
                          title="Format: 1–4 digit number, hyphen, initials — e.g. 1265-NIC"
                          placeholder="e.g. 1265-NIC"
                          value={generalForm.employee_code || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({ ...p, employee_code: e.target.value }))
                          }
                          className="field-input"
                        />
                        <p className="text-[11px] text-slate-400">
                          1–4 digit number + hyphen + initials, e.g.{" "}
                          <span className="font-mono">1265-NIC</span>. Used to build the faculty's
                          public profile link.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Email</label>
                        <input
                          type="email"
                          value={generalForm.email || ""}
                          onChange={(e) => setGeneralForm((p) => ({ ...p, email: e.target.value }))}
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Phone</label>
                        <input
                          type="text"
                          placeholder="e.g. 9876543210"
                          value={generalForm.phone || ""}
                          onChange={(e) => setGeneralForm((p) => ({ ...p, phone: e.target.value }))}
                          className="field-input"
                        />
                        <p className="text-[11px] text-slate-400">
                          Internal use only — never shown on the public site.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Profile Photo</label>
                        <MediaUploader
                          value={generalForm._photoUrl ?? generalForm.photo_url ?? ""}
                          onChange={(url) => setGeneralForm((p) => ({ ...p, _photoUrl: url }))}
                          type="image"
                          bucketName="staff-photos"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Bio</label>
                        <textarea
                          rows={4}
                          value={generalForm.bio || ""}
                          onChange={(e) => setGeneralForm((p) => ({ ...p, bio: e.target.value }))}
                          className="field-input resize-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Qualification</label>
                        <input
                          type="text"
                          value={generalForm.qualification || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({ ...p, qualification: e.target.value }))
                          }
                          placeholder="e.g. M.Tech, Ph.D."
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="field-label">Office Hours</label>
                        {(generalForm.office_hours || []).map(
                          (oh: { day: string; time: string }, i: number) => (
                            <div key={i} className="flex gap-2">
                              <input
                                type="text"
                                value={oh.day || ""}
                                onChange={(e) => {
                                  const list = [...(generalForm.office_hours || [])];
                                  list[i] = { ...list[i], day: e.target.value };
                                  setGeneralForm((p) => ({ ...p, office_hours: list }));
                                }}
                                placeholder="Day, e.g. Monday"
                                className="field-input flex-1"
                              />
                              <input
                                type="text"
                                value={oh.time || ""}
                                onChange={(e) => {
                                  const list = [...(generalForm.office_hours || [])];
                                  list[i] = { ...list[i], time: e.target.value };
                                  setGeneralForm((p) => ({ ...p, office_hours: list }));
                                }}
                                placeholder="Time, e.g. 10am - 12pm"
                                className="field-input flex-1"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const list = (generalForm.office_hours || []).filter(
                                    (_: unknown, idx: number) => idx !== i,
                                  );
                                  setGeneralForm((p) => ({ ...p, office_hours: list }));
                                }}
                                className="rounded-lg border border-zinc-800 px-2 text-zinc-400 hover:text-red-400"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ),
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setGeneralForm((p) => ({
                              ...p,
                              office_hours: [...(p.office_hours || []), { day: "", time: "" }],
                            }))
                          }
                          className="flex items-center gap-1 text-xs font-medium text-crimson hover:text-crimson/80"
                        >
                          <Plus className="h-3 w-3" /> Add office hours row
                        </button>
                      </div>

                      <div className="space-y-2">
                        <label className="field-label">Social / Profile Links</label>
                        <input
                          type="url"
                          value={generalForm.social_links?.linkedin || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({
                              ...p,
                              social_links: { ...(p.social_links || {}), linkedin: e.target.value },
                            }))
                          }
                          placeholder="LinkedIn URL"
                          className="field-input"
                        />
                        <input
                          type="url"
                          value={generalForm.social_links?.googleScholar || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({
                              ...p,
                              social_links: {
                                ...(p.social_links || {}),
                                googleScholar: e.target.value,
                              },
                            }))
                          }
                          placeholder="Google Scholar URL"
                          className="field-input"
                        />
                        <input
                          type="url"
                          value={generalForm.social_links?.orcid || ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({
                              ...p,
                              social_links: { ...(p.social_links || {}), orcid: e.target.value },
                            }))
                          }
                          placeholder="ORCID URL"
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="field-label">Default Muster Number</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={generalForm.muster_number ?? ""}
                          onChange={(e) =>
                            setGeneralForm((p) => ({ ...p, muster_number: e.target.value }))
                          }
                          placeholder="e.g. 0"
                          className="field-input"
                        />
                        <p className="text-xs text-muted-foreground">
                          Used as the default when a department assignment doesn&apos;t set its own
                          muster number. Override per department in the Department tab.
                        </p>
                      </div>

                      <div className="flex justify-end pt-2 border-t border-zinc-800">
                        <button
                          type="submit"
                          disabled={generalSaving || uploading}
                          className="flex items-center gap-2 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                        >
                          {generalSaving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          Save Changes
                        </button>
                      </div>
                    </form>
                  )}

                  {activeTab === "department" && (
                    <div className="space-y-5">
                      <form
                        onSubmit={handleAddAssignment}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3"
                      >
                        <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide">
                          Add Assignment
                        </h3>
                        <div className="space-y-1">
                          <label className="field-label">Department</label>
                          <select
                            required
                            value={newAssignment.department_id}
                            onChange={(e) =>
                              setNewAssignment((p) => ({ ...p, department_id: e.target.value }))
                            }
                            className="field-input"
                          >
                            <option value="">Select department…</option>
                            {scopedDepartments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.code})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Designation (optional)</label>
                          <select
                            value={newAssignment.designation_id}
                            onChange={(e) =>
                              setNewAssignment((p) => ({ ...p, designation_id: e.target.value }))
                            }
                            className="field-input"
                          >
                            <option value="">Select designation…</option>
                            {designationGroups.map((g) => (
                              <optgroup key={g.value} label={g.label}>
                                {g.options.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.title}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Muster Number (optional)</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={newAssignment.muster_number}
                            onChange={(e) =>
                              setNewAssignment((p) => ({ ...p, muster_number: e.target.value }))
                            }
                            placeholder={
                              generalForm.muster_number !== null &&
                              generalForm.muster_number !== undefined &&
                              generalForm.muster_number !== ""
                                ? `Default: ${generalForm.muster_number}`
                                : "e.g. 0"
                            }
                            className="field-input"
                          />
                          <p className="text-[11px] text-zinc-500">
                            {generalForm.muster_number !== null &&
                            generalForm.muster_number !== undefined &&
                            generalForm.muster_number !== ""
                              ? `Leave blank to use default muster #${generalForm.muster_number} from General.`
                              : "Leave blank if unassigned. Unique per department."}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Post (optional)</label>
                          <PostPicker
                            posts={posts}
                            value={newAssignment.post_ids}
                            onChange={(post_ids) => setNewAssignment((p) => ({ ...p, post_ids }))}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-4">
                            <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={newAssignment.is_primary}
                                onChange={(e) =>
                                  setNewAssignment((p) => ({ ...p, is_primary: e.target.checked }))
                                }
                                className="h-3.5 w-3.5 rounded border-zinc-600 text-crimson"
                              />
                              Primary assignment
                            </label>
                            <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={newAssignment.is_support_staff}
                                onChange={(e) =>
                                  setNewAssignment((p) => ({
                                    ...p,
                                    is_support_staff: e.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 rounded border-zinc-600 text-crimson"
                              />
                              Support staff
                            </label>
                          </div>
                          <button
                            type="submit"
                            disabled={adding}
                            className="rounded-lg bg-crimson px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                          >
                            Add
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
                          Current Assignments
                        </h3>
                        {assignments.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-600">
                            No assignments. This faculty won&apos;t appear in any department.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {assignments.map((a) => (
                              <div
                                key={a.id}
                                className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-medium text-white">
                                      {a.department?.name || "—"}
                                    </p>
                                    <p className="text-xs text-zinc-500">
                                      {formatDesignationWithPosts(
                                        a.designation?.title || "",
                                        postsForIds(a.post_ids, posts),
                                      ) || "—"}
                                    </p>
                                    <p className="mt-1 text-[11px] text-zinc-400">
                                      {a.muster_number !== null && a.muster_number !== undefined ? (
                                        <span>
                                          Muster{" "}
                                          <span className="font-semibold text-white">
                                            #{a.muster_number}
                                          </span>
                                        </span>
                                      ) : generalForm.muster_number !== null &&
                                        generalForm.muster_number !== undefined &&
                                        generalForm.muster_number !== "" ? (
                                        <span>
                                          Default Muster{" "}
                                          <span className="font-semibold text-zinc-200">
                                            #{generalForm.muster_number}
                                          </span>
                                        </span>
                                      ) : (
                                        <span className="text-zinc-500">No muster #</span>
                                      )}
                                    </p>
                                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={a.rank_group === "Support"}
                                        onChange={(e) =>
                                          handleToggleAssignmentSupport(a.id, e.target.checked)
                                        }
                                        className="h-3 w-3 rounded border-zinc-600 text-crimson"
                                      />
                                      Support staff
                                    </label>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {a.is_primary && (
                                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
                                        Primary
                                      </span>
                                    )}
                                    {a.rank_group === "Support" && (
                                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-500/20">
                                        Support
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (editingMusterFor === a.id) {
                                          setEditingMusterFor(null);
                                        } else {
                                          setEditingMusterFor(a.id);
                                          setMusterDraft(
                                            a.muster_number !== null &&
                                              a.muster_number !== undefined
                                              ? String(a.muster_number)
                                              : "",
                                          );
                                        }
                                      }}
                                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                                    >
                                      {editingMusterFor === a.id ? "Close" : "Muster"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingPostsFor((cur) => (cur === a.id ? null : a.id))
                                      }
                                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                                    >
                                      {editingPostsFor === a.id ? "Done" : "Posts"}
                                    </button>
                                    <button
                                      onClick={() => handleDeleteAssignment(a.id)}
                                      className="rounded p-1 text-zinc-600 hover:bg-rose-500/10 hover:text-rose-400 transition"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {editingMusterFor === a.id && (
                                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-2">
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={musterDraft}
                                      onChange={(e) => setMusterDraft(e.target.value)}
                                      placeholder={
                                        generalForm.muster_number !== null &&
                                        generalForm.muster_number !== undefined &&
                                        generalForm.muster_number !== ""
                                          ? `Default: ${generalForm.muster_number}`
                                          : "Blank = default"
                                      }
                                      className="field-input w-40"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateAssignmentMuster(
                                          a.id,
                                          a.department_id,
                                          musterDraft,
                                        )
                                      }
                                      className="rounded-lg bg-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 transition"
                                    >
                                      Save Muster #
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingMusterFor(null)}
                                      className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                                {editingPostsFor === a.id && (
                                  <PostPicker
                                    posts={posts}
                                    value={a.post_ids ?? []}
                                    onChange={(ids) => handleUpdateAssignmentPosts(a.id, ids)}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === "experience" && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide">
                            Recorded Work Experience ({workExperience.length})
                          </h3>
                        </div>
                        {workExperience.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
                            No work experience recorded yet.
                          </p>
                        ) : (
                          workExperience.map((w) => {
                            const isEditingThis = editingWorkExpId === w.id;
                            return (
                              <div
                                key={w.id}
                                className={cn(
                                  "flex items-start justify-between gap-3 rounded-lg border p-3 transition",
                                  isEditingThis
                                    ? "border-crimson bg-crimson/10"
                                    : "border-zinc-800 bg-zinc-900/40",
                                )}
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-white">
                                    {w.position}{" "}
                                    <span className="text-zinc-400">· {w.organization}</span>
                                  </p>
                                  <p className="text-xs text-zinc-400 mt-0.5">
                                    {MONTH_OPTIONS[w.start_month - 1]?.label} {w.start_year} —{" "}
                                    {w.is_current
                                      ? "Present"
                                      : `${MONTH_OPTIONS[(w.end_month ?? 0) - 1]?.label} ${w.end_year}`}
                                    {" · "}
                                    {
                                      WORK_EXPERIENCE_CATEGORIES.find((c) => c.value === w.category)
                                        ?.label
                                    }
                                  </p>
                                  {w.description && (
                                    <p className="text-xs text-zinc-400 mt-1 whitespace-pre-line">
                                      {w.description}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    title="Edit work experience"
                                    onClick={() => startEditWorkExperience(w)}
                                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete work experience"
                                    onClick={() => handleDeleteWorkExperience(w.id)}
                                    className="rounded p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {achievements.some((a) => a.type === "experience") && (
                        <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                            Legacy Experience Entries (Convert to Work Experience)
                          </h4>
                          {achievements
                            .filter((a) => a.type === "experience")
                            .map((a) => (
                              <div
                                key={a.id}
                                className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-white">{a.title}</p>
                                  {(a.year || a.description) && (
                                    <p className="text-xs text-zinc-400 mt-0.5">
                                      {a.year ? `Year: ${a.year}` : ""}
                                      {a.year && a.description ? " · " : ""}
                                      {a.description || ""}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startConvertLegacyExperience(a)}
                                    className="rounded border border-amber-500/40 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/10 transition"
                                  >
                                    Edit &amp; Convert
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete legacy entry"
                                    onClick={() => handleDeleteAchievement(a.id)}
                                    className="rounded p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}

                      <form
                        onSubmit={handleSaveWorkExperience}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide">
                            {editingWorkExpId
                              ? "Update Work Experience"
                              : convertingLegacyExpId
                                ? "Convert & Add Work Experience"
                                : "Add Work Experience"}
                          </h3>
                          {(editingWorkExpId || convertingLegacyExpId) && (
                            <button
                              type="button"
                              onClick={cancelEditWorkExperience}
                              className="text-xs text-zinc-400 hover:text-white transition"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Category</label>
                          <select
                            value={newWorkExperience.category}
                            onChange={(e) =>
                              setNewWorkExperience((p) => ({
                                ...p,
                                category: e.target.value as WorkExperienceCategory,
                              }))
                            }
                            className="field-input"
                          >
                            {WORK_EXPERIENCE_CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="field-label">Position</label>
                            <input
                              required
                              type="text"
                              value={newWorkExperience.position}
                              onChange={(e) =>
                                setNewWorkExperience((p) => ({ ...p, position: e.target.value }))
                              }
                              placeholder="e.g. Assistant Professor"
                              className="field-input"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="field-label">Organization</label>
                            <input
                              required
                              type="text"
                              value={newWorkExperience.organization}
                              onChange={(e) =>
                                setNewWorkExperience((p) => ({
                                  ...p,
                                  organization: e.target.value,
                                }))
                              }
                              placeholder="e.g. SVIT, Vasad"
                              className="field-input"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="field-label">Start Month</label>
                            <select
                              value={newWorkExperience.start_month}
                              onChange={(e) =>
                                setNewWorkExperience((p) => ({ ...p, start_month: e.target.value }))
                              }
                              className="field-input"
                            >
                              <option value="">—</option>
                              {MONTH_OPTIONS.map((m) => (
                                <option key={m.value} value={m.value}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="field-label">Start Year</label>
                            <input
                              type="number"
                              min={1950}
                              max={new Date().getFullYear()}
                              value={newWorkExperience.start_year}
                              onChange={(e) =>
                                setNewWorkExperience((p) => ({ ...p, start_year: e.target.value }))
                              }
                              placeholder="e.g. 2015"
                              className="field-input"
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                          <input
                            type="checkbox"
                            checked={newWorkExperience.is_current}
                            onChange={(e) =>
                              setNewWorkExperience((p) => ({
                                ...p,
                                is_current: e.target.checked,
                                end_month: "",
                                end_year: "",
                              }))
                            }
                          />
                          Currently Working
                        </label>
                        {!newWorkExperience.is_current && (
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="field-label">End Month</label>
                              <select
                                value={newWorkExperience.end_month}
                                onChange={(e) =>
                                  setNewWorkExperience((p) => ({ ...p, end_month: e.target.value }))
                                }
                                className="field-input"
                              >
                                <option value="">—</option>
                                {MONTH_OPTIONS.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="field-label">End Year</label>
                              <input
                                type="number"
                                min={1950}
                                max={new Date().getFullYear()}
                                value={newWorkExperience.end_year}
                                onChange={(e) =>
                                  setNewWorkExperience((p) => ({ ...p, end_year: e.target.value }))
                                }
                                placeholder="e.g. 2020"
                                className="field-input"
                              />
                            </div>
                          </div>
                        )}
                        <div className="space-y-1">
                          <label className="field-label">Description (optional)</label>
                          <textarea
                            rows={2}
                            value={newWorkExperience.description}
                            onChange={(e) =>
                              setNewWorkExperience((p) => ({ ...p, description: e.target.value }))
                            }
                            className="field-input resize-none"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          {(editingWorkExpId || convertingLegacyExpId) && (
                            <button
                              type="button"
                              onClick={cancelEditWorkExperience}
                              className="rounded-lg border border-zinc-700 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            disabled={workExpSaving}
                            className="flex items-center gap-1.5 rounded-lg bg-crimson px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                          >
                            {workExpSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                            {editingWorkExpId
                              ? "Save Changes"
                              : convertingLegacyExpId
                                ? "Save & Convert"
                                : "Add"}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {activeTab === "achievements" && (
                    <div className="space-y-5">
                      <form
                        onSubmit={handleAddAchievement}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3"
                      >
                        <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide">
                          Add Achievement
                        </h3>
                        <div className="space-y-1">
                          <label className="field-label">Type</label>
                          <select
                            value={newAchievement.type}
                            onChange={(e) =>
                              setNewAchievement((p) => ({
                                ...p,
                                type: e.target.value as AchievementType,
                              }))
                            }
                            className="field-input"
                          >
                            {ACHIEVEMENT_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="field-label">Title</label>
                          <input
                            required
                            type="text"
                            value={newAchievement.title}
                            onChange={(e) =>
                              setNewAchievement((p) => ({ ...p, title: e.target.value }))
                            }
                            placeholder="e.g. Best Paper Award, M.Tech CS, 5 years at GTU…"
                            className="field-input"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="field-label">Year (optional)</label>
                            <input
                              type="number"
                              value={newAchievement.year}
                              onChange={(e) =>
                                setNewAchievement((p) => ({ ...p, year: e.target.value }))
                              }
                              placeholder="2023"
                              className="field-input"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="field-label">Description (optional)</label>
                            <input
                              type="text"
                              value={newAchievement.description}
                              onChange={(e) =>
                                setNewAchievement((p) => ({ ...p, description: e.target.value }))
                              }
                              className="field-input"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={adding}
                            className="rounded-lg bg-crimson px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
                          >
                            Add
                          </button>
                        </div>
                      </form>

                      <div className="space-y-4">
                        {Object.keys(achievementsByType).length === 0 ? (
                          <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-600">
                            No achievements recorded yet.
                          </p>
                        ) : (
                          ACHIEVEMENT_TYPES.filter((t) => achievementsByType[t.value]?.length).map(
                            (t) => (
                              <div key={t.value}>
                                <p className="mb-2 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                                  {t.label}
                                </p>
                                <div className="space-y-2">
                                  {achievementsByType[t.value].map((a) => (
                                    <div
                                      key={a.id}
                                      className="flex items-start justify-between rounded-lg border border-zinc-800 bg-zinc-900/40 p-3"
                                    >
                                      <div>
                                        <p className="text-sm font-medium text-white">{a.title}</p>
                                        {(a.year || a.description) && (
                                          <p className="text-xs text-zinc-500 mt-0.5">
                                            {a.year && <span>{a.year}</span>}
                                            {a.year && a.description && " · "}
                                            {a.description}
                                          </p>
                                        )}
                                      </div>
                                      <button
                                        onClick={() => handleDeleteAchievement(a.id)}
                                        className="rounded p-1 text-zinc-600 hover:bg-rose-500/10 hover:text-rose-400 transition shrink-0"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ),
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === "expertise" && (
                    <div className="space-y-5">
                      <form onSubmit={handleAddTag} className="flex gap-2">
                        <input
                          type="text"
                          value={newTag}
                          onChange={(e) => setNewTag(e.target.value)}
                          placeholder="e.g. Machine Learning, VLSI, Data Structures…"
                          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-crimson focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={adding}
                          className="rounded-lg bg-crimson px-3.5 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition shrink-0"
                        >
                          Add
                        </button>
                      </form>

                      {expertise.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-600">
                          No expertise tags yet. Add areas of specialization above.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {expertise.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 pl-3 pr-2 py-1 text-xs font-medium text-zinc-300"
                            >
                              {tag}
                              <button
                                onClick={() => handleRemoveTag(tag)}
                                className="rounded-full p-0.5 text-zinc-500 hover:bg-zinc-700 hover:text-white transition"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {importFacultyOpen && (
        <ImportFacultyModal
          supabase={supabase}
          admin={admin}
          scope={userScope}
          departments={departments}
          designations={designations}
          posts={posts}
          ownDepartmentCode={ownDepartmentCode}
          onClose={() => setImportFacultyOpen(false)}
          onDone={loadStaffList}
        />
      )}

      {importAchievementsOpen && (
        <ImportAchievementsModal
          supabase={supabase}
          scope={userScope}
          departments={departments}
          onClose={() => setImportAchievementsOpen(false)}
        />
      )}
    </div>
  );
}

// Multi-select of posts as toggle chips; none selected means no post.
function PostPicker({
  posts,
  value,
  onChange,
}: {
  posts: StaffPost[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  if (posts.length === 0) return <p className="text-xs text-zinc-600">No posts defined.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {posts.map((p) => {
        const active = value.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? value.filter((id) => id !== p.id) : [...value, p.id])}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs font-medium transition",
              active
                ? "border-crimson bg-crimson/15 text-white"
                : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200",
            )}
          >
            {p.title}
          </button>
        );
      })}
    </div>
  );
}

function ImportModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/80 p-4 overflow-y-auto">
      <div className="relative w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-2xl shadow-black/30">
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-500 hover:text-navy">
          <X className="h-5 w-5" />
        </button>
        <h2 className="font-display text-lg font-bold text-navy">{title}</h2>
        <p className="text-xs text-slate-500 mt-1 mb-4">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ImportFacultyModal({
  supabase,
  admin,
  scope,
  departments,
  designations,
  posts,
  ownDepartmentCode,
  onClose,
  onDone,
}: {
  supabase: ReturnType<typeof createClient>;
  admin: AdminUser;
  scope: UserScope;
  departments: DepartmentOption[];
  designations: DesignationOption[];
  posts: StaffPost[];
  ownDepartmentCode?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<FacultyImportSummary | null>(null);

  async function handleImport() {
    if (!file) return;
    setImporting(true);
    try {
      const { rows, parseErrors } = await parseFacultyCsv(file);
      const result = await importFacultyCsv(supabase, rows, {
        adminId: admin.id,
        scope,
        departments,
        designations,
        posts,
      });
      result.errors = [...parseErrors, ...result.errors];
      setSummary(result);
      if (result.created + result.updated > 0) {
        toast.success(`Imported ${result.created + result.updated} faculty record(s).`);
        onDone();
      }
    } catch (err) {
      toast.error(errorMessage(err, "Import failed."));
    } finally {
      setImporting(false);
    }
  }

  return (
    <ImportModalShell
      title="Import Faculty"
      subtitle="Upload a CSV for your department. Existing faculty (matched by email) are updated; new emails create new profiles."
      onClose={onClose}
    >
      {!summary ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() =>
              downloadCsv("faculty_import_template.csv", buildFacultyTemplateCsv(ownDepartmentCode))
            }
            className="text-xs text-crimson hover:underline"
          >
            Download CSV template →
          </button>

          <label className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600 cursor-pointer hover:border-crimson hover:text-crimson transition">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">{file ? file.name : "Choose CSV file…"}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:text-navy transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!file || importing}
              onClick={handleImport}
              className="flex items-center gap-2 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
            >
              {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Import
            </button>
          </div>
        </div>
      ) : (
        <ImportResultSummary
          badges={[
            { label: `${summary.created} created`, tone: "emerald" },
            { label: `${summary.updated} updated`, tone: "sky" },
            { label: `${summary.errors.length} error(s)`, tone: "rose" },
          ]}
          errors={summary.errors}
          onReset={() => {
            setSummary(null);
            setFile(null);
          }}
          onClose={onClose}
        />
      )}
    </ImportModalShell>
  );
}

function ImportAchievementsModal({
  supabase,
  scope,
  departments,
  onClose,
}: {
  supabase: ReturnType<typeof createClient>;
  scope: UserScope;
  departments: DepartmentOption[];
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<AchievementImportSummary | null>(null);

  async function handleImport() {
    if (!file) return;
    setImporting(true);
    try {
      const { rows, parseErrors } = await parseAchievementsCsv(file);
      const result = await importAchievementsCsv(supabase, rows, { scope, departments });
      result.errors = [...parseErrors, ...result.errors];
      setSummary(result);
      if (result.created > 0) {
        toast.success(`Imported ${result.created} achievement(s).`);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Import failed."));
    } finally {
      setImporting(false);
    }
  }

  return (
    <ImportModalShell
      title="Import Achievements"
      subtitle="Upload a CSV of achievements, keyed by faculty email. The faculty member must already exist and be in your department."
      onClose={onClose}
    >
      {!summary ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() =>
              downloadCsv("achievements_import_template.csv", buildAchievementsTemplateCsv())
            }
            className="text-xs text-crimson hover:underline"
          >
            Download CSV template →
          </button>

          <label className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600 cursor-pointer hover:border-crimson hover:text-crimson transition">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">{file ? file.name : "Choose CSV file…"}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:text-navy transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!file || importing}
              onClick={handleImport}
              className="flex items-center gap-2 rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50 transition"
            >
              {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Import
            </button>
          </div>
        </div>
      ) : (
        <ImportResultSummary
          badges={[
            { label: `${summary.created} created`, tone: "emerald" },
            { label: `${summary.skipped} skipped (duplicate)`, tone: "sky" },
            { label: `${summary.errors.length} error(s)`, tone: "rose" },
          ]}
          errors={summary.errors}
          onReset={() => {
            setSummary(null);
            setFile(null);
          }}
          onClose={onClose}
        />
      )}
    </ImportModalShell>
  );
}

const BADGE_TONE_CLASSES: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  sky: "bg-sky-50 text-sky-700 border-sky-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
};

function ImportResultSummary({
  badges,
  errors,
  onReset,
  onClose,
}: {
  badges: { label: string; tone: string }[];
  errors: { row: number; email?: string; message: string }[];
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        {badges.map((b) => (
          <span
            key={b.label}
            className={cn(
              "rounded-full border px-2.5 py-1 font-semibold",
              BADGE_TONE_CLASSES[b.tone],
            )}
          >
            {b.label}
          </span>
        ))}
      </div>
      {errors.length > 0 && (
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
          {errors.map((e, idx) => (
            <div key={idx} className="px-3 py-2 text-xs">
              <span className="font-semibold text-slate-700">
                Row {e.row}
                {e.email ? ` (${e.email})` : ""}:{" "}
              </span>
              <span className="text-rose-600">{e.message}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onReset}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:text-navy transition"
        >
          Import another file
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90 transition"
        >
          Done
        </button>
      </div>
    </div>
  );
}
