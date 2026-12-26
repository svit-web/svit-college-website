import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { DetailPageLayout } from "@/components/site-next/DetailPageLayout";
import { formatDate } from "@/components/site-next/DepartmentSections";
import { ChevronRight } from "lucide-react";
import {
  achievementCategoryLabel,
  getAchievementDetailBySlug,
  getAllAchievements,
} from "@/lib/achievements.functions";
import { getEntryImageFit } from "@/lib/entry-image-fit";
import { metaDescription } from "@/lib/seo";

// ISR: this page reads from Supabase (not Next's fetch()), so without this
// it re-queries the DB on every single request. Caching the render for 5
// minutes removes that from the hot path; admin writes still show up
// immediately via revalidatePublicSite()'s revalidatePath('/', 'layout')
// (src/app/admin/actions.ts), which invalidates this on-demand regardless
// of the window below. See optimization_plan.md A3/A4.
export const revalidate = 300; // seconds

export async function generateStaticParams() {
  const achievements = await getAllAchievements().catch(() => []);
  return achievements.map((a) => ({ slug: a.slug }));
}

// Per-request dedupe between generateMetadata and the page.
const loadAchievement = cache(async (slug: string) => {
  const item = await getAchievementDetailBySlug(slug).catch(() => null);
  if (!item) return null;
  return { ...item, imageFit: await getEntryImageFit("achievements", item.id) };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await loadAchievement(slug);
  if (!item) return { title: "Achievement not found - SVIT Vasad", robots: { index: false } };
  return {
    title: `${item.title} - Achievements - SVIT Vasad`,
    description: metaDescription(item.description),
    alternates: { canonical: `/achievements/${item.slug}` },
  };
}

export default async function AchievementDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await loadAchievement(slug);
  if (!item) notFound();

  const dept = item.department;

  return (
    <div className="bg-paper">
      <nav
        aria-label="Breadcrumb"
        className="container-page flex flex-wrap items-center gap-1.5 pb-6 pt-[clamp(112px,16vh,180px)] lg:pt-[clamp(156px,18vh,188px)] text-xs font-medium text-ink-mute"
      >
        <Link href="/" className="-my-1.5 inline-block py-1.5 transition-colors hover:text-crimson">
          Home
        </Link>
        {dept ? (
          <>
            <ChevronRight aria-hidden className="h-3 w-3" />
            <Link
              href={`/departments/${dept.code}`}
              className="-my-1.5 inline-block py-1.5 transition-colors hover:text-crimson"
            >
              {dept.name}
            </Link>
            <ChevronRight aria-hidden className="h-3 w-3" />
            <Link
              href={`/departments/${dept.code}/achievements`}
              className="-my-1.5 inline-block py-1.5 transition-colors hover:text-crimson"
            >
              Achievements
            </Link>
          </>
        ) : (
          <>
            <ChevronRight aria-hidden className="h-3 w-3" />
            <Link
              href="/campus-life"
              className="-my-1.5 inline-block py-1.5 transition-colors hover:text-crimson"
            >
              Campus Life
            </Link>
            <ChevronRight aria-hidden className="h-3 w-3" />
            <Link
              href="/campus-life/achievements"
              className="-my-1.5 inline-block py-1.5 transition-colors hover:text-crimson"
            >
              Achievements
            </Link>
          </>
        )}
        <ChevronRight aria-hidden className="h-3 w-3" />
        <span aria-current="page" className="truncate text-ink-soft">
          {item.title}
        </span>
      </nav>

      <div className="container-page max-w-4xl pb-16 pt-6">
        <DetailPageLayout
          entry={{
            title: item.title,
            accent: `${achievementCategoryLabel(item.category)} Achievement`,
            subtitle: [formatDate(item.date), dept?.name].filter(Boolean).join(" · "),
            description: item.description,
            cardPhotoUrl: item.cardPhotoUrl,
            album: item.album,
            imageFit: item.imageFit,
          }}
        />
      </div>
    </div>
  );
}
