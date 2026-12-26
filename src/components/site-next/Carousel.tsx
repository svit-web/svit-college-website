"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { circleIconButton, editorialH2, eyebrow, sectionSpacing } from "./site-styles";
import { cn } from "@/lib/utils";

export interface CarouselSlide {
  image: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: { label: string; to: string };
}

interface Props {
  slides?: CarouselSlide[];
}

// Horizontal card strip: every slide is visible as a card, so nothing hides
// behind dots or a timer. Scrolls natively (touch, trackpad, keyboard) with
// snap points; the arrows scroll by one card and disable at either end.
export function HomeCarousel({ slides: slidesProp }: Props = {}) {
  const slides = slidesProp && slidesProp.length > 0 ? slidesProp : [];
  const track = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, slides.length]);

  if (slides.length === 0) return null;

  const scrollByCard = (dir: 1 | -1) => {
    const el = track.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: dir * (card.getBoundingClientRect().width + gap), behavior: "smooth" });
  };

  const scrollable = !(atStart && atEnd);

  return (
    <section className={`border-y border-line bg-paper ${sectionSpacing}`}>
      <div className="container-page">
        <div className="flex items-end justify-between gap-6">
          <div>
            <div className={`mb-4 ${eyebrow}`}>Why SVIT Vasad</div>
            <h2 className={editorialH2}>Reasons students choose us</h2>
          </div>
          {scrollable && (
            <div className="flex shrink-0 gap-3 max-md:hidden">
              <button
                type="button"
                onClick={() => scrollByCard(-1)}
                disabled={atStart}
                className={`${circleIconButton} disabled:pointer-events-none disabled:opacity-35`}
                aria-label="Previous cards"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCard(1)}
                disabled={atEnd}
                className={`${circleIconButton} disabled:pointer-events-none disabled:opacity-35`}
                aria-label="Next cards"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* The track bleeds to the screen edge on phones so the next card peeks in. */}
      <div className="container-page max-md:px-0">
        <ul
          ref={track}
          onScroll={update}
          className="mt-6 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] max-md:scroll-px-4 max-md:px-4 md:gap-6 [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => {
            const isPrimary = i % 2 === 0;
            return (
              <li
                key={i}
                className="w-[82%] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] md:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]"
              >
                <Link
                  href={slide.cta.to}
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden rounded-none border transition-[border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy",
                    isPrimary
                      ? "border-crimson/20 bg-crimson/[0.04] hover:border-crimson/35"
                      : "border-navy/15 bg-paper-deep/80 hover:border-navy/30",
                  )}
                >
                  {/* Soft top-right wave accent matching homepage Bento cards */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none -right-10 -top-10 absolute h-36 w-40 rounded-bl-[72px] rounded-full transition-transform duration-500 group-hover:scale-105",
                      isPrimary ? "bg-crimson/[0.08]" : "bg-navy/[0.06]",
                    )}
                  />

                  <div className="relative z-10 p-3 pb-0">
                    <div
                      className={cn(
                        "relative aspect-[16/10] overflow-hidden rounded-none border",
                        isPrimary ? "border-crimson/15 bg-crimson/90" : "border-navy/15 bg-navy",
                      )}
                    >
                      {slide.image ? (
                        <Image
                          src={slide.image}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 82vw"
                          className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div aria-hidden className="absolute inset-0 flex items-end p-5">
                          <span className="font-display text-[5rem] leading-none text-white/15">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-1 flex-col p-5 md:p-6">
                    {slide.eyebrow && (
                      <span
                        className={cn(
                          "mb-3 inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                          isPrimary ? "bg-crimson/10 text-crimson" : "bg-navy/10 text-navy",
                        )}
                      >
                        {slide.eyebrow}
                      </span>
                    )}
                    <h3 className="font-display text-[1.45rem] font-semibold leading-[1.18] tracking-[-0.01em] text-navy transition-colors group-hover:text-crimson">
                      {slide.title}
                    </h3>
                    {slide.subtitle && (
                      <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">
                        {slide.subtitle}
                      </p>
                    )}
                    <div className="mt-auto pt-5">
                      <span
                        className={cn(
                          "inline-flex w-fit items-center gap-1.5 rounded-none border bg-surface/90 px-3.5 py-1.5 text-xs font-medium text-navy transition-colors group-hover:bg-surface group-hover:text-crimson",
                          isPrimary ? "border-crimson/25" : "border-navy/20",
                        )}
                      >
                        {slide.cta.label}
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
