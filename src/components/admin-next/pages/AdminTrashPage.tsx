"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ChevronDown, Loader2, RotateCcw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/app/lib/supabase/client";
import type { AdminUser } from "@/app/lib/auth/admin";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  TRASH_SECTIONS,
  TRASH_TABLES,
  countOf,
  describeDeletion,
  groupDeletions,
  midSentence,
  text,
  trashKind,
  type Deletion,
  type TrashItem,
  type TrashNames,
  type TrashRow,
  type TrashSection,
  type TrashTable,
} from "../trash-kinds";

type Client = ReturnType<typeof createClient>;
type Filter = { section: TrashSection; table?: TrashTable } | null;

const FETCH_SIZE = 1000; // PostgREST returns at most 1000 rows per request
const ID_CHUNK = 100; // keeps the id list inside URL length limits
const DELETIONS_PER_PAGE = 40;
const CONFIRM_RESTORE_ABOVE = 10;
// Tables without a published/draft status to report after a restore.
const STATUSLESS_TABLES: Partial<Record<TrashTable, true>> = {
  staff_achievements: true,
  staff_work_experience: true,
  inquiry_submissions: true,
};
const NOT_RECORDED = "not-recorded";
// Other records belong to these. The database refuses to delete one permanently while any of
// them are still live (guard_permanent_delete).
const PARENT_TABLES: ReadonlySet<string> = new Set([
  "trusts",
  "institutes",
  "colleges",
  "departments",
  "facilities",
  "inquiry_forms",
  "menus",
  "roles",
]);

async function fetchTrashedRows(supabase: Client, table: TrashTable): Promise<TrashRow[]> {
  const rows: TrashRow[] = [];
  for (let from = 0; ; from += FETCH_SIZE) {
    const { data, error } = await supabase
      .from(table)
      // Boundary cast: the column list is chosen at runtime, so the client can't derive
      // the row type. Rows are only ever read through text(), which checks each value.
      .select(`id,deleted_at,deleted_by,${trashKind(table).columns}` as "*")
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false })
      .order("id")
      .range(from, from + FETCH_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as TrashRow[]));
    if ((data ?? []).length < FETCH_SIZE) return rows;
  }
}

async function fetchNames(supabase: Client): Promise<TrashNames> {
  const [staff, departments, albums, users, roles, sections] = await Promise.all([
    supabase.from("staff_profiles").select("id,title,first_name,last_name"),
    supabase.from("departments").select("id,name"),
    supabase.from("gallery_albums").select("id,title"),
    supabase.from("user_profiles").select("id,first_name,last_name"),
    supabase.from("roles").select("id,name"),
    supabase.from("admin_sections").select("id,name"),
  ]);
  const map = <T extends { id: string }>(
    rows: T[] | null,
    name: (row: T) => (string | null | undefined)[],
  ) => new Map((rows ?? []).map((r) => [r.id, name(r).filter(Boolean).join(" ").trim()]));
  return {
    staff: map(staff.data, (r) => [r.title, r.first_name, r.last_name]),
    departments: map(departments.data, (r) => [r.name]),
    albums: map(albums.data, (r) => [r.title]),
    users: map(users.data, (r) => [r.first_name, r.last_name]),
    roles: map(roles.data, (r) => [r.name]),
    sections: map(sections.data, (r) => [r.name]),
  };
}

function toItem(table: TrashTable, row: TrashRow, names: TrashNames): TrashItem {
  const kind = trashKind(table);
  const id = String(row.id);
  return {
    key: `${table}:${id}`,
    id,
    table,
    label: kind.label(row, names) || `Untitled ${midSentence(kind.one)}`,
    detail: kind.detail?.(row, names) || null,
    image: kind.image && text(row, "media_type") !== "video" ? text(row, kind.image) : null,
    deletedAt: Date.parse(text(row, "deleted_at") ?? ""),
    deletedBy: text(row, "deleted_by"),
  };
}

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const dayYearFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

function dayLabel(at: number): string {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() === today.getFullYear() ? dayFormat : dayYearFormat).format(date);
}

