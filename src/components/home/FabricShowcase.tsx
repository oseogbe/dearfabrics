import clsx from "clsx";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Category } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "Shop by fabric": pill tabs (one row; swipe sideways on phones) over a large photo with the
 * fabric's name, description and a Shop button. Phones: photo on top, text under it, prev/next on the photo.
 */
export function FabricShowcase({ categories }: { categories: Category[] }) {
  const uid = useId();
  const count = categories.length;
  const [active, setActive] = useState(0);
  // Images mount once needed (current + next) and stay mounted, so switching back crossfades.
  const [seen, setSeen] = useState(() => new Set([0, 1]));
  const rowRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (i: number, focus = false) => {
    const next = ((i % count) + count) % count;
    setActive(next);
    setSeen((s) => new Set(s).add(next).add((next + 1) % count));
    if (focus) tabRefs.current[next]?.focus({ preventScroll: true });
  };

  // Keep the active pill visible when the row scrolls sideways (phones).
  useEffect(() => {
    const row = rowRef.current;
    const tab = tabRefs.current[active];
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const moves: Record<string, number> = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: count - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    select(moves[e.key], true);
  };

  if (!count) return null;
  const current = categories[active];
  const panelId = `${uid}-panel`;

  return (
    <div>
      <div
        ref={rowRef}
        role="tablist"
        aria-label="Fabrics"
        className="scrollbar-none -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:flex-wrap md:justify-center md:overflow-visible md:px-0"
      >
        {categories.map((c, i) => (
          <button
            key={c.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={panelId}
            tabIndex={i === active ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={onTabKey}
            className={clsx(
              "min-h-[44px] shrink-0 snap-start whitespace-nowrap rounded-full border px-5 text-sm font-medium transition-colors",
              i === active ? "border-ink bg-ink text-white" : "border-line-strong bg-white text-ink hover:border-ink",
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${uid}-tab-${active}`}
        className="mt-5 grid overflow-hidden rounded-xl2 bg-cream md:mt-7 md:grid-cols-[1.4fr_1fr]"
      >
        {/* Photo */}
        <div className="relative aspect-[4/3] bg-cream-200 md:aspect-auto md:min-h-[460px]">
          {categories.map((c, i) =>
            seen.has(i) && c.banner_image_url ? (
              <img
                key={c.id}
                src={c.banner_image_url}
                alt={i === active ? `${c.name} fabrics` : ""}
                aria-hidden={i !== active}
                loading="lazy"
                decoding="async"
                className={clsx(
                  "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
                  i === active ? "opacity-100" : "opacity-0",
                )}
              />
            ) : null,
          )}
          {count > 1 && (
            <div className="absolute bottom-3 right-3 flex gap-2 md:hidden">
              <PhotoArrow label={`Previous fabric: ${categories[(active - 1 + count) % count].name}`} onClick={() => select(active - 1)}>
                <ArrowLeft className="h-4 w-4" />
              </PhotoArrow>
              <PhotoArrow label={`Next fabric: ${categories[(active + 1) % count].name}`} onClick={() => select(active + 1)}>
                <ArrowRight className="h-4 w-4" />
              </PhotoArrow>
            </div>
          )}
        </div>

        {/* Text */}
        <div key={current.id} className="animate-fade-in p-6 sm:p-8 md:flex md:flex-col md:justify-center md:px-12 md:py-10">
          <p className="text-xs font-semibold tracking-[0.18em] text-amber-deep">
            {pad(active + 1)} / {pad(count)}
          </p>
          <h3 className="mt-3 text-4xl font-medium sm:text-5xl">{current.name}</h3>
          {current.description && <p className="mt-4 max-w-sm leading-relaxed text-muted">{current.description}</p>}
          <Link to={`/shop/${current.slug}`} className="btn-primary mt-6 h-12 w-full px-7 text-[15px] md:mt-8 md:w-auto md:self-start">
            Shop {current.name} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function PhotoArrow({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-soft transition hover:bg-cream-200"
    >
      {children}
    </button>
  );
}

export function FabricShowcaseSkeleton() {
  return (
    <div aria-hidden>
      <div className="flex gap-2 overflow-hidden md:justify-center">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="skeleton h-11 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="skeleton mt-5 aspect-[4/3] rounded-xl2 md:mt-7 md:aspect-auto md:h-[460px]" />
    </div>
  );
}
