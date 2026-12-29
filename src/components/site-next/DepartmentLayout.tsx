"use client";

import { usePathname } from "next/navigation";
import { Info, Users, Award, Briefcase, FlaskConical, Handshake } from "lucide-react";
import { PageHero } from "./PageHero";
import { SectionTabs } from "./SectionTabs";
import { SectionAmbientSvg } from "./SectionAmbientSvg";
import type { Department } from "@/lib/departments.functions";
import type { CollegeRow } from "@/lib/homepage";

interface Props {
  department: Department;
  college: CollegeRow | null;
  hasMous: boolean;
  children: React.ReactNode;
}

const NAV = [
  { href: "", label: "About & Programs", icon: Info, exact: true },
  { href: "/staff", label: "Staff", icon: Users, exact: false },
  { href: "/labs", label: "Labs & Facilities", icon: FlaskConical, exact: false },
  { href: "/achievements", label: "Achievements & Clubs", icon: Award, exact: false },
  {
    href: "/activities",
    label: "Departmental Events",
    icon: Briefcase,
    exact: false,
    // Event detail pages live at /departments/[dept]/events/[slug].
    also: "/events",
  },
  { href: "/mous", label: "MoUs", icon: Handshake, exact: false },
] as const;

export function DepartmentLayout({ department, college: collegeRow, hasMous, children }: Props) {
  const college = collegeRow
    ? {
        shortCode: collegeRow.code,
        name: collegeRow.name,
        route: `/colleges/${collegeRow.slug}`,
        logo: collegeRow.logo_url ?? "",
      }
    : null;
  const pathname = usePathname();
  const base = `/departments/${department.code}`;

  return (
    <div>
      <PageHero
        flushBottom
        title={department.name}
        accent={college ? `${college.shortCode} · Department` : "Institute-wide · Department"}
        subtitle={`Explore programs, faculty, achievements and industry engagement at the Department of ${department.name}.`}
        crumbs={[
          { label: "Home", to: "/" },
          ...(college
            ? [{ label: college.shortCode, to: college.route }]
            : [{ label: "Academics", to: "/courses" }]),
          { label: department.name },
        ]}
      />

      {/* Sticky until the content ends, so the tabs scroll off before the
          footer; mobile navbar is fixed (h-16), the desktop one scrolls away.
          container-nav-aligned(-inner) lines this up with the navbar, same
          as PageHero. */}
      <div className="sticky top-16 z-30 border-b border-line bg-paper lg:top-0">
        <div className="container-nav-aligned py-3">
          <div className="container-nav-aligned-inner">
            <SectionTabs
              ariaLabel="Department sections"
              items={NAV.filter((item) => hasMous || item.href !== "/mous").map((item) => {
                const href = `${base}${item.href}`;
                // Department routes resolve case-insensitively (/departments/ca
                // and /departments/CA), so match the active tab the same way.
                const path = pathname?.toLowerCase() ?? "";
                const target = href.toLowerCase();
                const alsoTarget = "also" in item ? `${base}${item.also}`.toLowerCase() : null;
                return {
                  href,
                  label: item.label,
                  icon: item.icon,
                  active: item.exact
                    ? path === target
                    : path === target ||
                      path.startsWith(target + "/") ||
                      (alsoTarget !== null && path.startsWith(alsoTarget + "/")),
                };
              })}
            />
          </div>
        </div>
      </div>

      <div className="relative overflow-x-clip bg-paper">
        <SectionAmbientSvg variant={1} />
        <div className="container-nav-aligned relative z-10 py-10">
          <div className="container-nav-aligned-inner">
            {/* Full container width was too wide for reading once the
                sidebar went away — cap the content column, centered. */}
            <div className="mx-auto max-w-[1060px]">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
