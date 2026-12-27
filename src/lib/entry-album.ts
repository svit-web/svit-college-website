import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { mustChange } from "@/lib/admin-write";
import { fetchAll } from "@/lib/fetch-all";

type PublicTables = Database["public"]["Tables"];

// Entry tables: every table whose row carries an optional album_id.
export type EntryTable = {
  [K in keyof PublicTables]: PublicTables[K]["Row"] extends { album_id: string | null }
    ? null extends PublicTables[K]["Row"]["album_id"]
      ? K
      : never
    : never;
}[keyof PublicTables];

// A Record keyed by the type above, so adding an Entry table without listing
// it here (or listing a non-Entry table) fails to compile.
const ENTRY_TABLES: Record<EntryTable, true> = {
  achievements: true,
  centers: true,
  events: true,
  facilities: true,
  posts: true,
  sports: true,
  student_clubs: true,
};

export function isEntryTable(tableId: string): tableId is EntryTable {
  return Object.hasOwn(ENTRY_TABLES, tableId);
}

const DIACRITIC_REGEX = /[\u0300-\u036f]/g;
const NON_ALPHANUMERIC_REGEX = /[^a-z0-9]+/g;
const LEADING_TRAILING_HYPHEN_REGEX = /^-+|-+$/g;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(DIACRITIC_REGEX, "")
    .replace(NON_ALPHANUMERIC_REGEX, "-")
    .replace(LEADING_TRAILING_HYPHEN_REGEX, "")
    .slice(0, 60);
}

/**
 * Creates an Entry's own album and links it. Returns the album id.
 *
 * The album starts hidden from the public gallery: RLS only lets a scoped admin create a
 * hidden one, because can_write_entry_album() is false until the Entry points at the album.
 */
export async function createEntryAlbum(
  supabase: SupabaseClient<Database>,
  tableId: string,
  entryId: string,
  entryTitle: string,
): Promise<string> {
  if (!isEntryTable(tableId)) throw new Error(`${tableId} has no photo album`);
  const title = entryTitle.trim() || "Untitled";
  const suffix = Math.random().toString(36).slice(2, 8);
  const { data: album, error } = await supabase
    .from("gallery_albums")
    .insert({
      title,
      slug: `${slugify(title) || tableId}-${suffix}`,
      owner_table: tableId,
      show_in_public_gallery: false,
      status: "published",
    })
    .select("id")
    .single();
  if (error) throw error;
  await mustChange(
    supabase.from(tableId).update({ album_id: album.id }).eq("id", entryId).select("id"),
  );
  return album.id;
}

/**
 * Copies the live photos of one album into another. Both albums then point at the same stored
 * files, which is safe because the app never deletes files. Returns how many were copied.
 */
export async function copyAlbumPhotos(
  supabase: SupabaseClient<Database>,
  sourceAlbumId: string,
  targetAlbumId: string,
): Promise<number> {
  const [photos, existing] = await Promise.all(
    [sourceAlbumId, targetAlbumId].map((albumId) =>
      fetchAll((from, to) =>
        supabase
          .from("gallery_media")
          .select("media_type, url, caption, sort_order, is_cover, status, metadata")
          .eq("album_id", albumId)
          .is("deleted_at", null)
          .order("sort_order")
          .order("id")
          .range(from, to),
      ),
    ),
  );
  if (photos.length === 0) return 0;
  // Photos added to the new entry before it was saved stay first and keep their cover.
  const lastOrder = Math.max(0, ...existing.map((p) => p.sort_order));
  const hasCover = existing.some((p) => p.is_cover);
  const { error } = await supabase.from("gallery_media").insert(
    photos.map((p) => ({
      ...p,
      album_id: targetAlbumId,
      sort_order: lastOrder + p.sort_order,
      is_cover: p.is_cover && !hasCover,
    })),
  );
  if (error) throw error;
  return photos.length;
}
