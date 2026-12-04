import { m, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fetchPriority } from "@/lib/images";

/** Time each slide stays up while autoplaying. Keep in sync with the dot fill (`animate-hero-progress`). */
export const SLIDE_MS = 6500;
const SWIPE_PX = 50;

export interface HeroSlide {
  id: string;
  kicker: string;
  /** Exactly two lines; each stays on one line from tablet up. */
  lines: [string, string];
  sentence: string;
  cta: { label: string; to: string };
  secondary?: { label: string; to: string };
  alt: string;
  /** width → URL. Desktop is 21:9, mobile is a 9:16 portrait (Admin → Content). */
  desktop: Record<string, string>;
  mobile: Record<string, string>;
}

function srcSet(variants: Record<string, string>) {
  return Object.entries(variants)
    .map(([w, url]) => [Number(w), url] as const)
    .filter(([w]) => Number.isFinite(w))
    .sort((a, b) => a[0] - b[0]);
}

export function heroSrcSets(slide: Pick<HeroSlide, "desktop" | "mobile">) {
  const desktop = srcSet(slide.desktop);
  const mobile = srcSet(slide.mobile);
  return {
    desktop: desktop.map(([w, url]) => `${url} ${w}w`).join(", "),
    mobile: mobile.map(([w, url]) => `${url} ${w}w`).join(", "),
    fallback: desktop[0]?.[1] ?? mobile[0]?.[1] ?? "",
  };
}

/** Internal paths use the router; full https:// links open normally. */
function SlideLink({ to, className, children }: { to: string; className: string; children: ReactNode }) {
  return /^https?:\/\//.test(to) ? (
    <a href={to} className={className} rel="noopener">
      {children}
    </a>
  ) : (
    <Link to={to} className={className}>
      {children}
    </Link>
  );
}

