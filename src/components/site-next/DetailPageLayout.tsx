import Image from "next/image";
import type { ReactNode } from "react";
import type { EntryImageFit, EntryPhoto } from "@/lib/entry";
import { EntryAlbumSlideshow } from "./EntryAlbumSlideshow";
import { EntryCardPlaceholder } from "./EntryCard";
import { PlainText } from "./PlainText";
import { eyebrow, sectionH2 } from "./site-styles";

export type DetailPageEntry = {
  title: string;
  subtitle?: string | null;
  /** Eyebrow text above the title. */
  accent?: string | null;
  description?: string | null;
  /** Single-image fallback when the Entry has no album photos. */
  cardPhotoUrl?: string | null;
  album?: { media: EntryPhoto[] } | null;
  /**
   * Last-resort image (e.g. a club's logo) shown whole and centred on a plain
   * background — never cropped — when there's neither an album nor a Card photo.
   */
  fallbackLogoUrl?: string | null;
  /** Photo treatment on this page; defaults to `fit` (uncropped) unless `fill` is chosen. */
  imageFit?: EntryImageFit;
};

/**
 * The one Detail page layout for every Entry type (successor to
 * CampusLeafPage): album slideshow (or Card photo, or a centred
 * `fallbackLogoUrl`, or the branded placeholder), heading, full plain-text description, then a slot for the
 * type-specific facts the caller renders.
 */
export function DetailPageLayout({
  entry,
  children,
}: {
  entry: DetailPageEntry;
  children?: ReactNode;
}) {
  const photos = entry.album?.media ?? [];

  return (
    <div className="space-y-8">
      {photos.length > 0 ? (
        <EntryAlbumSlideshow photos={photos} title={entry.title} fit={entry.imageFit} />
      ) : (
        <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-transparent">
          {entry.cardPhotoUrl ? (
            entry.imageFit === "fill" ? (
              <Image
                src={entry.cardPhotoUrl}
                alt={entry.title}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 768px"
                className="border-2 border-line-strong object-cover"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={entry.cardPhotoUrl}
                alt={entry.title}
                className="max-h-full max-w-full h-auto w-auto border-2 border-line-strong object-contain"
              />
            )
          ) : entry.fallbackLogoUrl ? (
            <div className="flex h-full w-full items-center justify-center bg-transparent">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={entry.fallbackLogoUrl}
                alt={`${entry.title} logo`}
                className="max-h-full max-w-full h-auto w-auto border-2 border-line-strong object-contain p-6 md:p-10"
              />
            </div>
          ) : (
            <EntryCardPlaceholder size="lg" />
          )}
        </div>
      )}

      <div>
        {entry.accent && <div className={eyebrow}>{entry.accent}</div>}
        <h2 className={`mt-3 ${sectionH2}`}>{entry.title}</h2>
        {entry.subtitle && (
          <p className="mt-3 text-xs font-medium text-ink-mute">{entry.subtitle}</p>
        )}
      </div>

      <PlainText text={entry.description} />

      {children}
    </div>
  );
}
