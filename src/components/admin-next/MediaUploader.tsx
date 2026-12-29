"use client";

import { useState, useRef } from "react";
import { Upload, X, File, ImageIcon, Loader2, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { uploadMediaFile } from "@/lib/upload-media-next";
import { MediaLibraryPicker } from "@/components/admin-next/MediaLibraryPicker";
import { errorMessage } from "@/lib/errors";

const HTTP_URL_REGEX = /^https?:\/\//i;

interface MediaUploaderProps {
  value: string;
  onChange: (url: string) => void;
  type?: "image" | "file";
  bucketName?: string;
}

function checkImageUrlLoads(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

export function MediaUploader({
  value,
  onChange,
  type = "image",
  bucketName = "media",
}: MediaUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [urlDraft, setUrlDraft] = useState("");
  const [checkingUrl, setCheckingUrl] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadFile = async (file: File) => {
    if (!file) return;

    if (type === "image") {
      if (!file.type.startsWith("image/")) {
        toast.error("Please upload an image file (PNG, JPG, WEBP, etc.)");
        return;
      }
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (
        ["heic", "heif"].includes(ext ?? "") ||
        ["image/heic", "image/heif"].includes(file.type)
      ) {
        toast.error(
          "HEIC/HEIF images are not supported by browsers. Please convert to JPG or PNG first.",
        );
        return;
      }
    }

    setUploading(true);
    try {
      const { publicUrl } = await uploadMediaFile(file, {
        bucketName,
        folderPrefix: `${type}s/`,
      });

      onChange(publicUrl);
      toast.success("File uploaded successfully!");
    } catch (err) {
      console.error("Storage upload error:", err);
      toast.error(`Upload failed: ${errorMessage(err)}`);
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      uploadFile(e.target.files[0]);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith(type === "image" ? "image/" : "")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          uploadFile(file);
          return;
        }
      }
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange("");
    setUrlDraft("");
    setMode("upload");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleLibrarySelect = (url: string) => {
    setLibraryOpen(false);
    onChange(url);
    toast.success("Image selected from Library");
  };

  const handleUrlSubmit = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!HTTP_URL_REGEX.test(trimmed) && !trimmed.startsWith("data:")) {
      toast.error("Enter a valid URL starting with http:// or https://");
      return;
    }

    if (type === "image") {
      setCheckingUrl(true);
      const loads = await checkImageUrlLoads(trimmed);
      setCheckingUrl(false);
      if (!loads) {
        toast.error("That URL does not load as an image. Double-check the link and try again.");
        return;
      }
    }

    onChange(trimmed);
    setUrlDraft("");
    toast.success(`${type === "image" ? "Image" : "File"} URL set`);
  };

  return (
    <div className="space-y-2" tabIndex={0} onPaste={handlePaste}>
      <input
        ref={fileInputRef}
        type="file"
        accept={type === "image" ? "image/*" : "*"}
        onChange={handleFileChange}
        className="hidden"
      />

      {value ? (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`relative rounded-lg border p-2 transition ${
            dragActive ? "border-crimson bg-crimson/5" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-3">
            {type === "image" ? (
              <div className="relative h-16 w-16 overflow-hidden rounded border border-slate-200 bg-white">
                <img src={value} alt="Upload preview" className="h-full w-full object-cover" />
              </div>
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded border border-slate-200 bg-white text-crimson">
                <File className="h-6 w-6" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-600 font-mono truncate">{value}</p>
              <a
                href={value}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center text-xs font-semibold text-crimson hover:text-crimson/80 mt-1"
              >
                View Uploaded Asset
              </a>
            </div>

            <button
              type="button"
              onClick={handleRemove}
              className="rounded-full bg-slate-100 p-1 text-slate-600 hover:bg-red-50 hover:text-red-500 transition"
              title="Remove file"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Drop or paste a new file here to replace it.
          </p>

          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-lg bg-white/90 text-sm font-medium text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-crimson" />
              Uploading...
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("upload")}
              className={`rounded-md px-3 py-1 transition ${mode === "upload" ? "bg-white text-navy shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setMode("url")}
              className={`rounded-md px-3 py-1 transition ${mode === "url" ? "bg-white text-navy shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              Paste URL
            </button>
            {type === "image" && (
              <button
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="flex items-center gap-1 rounded-md px-3 py-1 text-slate-500 transition hover:text-slate-700"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse Library
              </button>
            )}
          </div>

          {mode === "upload" ? (
            <div
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition ${
                dragActive
                  ? "border-crimson bg-crimson/5 text-crimson"
                  : "border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400 hover:bg-slate-100"
              }`}
            >
              {uploading ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 className="h-8 w-8 animate-spin text-crimson" />
                  <p className="text-sm font-medium text-slate-600">Uploading to storage...</p>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-600 border border-slate-200">
                    {type === "image" ? (
                      <ImageIcon className="h-5 w-5" />
                    ) : (
                      <Upload className="h-5 w-5" />
                    )}
                  </div>
                  <p className="text-sm font-semibold text-navy">
                    Drag & drop or <span className="text-crimson">browse</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports {type === "image" ? "PNG, JPG, WEBP, GIF, SVG" : "PDF, DOCX, ZIP"} up
                    to 10MB
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleUrlSubmit(e);
                }}
                disabled={checkingUrl}
                placeholder={`https://example.com/${type === "image" ? "photo.jpg" : "file.pdf"}`}
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-crimson focus:bg-white focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={handleUrlSubmit}
                disabled={checkingUrl}
                className="shrink-0 rounded-lg bg-crimson px-3 py-2 text-xs font-semibold text-white hover:bg-crimson/90 transition disabled:opacity-60"
              >
                {checkingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : "Use URL"}
              </button>
            </div>
          )}
        </div>
      )}

      {type === "image" && (
        <MediaLibraryPicker
          open={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          onSelect={handleLibrarySelect}
        />
      )}
    </div>
  );
}
