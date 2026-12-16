"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MenuTopItem } from "@/lib/menus.functions";
import type { MouseEvent, ReactNode } from "react";

// Deliberately not `position:relative` on the <li> — the mega panel below
// needs to size against the whole nav bar (its nearest positioned ancestor),
// not just this trigger's own width, so it can span edge-to-edge.
//
// The <li> stretches to the full row height (h-full) instead of shrinking to
// the link's text height, so its hover hit-box reaches all the way down to
// where the panel starts. Without that, there's a dead strip between the
// shrunk link and the panel that belongs to the <ul>, not the <li> — crossing
// it fires mouseleave and closes the panel before the cursor ever reaches it.
export function DesktopNavItem({
  item,
  isOpen,
  onOpen,
  onClose,
  onNavigate,
  children,
}: {
  item: MenuTopItem;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onNavigate: () => void;
  children?: ReactNode;
}) {
  const hasMega = Boolean(children);

  // Mega panels mix real links with non-navigating controls (e.g.
  // CampusMegaPanel's category-switcher buttons) — only close on a click
  // that actually lands on (or inside) an <a>, so switching tabs inside the
  // panel doesn't slam it shut.
  function handlePanelClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("a")) onNavigate();
  }

  return (
    <li className="flex h-full items-center" onMouseEnter={onOpen} onMouseLeave={onClose}>
      <Link
        href={item.url ?? "#"}
        onClick={onNavigate}
        className={cn(
          "inline-block whitespace-nowrap px-4 py-3 text-sm font-medium tracking-[0.01em] text-ink transition-[background-size,color] duration-200",
          "bg-gradient-to-b from-crimson to-crimson bg-[length:0%_2px] bg-left-bottom bg-no-repeat hover:bg-[length:100%_2px] hover:text-crimson",
          isOpen && "bg-[length:100%_2px] text-crimson",
        )}
      >
        {item.title}
      </Link>
      {hasMega && (
        <div
          // Own mouseenter/leave: the panel sits outside the <li>'s hit-box
          // (positioned against the whole navbar card, not this <li>), so
          // without these the cursor can "fall out" of hover while crossing
          // the gap between the trigger and the panel and slam it shut.
          onMouseEnter={onOpen}
          onMouseLeave={onClose}
          onClick={handlePanelClick}
          className={cn(
            "absolute inset-x-0 top-full z-40 border-y border-line bg-paper shadow-[0_24px_40px_-28px_rgba(29,31,43,0.35)] transition-[opacity,transform,visibility] duration-200",
            isOpen
              ? "visible translate-y-0 opacity-100"
              : "pointer-events-none invisible -translate-y-2 opacity-0",
          )}
        >
          <div className="container-page">{children}</div>
        </div>
      )}
    </li>
  );
}
