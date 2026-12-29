import Papa from "papaparse";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { UserScope } from "@/hooks/useUserScope";
import { canWriteDepartment } from "@/lib/import-scope";
import { findMusterConflict, parseMusterNumber } from "@/lib/muster-check";
import type { StaffPost } from "@/lib/staff-posts";
import { normalizePhone } from "@/lib/phone";
import { errorMessage } from "@/lib/errors";
import { exactMatchPattern } from "@/lib/like-pattern";
import { mustChange } from "@/lib/admin-write";

/** 1 to 4 digits, a hyphen and the initials, such as 1265-NIC. Older codes start with letters: L226-LGS. */
export const EMPLOYEE_CODE_REGEX = /^[A-Za-z]{0,3}\d{1,4}-[A-Za-z]{2,6}$/;

export const FACULTY_CSV_HEADERS = [
  "first_name",
  "middle_name",
  "last_name",
  "email",
  "department",
  "designation",
  "post",
  "phone",
  "employee_code",
  "muster_number",
  "qualification",
  "rank_group",
  "gender",
] as const;

export type FacultyCsvColumn = (typeof FACULTY_CSV_HEADERS)[number];
export type FacultyCsvRow = Record<FacultyCsvColumn, string>;

export interface ImportRowError {
  row: number;
  email?: string;
  message: string;
}

export interface FacultyImportSummary {
  totalRows: number;
  created: number;
  updated: number;
  errors: ImportRowError[];
}

type DepartmentLookup = { id: string; name: string; code: string; college_id: string | null };
type DesignationLookup = { id: string; title: string };

export function buildFacultyTemplateCsv(sampleDepartmentCode?: string): string {
  const sample: FacultyCsvRow = {
    first_name: "Jane",
    middle_name: "",
    last_name: "Doe",
    email: "jane.doe@example.edu",
    department: sampleDepartmentCode || "CSE",
    designation: "Assistant Professor",
    post: "",
    phone: "9876543210",
    employee_code: "1265-JMD",
    muster_number: "",
    qualification: "M.Tech",
    rank_group: "",
    gender: "",
  };
  return Papa.unparse({
    fields: [...FACULTY_CSV_HEADERS],
    data: [FACULTY_CSV_HEADERS.map((h) => sample[h])],
  });
}

export function parseFacultyCsv(
  file: File,
): Promise<{ rows: FacultyCsvRow[]; parseErrors: ImportRowError[] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (results) => {
        const parseErrors: ImportRowError[] = (results.errors || []).map((e) => ({
          row: (e.row ?? 0) + 1,
          message: e.message,
        }));
        resolve({ rows: (results.data || []) as FacultyCsvRow[], parseErrors });
      },
      error: (err) => reject(err),
    });
  });
}

/**
 * Removes a profile that was just created because its first department could not be saved.
 * Throws when that fails too, so the admin knows a half-saved person is left.
 */
export async function undoNewStaff(
  supabase: SupabaseClient<Database>,
  staffId: string,
  cause: unknown,
): Promise<void> {
  try {
    await mustChange(supabase.from("staff_profiles").delete().eq("id", staffId).select("id"));
  } catch (err) {
    console.error("Could not undo a new staff profile", staffId, err);
    throw new Error(
      `The profile was created without a department. Finish it under Unassigned Faculty. ${errorMessage(cause)}`,
    );
  }
}

