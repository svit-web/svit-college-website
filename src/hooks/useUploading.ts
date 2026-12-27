import { useSyncExternalStore } from "react";
import { subscribeToUploads, uploadsInProgress } from "@/lib/upload-media-next";

/** True while a file is uploading. Save buttons wait for it, or the file would not be in what is saved. */
export function useUploading(): boolean {
  return useSyncExternalStore(
    subscribeToUploads,
    () => uploadsInProgress() > 0,
    () => false,
  );
}
