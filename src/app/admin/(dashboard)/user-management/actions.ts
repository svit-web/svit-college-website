"use server";

// Global-admin-only user management: create portal users, assign/remove
// scoped roles, edit profiles, and reset passwords. All writes go through
// the Supabase Auth Admin API + supabaseAdmin (service role), so every
// action re-checks the caller is a global admin server-side before doing
// anything — never trust a client-supplied isAdmin flag for these.
import { unstable_rethrow } from "next/navigation";
import { requireAdmin, isAdmin as isGlobalAdmin } from "@/app/lib/auth/admin";
import { errorMessage } from "@/lib/errors";
import { FULL_ACCESS_ROLE_CODES } from "@/lib/admin-sections";
import type { Json } from "@/integrations/supabase/types";

export interface PortalUserRole {
  userRoleId: string;
  roleCode: string;
  roleName: string;
  scopeType: string;
  trustId: string | null;
  collegeId: string | null;
  departmentId: string | null;
  scopeLabel: string;
}

export interface PortalUserSectionGrant {
  userSectionGrantId: string;
  sectionCode: string;
  sectionName: string;
  scopeLabel: string;
}

export interface PortalUser {
  id: string;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  firstName: string;
  lastName: string;
  roles: PortalUserRole[];
  sections: PortalUserSectionGrant[];
  // False when the user's access was toggled off via setPortalUserAccessEnabled
  // (all their grants archived with an access_disabled metadata tag).
  accessEnabled: boolean;
}

export interface ScopeOption {
  id: string;
  name: string;
}

export interface SectionOption {
  id: string;
  code: string;
  name: string;
}

async function assertGlobalAdmin() {
  const admin = await requireAdmin();
  if (!isGlobalAdmin(admin)) {
    throw new Error("Forbidden: only a global admin can do this.");
  }
  return admin;
}

// Next.js masks messages thrown from server actions in production builds (the
// client only sees a generic React #441 error), so expected, user-fixable
// failures are returned as { error } instead of thrown.
type ActionResult<T> = ({ error?: undefined } & T) | { error: string };

/** Runs an action so that unexpected failures also reach the admin as a readable message. */
async function reportErrors<R>(action: () => Promise<R>): Promise<R | { error: string }> {
  try {
    return await action();
  } catch (err) {
    unstable_rethrow(err);
    console.error("[user-management] action failed:", err);
    const message = errorMessage(err);
    return {
      error:
        message === "Unauthorized"
          ? "Nothing was saved. You are no longer signed in. Sign in again and try once more."
          : message,
    };
  }
}

function roleAssignError(err: { code?: string; message: string }) {
  if (err.code === "23505") return "This user already has that role at that scope.";
  return err.message;
}

function isFullAccessRole(code: string) {
  return (FULL_ACCESS_ROLE_CODES as readonly string[]).includes(code);
}

// Section-scoped roles (sports_secretary, librarian) must never be
// granted at global scope — a global user_roles row reads as a full global
// admin in the scope-level logic, and even with the hardened RLS helpers it
// would make no sense for a single-section role.
function assertRoleScopeAllowed(roleCode: string, scopeType: string): string | null {
  if (!isFullAccessRole(roleCode) && scopeType !== "college" && scopeType !== "department") {
    return "Section-scoped roles (e.g. Sports Secretary, Librarian) can only be granted at College or Department scope.";
  }
  return null;
}

const SCOPE_TYPES = ["global", "trust", "college", "department"] as const;
type ScopeType = (typeof SCOPE_TYPES)[number];

interface ScopeInput {
  scopeType: string;
  trustId?: string | null;
  collegeId?: string | null;
  departmentId?: string | null;
}

