"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ACHIEVEMENT_CATEGORY_LABELS,
  achievementCategoryLabel,
} from "@/lib/achievements.functions";
import type { EntryCardData } from "@/lib/entry";
import { cn } from "@/lib/utils";
import { EntryCard } from "./EntryCard";
import { EntryViewer } from "./EntryViewer";
import { Reveal } from "./Reveal";

export type AchievementBrowserItem = {
  entry: EntryCardData;
  /** Eyebrow shown on the Card (e.g. "12 Mar 2026 · Student"). */
  eyebrow: string;
  /** Raw achievements.category value (student, faculty, college, department, sports, ...). */
  category: string;
};

const KNOWN_CATEGORIES = Object.keys(ACHIEVEMENT_CATEGORY_LABELS);

/**
 * The /campus-life/achievements grid: every published Achievement in one list
 * with filter chips by achievement type and the shared EntryViewer for cards
 * without a dedicated detail page.
 */
export function AchievementsBrowser({ items }: { items: AchievementBrowserItem[] }) {
  const [filter, setFilter] = useState<string>("all");
  const [viewing, setViewing] = useState<EntryCardData | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length };
    for (const it of items) {
      const key = it.category || "other";
      c[key] = (c[key] ?? 0) + 1;
    }
    return c;
  }, [items]);

  // Preserve the canonical category order, then append any unexpected DB category.
  const chips = useMemo(() => {
    const orderedKeys = [
      ...KNOWN_CATEGORIES,
      ...Object.keys(counts).filter((k) => k !== "all" && !KNOWN_CATEGORIES.includes(k)),
    ];
    return [
      { key: "all", label: "All" },
      ...orderedKeys
        .filter((k) => (counts[k] ?? 0) > 0)
        .map((k) => ({ key: k, label: achievementCategoryLabel(k) })),
    ];
  }, [counts]);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("type")?.toLowerCase();
    if (param && (counts[param] ?? 0) > 0) {
      setFilter(param);
    }
  }, [counts]);

  const visible =
    filter === "all" ? items : items.filter((it) => (it.category || "other") === filter);

  return (
    <div>
      {chips.length > 2 && (
        <div
          role="group"
          aria-label="Filter achievements by type"
          className="mt-6 flex flex-wrap gap-2"
        >
          {chips.map((chip) => {
            const active = filter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(chip.key)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-[10px] border px-4 py-2 text-sm font-medium transition-colors",
                  active
                    ? "border-ink bg-ink text-paper"
                    : "border-line-strong text-ink hover:border-ink",
                )}
              >
                {chip.label}
                <span className={cn("ml-1.5", active ? "text-paper/60" : "text-ink-mute")}>
                  {counts[chip.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="mt-6 text-sm text-ink-soft">No achievements yet</p>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((it, i) => (
            <Reveal key={it.entry.id} delay={Math.min(i, 8) * 0.03}>
              <EntryCard entry={it.entry} eyebrow={it.eyebrow} onOpenViewer={setViewing} />
            </Reveal>
          ))}
        </div>
      )}

      <EntryViewer entry={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
