"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { circleIconButton, editorialH2, eyebrow, sectionSpacing } from "./site-styles";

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
          className="mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-4 [scrollbar-width:none] max-md:scroll-px-4 max-md:px-4 md:mt-12 md:gap-6 [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <li
              key={i}
              className="w-[82%] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] md:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]"
            >
              <Link
                href={slide.cta.to}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-1 hover:border-line-strong hover:shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-navy">
                  {slide.image ? (
                    <Image
                      src={slide.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 82vw"
                      className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                    />
                  ) : (
                    // No photo uploaded: a numbered navy panel instead of an empty box.
                    <div aria-hidden className="absolute inset-0 flex items-end p-6">
                      <span className="font-display text-[5.5rem] leading-none text-white/15">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-6 md:p-7">
                  {slide.eyebrow && <div className={`mb-3 ${eyebrow}`}>{slide.eyebrow}</div>}
                  <h3 className="font-display text-[1.6rem] font-medium leading-[1.15] tracking-[-0.01em] text-navy">
                    {slide.title}
                  </h3>
                  {slide.subtitle && (
                    <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
                      {slide.subtitle}
                    </p>
                  )}
                  <span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-ink transition-colors group-hover:text-crimson">
                    {slide.cta.label}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