// A trust/college/department grant without its target id would be stored
// with a NULL scope id, which the scope-aware RLS helpers can't match and the
// unique constraints don't dedupe. Reject it before writing.
function scopeInputError(input: ScopeInput): string | null {
  if (!(SCOPE_TYPES as readonly string[]).includes(input.scopeType)) {
    return `Unknown scope: ${input.scopeType}`;
  }
  if (input.scopeType === "trust" && !input.trustId) return "Choose a trust for this scope.";
  if (input.scopeType === "college" && !input.collegeId) return "Choose a college for this scope.";
  if (input.scopeType === "department" && !input.departmentId) {
    return "Choose a department for this scope.";
  }
  return null;
}

function scopeColumns(input: ScopeInput) {
  return {
    scope_type: input.scopeType as ScopeType,
    trust_id: input.scopeType === "trust" ? (input.trustId ?? null) : null,
    college_id: input.scopeType === "college" ? (input.collegeId ?? null) : null,
    department_id: input.scopeType === "department" ? (input.departmentId ?? null) : null,
  };
}

// supabase-js turns a 5xx from the Auth server into an error whose message is
// just the serialised response ({"url": ...}). Ask the Auth server again
// directly so the admin sees what it actually said (e.g. "Database error
// finding users", which on self-hosted means auth.users rows with NULL token
// columns — see docs/infra/SELF_HOSTED_SUPABASE.md).
async function describeAuthListError(err: { message: string; status?: number }) {
  if (!err.message.startsWith("{")) return err.message;
  try {
    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return err.message;
    const res = await fetch(`${url}/auth/v1/admin/users?per_page=1000`, {
      // New-style secret keys are not JWTs: send them as apikey only.
      headers: key.startsWith("sb_")
        ? { apikey: key }
        : { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    const body = (await res.text()).slice(0, 300);
    return `Auth server returned HTTP ${res.status}: ${body}`;
  } catch {
    return `Auth server error (HTTP ${err.status ?? "unknown"})`;
  }
}

export async function listPortalUsers(): Promise<PortalUser[]> {
  await assertGlobalAdmin();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const [
    { data: authList, error: authErr },
    { data: profiles, error: profErr },
    { data: roleRows, error: roleErr },
    { data: sectionGrantRows, error: sectionGrantErr },
    { data: disabledRoleRows, error: disabledRoleErr },
    { data: disabledSectionRows, error: disabledSectionErr },
    { data: trusts },
    { data: colleges },
    { data: departments },
  ] = await Promise.all([
    supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
    supabaseAdmin.from("user_profiles").select("id, first_name, last_name"),
    supabaseAdmin
      .from("user_roles")
      .select(
        "id, user_id, scope_type, trust_id, college_id, department_id, role:role_id(code, name)",
      )
      .eq("status", "published"),
    supabaseAdmin
      .from("user_section_grants")
      .select(
        "id, user_id, scope_type, trust_id, college_id, department_id, section:section_id(code, name)",
      )
      .eq("status", "published"),
    // Grants archived by the enable/disable toggle (tagged so deliberately
    // removed grants are never mistaken for a disabled account).
    supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("status", "archived")
      .eq("metadata->>access_disabled", "true"),
    supabaseAdmin
      .from("user_section_grants")
      .select("user_id")
      .eq("status", "archived")
      .eq("metadata->>access_disabled", "true"),
    supabaseAdmin.from("trusts").select("id, name"),
    supabaseAdmin.from("colleges").select("id, name"),
    supabaseAdmin.from("departments").select("id, name"),
  ]);
  if (authErr) throw new Error(await describeAuthListError(authErr));
  if (profErr) throw new Error(profErr.message);
  if (roleErr) throw new Error(roleErr.message);
  if (sectionGrantErr) throw new Error(sectionGrantErr.message);
  if (disabledRoleErr) throw new Error(disabledRoleErr.message);
  if (disabledSectionErr) throw new Error(disabledSectionErr.message);

  const disabledUserIds = new Set(
    [...(disabledRoleRows ?? []), ...(disabledSectionRows ?? [])].map((r) => r.user_id as string),
  );

  const trustNames = new Map((trusts ?? []).map((t) => [t.id, t.name]));
  const collegeNames = new Map((colleges ?? []).map((c) => [c.id, c.name]));
  const departmentNames = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const scopeLabel = (r: {
    scope_type: string;
    trust_id: string | null;
    college_id: string | null;
    department_id: string | null;
  }) => {
    if (r.scope_type === "global") return "Global";
    if (r.scope_type === "trust") return `Trust: ${trustNames.get(r.trust_id ?? "") ?? "Unknown"}`;
    if (r.scope_type === "college")
      return `College: ${collegeNames.get(r.college_id ?? "") ?? "Unknown"}`;
    if (r.scope_type === "department")
      return `Department: ${departmentNames.get(r.department_id ?? "") ?? "Unknown"}`;
    return r.scope_type;
  };

  const rolesByUser = new Map<string, PortalUserRole[]>();
  for (const r of roleRows ?? []) {
    const list = rolesByUser.get(r.user_id) ?? [];
    list.push({
      userRoleId: r.id,
      roleCode: r.role?.code ?? "",
      roleName: r.role?.name ?? "",
      scopeType: r.scope_type,
      trustId: r.trust_id,
      collegeId: r.college_id,
      departmentId: r.department_id,
      scopeLabel: scopeLabel(r),
    });
    rolesByUser.set(r.user_id, list);
  }

  const sectionsByUser = new Map<string, PortalUserSectionGrant[]>();
  for (const sg of sectionGrantRows ?? []) {
    const list = sectionsByUser.get(sg.user_id) ?? [];
    list.push({
      userSectionGrantId: sg.id,
      sectionCode: sg.section?.code ?? "",
      sectionName: sg.section?.name ?? "",
      scopeLabel: scopeLabel(sg),
    });
    sectionsByUser.set(sg.user_id, list);
  }

  // Deactivated accounts keep a row with a scrambled address (see deletePortalUser).
  const users = (authList?.users ?? []).filter((u) => !u.deleted_at);
  return users.map((u) => {
    const profile = profileById.get(u.id);
    return {
      id: u.id,
      email: u.email ?? null,
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      firstName: profile?.first_name ?? "",
      lastName: profile?.last_name ?? "",
      roles: rolesByUser.get(u.id) ?? [],
      sections: sectionsByUser.get(u.id) ?? [],
      // Any live grant means the user can sign in and edit, whatever was archived before.
      accessEnabled:
        !disabledUserIds.has(u.id) || rolesByUser.has(u.id) || sectionsByUser.has(u.id),
    };
  });
}

export async function listSectionOptions(): Promise<SectionOption[]> {
  await assertGlobalAdmin();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data, error } = await supabaseAdmin
    .from("admin_sections")
    .select("id, code, name")
    .is("deleted_at", null)
    .order("name");
  if (error) throw new Error(error.message);

  return (data ?? []) as SectionOption[];
}

/**
 * Refuses a grant while the user's access is switched off: the new grant would let them in
 * while the list still says "Access Disabled", and enabling them later would add the old
 * grants on top. Returns the message to show, or null.
 */
async function accessDisabledError(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const tables = ["user_roles", "user_section_grants"] as const;
  const [live, disabled] = await Promise.all(
    [false, true].map(async (archivedByToggle) => {
      const counts = await Promise.all(
        tables.map(async (table) => {
          const query = supabaseAdmin
            .from(table)
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId);
          const { count, error } = await (archivedByToggle
            ? query.eq("status", "archived").eq("metadata->>access_disabled", "true")
            : query.eq("status", "published").is("deleted_at", null));
          if (error) throw new Error(`Could not check this user's access: ${error.message}`);
          return count ?? 0;
        }),
      );
      return counts.some((n) => n > 0);
    }),
  );
  return disabled && !live
    ? "This user's access is disabled. Enable their access first, then change what they can use."
    : null;
}

interface AssignSectionInput {
  userId: string;
  sectionId: string;
  scopeType: string;
  trustId?: string | null;
  collegeId?: string | null;
  departmentId?: string | null;
}

export async function assignPortalUserSection(
  input: AssignSectionInput,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const scopeErr = scopeInputError(input);
    if (scopeErr) return { error: scopeErr };
    const disabledErr = await accessDisabledError(input.userId);
    if (disabledErr) return { error: disabledErr };

    const { error: assignErr } = await supabaseAdmin.from("user_section_grants").insert({
      user_id: input.userId,
      section_id: input.sectionId,
      ...scopeColumns(input),
      status: "published",
      created_by: admin.id,
    });
    if (assignErr) {
      return {
        error:
          assignErr.code === "23505"
            ? "This user already has that section at that scope."
            : assignErr.message,
      };
    }

    return { ok: true };
  });
}

