import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { readContactInfo, readMiscSettings } from "@/lib/site-settings.functions";
import { AdminSettingsPage } from "@/components/admin-next/pages/AdminSettingsPage";
import { AdminLoadError } from "@/components/admin-next/AdminLoadError";
import { parseContactInfo } from "@/lib/site-settings-types";

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (!isRouteAllowedForUser("/admin/settings", level, admin.sections)) {
    redirect("/admin");
  }

  const loaded = await Promise.all([readContactInfo(), readMiscSettings()]).catch((err) => {
    console.error("Settings could not be loaded:", err);
    return null;
  });
  // Never show the form with defaults in place of the saved values: Save would store them.
  if (!loaded) return <AdminLoadError what="Settings" />;
  const [contact, misc] = loaded;

  return <AdminSettingsPage initialContact={parseContactInfo(contact)} initialMisc={misc} />;
}
