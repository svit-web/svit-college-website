import { redirect } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";

/**
 * The dashboard sends everyone it cannot let in here. Visitors who are not signed in just get
 * the login page. Signed-in accounts without access are signed out first (a Server Component
 * cannot clear the session cookies), so they can try another account.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");
  // This browser only: other devices are not affected.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/login?error=no-access");
}
