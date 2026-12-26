"use client";

import { AlertTriangle } from "lucide-react";

/** Shown instead of an edit form whose saved values could not be read. */
export function AdminLoadError({
  what,
  onRetry = () => window.location.reload(),
}: {
  what: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-xl border border-slate-200 bg-white p-8 text-center">
      <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" aria-hidden />
      <h1 className="mt-3 text-lg font-bold text-navy">{what} could not be loaded</h1>
      <p className="mt-2 text-sm text-slate-600">
        Nothing was changed. The form is hidden so empty values can&apos;t be saved by mistake.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded bg-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-crimson/90"
      >
        Try again
      </button>
    </div>
  );
}