export async function importFacultyCsv(
  supabase: SupabaseClient<Database>,
  rows: FacultyCsvRow[],
  ctx: {
    adminId: string;
    scope: UserScope;
    departments: DepartmentLookup[];
    designations: DesignationLookup[];
    posts: StaffPost[];
  },
): Promise<FacultyImportSummary> {
  const summary: FacultyImportSummary = {
    totalRows: rows.length,
    created: 0,
    updated: 0,
    errors: [],
  };

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 1;
    const raw = rows[i];
    const email = (raw.email || "").trim().toLowerCase();
    const firstName = (raw.first_name || "").trim();
    const lastName = (raw.last_name || "").trim();
    const departmentText = (raw.department || "").trim();
    const designationText = (raw.designation || "").trim();

    if (!firstName || !lastName || !email || !departmentText || !designationText) {
      summary.errors.push({
        row: rowNum,
        email,
        message:
          "Missing required field — first_name, last_name, email, department and designation are all required.",
      });
      continue;
    }
    if (!email.includes("@")) {
      summary.errors.push({ row: rowNum, email, message: `Invalid email "${email}".` });
      continue;
    }

    const dept = ctx.departments.find(
      (d) =>
        d.code?.toLowerCase() === departmentText.toLowerCase() ||
        d.name?.toLowerCase() === departmentText.toLowerCase(),
    );
    if (!dept) {
      summary.errors.push({
        row: rowNum,
        email,
        message: `Unknown department "${departmentText}".`,
      });
      continue;
    }
    if (!canWriteDepartment(ctx.scope, dept)) {
      summary.errors.push({
        row: rowNum,
        email,
        message: `Department "${departmentText}" is outside your permitted scope.`,
      });
      continue;
    }

    const designation = ctx.designations.find(
      (d) => d.title?.toLowerCase() === designationText.toLowerCase(),
    );
    if (!designation) {
      summary.errors.push({
        row: rowNum,
        email,
        message: `Unknown designation "${designationText}".`,
      });
      continue;
    }

    // Optional; several posts separated by ";". Blank leaves an existing
    // assignment's posts untouched.
    const postTitles = (raw.post || "")
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);
    const unknownPost = postTitles.find(
      (t) => !ctx.posts.some((p) => p.title.toLowerCase() === t.toLowerCase()),
    );
    if (unknownPost) {
      summary.errors.push({ row: rowNum, email, message: `Unknown post "${unknownPost}".` });
      continue;
    }
    const postIds = [
      ...new Set(
        postTitles.map((t) => ctx.posts.find((p) => p.title.toLowerCase() === t.toLowerCase())!.id),
      ),
    ];

    const phone = normalizePhone(raw.phone);
    if (phone.error) {
      summary.errors.push({ row: rowNum, email, message: phone.error });
      continue;
    }

    // Blank leaves an existing muster number untouched; 0 is a valid value.
    const musterNumber = parseMusterNumber(raw.muster_number);
    if (musterNumber === undefined) {
      summary.errors.push({
        row: rowNum,
        email,
        message: `Invalid muster_number "${raw.muster_number}" — must be a whole number (0 or higher).`,
      });
      continue;
    }

    let newStaffId: string | null = null;
    let profileUpdated = false;
    try {
      const { data: existing, error: findErr } = await supabase
        .from("staff_profiles")
        .select("id, employee_code")
        .ilike("email", exactMatchPattern(email))
        .is("deleted_at", null)
        .maybeSingle();
      if (findErr) throw findErr;

      const employeeCode = (raw.employee_code || "").trim();
      if (
        employeeCode &&
        employeeCode !== existing?.employee_code &&
        !EMPLOYEE_CODE_REGEX.test(employeeCode)
      ) {
        summary.errors.push({
          row: rowNum,
          email,
          message: `Invalid employee_code "${employeeCode}". Use a number, a hyphen and the initials, such as 1265-NIC.`,
        });
        continue;
      }

      if (musterNumber !== null) {
        const clash = await findMusterConflict(supabase, musterNumber, [dept.id], existing?.id);
        if (clash) {
          summary.errors.push({
            row: rowNum,
            email,
            message: `muster_number ${musterNumber} is already assigned to ${clash}.`,
          });
          continue;
        }
      }

      if (!existing) {
        const { data: matches, error: matchErr } = await supabase.rpc(
          "find_staff_identity_matches",
          { p_employee_code: raw.employee_code ?? "", p_email: email },
        );
        if (matchErr) throw matchErr;
        // Live matches are refused by the database, which names the holder.
        const match = matches[0];
        if (match?.is_trashed) {
          summary.errors.push({
            row: rowNum,
            email,
            message: `${match.full_name} is in the trash with the same ${match.matches_code ? "employee code" : "email"}. Restore them from Trash and import again, or add this person with Add Faculty.`,
          });
          continue;
        }
      }

      let staffId: string;

      if (existing) {
        staffId = existing.id;
        const updatePayload: Database["public"]["Tables"]["staff_profiles"]["Update"] = {
          first_name: firstName,
          last_name: lastName,
          updated_by: ctx.adminId,
        };
        if (raw.middle_name?.trim()) updatePayload.middle_name = raw.middle_name.trim();
        if (phone.value) updatePayload.phone = phone.value;
        if (raw.employee_code?.trim()) updatePayload.employee_code = raw.employee_code.trim();
        if (raw.qualification?.trim()) updatePayload.qualification = raw.qualification.trim();
        if (raw.rank_group?.trim()) updatePayload.rank_group = raw.rank_group.trim();
        if (raw.gender?.trim()) updatePayload.gender = raw.gender.trim();

        await mustChange(
          supabase.from("staff_profiles").update(updatePayload).eq("id", staffId).select("id"),
        );
        profileUpdated = true;
      } else {
        const { data: created, error: insertErr } = await supabase
          .from("staff_profiles")
          .insert({
            first_name: firstName,
            middle_name: raw.middle_name?.trim() || null,
            last_name: lastName,
            email,
            phone: phone.value,
            employee_code: raw.employee_code?.trim() || null,
            qualification: raw.qualification?.trim() || null,
            rank_group: raw.rank_group?.trim() || null,
            gender: raw.gender?.trim() || null,
            status: "published",
            created_by: ctx.adminId,
          })
          .select("id")
          .single();
        if (insertErr) throw insertErr;
        staffId = created.id;
        newStaffId = created.id;
      }

      // Assignment is upserted manually (rather than a single onConflict upsert) so an
      // update never clobbers `is_primary` on a row that already exists.
      const { data: existingAssignment, error: findAssignErr } = await supabase
        .from("staff_department_assignments")
        .select("id")
        .eq("staff_id", staffId)
        .eq("department_id", dept.id)
        .is("deleted_at", null)
        .maybeSingle();
      if (findAssignErr) throw findAssignErr;

      if (existingAssignment) {
        await mustChange(
          supabase
            .from("staff_department_assignments")
            .update({
              designation_id: designation.id,
              ...(musterNumber !== null ? { muster_number: musterNumber } : {}),
              ...(postIds.length ? { post_ids: postIds } : {}),
              updated_by: ctx.adminId,
            })
            .eq("id", existingAssignment.id)
            .select("id"),
        );
      } else {
        const { count, error: countErr } = await supabase
          .from("staff_department_assignments")
          .select("id", { count: "exact", head: true })
          .eq("staff_id", staffId)
          .is("deleted_at", null);
        if (countErr) throw countErr;

        const { error: insertAssignErr } = await supabase
          .from("staff_department_assignments")
          .insert({
            staff_id: staffId,
            department_id: dept.id,
            designation_id: designation.id,
            ...(musterNumber !== null ? { muster_number: musterNumber } : {}),
            post_ids: postIds,
            is_primary: (count || 0) === 0,
            status: "published",
            created_by: ctx.adminId,
          });
        if (insertAssignErr) throw insertAssignErr;
      }

      if (newStaffId) summary.created++;
      else summary.updated++;
    } catch (caught) {
      let message = errorMessage(caught);
      if (newStaffId) {
        // Without a department the person would be missing from every list.
        await undoNewStaff(supabase, newStaffId, caught).catch((err) => {
          message = errorMessage(err);
        });
      } else if (profileUpdated) {
        message = `The profile details were updated, but not the department. ${message}`;
      }
      summary.errors.push({ row: rowNum, email, message });
    }
  }

  return summary;
}
