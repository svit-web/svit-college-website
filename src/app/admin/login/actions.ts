"use server";

import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/lib/seo";
import { sendPasswordResetEmail } from "@/app/lib/auth/password-reset";

function makeClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Ignore if called from Server Component
          }
        },
      },
    },
  );
}

export async function login(email: string, password: string) {
  const cookieStore = await cookies();
  const supabase = makeClient(cookieStore);

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message };
  }

  redirect("/admin");
}

export async function loginWithGoogle() {
  const cookieStore = await cookies();
  const supabase = makeClient(cookieStore);
  // Server actions always carry an Origin header, but fall back to the
  // canonical site URL rather than building "null/admin/auth/callback".
  const origin = (await headers()).get("origin") ?? SITE_URL;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/admin/auth/callback` },
  });

  if (error) {
    return { error: error.message };
  }

  redirect(data.url);
}

export async function requestPasswordReset(email: string) {
  const origin = (await headers()).get("origin") ?? SITE_URL;
  const { error } = await sendPasswordResetEmail(email, origin);

  if (error) {
    console.error("[admin] password reset email failed:", error);
    // A 5xx is the mail setup, not the address the user typed.
    return {
      error:
        (error.status ?? 500) >= 500
          ? "The email could not be sent. Ask a website administrator to set a new password for you."
          : error.message,
    };
  }

  return { success: true };
}

export async function logout() {
  const cookieStore = await cookies();
  const supabase = makeClient(cookieStore);

  await supabase.auth.signOut();
  redirect("/admin/login");
}
