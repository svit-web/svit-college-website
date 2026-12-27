"use client";

import { useEffect, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";
import { errorMessage } from "@/lib/errors";

type EventRow = Pick<
  Tables<"events">,
  | "id"
  | "title"
  | "slug"
  | "subtitle"
  | "tag"
  | "event_type"
  | "description"
  | "start_date"
  | "end_date"
  | "location"
  | "map_url"
  | "registration_link"
  | "card_photo_url"
  | "has_detail_page"
  | "album_id"
  | "accent_color"
  | "sort_order"
  | "club_id"
  | "center_id"
  | "status"
  | "metadata"
>;

const REUSABLE_EVENT_COLUMNS = [
  "id",
  "title",
  "slug",
  "subtitle",
  "tag",
  "event_type",
  "description",
  "start_date",
  "end_date",
  "location",
  "map_url",
  "registration_link",
  "card_photo_url",
  "has_detail_page",
  "album_id",
  "accent_color",
  "sort_order",
  "club_id",
  "center_id",
  "status",
  "metadata",
].join(", ");

/** The event a new one was copied from. Its photos are copied once the new event is saved. */
export interface ReuseSource {
  eventId: string;
  title: string;
  albumId: string | null;
}

interface DepartmentOption {
  value: string;
  label: string;
}

export function EventReusePicker({
  supabase,
  departments,
  targetDepartmentId,
  onApply,
}: {
  supabase: SupabaseClient<Database>;
  departments: DepartmentOption[];
  targetDepartmentId?: string | null;
  /** `source` is null when the admin turns reuse off again. */
  onApply: (values: Record<string, unknown>, source: ReuseSource | null) => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [sourceDeptId, setSourceDeptId] = useState("");
  const [sourceEvents, setSourceEvents] = useState<EventRow[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState("");

  useEffect(() => {
    if (!enabled || !sourceDeptId) {
      setSourceEvents([]);
      setSelectedEventId("");
      return;
    }

    let cancelled = false;
    setLoadingEvents(true);
    setSelectedEventId("");

    supabase
      .from("events")
      .select(REUSABLE_EVENT_COLUMNS)
      .eq("department_id", sourceDeptId)
      .is("deleted_at", null)
      .order("start_date", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        setLoadingEvents(false);
        if (error) {
          toast.error(`Failed to load events: ${errorMessage(error)}`);
          setSourceEvents([]);
          return;
        }
        setSourceEvents((data ?? []) as unknown as EventRow[]);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, sourceDeptId, supabase]);

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    const src = sourceEvents.find((ev) => ev.id === eventId);
    if (!src) {
      onApply({}, null);
      return;
    }

    // Deliberately omits scope_type, department_id, college_id, seo_id and is_featured so
    // target scope and featured permissions stay intact, and album_id: with the source's
    // album in the form, photos added here would land in the other event.
    onApply(
      {
        title: src.title ?? "",
        slug: src.slug ?? "",
        subtitle: src.subtitle ?? "",
        tag: src.tag ?? "",
        event_type: src.event_type ?? "",
        description: src.description ?? "",
        start_date: src.start_date ?? "",
        end_date: src.end_date ?? "",
        location: src.location ?? "",
        map_url: src.map_url ?? "",
        registration_link: src.registration_link ?? "",
        card_photo_url: src.card_photo_url ?? "",
        has_detail_page: !!src.has_detail_page,
        accent_color: src.accent_color ?? "",
        sort_order: src.sort_order ?? 0,
        club_id: src.club_id ?? "",
        center_id: src.center_id ?? "",
        status: src.status ?? "published",
        metadata:
          src.metadata && typeof src.metadata === "object"
            ? JSON.parse(JSON.stringify(src.metadata))
            : {},
      },
      { eventId: src.id, title: src.title, albumId: src.album_id },
    );
  };

  const selectedEvent = sourceEvents.find((ev) => ev.id === selectedEventId);
  const sourceDeptOptions = targetDepartmentId
    ? departments.filter((d) => d.value !== targetDepartmentId)
    : departments;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            setEnabled(e.target.checked);
            if (!e.target.checked) {
              setSourceDeptId("");
              setSelectedEventId("");
              onApply({}, null);
            }
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-crimson focus:ring-crimson"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-navy">
            <Copy className="h-3.5 w-3.5 text-crimson" />
            Reuse from existing event
          </span>
          <span className="block text-xs text-slate-500">
            Fill in the details from another department&apos;s event and copy its photos. Changes
            you make here do not affect the other event.
          </span>
        </span>
      </label>

      {enabled && (
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Source Department
            </label>
            <select
              value={sourceDeptId}
              onChange={(e) => {
                setSourceDeptId(e.target.value);
                onApply({}, null);
              }}
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-2 text-sm text-navy focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/40"
            >
              <option value="">Select department…</option>
              {sourceDeptOptions.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Source Event
            </label>
            <div className="relative">
              <select
                value={selectedEventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                disabled={!sourceDeptId || loadingEvents || sourceEvents.length === 0}
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-2 text-sm text-navy focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/40 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="">
                  {loadingEvents
                    ? "Loading events…"
                    : !sourceDeptId
                      ? "Pick a department first"
                      : sourceEvents.length === 0
                        ? "No events in this department"
                        : "Select event to reuse…"}
                </option>
                {sourceEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.start_date}){ev.status !== "published" ? ` [${ev.status}]` : ""}
                  </option>
                ))}
              </select>
              {loadingEvents && (
                <Loader2 className="pointer-events-none absolute right-7 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-crimson" />
              )}
            </div>
          </div>

          {selectedEvent && (
            <p className="sm:col-span-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Pre-filled from <span className="font-semibold">{selectedEvent.title}</span>.{" "}
              {selectedEvent.album_id
                ? "Its photos are copied when you save."
                : "It has no photos."}{" "}
              Select your target department below and click Create Record.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
