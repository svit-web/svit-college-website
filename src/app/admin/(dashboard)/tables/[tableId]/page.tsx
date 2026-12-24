import { redirect } from "next/navigation";
import { requireAdmin, getScopeLevel } from "@/app/lib/auth/admin";
import { isRouteAllowedForUser } from "@/lib/admin-sections";
import { AdminCrudManager } from "@/components/admin-next/AdminCrudManager";
import { AccreditationDisclosuresEditor } from "@/components/admin-next/pages/AccreditationDisclosuresEditor";

export default async function GenericTablePage({
  params,
}: {
  params: Promise<{ tableId: string }>;
}) {
  const { tableId } = await params;
  const admin = await requireAdmin();
  const level = getScopeLevel(admin);

  if (
    !isRouteAllowedForUser(
      `/admin/tables/${tableId}`,
      level,
      admin.sections.map((s) => s.code),
    )
  ) {
    redirect("/admin");
  }

  if (tableId === "accreditations") {
    return (
      <div className="space-y-8">
        <AdminCrudManager tableId={tableId} admin={admin} />
        <AccreditationDisclosuresEditor admin={admin} />
      </div>
    );
  }

  return <AdminCrudManager tableId={tableId} admin={admin} />;
}