function Thumb({ item, size }: { item: TrashItem; size: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const Icon = trashKind(item.table).icon;
  const px = size === "md" ? 44 : 32;
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-slate-500",
        size === "md" ? "h-11 w-11" : "h-8 w-8",
      )}
    >
      {item.image && !failed ? (
        <Image
          src={item.image}
          alt=""
          width={px}
          height={px}
          unoptimized
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full",
            /logo/.test(trashKind(item.table).image ?? "")
              ? "bg-white object-contain p-0.5"
              : "object-cover",
          )}
        />
      ) : (
        <Icon className={size === "md" ? "h-5 w-5" : "h-4 w-4"} aria-hidden />
      )}
    </span>
  );
}

export function AdminTrashPage({ admin }: { admin: AdminUser }) {
  const supabase = useMemo(() => createClient(), []);
  const canPurge = admin.roles.some((r) => r.code === "admin");

  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [people, setPeople] = useState<Map<string, string>>(new Map());
  const [failedTables, setFailedTables] = useState<TrashTable[]>([]);
  const [filter, setFilter] = useState<Filter>(null);
  const [person, setPerson] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(DELETIONS_PER_PAGE);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<TrashItem[] | null>(null);

  const load = useCallback(async () => {
    const [names, results] = await Promise.all([
      fetchNames(supabase),
      Promise.allSettled(TRASH_TABLES.map((t) => fetchTrashedRows(supabase, t))),
    ]);
    const next: TrashItem[] = [];
    const failed: TrashTable[] = [];
    results.forEach((result, i) => {
      const table = TRASH_TABLES[i];
      if (result.status === "fulfilled") {
        next.push(...result.value.map((row) => toItem(table, row, names)));
      } else {
        console.error(`Failed to load trashed ${table}`, result.reason);
        failed.push(table);
      }
    });
    setPeople(names.users);
    setFailedTables(failed);
    setItems(next);
  }, [supabase]);

  useEffect(() => {
    load().catch((err) => {
      toast.error(`Could not load the trash: ${errorMessage(err)}`);
      setItems([]);
    });
  }, [load]);

  const personName = (id: string | null) =>
    id && id !== NOT_RECORDED ? people.get(id) || "Unnamed user" : "Not recorded";

  const deletions = useMemo(() => groupDeletions(items ?? []), [items]);

  // Search and person narrow the counts beside each section, so the rail always
  // says how many matches are waiting there.
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return deletions.filter((d) => {
      if (person && (d.by ?? NOT_RECORDED) !== person) return false;
      return (
        !term ||
        d.items.some((i) =>
          `${i.label} ${i.detail ?? ""} ${trashKind(i.table).one}`.toLowerCase().includes(term),
        )
      );
    });
  }, [deletions, person, query]);

  const counts = useMemo(() => {
    const byTable = new Map<TrashTable, number>();
    for (const d of matches)
      for (const i of d.items) byTable.set(i.table, (byTable.get(i.table) ?? 0) + 1);
    return byTable;
  }, [matches]);

  const shown = useMemo(
    () =>
      filter
        ? matches.filter((d) =>
            d.items.some((i) =>
              filter.table
                ? i.table === filter.table
                : trashKind(i.table).section === filter.section,
            ),
          )
        : matches,
    [matches, filter],
  );

  const days = useMemo(() => {
    const out: { label: string; deletions: Deletion[] }[] = [];
    for (const d of shown.slice(0, visible)) {
      const label = dayLabel(d.at);
      if (out.at(-1)?.label === label) out.at(-1)?.deletions.push(d);
      else out.push({ label, deletions: [d] });
    }
    return out;
  }, [shown, visible]);

  const peopleOptions = useMemo(() => {
    const n = new Map<string, number>();
    for (const d of deletions) {
      const key = d.by ?? NOT_RECORDED;
      n.set(key, (n.get(key) ?? 0) + d.items.length);
    }
    return [...n].sort((a, b) => b[1] - a[1]);
  }, [deletions]);

  const resetPage = () => setVisible(DELETIONS_PER_PAGE);

  const clearFilters = () => {
    setQuery("");
    setPerson("");
    setFilter(null);
    resetPage();
  };

  const writeAudit = async (rows: TablesInsert<"audit_logs">[]) => {
    const { error } = await supabase.from("audit_logs").insert(rows);
    // Best effort: never undo the restore or delete, but don't hide a broken trail.
    if (error) console.error("Failed to write audit log", error);
  };

  const restore = async (targets: TrashItem[]) => {
    setConfirmRestore(null);
    const keys = targets.map((t) => t.key);
    setBusy((b) => new Set([...b, ...keys]));
    const done = new Set<string>();
    const errors: string[] = [];
    let hidden = 0;

    for (const table of new Set(targets.map((t) => t.table))) {
      const ids = targets.filter((t) => t.table === table).map((t) => t.id);
      const chunks: string[][] = [];
      for (let i = 0; i < ids.length; i += ID_CHUNK) chunks.push(ids.slice(i, i + ID_CHUNK));
      for (let chunk = chunks.shift(); chunk; chunk = chunks.shift()) {
        const payload = {
          deleted_at: null,
          deleted_by: null,
          updated_by: admin.id,
          // The database puts back the status each record had when it was deleted
          // (remember_trash_status). Access grants are the exception.
          ...(trashKind(table).publishOnRestore ? { status: "published" } : {}),
        };
        const { data, error } = await supabase
          .from(table)
          // Boundary cast: the table is chosen at runtime, so the client can't prove
          // every key exists on every trash table.
          .update(payload as TablesUpdate<TrashTable>)
          .in("id", chunk)
          .select((table in STATUSLESS_TABLES ? "id" : "id, status") as "*");
        if (error) {
          // One item whose code or email is in use again fails the whole update, so
          // retry one by one and only report the items that really clash.
          if (error.code === "23505" && chunk.length > 1) {
            chunks.unshift(...chunk.map((id) => [id]));
            continue;
          }
          const label = chunk.length === 1 && targets.find((t) => t.id === chunk[0])?.label;
          errors.push(`${label || trashKind(table).many}: ${errorMessage(error)}`);
          continue;
        }
        const rows = (data ?? []) as unknown as { id: string; status?: string }[];
        const restored = rows.map((r) => r.id);
        hidden += rows.filter((r) => r.status === "draft" || r.status === "archived").length;
        if (restored.length < chunk.length) {
          errors.push(`${countOf(table, chunk.length - restored.length)} could not be restored`);
        }
        restored.forEach((id) => done.add(`${table}:${id}`));
        if (restored.length > 0) {
          await writeAudit(
            restored.map((id) => ({
              user_id: admin.id,
              action: "UPDATE",
              table_name: table,
              record_id: id,
              old_values: { deleted_at: "IS NOT NULL" },
              new_values: { deleted_at: null, status: "restored" },
            })),
          );
        }
      }
    }

    setItems((prev) => prev?.filter((i) => !done.has(i.key)) ?? null);
    setBusy((b) => new Set([...b].filter((k) => !keys.includes(k))));
    if (done.size > 0) {
      const what =
        done.size === 1 && targets.length === 1
          ? `Restored ${targets[0].label}.`
          : `Restored ${done.size} items.`;
      const note =
        hidden === 0
          ? ""
          : done.size === 1
            ? " It is not published. Open it and set the status to Published to show it on the site."
            : ` ${hidden} of them ${hidden === 1 ? "is" : "are"} not published and will stay off the site until you publish ${hidden === 1 ? "it" : "them"}.`;
      toast.success(what + note, { duration: note ? 8000 : 4000 });
    }
    if (errors.length > 0) toast.error(`Not everything was restored. ${errors.join(". ")}`);
  };

  const requestRestore = (targets: TrashItem[]) =>
    targets.length > CONFIRM_RESTORE_ABOVE ? setConfirmRestore(targets) : restore(targets);

  const purge = async (item: TrashItem) => {
    setPurging(null);
    setBusy((b) => new Set([...b, item.key]));
    try {
      const { data, error } = await supabase
        .from(item.table)
        .delete()
        .eq("id", item.id)
        .select("id" as "*");
      if (error) throw error;
      if (!data?.length) throw new Error("you don't have permission to delete it");
      setItems((prev) => prev?.filter((i) => i.key !== item.key) ?? null);
      toast.success(`Permanently deleted ${item.label}`);
      await writeAudit([
        {
          user_id: admin.id,
          action: "DELETE",
          table_name: item.table,
          record_id: item.id,
          old_values: { deleted_at: "IS NOT NULL" },
          new_values: null,
        },
      ]);
    } catch (err) {
      toast.error(`Could not delete ${item.label}: ${errorMessage(err)}`);
    } finally {
      setBusy((b) => new Set([...b].filter((k) => k !== item.key)));
    }
  };

  const purgeButton = (item: TrashItem) =>
    canPurge && (
      <button
        type="button"
        onClick={() => setPurging(item)}
        disabled={busy.has(item.key)}
        title="Delete permanently"
        aria-label={`Delete ${item.label} permanently`}
        className="rounded-md p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    );

  const restoreButton = (targets: TrashItem[], label: string, name: string) => {
    const working = targets.some((t) => busy.has(t.key));
    return (
      <button
        type="button"
        onClick={() => requestRestore(targets)}
        disabled={working}
        aria-label={`${label}: ${name}`}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-navy hover:bg-navy hover:text-white disabled:opacity-50"
      >
        {working ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RotateCcw className="h-3.5 w-3.5" />
        )}
        {label}
      </button>
    );
  };

  const railButton = (label: string, n: number, active: boolean, next: Filter, nested = false) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={() => {
        setFilter(next);
        resetPage();
      }}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-md py-1.5 pr-2.5 text-left transition",
        nested ? "pl-6 text-xs" : "pl-2.5 text-sm font-medium",
        active ? "bg-navy text-white" : "text-slate-700 hover:bg-slate-200/60",
      )}
    >
      <span className="truncate">{label}</span>
      <span className={cn("text-xs tabular-nums", active ? "text-white/80" : "text-slate-500")}>
        {n.toLocaleString("en-IN")}
      </span>
    </button>
  );

  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const searching = Boolean(query.trim() || person);
  const narrowed = searching || Boolean(filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-navy">
          <Trash2 className="h-6 w-6 text-crimson" aria-hidden />
          Trash
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Items deleted together are listed together. A restored item gets back the status it had:
          if it was a draft, it stays a draft. Older items without a recorded status come back as a
          draft.
          {!canPurge && " Only a global admin can delete items permanently."}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
            placeholder="Search everything in the trash"
            aria-label="Search everything in the trash"
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
          />
        </div>
        <select
          value={person}
          onChange={(e) => {
            setPerson(e.target.value);
            resetPage();
          }}
          aria-label="Deleted by"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20 sm:w-60"
        >
          <option value="">Deleted by anyone</option>
          {peopleOptions.map(([id, n]) => (
            <option key={id} value={id}>
              {personName(id)} ({n.toLocaleString("en-IN")})
            </option>
          ))}
        </select>
      </div>

      {failedTables.length > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Could not load {failedTables.map((t) => midSentence(trashKind(t).many)).join(", ")}.
          Reload the page to try again.
        </p>
      )}

      {items !== null && searching && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700"
          role="status"
        >
          <p>
            Showing {total.toLocaleString("en-IN")} of {items.length.toLocaleString("en-IN")} items
            {person === NOT_RECORDED && " with no record of who deleted them"}
            {person && person !== NOT_RECORDED && `, deleted by ${personName(person)}`}
            {query.trim() && `, matching "${query.trim()}"`}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-100"
          >
            Clear filters
          </button>
        </div>
      )}

      {items === null ? (
        <div className="flex h-64 items-center justify-center" role="status">
          <Loader2 className="h-7 w-7 animate-spin text-crimson" />
          <span className="sr-only">Loading the trash</span>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
          <nav aria-label="Filter by section" className="space-y-0.5 lg:sticky lg:top-4">
            {railButton(searching ? "All matches" : "Everything", total, filter === null, null)}
            {TRASH_SECTIONS.map((section) => {
              const tables = TRASH_TABLES.filter(
                (t) => trashKind(t).section === section && counts.get(t),
              );
              const n = tables.reduce((sum, t) => sum + (counts.get(t) ?? 0), 0);
              if (n === 0 && filter?.section !== section) return null;
              return (
                <div key={section} className="space-y-0.5">
                  {railButton(section, n, filter?.section === section && !filter.table, {
                    section,
                  })}
                  {filter?.section === section &&
                    tables.map((table) =>
                      railButton(
                        trashKind(table).many,
                        counts.get(table) ?? 0,
                        filter.table === table,
                        { section, table },
                        true,
                      ),
                    )}
                </div>
              );
            })}
          </nav>

          <div className="space-y-6">
            {days.map((day) => (
              <section key={day.label}>
                <h2 className="mb-2 text-sm font-semibold text-slate-700">{day.label}</h2>
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {day.deletions.map((d) => {
                    const { title, summary } = describeDeletion(d);
                    const single = d.items.length === 1;
                    const isOpen = open.has(d.key);
                    const photos = d.items.filter((i) => i.image);
                    const cover = photos[0] ?? d.items[0];
                    const strip = photos.slice(1, 8);
                    return (
                      <li key={d.key}>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
                          <Thumb item={single ? d.items[0] : cover} size="md" />
                          <div className="min-w-0 flex-1 basis-56">
                            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
                            <p className="truncate text-xs text-slate-600">{summary}</p>
                            {strip.length > 0 && (
                              <div className="mt-2 flex items-center gap-1.5">
                                {strip.map((i) => (
                                  <Thumb key={i.key} item={i} size="sm" />
                                ))}
                                {photos.length > strip.length + 1 && (
                                  <span className="pl-1 text-xs text-slate-600">
                                    +{photos.length - strip.length - 1}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="w-32 shrink-0 text-xs text-slate-600">
                            <p className="truncate font-medium text-slate-800">
                              {personName(d.by)}
                            </p>
                            <p>{timeFormat.format(d.at)}</p>
                          </div>
                          <div className="flex w-40 shrink-0 items-center justify-end gap-1">
                            {restoreButton(
                              d.items,
                              single ? "Restore" : `Restore all ${d.items.length}`,
                              title,
                            )}
                            {single ? (
                              purgeButton(d.items[0])
                            ) : (
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                aria-label={`${isOpen ? "Hide" : "Show"} the items in ${title}`}
                                onClick={() =>
                                  setOpen((prev) => {
                                    const next = new Set(prev);
                                    if (!next.delete(d.key)) next.add(d.key);
                                    return next;
                                  })
                                }
                                className="rounded-md p-2 text-slate-600 transition hover:bg-slate-100 hover:text-navy"
                              >
                                <ChevronDown
                                  className={cn(
                                    "h-4 w-4 transition-transform motion-reduce:transition-none",
                                    isOpen && "rotate-180",
                                  )}
                                />
                              </button>
                            )}
                          </div>
                        </div>
                        {!single && isOpen && (
                          <ul className="max-h-96 divide-y divide-slate-200 overflow-y-auto border-t border-slate-200 bg-slate-50">
                            {d.items.map((item) => (
                              <li key={item.key} className="flex items-center gap-3 py-2 pl-8 pr-4">
                                <Thumb item={item} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm text-slate-900">{item.label}</p>
                                  <p className="truncate text-xs text-slate-600">
                                    {[trashKind(item.table).one, item.detail]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                </div>
                                {restoreButton([item], "Restore", item.label)}
                                {purgeButton(item)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {shown.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  {narrowed ? "Nothing in the trash matches" : "The trash is empty"}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {narrowed
                    ? "Try another word, or clear the filters."
                    : "Items you delete anywhere in the admin panel will be listed here."}
                </p>
                {narrowed && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-100"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {shown.length > visible && (
              <button
                type="button"
                onClick={() => setVisible((v) => v + DELETIONS_PER_PAGE)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-semibold text-navy transition hover:bg-slate-100"
              >
                Show older deletions ({(shown.length - visible).toLocaleString("en-IN")} more)
              </button>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={purging !== null} onOpenChange={(o) => !o && setPurging(null)}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-navy">Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              {purging && (
                <>
                  <strong className="font-semibold text-slate-900">{purging.label}</strong> (
                  {midSentence(trashKind(purging.table).one)}) will be removed from the database.{" "}
                  {PARENT_TABLES.has(purging.table) &&
                    "Anything in the trash that belongs to it is deleted too. "}
                  You can&apos;t undo this.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep in trash</AlertDialogCancel>
            <button
              type="button"
              onClick={() => purging && purge(purging)}
              className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800"
            >
              Delete permanently
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmRestore !== null}
        onOpenChange={(o) => !o && setConfirmRestore(null)}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-navy">
              Restore {confirmRestore?.length} items?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Each gets back the status it had before it was deleted. To bring back only some of
              them, open the list and restore them one at a time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <button
              type="button"
              onClick={() => confirmRestore && restore(confirmRestore)}
              className="rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-deep"
            >
              Restore all {confirmRestore?.length}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
