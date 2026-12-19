import type { Metadata } from "next";
import Image from "next/image";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import { Reveal } from "@/components/site-next/Reveal";
import { getAboutPage } from "@/lib/pages.functions";
import { getAllBoardMembers } from "@/lib/board-members.functions";
import type { BoardMemberListItem } from "@/lib/board-members.functions";

export const metadata: Metadata = {
  title: "Board of Management - SVIT Vasad",
  description: "The trustees guiding SVIT Vasad's Board of Management.",
  alternates: { canonical: "/about/board-of-management" },
};

const TITLE_PREFIX_REGEX = /^(dr\.?|mr\.?|mrs\.?|ms\.?|shree|shri)\s+/i;
const WHITESPACE_REGEX = /\s+/;

function trusteeInitials(name: string): string {
  const clean = name.replace(TITLE_PREFIX_REGEX, "").trim();
  const parts = clean.split(WHITESPACE_REGEX);
  return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase();
}

function MemberCard({
  name,
  designation,
  photoUrl,
  delay,
}: {
  name: string;
  designation?: string | null;
  photoUrl?: string | null;
  delay: number;
}) {
  return (
    <Reveal delay={delay}>
      <div className="flex h-full flex-col items-center border border-line bg-surface p-6 text-center">
        {photoUrl ? (
          <div className="relative aspect-[3/4] w-32 overflow-hidden border border-line ring-1 ring-gold/40">
            <Image
              src={photoUrl}
              alt={name}
              fill
              sizes="128px"
              className="object-cover object-top"
            />
          </div>
        ) : (
          <div
            className="flex aspect-[3/4] w-32 shrink-0 items-center justify-center border border-line bg-paper-deep font-display text-2xl font-medium text-navy"
            aria-hidden
          >
            {trusteeInitials(name)}
          </div>
        )}
        <h3 className="mt-4 text-sm font-medium text-navy">{name}</h3>
        {designation && <div className="mt-1 text-xs text-ink-soft">{designation}</div>}
      </div>
    </Reveal>
  );
}

export default async function BoardOfManagementPage() {
  const [aboutPage, boardMembers] = await Promise.all([
    getAboutPage().catch(() => null),
    getAllBoardMembers().catch(() => []),
  ]);
  const c = aboutPage;
  const trustees = [...(c?.leadership?.trustees ?? [])]
    .filter((t) => t.name?.trim())
    .sort((a, b) => (a.srNo ?? 0) - (b.srNo ?? 0));

  return (
    <>
      <section className="container-page py-16 md:py-20">
        <SectionHeading eyebrow="Guiding SVIT" title="Board of Management" variant="eyebrow" />
        <p className="mt-4 max-w-3xl text-ink-soft">{c?.leadership?.intro}</p>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {boardMembers.map((b: BoardMemberListItem, i: number) => (
            <MemberCard
              key={b.id}
              name={b.name}
              designation={b.designation}
              photoUrl={b.photo_url}
              delay={i * 0.05}
            />
          ))}
        </div>
      </section>

      <section className="container-page border-t border-line py-16 md:py-20">
        <SectionHeading eyebrow="NEST" title="Trustees" variant="eyebrow" />
        {trustees.length > 0 ? (
          <div className="mt-10 overflow-x-auto border border-line bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-paper-deep text-[11px] uppercase tracking-[0.12em] text-navy">
                <tr>
                  <th className="p-4 text-left">Name</th>
                  <th className="p-4 text-left">Designation</th>
                </tr>
              </thead>
              <tbody>
                {trustees.map((t, i) => (
                  <tr
                    key={`${t.srNo}-${t.name}-${i}`}
                    className={`border-t border-line ${i % 2 === 1 ? "bg-paper-deep" : ""}`}
                  >
                    <td className="p-4 font-semibold text-navy">{t.name}</td>
                    <td className="p-4 text-ink-soft">{t.designation?.trim() || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-6 text-sm text-ink-soft">No trustees listed yet.</p>
        )}
      </section>
    </>
  );
}
