import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { AdminAdministrationPage } from "@/components/admin-next/pages/AdminAdministrationPage";

export default async function AdministrationAdminRoute() {
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      "/admin/administration",
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  return <AdminAdministrationPage />;
}