export async function removePortalUserSection(
  userSectionGrantId: string,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await supabaseAdmin
      .from("user_section_grants")
      .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id, status: "archived" })
      .eq("id", userSectionGrantId);
    if (error) return { error: errorMessage(error) };

    return { ok: true };
  });
}

export async function listScopeOptions() {
  await assertGlobalAdmin();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const [{ data: trusts }, { data: colleges }, { data: departments }, { data: roles }] =
    await Promise.all([
      supabaseAdmin.from("trusts").select("id, name").is("deleted_at", null).order("name"),
      supabaseAdmin.from("colleges").select("id, name").is("deleted_at", null).order("name"),
      supabaseAdmin.from("departments").select("id, name").is("deleted_at", null).order("name"),
      supabaseAdmin.from("roles").select("code, name").is("deleted_at", null).order("name"),
    ]);

  return {
    trusts: (trusts ?? []) as ScopeOption[],
    colleges: (colleges ?? []) as ScopeOption[],
    departments: (departments ?? []) as ScopeOption[],
    roles: (roles ?? []) as { code: string; name: string }[],
  };
}

// One call for everything the page loads. Returns { error } instead of
// throwing: a thrown error reaches the browser only as the generic React #441
// message in production, which hides what actually failed.
export async function loadUserManagementData(): Promise<
  ActionResult<{
    users: PortalUser[];
    scopeOptions: Awaited<ReturnType<typeof listScopeOptions>>;
    sections: SectionOption[];
  }>
