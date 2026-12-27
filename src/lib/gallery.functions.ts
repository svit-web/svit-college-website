import { selectInBatches } from "@/lib/batch";
import { publicSupabase } from "@/lib/supabase-public";
import type { EntryAlbum } from "@/lib/entry";
import { fetchAll } from "@/lib/fetch-all";

export interface GalleryMedia {
  id: string;
  album_id: string;
  media_type: "image";
  url: string;
  caption: string | null;
  sort_order: number;
  status: string;
  metadata: { alt?: string };
}

export interface GalleryAlbum {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  scope_type: string;
  status: string;
  metadata: { accent?: string };
}

export interface GalleryAlbumWithMedia extends GalleryAlbum {
  media: GalleryMedia[];
}

export type GalleryAlbumListItem = Pick<
  GalleryAlbum,
  "id" | "slug" | "title" | "description" | "cover_image_url"
>;

export type GalleryMediaListItem = Pick<GalleryMedia, "id" | "url" | "caption">;

export type GalleryAlbumDetail = Pick<GalleryAlbum, "id" | "slug" | "title" | "description"> & {
  media: GalleryMediaListItem[];
};

export async function getAllGalleryAlbums() {
  const supabase = publicSupabase();
  const { data, error } = await supabase
    .from("gallery_albums")
    .select("id, slug, title, description, cover_image_url")
    .eq("status", "published")
    .eq("show_in_public_gallery", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error;
  const albums = data as unknown as GalleryAlbumListItem[];
  if (albums.length === 0) return albums;

  // cover_image_url on gallery_albums is unused by the admin's upload flow;
  // the cover photo is instead whichever gallery_media row has is_cover set.
  const media = await selectInBatches(
    albums.map((a) => a.id),
    (batch, from, to) =>
      supabase
        .from("gallery_media")
        .select("album_id, url, is_cover, sort_order")
        .in("album_id", batch)
        .eq("status", "published")
        .eq("media_type", "image")
        .is("deleted_at", null)
        .order("is_cover", { ascending: false })
        .order("sort_order", { ascending: true })
        .order("id")
        .range(from, to),
  );

  const coverByAlbum = new Map<string, string>();
  for (const m of media ?? []) {
    if (!coverByAlbum.has(m.album_id)) coverByAlbum.set(m.album_id, m.url);
  }

  return albums.map((album) => ({
    ...album,
    cover_image_url: album.cover_image_url ?? coverByAlbum.get(album.id) ?? null,
  }));
}

export async function getGalleryAlbumWithMedia(slug: string) {
  const supabase = publicSupabase();
  const { data: album, error: albumError } = await supabase
    .from("gallery_albums")
    .select("id, slug, title, description")
    .eq("slug", slug)
    .eq("status", "published")
    .eq("show_in_public_gallery", true)
    .is("deleted_at", null)
    .maybeSingle();

  if (albumError) throw albumError;
  if (!album) return null;

  const media = await fetchAll((from, to) =>
    supabase
      .from("gallery_media")
      .select("id, url, caption")
      .eq("album_id", album.id)
      .eq("status", "published")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true })
      .order("id")
      .range(from, to),
  );

  return {
    ...(album as unknown as Omit<GalleryAlbumDetail, "media">),
    media: media as unknown as GalleryMediaListItem[],
  } as GalleryAlbumDetail;
}

/**
 * Load an Entry album (CONTEXT.md) as the shared `EntryAlbum` shape: the
 * album's published image media in display order. Returns null when there is
 * no album id, the album isn't published, or it has no photos — callers then
 * fall back to the Card photo.
 */
export async function getEntryAlbum(
  albumId: string | null | undefined,
): Promise<EntryAlbum | null> {
  if (!albumId) return null;
  return (await getEntryAlbums([albumId])).get(albumId) ?? null;
}

/**
 * Batch form of `getEntryAlbum` for a grid of Cards: one query for every
 * album's published photos. Returns a map keyed by album id; albums that are
 * unpublished or empty are simply absent.
 */
export async function getEntryAlbums(
  albumIds: Array<string | null | undefined>,
): Promise<Map<string, EntryAlbum>> {
  const ids = [...new Set(albumIds.filter((id): id is string => !!id))];
  const result = new Map<string, EntryAlbum>();
  if (ids.length === 0) return result;

  const supabase = publicSupabase();
  const albums = await selectInBatches(ids, (batch) =>
    supabase
      .from("gallery_albums")
      .select("id")
      .in("id", batch)
      .eq("status", "published")
      .is("deleted_at", null),
  );
  const publishedIds = albums.map((a) => a.id);
  if (publishedIds.length === 0) return result;

  // Each batch is ordered and holds whole albums, so per-album order holds.
  const media = await selectInBatches(publishedIds, (batch, from, to) =>
    supabase
      .from("gallery_media")
      .select("id, album_id, url, caption, media_type, is_cover")
      .in("album_id", batch)
      .eq("status", "published")
      .is("deleted_at", null)
      .order("is_cover", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("id")
      .range(from, to),
  );

  for (const m of media ?? []) {
    if (m.media_type !== "image" || !m.url) continue;
    const album = result.get(m.album_id) ?? { id: m.album_id, media: [], coverUrl: null };
    album.media.push({ id: m.id, url: m.url, caption: m.caption, isCover: !!m.is_cover });
    if (album.coverUrl === null) album.coverUrl = m.url;
    result.set(m.album_id, album);
  }
  return result;
}
