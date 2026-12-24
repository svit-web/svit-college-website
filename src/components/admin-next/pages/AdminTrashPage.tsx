"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import {
  Trash2,
  RefreshCw,
  Search,
  Loader2,
  Archive,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import type { AdminUser } from "@/app/lib/auth/admin";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { errorMessage } from "@/lib/errors";

const SOFT_DELETE_TABLES = [
  "trusts",
  "institutes",
  "colleges",
  "departments",
  "courses",
  "facilities",
  "staff_profiles",
  "staff_achievements",
  "staff_work_experience",
  "pages",
  "menus",
  "menu_items",
  "homepage_items",
  "designations",
  "staff_posts",
  "staff_department_assignments",
  "content_categories",
  "posts",
  "events",
  "achievements",
  "sports",
  "centers",
  "gallery_albums",
  "gallery_media",
  "downloads",
  "library_resources",
  "contact_numbers",
  "library_info_items",
  "center_equipment",
  "center_programs",
  "center_members",
  "recruiters",
  "placed_students",
  "student_clubs",
  "board_members",
  "principal_messages",
  "committees",
  "committee_members",
  "accreditations",
  "mous",
  "scholarships",
  "media_folders",
  "media_files",
  "inquiry_forms",
  "inquiry_submissions",
  "user_profiles",
  "user_roles",
  "user_section_grants",
  "roles",
  "admin_sections",
] as const;

type TrashTable = (typeof SOFT_DELETE_TABLES)[number];

function isTrashTable(value: string): value is TrashTable {
  return (SOFT_DELETE_TABLES as readonly string[]).includes(value);
}

/** The fields the bin reads from a soft-deleted row of any trash table. */
interface TrashRecord {
  id: string;
  deleted_at: string | null;
  label: string | null;
  code: string | null;
  hasStatus: boolean;
}

const LABEL_KEYS = ["name", "title", "interest_name", "degree", "organization"] as const;

function toTrashRecord(row: Record<string, unknown>): TrashRecord {
  const text = (key: string) => {
    const value = row[key];
    return typeof value === "string" && value ? value : null;
  };
  return {
    id: String(row.id),
    deleted_at: text("deleted_at"),
    label: LABEL_KEYS.map(text).find((v) => v !== null) ?? null,
    code: text("code"),
    hasStatus: "status" in row,
  };
}

const PAGE_SIZE = 25;

const SEPARATOR_REGEX = /[_-]/g;
const WORD_START_REGEX = /\b\w/g;

function formatTableName(str: string): string {
  return str.replace(SEPARATOR_REGEX, " ").replace(WORD_START_REGEX, (char) => char.toUpperCase());
}

