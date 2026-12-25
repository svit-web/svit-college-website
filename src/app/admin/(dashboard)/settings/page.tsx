import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { readContactInfo, readMiscSettings } from "@/lib/site-settings.functions";
import { AdminSettingsPage } from "@/components/admin-next/pages/AdminSettingsPage";
import { AdminLoadError } from "@/components/admin-next/AdminLoadError";
import { DEFAULT_CONTACT, type ContactInfoSettings } from "@/lib/site-settings-types";

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      "/admin/settings",
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  const loaded = await Promise.all([readContactInfo(), readMiscSettings()]).catch((err) => {
    console.error("Settings could not be loaded:", err);
    return null;
  });
  // Never show the form with defaults in place of the saved values: Save would store them.
  if (!loaded) return <AdminLoadError what="Settings" />;
  const [contact, misc] = loaded;

  const initialContact: ContactInfoSettings = {
    phone: contact.phone ?? DEFAULT_CONTACT.phone,
    email: contact.email ?? DEFAULT_CONTACT.email,
    address: contact.address ?? DEFAULT_CONTACT.address,
    full_name: contact.full_name || DEFAULT_CONTACT.full_name,
    institute_name: contact.institute_name || DEFAULT_CONTACT.institute_name,
    website_url: contact.website_url ?? DEFAULT_CONTACT.website_url,
    map_iframe_url: contact.map_iframe_url,
    office_hours: contact.office_hours,
    social_links: contact.social_links,
  };

  return <AdminSettingsPage initialContact={initialContact} initialMisc={misc} />;
}