> {
  try {
    const [users, scopeOptions, sections] = await Promise.all([
      listPortalUsers(),
      listScopeOptions(),
      listSectionOptions(),
    ]);
    return { users, scopeOptions, sections };
  } catch (err) {
    console.error("[user-management] load failed:", err);
    return { error: (err as { message?: string })?.message || "Unknown error" };
  }
}

interface CreatePortalUserInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  roleCode: string;
  scopeType: string;
  trustId?: string | null;
  collegeId?: string | null;
  departmentId?: string | null;
}

export async function createPortalUser(
  input: CreatePortalUserInput,
): Promise<ActionResult<{ userId: string }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (!input.email || !input.password || !input.roleCode || !input.scopeType) {
      return { error: "Email, password, role, and scope are required." };
    }
    if (input.password.length < 8) {
      return { error: "Password must be at least 8 characters." };
    }
    if (input.roleCode === "admin" && input.scopeType !== "global") {
      return { error: 'The "Administrator" role can only be granted at Global scope.' };
    }
    const scopeViolation = assertRoleScopeAllowed(input.roleCode, input.scopeType);
    if (scopeViolation) return { error: scopeViolation };
    const scopeErr = scopeInputError(input);
    if (scopeErr) return { error: scopeErr };

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { first_name: input.firstName, last_name: input.lastName },
    });
    if (createErr) {
      if (createErr.code === "email_exists") {
        return {
          error: `An account for ${input.email} already exists. Use "Manage roles" on that user to grant access instead.`,
        };
      }
      return { error: createErr.message };
    }

    const newUserId = created.user?.id;
    if (!newUserId) throw new Error("User creation did not return an id.");

    const { data: role, error: roleErr } = await supabaseAdmin
      .from("roles")
      .select("id")
      .eq("code", input.roleCode)
      .maybeSingle();
    if (roleErr) throw new Error(roleErr.message);
    if (!role) throw new Error(`Unknown role code: ${input.roleCode}`);

    const { error: assignErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: newUserId,
      role_id: role.id,
      ...scopeColumns(input),
      status: "published",
      created_by: admin.id,
    });
    if (assignErr)
      return {
        error: `Account created, but assigning the role failed: ${roleAssignError(assignErr)}`,
      };

    return { userId: newUserId };
  });
}