export function AdminTrashPage({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const isAdmin = admin.roles.some((r) => r.code === "admin");
  const userId = admin.id;

  const [selectedTable, setSelectedTable] = useState<TrashTable>(SOFT_DELETE_TABLES[0]);
  const [loadingData, setLoadingData] = useState(false);
  const [records, setRecords] = useState<TrashRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [purgingId, setPurgingId] = useState<string | null>(null);
  const [purgeConfirmId, setPurgeConfirmId] = useState<string | null>(null);

  const loadDeletedRecords = async (tbl = selectedTable, pg = page) => {
    setLoadingData(true);
    try {
      const from = pg * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const { data, count, error } = await supabase
        .from(tbl)
        .select("*", { count: "exact" })
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false })
        .range(from, to);

      if (error) throw error;
      setRecords((data ?? []).map(toTrashRecord));
      setTotalCount(count || 0);
    } catch (err) {
      toast.error(`Failed to load trash: ${errorMessage(err)}`);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    setPage(0);
    setRecords([]);
    loadDeletedRecords(selectedTable, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTable]);

  useEffect(() => {
    loadDeletedRecords(selectedTable, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleRestore = async (recordId: string, record?: TrashRecord) => {
    setRestoringId(recordId);
    try {
      const payload: {
        deleted_at: null;
        deleted_by: null;
        updated_by: string;
        status?: "published";
      } = {
        deleted_at: null,
        deleted_by: null,
        updated_by: userId,
      };
      // Soft-delete always force-sets status to 'archived' (see AdminCrudManager's
      // handleDelete) regardless of what it was before, so restoring must bring it
      // back to 'published' too — otherwise the row reappears in admin lists but
      // stays invisible on the public site (which filters status = 'published'),
      // silently defeating the point of "Restore".
      if (record?.hasStatus) payload.status = "published";
      // Boundary cast: the table is chosen at runtime, so the client cannot prove every
      // key exists on every trash table (status is only sent when the row has it).
      const { error } = await supabase
        .from(selectedTable)
        .update(payload as TablesUpdate<TrashTable>)
        .eq("id", recordId);

      if (error) throw error;
      toast.success("Record restored successfully!");

      try {
        await supabase.from("audit_logs").insert({
          user_id: userId || null,
          action: "UPDATE",
          table_name: selectedTable,
          record_id: recordId,
          old_values: { deleted_at: "IS NOT NULL" },
          new_values: { deleted_at: null, status: "restored" },
        } satisfies TablesInsert<"audit_logs">);
      } catch (err) {
        // Best-effort audit write: never block the restore/delete, but a silent
        // failure would hide a broken audit trail.
        console.error("Failed to write audit log", err);
      }

      loadDeletedRecords();
    } catch (err) {
      toast.error(`Restore failed: ${errorMessage(err)}`);
    } finally {
      setRestoringId(null);
    }
  };

  const handlePurgeRequest = (recordId: string) => {
    setPurgeConfirmId(recordId);
  };

  const handlePurgeConfirm = async (recordId: string) => {
    if (!isAdmin) {
      toast.error("Only Global Administrators can permanently purge records.");
      setPurgeConfirmId(null);
      return;
    }

    setPurgingId(recordId);
    setPurgeConfirmId(null);
    try {
      const { error } = await supabase.from(selectedTable).delete().eq("id", recordId);

      if (error) throw error;
      toast.success("Record permanently deleted from database!");

      try {
        await supabase.from("audit_logs").insert({
          user_id: userId || null,
          action: "DELETE",
          table_name: selectedTable,
          record_id: recordId,
          old_values: { deleted_at: "IS NOT NULL" },
          new_values: null,
        } satisfies TablesInsert<"audit_logs">);
      } catch (err) {
        // Best-effort audit write: never block the restore/delete, but a silent
        // failure would hide a broken audit trail.
        console.error("Failed to write audit log", err);
      }

      loadDeletedRecords();
    } catch (err) {
      toast.error(`Purge failed: ${errorMessage(err)}`);
    } finally {
      setPurgingId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    if (!searchQuery) return records;
    const term = searchQuery.toLowerCase();
    return records.filter((r) => {
      const label = (r.label || r.id || "").toLowerCase();
      return label.includes(term);
    });
  }, [records, searchQuery]);

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-navy md:text-3xl flex items-center gap-3">
          <Archive className="h-8 w-8 text-rose-500" />
          Trash Panel &amp; Recovery
        </h1>
        <p className="text-sm text-slate-500">
          Restore soft-deleted rows or permanently purge them from the database.
          {!isAdmin && (
            <span className="ml-2 rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-400 border border-amber-500/20">
              Purge requires Global Admin role
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-white p-5 border border-slate-200 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 flex-1">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
              Target Table Bin
            </span>
            <select
              value={selectedTable}
              onChange={(e) => {
                if (isTrashTable(e.target.value)) setSelectedTable(e.target.value);
              }}
              className="rounded font-mono px-3 py-2 text-sm text-slate-800 focus:border-crimson focus:outline-none"
            >
              {SOFT_DELETE_TABLES.map((tbl) => (
                <option key={tbl} value={tbl}>
                  {formatTableName(tbl)} ({tbl})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 flex-1 max-w-sm sm:mt-0">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
              Search Deleted Items
            </span>
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Filter by name / code / title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded font-mono py-1.5 pl-9 pr-4 text-sm text-slate-800 focus:border-crimson focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="text-right text-xs text-slate-500 font-medium">
          Deleted records: <span className="text-rose-400 font-bold">{totalCount}</span>
        </div>
      </div>

      {purgeConfirmId && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/5 p-4">
          <div>
            <p className="text-sm font-bold text-rose-400">⚠️ Permanent Deletion Confirmation</p>
            <p className="text-xs text-slate-500 mt-0.5">
              This action <strong>cannot be undone</strong>. The record will be permanently removed
              from the database.
            </p>
          </div>
          <div className="flex gap-2 ml-4 shrink-0">
            <button
              onClick={() => setPurgeConfirmId(null)}
              className="rounded border border-slate-200 px-3 py-1.5 text-xs text-slate-500 hover:text-navy transition"
            >
              Cancel
            </button>
            <button
              onClick={() => handlePurgeConfirm(purgeConfirmId)}
              className="rounded bg-rose-600 px-3 py-1.5 text-xs font-bold text-navy hover:bg-rose-500 transition"
            >
              Yes, Permanently Delete
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white font-mono shadow-xl">
        {loadingData ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-crimson" />
          </div>
        ) : filteredRecords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100">
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-700">
                    Record Info
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-700">
                    Deleted At
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-700">
                    UUID Ref
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-bold uppercase tracking-wider text-slate-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRecords.map((r) => {
                  const label = r.label || "Unnamed Record";
                  return (
                    <tr key={r.id} className="hover:bg-slate-100 transition">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900 text-sm">{label}</div>
                        {r.code && (
                          <div className="text-xs text-slate-600 mt-0.5">Code: {r.code}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-700 font-semibold font-mono">
                        {r.deleted_at ? new Date(r.deleted_at).toLocaleString() : "Unknown"}
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600 font-mono">{r.id}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={() => handleRestore(r.id, r)}
                            disabled={restoringId === r.id || purgingId === r.id}
                            className="inline-flex items-center gap-1.5 rounded bg-emerald-600/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 border border-emerald-500/20 hover:bg-emerald-600/25 transition disabled:opacity-50"
                          >
                            {restoringId === r.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            <span>Restore</span>
                          </button>

                          {isAdmin && (
                            <button
                              onClick={() => handlePurgeRequest(r.id)}
                              disabled={
                                restoringId === r.id ||
                                purgingId === r.id ||
                                purgeConfirmId === r.id
                              }
                              className="inline-flex items-center gap-1.5 rounded bg-rose-600/10 px-3 py-1.5 text-xs font-semibold text-rose-400 border border-rose-500/20 hover:bg-rose-600/25 transition disabled:opacity-50"
                            >
                              {purgingId === r.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>Purge</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Archive className="h-12 w-12 text-slate-800" />
            <h3 className="mt-4 text-sm font-bold text-navy">Bin is Empty</h3>
            <p className="mt-2 max-w-xs text-xs text-slate-500">
              There are no deleted records found in the{" "}
              <code className="text-crimson font-mono">{selectedTable}</code> table.
            </p>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-700">
          <span>
            Page {page + 1} of {totalPages} ({totalCount} total)
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0 || loadingData}
              className="flex items-center gap-1 rounded border border-slate-200 px-3 py-1.5 hover:bg-slate-100 disabled:opacity-40 transition"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1 || loadingData}
              className="flex items-center gap-1 rounded border border-slate-200 px-3 py-1.5 hover:bg-slate-100 disabled:opacity-40 transition"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
