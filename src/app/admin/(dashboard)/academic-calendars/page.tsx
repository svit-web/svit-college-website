import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { AdminAcademicCalendarsPage } from "@/components/admin-next/pages/AdminAcademicCalendarsPage";

export default async function AcademicCalendarsAdminRoute() {
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      "/admin/academic-calendars",
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  return <AdminAcademicCalendarsPage admin={admin} />;
}