interface AssignRoleInput {
  userId: string;
  roleCode: string;
  scopeType: string;
  trustId?: string | null;
  collegeId?: string | null;
  departmentId?: string | null;
}

export async function assignPortalUserRole(
  input: AssignRoleInput,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (input.roleCode === "admin" && input.scopeType !== "global") {
      return { error: 'The "Administrator" role can only be granted at Global scope.' };
    }
    const scopeViolation = assertRoleScopeAllowed(input.roleCode, input.scopeType);
    if (scopeViolation) return { error: scopeViolation };
    const scopeErr = scopeInputError(input);
    if (scopeErr) return { error: scopeErr };
    const disabledErr = await accessDisabledError(input.userId);
    if (disabledErr) return { error: disabledErr };

    const { data: role, error: roleErr } = await supabaseAdmin
      .from("roles")
      .select("id")
      .eq("code", input.roleCode)
      .maybeSingle();
    if (roleErr) throw new Error(roleErr.message);
    if (!role) throw new Error(`Unknown role code: ${input.roleCode}`);

    const { error: assignErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: input.userId,
      role_id: role.id,
      ...scopeColumns(input),
      status: "published",
      created_by: admin.id,
    });
    if (assignErr) return { error: roleAssignError(assignErr) };

    return { ok: true };
  });
}

/**
 * Refuses a change that would leave the site without an administrator. Returns the message to
 * show, or null. Deactivated accounts keep their role rows, so they are not counted.
 */
async function lastAdminError(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: rows, error }, { data: authList, error: authErr }] = await Promise.all([
    supabaseAdmin
      .from("user_roles")
      .select("user_id, role:role_id!inner(code)")
      .eq("role.code", "admin")
      .eq("status", "published")
      .is("deleted_at", null),
    supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  if (error || authErr) {
    return `Nothing was changed. The list of administrators could not be checked: ${(error ?? authErr)?.message}`;
  }
  const active = new Set(authList.users.filter((u) => !u.deleted_at).map((u) => u.id));
  const admins = new Set(rows.map((r) => r.user_id).filter((id) => active.has(id)));
  return admins.has(userId) && admins.size === 1
    ? "Nothing was changed. This is the only administrator left. Make someone else an administrator first."
    : null;
}

export async function removePortalUserRole(
  userRoleId: string,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: grant, error: grantErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role:role_id(code)")
      .eq("id", userRoleId)
      .is("deleted_at", null)
      .maybeSingle();
    if (grantErr) return { error: grantErr.message };
    if (!grant) return { error: "This access was already removed. Reload the page." };
    if (grant.role?.code === "admin") {
      if (grant.user_id === admin.id) {
        return {
          error:
            "Nothing was changed. You cannot remove your own Administrator role. Ask another administrator to do it.",
        };
      }
      const lastErr = await lastAdminError(grant.user_id);
      if (lastErr) return { error: lastErr };
    }

    const { error } = await supabaseAdmin
      .from("user_roles")
      .update({ deleted_at: new Date().toISOString(), deleted_by: admin.id, status: "archived" })
      .eq("id", userRoleId);
    if (error) return { error: error.message };

    return { ok: true };
  });
}

