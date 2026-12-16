"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  getNavigationDirection,
  getNavigationOrigin,
  isNavigating,
  subscribeToNavigation,
} from "@/lib/navigation-progress";

const SLIDE_PX = 120;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

// framer's useReducedMotion() reads matchMedia during the first client render,
// so with reduced motion on, the client rendered a different tree than the
// server and hydration failed. useSyncExternalStore hydrates with the server
// snapshot (false) and only then switches to the real value.
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

/**
 * Slides pages in and out between routes: forward navigation moves left, Back
 * moves right. Keyed on the pathname, so a route change mounts a new page rather
 * than updating the old one in place. Header and Footer live outside this
 * component (in layout.tsx), so they never animate or re-fetch on navigation.
 * `initial={false}` skips the enter animation on first page load.
 *
 * The slide-out starts from the click (navigation-progress) instead of an
 * AnimatePresence exit: once the App Router swaps routes, an exiting copy would
 * render the new page, so the old one is animated away while it's still mounted.
 * A prefetched page can arrive before the slide-out finishes, which just cuts
 * straight to the slide-in.
 *
 * Also re-measures GSAP ScrollTrigger positions after the swap: client-side
 * navigation never fires the window "load" event ScrollEngineProvider's own
 * refresh relies on, so triggers on the new page would otherwise be
 * positioned against the old page's layout.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = usePrefersReducedMotion();
  const navigating = useSyncExternalStore(subscribeToNavigation, isNavigating, () => false);
  const leaving = navigating && getNavigationOrigin() === pathname;
  const offset = getNavigationDirection() === "back" ? -SLIDE_PX : SLIDE_PX;

  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  // Same tree either way so toggling reduced motion never remounts the page;
  // reduced motion just removes the slide and fade.
  const x = reduce ? 0 : offset;

  // overflow-x-clip: the sliding page mustn't add a horizontal scrollbar. Unlike
  // overflow-hidden it leaves position: sticky working.
  return (
    <div className="overflow-x-clip">
      <AnimatePresence initial={false}>
        <motion.div
          key={pathname}
          initial={reduce ? false : { opacity: 0, x }}
          animate={leaving && !reduce ? { opacity: 0, x: -x } : { opacity: 1, x: 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
