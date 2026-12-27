import { createClient } from "@supabase/supabase-js";

/**
 * Emails a link to /admin/reset-password. Uses the implicit flow: the default (PKCE) link only
 * works in the browser that asked for it, and an administrator can send one for someone else.
 * The page address must be on the auth server's list of allowed redirect URLs.
 */
export async function sendPasswordResetEmail(email: string, origin: string) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } },
  );
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/admin/reset-password`,
  });
}
