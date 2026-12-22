import type { Metadata } from "next";
import {
  AchievementsBrowser,
  type AchievementBrowserItem,
} from "@/components/site-next/AchievementsBrowser";
import { SectionHeading } from "@/components/site-next/SectionHeading";
import {
  achievementCategoryLabel,
  achievementDetailHref,
  getCampusAchievements,
  type CampusAchievement,
} from "@/lib/achievements.functions";
import type { EntryCardData } from "@/lib/entry";
import { getEntryAlbums } from "@/lib/gallery.functions";

export const revalidate = 300; // seconds

export const metadata: Metadata = {
  title: "Achievements - SVIT Vasad",
  description:
    "Student, faculty, department, college and sports achievements and milestones at SVIT Vasad.",
  alternates: { canonical: "/campus-life/achievements" },
};

function formatDate(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function eyebrowFor(achievement: CampusAchievement): string {
  const type = achievementCategoryLabel(achievement.category);
  const date = achievement.date ? formatDate(achievement.date) : "";
  return date ? `${date} · ${type}` : type;
}

export default async function CampusAchievementsPage() {
  const achievements = await getCampusAchievements().catch(() => []);
  const albums = await getEntryAlbums(achievements.map((a) => a.albumId));

  const items: AchievementBrowserItem[] = achievements.map((achievement) => {
    const album = achievement.albumId ? (albums.get(achievement.albumId) ?? null) : null;
    const entry: EntryCardData = {
      id: achievement.id,
      slug: achievement.slug,
      title: achievement.title,
      subtitle: achievement.department?.name ?? achievement.college?.name ?? null,
      description: achievement.description,
      cardPhotoUrl: album?.coverUrl ?? achievement.cardPhotoUrl ?? null,
      hasDetailPage: achievement.hasDetailPage,
      detailHref: achievement.hasDetailPage ? achievementDetailHref(achievement.slug) : null,
      album,
    };
    return {
      entry,
      eyebrow: eyebrowFor(achievement),
      category: achievement.category,
    };
  });

  return (
    <div>
      <SectionHeading eyebrow="Achievements" title="Honours, awards and milestones" />
      <AchievementsBrowser items={items} />
    </div>
  );
}
