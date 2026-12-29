import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DepartmentLayout } from "@/components/site-next/DepartmentLayout";
import { getDepartmentByCode } from "@/lib/departments.functions";
import { getCollegesGrid } from "@/lib/homepage.functions";
import { hasDepartmentMOUs } from "@/lib/mous.functions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ dept: string }>;
}): Promise<Metadata> {
  const { dept } = await params;
  const department = await getDepartmentByCode(dept.toUpperCase()).catch(() => null);
  if (!department) {
    return { title: "Department not found", robots: { index: false } };
  }
  return {
    title: `${department.name} - SVIT Group`,
    description: `Programs, faculty, achievements and industry activities at the Department of ${department.name}.`,
  };
}

export default async function DeptLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ dept: string }>;
}) {
  const { dept } = await params;
  const [department, colleges] = await Promise.all([
    getDepartmentByCode(dept.toUpperCase()).catch(() => null),
    getCollegesGrid().catch(() => []),
  ]);
  if (!department) notFound();
  if (
    department.code.toUpperCase() === "ADMINISTRATOR" ||
    department.department_type === "administrative"
  ) {
    redirect("/administration");
  }

  const college = colleges.find((c) => c.slug === department.college_slug) ?? null;
  const hasMous = await hasDepartmentMOUs(department.id).catch(() => false);

  return (
    <DepartmentLayout department={department} college={college} hasMous={hasMous}>
      {children}
    </DepartmentLayout>
  );
}
