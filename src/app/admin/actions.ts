"use server";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin, isAdmin, getAdminUser } from "@/app/lib/auth/admin";

/**
 * Drops every cached/prerendered page so the public site re-reads Supabase on
 * the next visit. Called by the browser Supabase client after any admin write
 * (see src/app/lib/supabase/client.ts) — without it, public pages keep serving
 * whatever was in the DB at build time until the next deploy.
 *
 * No-ops for non-admins so an anonymous caller can't use it to force
 * site-wide re-renders — but logs server-side when it skips, so a dropped
 * revalidation after a real admin write is visible instead of silently
 * leaving the public site stale.
 */
export async function revalidatePublicSite() {
  const admin = await getAdminUser();
  if (!admin) {
    console.error(
      "revalidatePublicSite skipped: no admin session — public pages were NOT revalidated after a write",
    );
    return;
  }
  revalidatePath("/", "layout");
}

/**
 * Sends a standard Supabase password-reset email to a user, looked up by
 * their user_profiles.id (== auth.users.id). Doesn't touch any table —
 * purely an auth-layer action, same flow as the public "forgot password".
 *
 * Global-admin only: this uses the service-role client to resolve an
 * arbitrary auth.users.id to its email address and returns that email in
 * the response, so an unauthorized caller could otherwise use it to
 * enumerate user accounts / harvest email addresses, not just trigger a
 * reset email.
 *
 * Expected failures are returned as { error }: production builds mask the
 * message of anything thrown here, so the admin would only see React #441.
 */
export async function sendPasswordResetForUser(
  userId: string,
): Promise<{ email: string; error?: undefined } | { error: string }> {
  const admin = await requireAdmin();
  if (!isAdmin(admin)) {
    throw new Error("Forbidden: only a global admin can do this.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: userData, error: userErr } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (userErr) return { error: userErr.message };

  const email = userData?.user?.email;
  if (!email) return { error: "This user has no email on file to send a reset link to." };

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {
          // no-op: this action never needs to mutate the caller's session cookies
        },
      },
    },
  );

  const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email);
  if (resetErr) {
    console.error("[admin] password reset email failed:", resetErr);
    // A 5xx from the auth server (e.g. it can't send mail) has "{}" as its message.
    const detail = resetErr.message && resetErr.message !== "{}" ? resetErr.message : null;
    return {
      error:
        detail ??
        `The auth server could not send the email (status ${resetErr.status ?? "unknown"}). Set a new password from User Management instead.`,
    };
  }

  return { email };
}
