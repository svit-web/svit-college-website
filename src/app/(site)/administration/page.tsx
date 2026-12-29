import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { PageHero } from "@/components/site-next/PageHero";
import { FaqItem } from "@/components/site-next/FaqItem";
import { SectionAmbientSvg } from "@/components/site-next/SectionAmbientSvg";
import { getDepartmentByCode } from "@/lib/departments.functions";
import { getAdministrationStaff } from "@/lib/department-content.functions";
import { getContactInfo } from "@/lib/site-settings.functions";
import { DEFAULT_ADMIN_FAQS, parseAdminFaqs } from "@/lib/administration-info";

export const revalidate = 300; // seconds

export const metadata: Metadata = {
  title: "Administration - SVIT Vasad",
  description:
    "Central administration office, staff directory with roles, office hours, and contact details at SVIT Vasad.",
  alternates: { canonical: "/administration" },
};

export default async function AdministrationPage() {
  const [adminDept, contactInfo] = await Promise.all([
    getDepartmentByCode("ADMINISTRATOR").catch(() => null),
    getContactInfo(),
  ]);

  const staff = adminDept ? await getAdministrationStaff(adminDept.id).catch(() => []) : [];
  const meta =
    adminDept?.metadata &&
    typeof adminDept.metadata === "object" &&
    !Array.isArray(adminDept.metadata)
      ? (adminDept.metadata as Record<string, unknown>)
      : {};
  const faqs = parseAdminFaqs(meta.faqs) ?? DEFAULT_ADMIN_FAQS;
  const overviewText =
    adminDept?.about?.trim() ||
    adminDept?.overview?.trim() ||
    "The central Administration Office supports students, parents, faculty, and staff across SVIT Vasad with admissions documentation, academic records, accounts, examinations, human resources, and day-to-day campus coordination.";

  const weekdaysHours = contactInfo.office_hours?.weekdays?.trim();
  const saturdayHours = contactInfo.office_hours?.saturday?.trim();
  const sundayHours = contactInfo.office_hours?.sunday?.trim();
  const sameMonToSat =
    Boolean(weekdaysHours && saturdayHours) &&
    weekdaysHours!.toLowerCase() === saturdayHours!.toLowerCase();

  const officeHours = [
    sameMonToSat
      ? { label: "Mon – Sat", value: weekdaysHours! }
      : weekdaysHours
        ? { label: "Mon – Fri", value: weekdaysHours }
        : null,
    !sameMonToSat && saturdayHours ? { label: "Saturday", value: saturdayHours } : null,
    sundayHours ? { label: "Sunday", value: sundayHours } : null,
  ].filter((h): h is { label: string; value: string } => h !== null);

  return (
    <div className="bg-paper">
      <PageHero
        title="Administration"
        accent="SVIT Vasad · Institute-wide"
        subtitle="Central office information, administration staff with roles, and contact details."
        crumbs={[{ label: "Home" }, { label: "Academics" }, { label: "Administration" }]}
      />

      <div className="relative overflow-x-clip">
        <SectionAmbientSvg variant={0} />
        <div className="container-nav-aligned relative z-10 py-10 md:py-12">
        <div className="container-nav-aligned-inner">
          <div className="mx-auto max-w-[1060px] space-y-12">
            {/* Overview & Quick Contact Info */}
            <section className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-medium text-navy">Office Overview</h2>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-soft whitespace-pre-line">
                  {overviewText}
                </p>
              </div>

              <div className="grid gap-4 border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
                {contactInfo.address && (
                  <div className="flex gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                    <div className="text-sm">
                      <div className="font-medium text-navy">Location</div>
                      <p className="mt-1 text-ink-soft leading-snug">{contactInfo.address}</p>
                    </div>
                  </div>
                )}

                {officeHours.length > 0 && (
                  <div className="flex gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                    <div className="text-sm">
                      <div className="font-medium text-navy">Office Hours</div>
                      <ul className="mt-1 space-y-0.5 text-ink-soft">
                        {officeHours.map((h) => (
                          <li key={h.label}>
                            <span className="font-medium text-ink">{h.label}:</span> {h.value}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {contactInfo.phone && (
                  <div className="flex gap-3">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                    <div className="text-sm">
                      <div className="font-medium text-navy">Phone</div>
                      <div className="mt-1 text-ink-soft">{contactInfo.phone}</div>
                    </div>
                  </div>
                )}

                {contactInfo.email && (
                  <div className="flex gap-3">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                    <div className="text-sm">
                      <div className="font-medium text-navy">Email</div>
                      <div className="mt-1 break-all text-ink-soft">{contactInfo.email}</div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Administration Staff & Roles */}
            <section>
              <h2 className="font-display text-2xl font-medium text-navy">Administration Staff</h2>
              <p className="mt-2 text-sm text-ink-soft">
                Staff members assigned to the Administration department along with their designation
                and roles.
              </p>

              {staff.length > 0 ? (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {staff.map((member) => (
                    <div
                      key={member.id}
                      className="flex gap-4 border border-line bg-surface p-5"
                    >
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="h-14 w-14 shrink-0 rounded-full border border-line object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-sm font-semibold text-navy">
                          {member.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((p) => p[0])
                            .join("")
                            .toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div>
                          <h3 className="font-display text-base font-medium text-navy">
                            {member.name}
                          </h3>
                          {member.designation && (
                            <p className="text-sm text-ink-soft">{member.designation}</p>
                          )}
                        </div>

                        {(member.roleTitle || member.roles.length > 0) && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {member.roleTitle && (
                              <span className="inline-block border border-crimson/30 bg-crimson/5 px-2 py-0.5 text-xs font-medium text-crimson">
                                {member.roleTitle}
                              </span>
                            )}
                            {member.roles.map((role) => (
                              <span
                                key={role}
                                className="inline-block border border-line bg-paper px-2 py-0.5 text-xs font-medium text-navy"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        )}

                        {member.roleDescription && (
                          <p className="text-xs leading-relaxed text-ink-soft whitespace-pre-line">
                            {member.roleDescription}
                          </p>
                        )}

                        {member.email && (
                          <div className="border-t border-line pt-2 text-xs text-ink-soft">
                            <div className="flex items-center gap-1.5 break-all">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-crimson" />
                              <span>{member.email}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-5 border border-line bg-surface p-5 text-sm text-ink-soft">
                  No staff members are currently assigned to the Administration department. For
                  assistance, please use the main phone numbers and email listed above.
                </div>
              )}
            </section>

            {/* Frequently Asked Questions */}
            {faqs.length > 0 && (
              <section>
                <h2 className="font-display text-2xl font-medium text-navy">
                  Frequently Asked Questions
                </h2>
                <div className="mt-5 border-t border-line bg-surface px-5">
                  {faqs.map((faq, idx) => (
                    <FaqItem key={`${faq.q}-${idx}`} q={faq.q} a={faq.a} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
