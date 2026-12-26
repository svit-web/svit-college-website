"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SectionTabItem {
  href: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  active: boolean;
}

const TAB_GAP_PX = 8; // matches Tailwind gap-2
const TAB_LINK_BASE =
  "flex min-h-9 items-center gap-2 whitespace-nowrap rounded-[10px] px-3.5 py-1.5 text-sm font-medium transition-colors";

/**
 * Section navigation below inner-page banners (About, Campus Life,
 * Department): one clean row of icon pills, active item as an ink pill.
 * Items that don't fit on the current screen width collapse into a "More"
 * dropdown menu instead of clipping or scrolling out of sight.
 */
export function SectionTabs({ ariaLabel, items }: { ariaLabel: string; items: SectionTabItem[] }) {
  const navRef = useRef<HTMLElement>(null);
  const measureRowRef = useRef<HTMLDivElement>(null);
  const measureMoreRef = useRef<HTMLSpanElement>(null);
  const dropdownRef = useRef<HTMLLIElement>(null);

  const [visibleCount, setVisibleCount] = useState(items.length);
  const [menuOpen, setMenuOpen] = useState(false);

  const activeHref = items.find((i) => i.active)?.href;
  const itemsKey = items.map((i) => `${i.href}:${i.label}`).join("|");

  const recompute = useCallback(() => {
    const nav = navRef.current;
    const measureRow = measureRowRef.current;
    const measureMore = measureMoreRef.current;
    if (!nav || !measureRow || !measureMore) return;

    const available = nav.clientWidth;
    if (available <= 0) return;

    const children = Array.from(measureRow.children) as HTMLElement[];
    const widths = children.map((el) => Math.ceil(el.getBoundingClientRect().width));
    const totalAll =
      widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * TAB_GAP_PX;

    if (totalAll <= available) {
      setVisibleCount(items.length);
      setMenuOpen(false);
      return;
    }

    const moreWidth = Math.ceil(measureMore.getBoundingClientRect().width);
    let used = 0;
    let count = 0;
    for (let i = 0; i < widths.length; i++) {
      const nextUsed = used + (count > 0 ? TAB_GAP_PX : 0) + widths[i];
      if (nextUsed + TAB_GAP_PX + moreWidth <= available) {
        used = nextUsed;
        count++;
      } else {
        break;
      }
    }

    setVisibleCount(count);
  }, [items.length]);

  useEffect(() => {
    recompute();
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => recompute());
    observer.observe(nav);
    return () => observer.disconnect();
  }, [recompute, itemsKey]);

  useEffect(() => {
    setMenuOpen(false);
  }, [activeHref]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const visibleItems = items.slice(0, visibleCount);
  const overflowItems = items.slice(visibleCount);
  const overflowHasActive = overflowItems.some((item) => item.active);

  return (
    <nav ref={navRef} aria-label={ariaLabel} className="relative min-w-0">
      {/* Hidden measurement row (exact rendered widths of each pill + "More" trigger). */}
      <div
        aria-hidden
        className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
      >
        <div ref={measureRowRef} className="flex w-max gap-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <span key={item.href} className={TAB_LINK_BASE}>
                {Icon && <Icon className="h-3.5 w-3.5" />}
                {item.label}
              </span>
            );
          })}
        </div>
        <span ref={measureMoreRef} className={cn(TAB_LINK_BASE, "inline-flex")}>
          <MoreHorizontal className="h-3.5 w-3.5" />
          More
          <ChevronDown className="h-3.5 w-3.5" />
        </span>
      </div>

      <ul className="flex min-w-0 items-center gap-2 pb-0.5">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  TAB_LINK_BASE,
                  item.active
                    ? "bg-ink text-paper"
                    : "text-ink-soft hover:bg-paper-deep hover:text-ink",
                )}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                {item.label}
              </Link>
            </li>
          );
        })}

        {overflowItems.length > 0 && (
          <li ref={dropdownRef} className="relative shrink-0">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={cn(
                TAB_LINK_BASE,
                overflowHasActive
                  ? "bg-ink text-paper"
                  : "text-ink-soft hover:bg-paper-deep hover:text-ink",
              )}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
              More
              <ChevronDown
                className={cn("h-3.5 w-3.5 transition-transform", menuOpen && "rotate-180")}
              />
            </button>

            {menuOpen && (
              <ul
                role="menu"
                className={cn(
                  "absolute top-full z-40 mt-2 min-w-[210px] rounded-xl border border-line bg-surface p-1.5 shadow-lg",
                  visibleItems.length === 0 ? "left-0" : "right-0",
                )}
              >
                {overflowItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href} role="none">
                      <Link
                        href={item.href}
                        role="menuitem"
                        aria-current={item.active ? "page" : undefined}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                          item.active
                            ? "bg-ink text-paper"
                            : "text-ink-soft hover:bg-paper-deep hover:text-ink",
                        )}
                      >
                        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        )}
      </ul>
    </nav>
  );
}
