import clsx from "clsx";
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ProductGrid, ProductGridSkeleton } from "@/components/product/ProductCard";
import { Overlay } from "@/components/ui/Overlay";
import { EmptyState, ErrorNote } from "@/components/ui/bits";
import { PAGE_SIZE, type ProductFilters, type SortKey } from "@/lib/api/catalog";
import { nairaToKobo, titleCase } from "@/lib/format";
import { useActiveLocations, useCategories, useColours, useProducts } from "@/lib/queries";
import { Seo } from "@/lib/seo";
import { fetchPriority } from "@/lib/images";

const SORTS: [SortKey, string][] = [
  ["newest", "Newest"],
  ["popular", "Most popular"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
];

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

export default function Shop() {
  const { categorySlug } = useParams();
  const [params, setParams] = useSearchParams();
  const categories = useCategories();
  const category = categories.data?.find((c) => c.slug === categorySlug);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters: ProductFilters = useMemo(
    () => ({
      category: categorySlug,
      q: params.get("q") ?? undefined,
      colours: list(params.get("colour")),
      locations: list(params.get("from")),
      onSale: params.get("sale") === "1",
      minPrice: params.get("min") ? nairaToKobo(Number(params.get("min"))) : undefined,
      maxPrice: params.get("max") ? nairaToKobo(Number(params.get("max"))) : undefined,
      sort: (params.get("sort") as SortKey) || "newest",
      page: Number(params.get("page") ?? 1) || 1,
    }),
    [categorySlug, params],
  );
  const products = useProducts(filters);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: false });
  };
  const toggleIn = (key: string, value: string) => {
    const cur = list(params.get(key));
    update({ [key]: (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]).join(",") });
  };

  const total = products.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const title = category?.name ?? (filters.q ? `Search: “${filters.q}”` : "All fabrics");
  const activeCount =
    (filters.colours?.length ?? 0) + (filters.locations?.length ?? 0) + (filters.onSale ? 1 : 0) + (filters.minPrice != null || filters.maxPrice != null ? 1 : 0);

  const filterPanel = (
    <FilterPanel
      categorySlug={categorySlug}
      params={params}
      onToggle={toggleIn}
      onUpdate={update}
      onClear={() => setParams(new URLSearchParams(params.get("q") ? { q: params.get("q")! } : {}))}
    />
  );

  return (
    <>
      <Seo
        title={title}
        description={category?.description ?? "Shop premium lace, Ankara, chiffon, linen and men's fabrics by the yard."}
        path={categorySlug ? `/shop/${categorySlug}` : "/shop"}
        image={category?.banner_image_url}
      />
      {category?.banner_image_url && (
        <div className="relative h-44 overflow-hidden bg-cream-200 sm:h-64">
          <img src={category.banner_image_url} alt="" className="h-full w-full object-cover" {...fetchPriority(true)} />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/50 to-transparent" aria-hidden />
        </div>
      )}
      <div className="container-site py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <Link to="/" className="hover:text-ink">Home</Link> / <Link to="/shop" className="hover:text-ink">Shop</Link>
          {category && <> / <span aria-current="page">{category.name}</span></>}
        </nav>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-medium sm:text-5xl">{title}</h1>
            {category?.description && <p className="desc mt-2 max-w-xl text-lg">{category.description}</p>}
          </div>
          <p className="text-sm text-muted" aria-live="polite">{products.data ? `${total} fabric${total === 1 ? "" : "s"}` : " "}</p>
        </div>

        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
          <button className="chip shrink-0" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" /> Filters{activeCount > 0 && ` (${activeCount})`}
          </button>
          <SortSelect value={filters.sort!} onChange={(v) => update({ sort: v })} />
        </div>

        <div className="mt-6 lg:grid lg:grid-cols-[240px_1fr] lg:gap-10">
          <aside className="hidden lg:block" aria-label="Filters">{filterPanel}</aside>
          <div>
            <div className="mb-6 hidden items-center justify-end lg:flex">
              <SortSelect value={filters.sort!} onChange={(v) => update({ sort: v })} />
            </div>
            {products.isError && <ErrorNote>We couldn't load fabrics right now. Please refresh to try again.</ErrorNote>}
            {products.isLoading ? (
              <ProductGridSkeleton />
            ) : products.data && products.data.items.length > 0 ? (
              <div className={clsx(products.isFetching && "opacity-60 transition-opacity")}>
                <ProductGrid products={products.data.items} priorityCount={4} />
              </div>
            ) : (
              !products.isError && (
                <EmptyState title="No fabrics match" action={<Link to="/shop" className="btn-primary">Clear filters</Link>}>
                  Try another colour, price or location.
                </EmptyState>
              )
            )}
            {pages > 1 && <Pagination page={filters.page!} pages={pages} onPage={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
          </div>
        </div>
      </div>

      <Overlay
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        side="left"
        footer={<button className="btn-primary w-full" onClick={() => setFiltersOpen(false)}>Show {total} fabric{total === 1 ? "" : "s"}</button>}
      >
        <div className="p-5">{filterPanel}</div>
      </Overlay>
    </>
  );
}

function SortSelect({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-sm">
      <span className="text-muted">Sort</span>
      <select className="input min-h-[40px] w-auto rounded-full py-1.5 pr-8" value={value} onChange={(e) => onChange(e.target.value as SortKey)}>
        {SORTS.map(([k, l]) => (
          <option key={k} value={k}>{l}</option>
        ))}
      </select>
    </label>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0">
      <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function FilterPanel({
  categorySlug,
  params,
  onToggle,
  onUpdate,
  onClear,
}: {
  categorySlug?: string;
  params: URLSearchParams;
  onToggle: (key: string, value: string) => void;
  onUpdate: (patch: Record<string, string | null>) => void;
  onClear: () => void;
}) {
  const categories = useCategories();
  const locations = useActiveLocations();
  const colours = useColours();
  const sel = (k: string) => list(params.get(k));
  const [min, setMin] = useState(params.get("min") ?? "");
  const [max, setMax] = useState(params.get("max") ?? "");

  return (
    <div>
      <FilterGroup title="Category">
        <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start lg:gap-1">
          <Link to={{ pathname: "/shop", search: params.toString() }} className={clsx("chip lg:border-0 lg:px-0", !categorySlug && "chip-active lg:bg-transparent lg:font-semibold lg:text-ink")}>All</Link>
          {categories.data?.map((c) => (
            <Link key={c.id} to={{ pathname: `/shop/${c.slug}`, search: params.toString() }} className={clsx("chip lg:border-0 lg:px-0", categorySlug === c.slug && "chip-active lg:bg-transparent lg:font-semibold lg:text-ink lg:underline")}>
              {c.name}
            </Link>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Ships from">
        <div className="space-y-1">
          {locations.data?.map((l) => (
            <label key={l.id} className="flex min-h-[40px] cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-ink" checked={sel("from").includes(l.slug)} onChange={() => onToggle("from", l.slug)} />
              {l.name}
            </label>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Colour">
        <div className="flex flex-wrap gap-2">
          {colours.data?.map((c) => (
            <button key={c} type="button" aria-pressed={sel("colour").includes(c)} onClick={() => onToggle("colour", c)} className={clsx("chip", sel("colour").includes(c) && "chip-active")}>
              {titleCase(c)}
            </button>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Price per yard (₦)">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onUpdate({ min: min || null, max: max || null });
          }}
        >
          <label className="flex-1 text-xs text-muted">
            Min
            <input className="input mt-1" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} placeholder="0" />
          </label>
          <label className="flex-1 text-xs text-muted">
            Max
            <input className="input mt-1" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} placeholder="Any" />
          </label>
          <button className="btn-outline px-4">Go</button>
        </form>
      </FilterGroup>

      <FilterGroup title="Offers">
        <label className="flex min-h-[40px] cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-ink" checked={params.get("sale") === "1"} onChange={(e) => onUpdate({ sale: e.target.checked ? "1" : null })} />
          On sale
        </label>
      </FilterGroup>

      <button type="button" className="btn-ghost mt-4 text-sm" onClick={() => { setMin(""); setMax(""); onClear(); }}>
        <X className="h-4 w-4" /> Clear all filters
      </button>
    </div>
  );
}

function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="mt-12 flex items-center justify-center gap-1" aria-label="Pagination">
      <button className="btn-ghost h-11 w-11 px-0" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="h-5 w-5" />
      </button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <button className={clsx("h-11 min-w-11 rounded-full px-3 text-sm", n === page ? "bg-ink text-white" : "hover:bg-cream-200")} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>
            {n}
          </button>
        </span>
      ))}
      <button className="btn-ghost h-11 w-11 px-0" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight className="h-5 w-5" />
      </button>
    </nav>
  );
}