// Toggle a user's entire portal access on/off without deleting anything.
// Disabling archives ALL of their live grants (roles AND section grants —
// section grants alone still confer direct REST-API write powers), tagging
// each row in metadata so enabling restores exactly these rows and never
// resurrects grants an admin deliberately removed (the unique constraints on
// both tables only cover live rows, so removed and re-granted rows can coexist).
export async function setPortalUserAccessEnabled(
  userId: string,
  enabled: boolean,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();

    if (userId === admin.id) {
      return { error: "You cannot disable your own account." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const tables = ["user_roles", "user_section_grants"] as const;

    if (enabled) {
      for (const table of tables) {
        const { data: tagged, error: fetchErr } = await supabaseAdmin
          .from(table)
          .select("id, metadata")
          .eq("user_id", userId)
          .eq("status", "archived")
          .eq("metadata->>access_disabled", "true");
        if (fetchErr) throw new Error(fetchErr.message);

        for (const row of tagged ?? []) {
          const metadata: Record<string, unknown> = {
            ...((row.metadata as Record<string, unknown> | null) ?? {}),
          };
          delete metadata.access_disabled;
          const { error: updateErr } = await supabaseAdmin
            .from(table)
            .update({
              status: "published",
              deleted_at: null,
              deleted_by: null,
              updated_by: admin.id,
              metadata: metadata as Json,
            })
            .eq("id", row.id);
          if (updateErr?.code === "23505") {
            // They already have the same grant, so this copy stays off for good.
            const { error: untagErr } = await supabaseAdmin
              .from(table)
              .update({ metadata: metadata as Json })
              .eq("id", row.id);
            if (untagErr) throw new Error(untagErr.message);
          } else if (updateErr) throw new Error(updateErr.message);
        }
      }

      return { ok: true };
    }

    const lastErr = await lastAdminError(userId);
    if (lastErr) return { error: lastErr };

    const now = new Date().toISOString();
    for (const table of tables) {
      const { data: live, error: fetchErr } = await supabaseAdmin
        .from(table)
        .select("id, metadata")
        .eq("user_id", userId)
        .eq("status", "published");
      if (fetchErr) throw new Error(fetchErr.message);

      for (const row of live ?? []) {
        const { error: updateErr } = await supabaseAdmin
          .from(table)
          .update({
            status: "archived",
            deleted_at: now,
            deleted_by: admin.id,
            updated_by: admin.id,
            metadata: {
              ...((row.metadata as Record<string, unknown> | null) ?? {}),
              access_disabled: true,
            } as Json,
          })
          .eq("id", row.id);
        if (updateErr) throw new Error(updateErr.message);
      }
    }

    return { ok: true };
  });
}

interface UpdateProfileInput {
  userId: string;
  firstName: string;
  lastName: string;
}

export async function updatePortalUserProfile(
  input: UpdateProfileInput,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await supabaseAdmin
      .from("user_profiles")
      .update({
        first_name: input.firstName,
        last_name: input.lastName,
        updated_by: admin.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.userId);
    if (error) return { error: errorMessage(error) };

    return { ok: true };
  });
}

interface ResetPasswordInput {
  userId: string;
  newPassword: string;
}

export async function adminSetUserPassword(
  input: ResetPasswordInput,
): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    await assertGlobalAdmin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (!input.newPassword || input.newPassword.length < 8) {
      return { error: "Password must be at least 8 characters." };
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(input.userId, {
      password: input.newPassword,
    });
    if (error) return { error: error.message };

    return { ok: true };
  });
}

// Soft delete only: a hard delete of auth.users would hit the NO ACTION
// created_by/updated_by/deleted_by FKs on dozens of content tables (any
// admin who's actually edited content, unlike a throwaway test account,
// will have left a trail there) and fail outright. shouldSoftDelete=true
// sets deleted_at and blocks login instead of removing the row, so every
// created_by/updated_by reference stays valid.
export async function deletePortalUser(userId: string): Promise<ActionResult<{ ok: true }>> {
  return reportErrors(async () => {
    const admin = await assertGlobalAdmin();

    if (userId === admin.id) {
      return { error: "You cannot delete your own account." };
    }
    const lastErr = await lastAdminError(userId);
    if (lastErr) return { error: lastErr };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId, true);
    if (error) return { error: error.message };

    return { ok: true };
  });
}
