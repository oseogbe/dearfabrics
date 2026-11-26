import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { bulkUpdateProducts, listAdminProducts, listAllCategories, listLocations } from "@/lib/api/admin";
import { bestSrc } from "@/lib/images";
import type { ProductStatus } from "@/lib/types";
import { unitPriceSuffix } from "@domain/yardage.ts";
import { errMsg, Money, PageHeader, Pill, useToast } from "../ui";

export default function Products() {
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const f = {
    q: params.get("q") ?? "",
    status: (params.get("status") ?? "") as ProductStatus | "",
    categoryId: params.get("category") ?? "",
    locationId: params.get("location") ?? "",
    lowStock: params.get("low") === "1",
  };
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };
  const products = useQuery({ queryKey: ["admin-products", f], queryFn: () => listAdminProducts(f) });
  const categories = useQuery({ queryKey: ["categories", "all"], queryFn: listAllCategories });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const bulk = useMutation({
    mutationFn: (patch: Parameters<typeof bulkUpdateProducts>[1]) => bulkUpdateProducts([...selected], patch),
    onSuccess: () => {
      toast.show(`Updated ${selected.size} product(s)`);
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (e) => toast.show(errMsg(e), true),
  });

  const rows = products.data ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div>
      <PageHeader title="Products" subtitle={`${rows.length} shown`} actions={<Link to="/admin/products/new" className="btn-primary"><Plus className="h-4 w-4" /> New product</Link>} />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input" type="search" placeholder="Search name…" aria-label="Search products" defaultValue={f.q} onChange={(e) => set("q", e.target.value)} />
        <select className="input" aria-label="Status" value={f.status} onChange={(e) => set("status", e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select className="input" aria-label="Category" value={f.categoryId} onChange={(e) => set("category", e.target.value)}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input" aria-label="Location" value={f.locationId} onChange={(e) => set("location", e.target.value)}>
          <option value="">All locations</option>
          {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}{!l.is_active && " (inactive)"}</option>)}
        </select>
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-ink" checked={f.lowStock} onChange={(e) => set("low", e.target.checked ? "1" : "")} /> Low stock only
        </label>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-ink p-2.5 text-sm text-white lg:top-2">
          <span className="px-2 font-medium">{selected.size} selected</span>
          <button className="btn h-9 min-h-0 bg-white/10 px-3 text-white hover:bg-white/20" onClick={() => bulk.mutate({ status: "active" })}>Activate</button>
          <button className="btn h-9 min-h-0 bg-white/10 px-3 text-white hover:bg-white/20" onClick={() => bulk.mutate({ status: "draft" })}>Deactivate</button>
          <button className="btn h-9 min-h-0 bg-white/10 px-3 text-white hover:bg-white/20" onClick={() => bulk.mutate({ status: "archived" })}>Archive</button>
          <select className="h-9 rounded-full bg-white/10 px-3 text-white" aria-label="Change category" value="" onChange={(e) => e.target.value && bulk.mutate({ category_id: e.target.value })}>
            <option value="">Change category…</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id} className="text-ink">{c.name}</option>)}
          </select>
          <select className="h-9 rounded-full bg-white/10 px-3 text-white" aria-label="Change location" value="" onChange={(e) => e.target.value && bulk.mutate({ location_id: e.target.value })}>
            <option value="">Change location…</option>
            {locations.data?.filter((l) => l.is_active).map((l) => <option key={l.id} value={l.id} className="text-ink">{l.name}</option>)}
          </select>
          <button className="ml-auto px-2 underline" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      <div className="overflow-hidden rounded-card border border-line bg-white">
        <div className="flex items-center gap-3 border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <input type="checkbox" className="h-5 w-5 accent-ink" aria-label="Select all" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} />
          <span className="flex-1">Product</span>
          <span className="hidden w-28 text-right sm:block">Price</span>
          <span className="hidden w-24 text-right sm:block">Stock</span>
          <span className="w-20 text-right">Status</span>
        </div>
        <ul className="divide-y divide-line">
          {products.isLoading && <li className="p-4 text-sm text-muted">Loading…</li>}
          {rows.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <input type="checkbox" className="h-5 w-5 accent-ink" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
              <Link to={`/admin/products/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                {p.cover_image ? <img src={bestSrc(p.cover_image, 400)} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-11 shrink-0 rounded-lg bg-cream-200" />}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted">{p.category_name} · {p.location_name}</span>
                  <span className="block text-xs sm:hidden"><Money k={p.unit_price} /> {unitPriceSuffix({ pricingUnitYards: p.pricing_unit_yards })} · {p.stock_yards} yds</span>
                </span>
              </Link>
              <span className="hidden w-28 text-right text-sm sm:block"><Money k={p.unit_price} /><span className="block text-xs text-muted">{unitPriceSuffix({ pricingUnitYards: p.pricing_unit_yards })}</span></span>
              <span className={`hidden w-24 text-right text-sm sm:block ${p.stock_yards <= p.low_stock_threshold ? "font-semibold text-amber-deep" : ""}`}>{p.stock_yards} yds</span>
              <span className="w-20 text-right"><Pill t={p.status === "active" ? "green" : p.status === "draft" ? "amber" : "muted"}>{p.status}</Pill></span>
            </li>
          ))}
          {!products.isLoading && rows.length === 0 && <li className="p-6 text-center text-sm text-muted">No products match.</li>}
        </ul>
      </div>
      {toast.node}
    </div>
  );
}
