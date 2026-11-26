import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowRight, LayoutGrid, Palette, Search as SearchIcon, Tag, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UnitPrice } from "../product/Price";
import { listProducts } from "@/lib/api/catalog";
import { titleCase } from "@/lib/format";
import { bestSrc, swatchFor } from "@/lib/images";
import { useCategories, useColours, useLiveCampaigns } from "@/lib/queries";
import { matchScore, rankMatches } from "@/lib/search";
import type { StorefrontProduct } from "@/lib/types";

const DEBOUNCE_MS = 200;
/** Fabrics need 2+ characters (a server query); categories, colours and offers match from the first letter. */
const MIN_PRODUCT_CHARS = 2;

interface Option {
  key: string;
  to: string;
  label: string;
  icon: ReactNode;
  meta?: ReactNode;
}
interface Group {
  id: string;
  title: string;
  options: Option[];
}

/** Header search: a combobox with grouped, closest-first suggestions. Enter with nothing highlighted searches the shop. */
export function SiteSearch({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const uid = useId();
  const listId = `${uid}-results`;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const t = window.setTimeout(() => setTerm(value.trim()), DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [value]);

  const categories = useCategories().data;
  const colours = useColours().data;
  const campaigns = useLiveCampaigns().data;
  const productsEnabled = term.length >= MIN_PRODUCT_CHARS;
  const products = useQuery({
    queryKey: ["search-suggest", term],
    queryFn: () => listProducts({ q: term, sort: "popular", limit: 12 }),
    enabled: productsEnabled,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const groups = useMemo<Group[]>(() => {
    if (!term) return [];
    const productItems = productsEnabled ? (products.data?.items ?? []) : [];
    // The server matches name, description and category; name matches rank first.
    const fabrics = productItems
      .map((p, i) => ({ p, i, s: matchScore(p.name, term) ?? 10 }))
      .sort((a, b) => a.s - b.s || a.i - b.i)
      .slice(0, 6)
      .map(({ p }) => p);

    const out: Group[] = [
      {
        id: "categories",
        title: "Categories",
        options: rankMatches(categories ?? [], term, (c) => c.name, 4).map((c) => ({
          key: `c-${c.id}`,
          to: `/shop/${c.slug}`,
          label: c.name,
          icon: <LayoutGrid className="h-4 w-4 text-amber-deep" aria-hidden />,
        })),
      },
      {
        id: "colours",
        title: "Colours",
        options: rankMatches(colours ?? [], term, (c) => c, 4).map((c) => ({
          key: `col-${c}`,
          to: `/shop?colour=${encodeURIComponent(c)}`,
          label: titleCase(c),
          icon: <Palette className="h-4 w-4 text-amber-deep" aria-hidden />,
        })),
      },
      {
        id: "fabrics",
        title: "Fabrics",
        options: fabrics.map((p) => ({
          key: `p-${p.id}`,
          to: `/product/${p.slug}`,
          label: p.name,
          icon: <Thumb product={p} />,
          meta: (
            <span className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
              {p.category_name}
              <UnitPrice unitPrice={p.unit_price} effectiveUnitPrice={p.effective_unit_price} pricingUnitYards={p.pricing_unit_yards} size="sm" className="!text-xs" />
            </span>
          ),
        })),
      },
      {
        id: "offers",
        title: "Offers",
        options: rankMatches(campaigns ?? [], term, (c) => c.name, 3).map((c) => ({
          key: `o-${c.id}`,
          to: `/sale/${c.slug}`,
          label: c.name,
          icon: <Tag className="h-4 w-4 text-amber-deep" aria-hidden />,
        })),
      },
    ];
    return out.filter((g) => g.options.length > 0);
  }, [term, productsEnabled, products.data, categories, colours, campaigns]);

  const options = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const allResults: Option | null = term
    ? { key: "all", to: `/shop?q=${encodeURIComponent(term)}`, label: `See all results for “${term}”`, icon: <SearchIcon className="h-4 w-4" aria-hidden /> }
    : null;
  const navOptions = allResults ? [...options, allResults] : options;

  const loading = value.trim() !== term || (productsEnabled && products.isFetching);
  const open = term.length > 0;
  const noMatches = open && !loading && options.length === 0;

  // New results: nothing highlighted until the shopper uses the arrow keys.
  useEffect(() => setActive(-1), [groups]);
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (to: string) => {
    onDone();
    navigate(to);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    go(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!navOptions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % navOptions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? navOptions.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      go(navOptions[active].to);
    }
  };

  const optionId = (i: number) => `${uid}-opt-${i}`;
  let index = 0;

  return (
    <div>
      <form onSubmit={submit} className="flex gap-2 p-4" role="search">
        <label htmlFor="site-search" className="sr-only">
          Search fabrics
        </label>
        <div className="relative flex-1">
          <input
            ref={inputRef}
            id="site-search"
            name="q"
            type="search"
            data-autofocus
            className="input pr-16"
            placeholder="Lace, Ankara, linen…"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          />
          <div className="absolute inset-y-0 right-2 flex items-center gap-1">
            {value && (
              <button
                type="button"
                onClick={() => {
                  setValue("");
                  inputRef.current?.focus();
                }}
                className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-cream-200 hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <span className={clsx("grid h-5 w-5 place-items-center transition-opacity", loading ? "opacity-100" : "opacity-0")} aria-hidden>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-ink motion-reduce:animate-[spin_1.6s_linear_infinite]" />
            </span>
          </div>
        </div>
        <button className="btn-primary">Search</button>
      </form>

      <p className="sr-only" aria-live="polite">
        {open && !loading ? (options.length ? `${options.length} suggestion${options.length === 1 ? "" : "s"}` : "No suggestions") : ""}
      </p>

      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="scrollbar-thin max-h-[min(26rem,calc(100svh-14rem))] overflow-y-auto overscroll-contain border-t border-line pb-2"
        >
          {groups.map((g, gi) => (
            <div key={g.id} role="group" aria-labelledby={`${uid}-${g.id}`} className="px-4">
              <div className={clsx("pb-1", gi > 0 && "border-t border-line")}>
                <p id={`${uid}-${g.id}`} className="px-1 pb-1 pt-4 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                  {g.title}
                </p>
                {g.options.map((o) => {
                  const i = index++;
                  return <OptionRow key={o.key} option={o} id={optionId(i)} index={i} active={i === active} onPick={go} onHover={setActive} />;
                })}
              </div>
            </div>
          ))}

          {noMatches && (
            <p className="px-5 pb-2 pt-4 text-sm text-muted">
              No fabrics match “{term}”. Try a colour or fabric type, like “blue lace”.
            </p>
          )}

          {allResults && (
            <div className="mx-4 mt-1 border-t border-line pt-2">
              <OptionRow option={allResults} id={optionId(options.length)} index={options.length} active={active === options.length} onPick={go} onHover={setActive} trailing />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OptionRow({
  option,
  id,
  index,
  active,
  onPick,
  onHover,
  trailing,
}: {
  option: Option;
  id: string;
  index: number;
  active: boolean;
  onPick: (to: string) => void;
  onHover: (i: number) => void;
  trailing?: boolean;
}) {
  return (
    <Link
      to={option.to}
      id={id}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      data-index={index}
      onClick={(e) => {
        e.preventDefault();
        onPick(option.to);
      }}
      onMouseMove={() => !active && onHover(index)}
      className={clsx("flex min-h-[44px] items-center gap-3 rounded-xl px-1 py-2 text-[15px] text-ink transition-colors", active && "bg-cream-200")}
    >
      <span className="grid w-10 shrink-0 place-items-center">{option.icon}</span>
      <span className="min-w-0 flex-1">
        <span className={clsx("block truncate", trailing && "font-medium")}>{option.label}</span>
        {option.meta}
      </span>
      {trailing && <ArrowRight className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden />}
    </Link>
  );
}

function Thumb({ product }: { product: StorefrontProduct }) {
  const src = bestSrc(product.cover_image, 400);
  return (
    <span className="block h-12 w-10 overflow-hidden rounded-lg" style={{ background: swatchFor(product.colours) }} aria-hidden>
      {src && <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
    </span>
  );
}
