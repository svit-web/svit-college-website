import { Constants, type Database, type Tables } from "@/integrations/supabase/types";

/** A full `media_folders` row (the Media Library page selects `*`). */
export type MediaFolder = Tables<"media_folders">;
/** A full `media_files` row. */
export type MediaFile = Tables<"media_files">;

/** The folder columns the read-only MediaLibraryPicker selects. */
export type MediaFolderRow = Pick<MediaFolder, "id" | "name" | "parent_id">;
/** The file columns the read-only MediaLibraryPicker selects. */
export type MediaFileRow = Pick<MediaFile, "id" | "filename" | "file_path" | "folder_id">;

export type ScopeLevel = Database["public"]["Enums"]["scope_level"];

/** A role's `scope_type` string as the `scope_level` enum, or null if it isn't one. */
export function toScopeLevel(value: string): ScopeLevel | null {
  return Constants.public.Enums.scope_level.find((level) => level === value) ?? null;
}
