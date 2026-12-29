"use client";

import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Database } from "@/integrations/supabase/types";

export type StaffIdentityMatch =
  Database["public"]["Functions"]["find_staff_identity_matches"]["Returns"][number];

function sharedDetails(match: StaffIdentityMatch): string {
  const parts = [
    match.matches_code && `employee code ${match.employee_code}`,
    match.matches_email && `email ${match.email}`,
  ].filter(Boolean);
  return parts.join(" and ");
}

/**
 * Shown when a new profile's employee code or email already belongs to someone.
 * Someone from outside the admin's departments can be added to theirs.
 * A live profile always blocks the new one; a trashed profile can be restored or
 * left in the trash while a separate profile is created.
 */
export function StaffMatchDialog({
  match,
  inScope,
  departmentName,
  busy,
  onClose,
  onOpenProfile,
  onAddToDepartment,
  onAssignDepartment,
  onRestore,
  onCreateAnyway,
}: {
  match: StaffIdentityMatch | null;
  /** The person is in this admin's own staff list, so the profile can be opened. */
  inScope: boolean;
  /** Department picked in the new staff form. */
  departmentName: string;
  busy: boolean;
  onClose: () => void;
  onOpenProfile: (match: StaffIdentityMatch) => void;
  onAddToDepartment: (match: StaffIdentityMatch) => void;
  onAssignDepartment: (match: StaffIdentityMatch) => void;
  onRestore: (match: StaffIdentityMatch) => void;
  onCreateAnyway: () => void;
}) {
  const primary = !match
    ? null
    : match.is_trashed
      ? { label: "Restore profile", run: () => onRestore(match) }
      : match.has_department
        ? inScope
          ? { label: "Open profile", run: () => onOpenProfile(match) }
          : { label: `Add to ${departmentName}`, run: () => onAddToDepartment(match) }
        : { label: "Assign a department", run: () => onAssignDepartment(match) };

  return (
    <AlertDialog open={match !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent className="bg-white">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-navy">
            {match?.is_trashed
              ? "This person may be in the trash"
              : "This person already has a profile"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-slate-600">
            {match && (
              <>
                <strong className="font-semibold text-slate-900">{match.full_name}</strong> has the
                same {sharedDetails(match)}.{" "}
                {match.is_trashed
                  ? "Restore the old profile to keep its photo, experience and achievements. If this is a different person, create a new profile."
                  : match.has_department
                    ? inScope
                      ? "Open the profile to edit it or add another department."
                      : `They work in another department. You can add them to ${departmentName} too, with the designation you picked.`
                    : "The profile isn't linked to a department yet, so it isn't in the main list."}
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          {match?.is_trashed && (
            <button
              type="button"
              disabled={busy}
              onClick={onCreateAnyway}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-navy transition hover:bg-slate-100 disabled:opacity-50"
            >
              Create new profile
            </button>
          )}
          {primary && (
            <button
              type="button"
              disabled={busy}
              onClick={primary.run}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {primary.label}
            </button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