const textGroup: Variants = {
  hide: { transition: { staggerChildren: 0 } },
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.15 } },
};
const textItem: Variants = {
  hide: { opacity: 0, y: 18, transition: { duration: 0.2 } },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
};

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const reduce = useReducedMotion();
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const [ready, setReady] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // Only slide 1's image loads up front; the rest wait for the page `load` event.
  useEffect(() => {
    if (document.readyState === "complete") return setReady(true);
    const onLoad = () => setReady(true);
    window.addEventListener("load", onLoad);
    return () => window.removeEventListener("load", onLoad);
  }, []);

  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);
  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);

  const running = ready && playing && !held && !reduce && count > 1;

  // One timer per slide: it restarts whenever the slide (or the running state) changes.
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(next, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [running, index, next]);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured fabrics"
      className="relative isolate overflow-hidden bg-ink text-white [touch-action:pan-y]"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        if (e.key === "ArrowLeft") prev();
        else next();
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x;
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(t.clientY - start.y)) (dx < 0 ? next : prev)();
      }}
    >
      {/* Every slide sits in the same grid cell; only the active one is visible. */}
      <div className="grid" aria-live={running ? "off" : "polite"}>
        {slides.map((s, i) => (
          <Slide key={s.id} slide={s} position={i} count={count} active={i === index} load={i === 0 || ready} reduce={!!reduce} />
        ))}
      </div>

      {count > 1 && (
        <div className="container-site absolute inset-x-0 bottom-5 z-20 flex items-center gap-4 md:bottom-8">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="grid h-9 w-9 place-items-center rounded-full border border-white/40 text-white transition hover:bg-white hover:text-ink"
            aria-label={playing ? "Pause slideshow" : "Play slideshow"}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <div className="flex items-center gap-2">
            {slides.map((s, i) => {
              const active = i === index;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show slide ${i + 1} of ${count}: ${s.kicker}`}
                  aria-current={active ? "true" : undefined}
                  className="group grid h-9 place-items-center"
                >
                  <span
                    className={`relative block h-1.5 overflow-hidden rounded-full bg-white/35 transition-all duration-300 group-hover:bg-white/60 ${active ? "w-10" : "w-4"}`}
                  >
                    {active && (
                      <span
                        // Remount on every slide change / pause so the fill starts over with the timer.
                        key={`${index}-${running}`}
                        className={`absolute inset-y-0 left-0 rounded-full bg-amber ${running ? "w-0 animate-hero-progress" : "w-full"}`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="ml-auto hidden gap-2 md:flex">
            <ArrowButton label="Previous slide" onClick={prev}>
              <ChevronLeft className="h-5 w-5" />
            </ArrowButton>
            <ArrowButton label="Next slide" onClick={next}>
              <ChevronRight className="h-5 w-5" />
            </ArrowButton>
          </div>
        </div>
      )}
    </section>
  );
}

function ArrowButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-full border border-white/40 text-white backdrop-blur-sm transition hover:bg-white hover:text-ink"
    >
      {children}
    </button>
  );
}

function Slide({
  slide,
  position,
  count,
  active,
  load,
  reduce,
}: {
  slide: HeroSlide;
  position: number;
  count: number;
  active: boolean;
  load: boolean;
  reduce: boolean;
}) {
  const src = heroSrcSets(slide);
  // The first slide's headline is the page's <h1>; the rest are <h2>.
  const Heading = position === 0 ? m.h1 : m.h2;
  // React 18 has no typed `inert` prop; set the attribute directly.
  const hiddenProps = active ? {} : ({ "aria-hidden": true, inert: "" } as Record<string, unknown>);

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={`${position + 1} of ${count}`}
      {...hiddenProps}
      className={`relative [grid-area:1/1] h-[calc(100svh-65px)] min-h-[30rem] transition-opacity duration-[900ms] ease-in-out md:h-[max(520px,42.857vw)] md:min-h-0 ${
        active ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
      }`}
    >
      {/* Image fills the slide behind the text: a 9:16 portrait on phones (the slide is the screen
          height minus the header), the 21:9 banner from tablet up. */}
      <div className="absolute inset-0 overflow-hidden">
        {load && (
          <picture>
            <source media="(max-width: 767px)" srcSet={src.mobile} sizes="100vw" />
            <source media="(min-width: 768px)" srcSet={src.desktop} sizes="100vw" />
            <img
              src={src.fallback}
              alt={slide.alt}
              className={`absolute inset-0 h-full w-full object-cover object-top md:object-[70%_center] ${
                active && !reduce ? "md:animate-ken-burns" : ""
              }`}
              {...fetchPriority(position === 0)}
              decoding="async"
            />
          </picture>
        )}
        <div className="absolute inset-x-0 bottom-0 h-[70%] bg-gradient-to-t from-ink/95 via-ink/60 to-transparent md:hidden" aria-hidden />
        <div className="absolute inset-0 hidden bg-gradient-to-r from-ink/80 via-ink/35 to-transparent md:block md:w-3/4" aria-hidden />
      </div>

      {/* Text: on the lower part of the photo on phones (above the controls), vertically centred from tablet up. */}
      <div className="container-site relative flex h-full flex-col justify-end pb-[5.5rem] md:flex-row md:items-center md:justify-start md:pb-16 md:pt-8">
        <m.div variants={textGroup} initial="hide" animate={active ? "show" : "hide"} className="md:max-w-[44vw]">
          <m.p variants={textItem} className="font-desc text-lg italic text-amber md:text-xl">
            {slide.kicker}
          </m.p>
          <Heading
            variants={textItem}
            className="mt-2 text-[2.4rem] font-medium leading-[1.05] sm:text-5xl md:mt-3 md:text-[clamp(2.25rem,3.5vw,3.75rem)]"
          >
            <span className="md:block md:whitespace-nowrap">{slide.lines[0]}</span>{" "}
            <span className="md:block md:whitespace-nowrap">{slide.lines[1]}</span>
          </Heading>
          <m.p variants={textItem} className="mt-4 max-w-md text-base text-white/85 md:mt-5 lg:text-lg">
            {slide.sentence}
          </m.p>
          <m.div variants={textItem} className="mt-6 flex flex-wrap gap-3 md:mt-8">
            <SlideLink to={slide.cta.to} className="btn-amber h-12 px-8 text-base">
              {slide.cta.label} <ArrowRight className="h-4 w-4" />
            </SlideLink>
            {slide.secondary && (
              <SlideLink to={slide.secondary.to} className="btn hidden h-12 border border-white/60 px-6 text-white hover:bg-white hover:text-ink md:inline-flex">
                {slide.secondary.label}
              </SlideLink>
            )}
          </m.div>
        </m.div>
      </div>
    </div>
  );
}
