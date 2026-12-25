import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { readHeroAppearance } from "@/lib/theme.functions";
import { getHomePopupForAdmin } from "@/lib/home-popup.functions";
import { getHomepageLayout } from "@/lib/homepage-layout.functions";
import { AdminLoadError } from "@/components/admin-next/AdminLoadError";
import { AdminHomepagePage } from "@/components/admin-next/pages/AdminHomepagePage";

export default async function HomepagePage() {
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      "/admin/homepage",
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  // Mirrors the DB's is_global_admin(): any role granted at global scope.
  const isGlobalAdmin = admin.roles.some((r) => r.scope_type === "global");

  const loaded = await Promise.all([
    readHeroAppearance(),
    isGlobalAdmin ? getHomePopupForAdmin() : null,
    isGlobalAdmin ? getHomepageLayout() : null,
  ]).catch((err) => {
    console.error("Homepage settings could not be loaded:", err);
    return null;
  });
  // Never show the forms with defaults in place of the saved values: Save would store them.
  if (!loaded) return <AdminLoadError what="Homepage settings" />;
  const [appearance, popup, layout] = loaded;

  return (
    <AdminHomepagePage
      admin={admin}
      initialAppearance={appearance}
      initialPopup={popup}
      initialLayout={layout}
    />
  );
}
