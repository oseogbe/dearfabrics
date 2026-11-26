import clsx from "clsx";
import { ChevronLeft, ChevronRight, ZoomIn } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Overlay } from "../ui/Overlay";
import { bestSrc, fetchPriority, srcSetFor } from "@/lib/images";
import type { ProductImage } from "@/lib/types";

/**
 * Product gallery: swipe (scroll-snap) on mobile, thumbnails + hover magnifier on desktop,
 * and a full-screen viewer with pinch / double-tap / wheel zoom to inspect the texture.
 */
export function Gallery({ images, name, placeholderColor }: { images: ProductImage[]; name: string; placeholderColor: string }) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  const goTo = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(images.length - 1, i));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
    setIndex(clamped);
  }, [images.length]);

  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  if (images.length === 0) {
    return <div className="aspect-[4/5] rounded-card" style={{ backgroundColor: placeholderColor }} aria-label={`${name}: no photo yet`} />;
  }

  return (
    <div className="lg:grid lg:grid-cols-[72px_1fr] lg:gap-4">
      {/* thumbnails (desktop) */}
      <div className="hidden lg:flex lg:flex-col lg:gap-3" role="tablist" aria-label="Product photos">
        {images.map((img, i) => (
          <button
            key={img.id}
            role="tab"
            aria-selected={i === index}
            aria-label={`Show photo ${i + 1}`}
            onClick={() => goTo(i)}
            className={clsx("overflow-hidden rounded-xl border-2 transition", i === index ? "border-ink" : "border-transparent opacity-70 hover:opacity-100")}
          >
            <img src={bestSrc(img, 400)} alt="" className="aspect-[4/5] w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>

      <div className="relative -mx-4 sm:mx-0">
        <div
          ref={track}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth sm:rounded-card [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-roledescription="carousel"
          aria-label={`${name} photos`}
        >
          {images.map((img, i) => (
            <div key={img.id} className="w-full shrink-0 snap-center" aria-roledescription="slide" aria-label={`${i + 1} of ${images.length}`}>
              <Magnifier
                img={img}
                alt={img.alt ?? name}
                priority={i === 0}
                placeholderColor={placeholderColor}
                onOpen={() => setViewer(true)}
              />
            </div>
          ))}
        </div>

        {images.length > 1 && (
          <>
            <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 lg:hidden" aria-hidden>
              {images.map((_, i) => (
                <span key={i} className={clsx("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-ink" : "w-1.5 bg-ink/30")} />
              ))}
            </div>
            <button onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-soft disabled:opacity-0 sm:grid">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => goTo(index + 1)} disabled={index === images.length - 1} aria-label="Next photo" className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-soft disabled:opacity-0 sm:grid">
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
        <button onClick={() => setViewer(true)} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-soft" aria-label="Zoom to inspect the texture">
          <ZoomIn className="h-5 w-5" />
        </button>
      </div>

      <Overlay open={viewer} onClose={() => setViewer(false)} title={`${name}: zoom`} className="!inset-0 !max-h-none !w-full !max-w-none !translate-x-0 !translate-y-0 !rounded-none sm:!left-0 sm:!top-0">
        <ZoomViewer img={images[index]} alt={images[index].alt ?? name} />
      </Overlay>
    </div>
  );
}

function Magnifier({ img, alt, priority, placeholderColor, onOpen }: { img: ProductImage; alt: string; priority: boolean; placeholderColor: string; onOpen: () => void }) {
  const [origin, setOrigin] = useState<string | null>(null);
  return (
    <div
      className="relative aspect-[4/5] cursor-zoom-in overflow-hidden"
      style={{ backgroundColor: placeholderColor }}
      onMouseMove={(e) => {
        if (window.matchMedia("(pointer: fine)").matches) {
          const r = e.currentTarget.getBoundingClientRect();
          setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
        }
      }}
      onMouseLeave={() => setOrigin(null)}
      onClick={onOpen}
    >
      <img
        src={bestSrc(img, 800)}
        srcSet={srcSetFor(img)}
        sizes="(min-width: 1024px) 50vw, 100vw"
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        {...fetchPriority(priority)}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-200"
        style={origin ? { transform: "scale(2)", transformOrigin: origin } : undefined}
        draggable={false}
      />
    </div>
  );
}

/** Pinch / wheel / double-tap zoom with panning, built on pointer events. */
function ZoomViewer({ img, alt }: { img: ProductImage; alt: string }) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  }, [img.id]);

  const clampScale = (s: number) => Math.min(5, Math.max(1, s));

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
    } else {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        setScale((s) => (s > 1 ? 1 : 2.5));
        setPos({ x: 0, y: 0 });
      }
      lastTap.current = now;
    }
  };
  const onMove = (e: RPointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      setScale(clampScale((pinchStart.current.scale * Math.hypot(a.x - b.x, a.y - b.y)) / pinchStart.current.dist));
    } else if (scale > 1) {
      setPos((p) => ({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }));
    }
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (scale <= 1) setPos({ x: 0, y: 0 });
  };

  return (
    <div className="flex h-full flex-col bg-cream">
      <div
        className="relative flex-1 touch-none select-none overflow-hidden"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => setScale((s) => clampScale(s - e.deltaY * 0.002))}
      >
        <img
          src={img.variants?.["1600"] ?? img.url}
          alt={alt}
          draggable={false}
          className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
          style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, transition: pointers.current.size ? "none" : "transform .15s" }}
        />
      </div>
      <div className="flex items-center justify-center gap-3 p-3 text-sm text-muted">
        <button className="btn-ghost" onClick={() => setScale((s) => clampScale(s - 0.5))} aria-label="Zoom out">−</button>
        <span className="tabular-nums">{Math.round(scale * 100)}%</span>
        <button className="btn-ghost" onClick={() => setScale((s) => clampScale(s + 0.5))} aria-label="Zoom in">+</button>
        <span className="hidden sm:inline">Pinch, scroll or double-tap to zoom</span>
      </div>
    </div>
  );
}
