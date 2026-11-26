import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PageSpinner } from "@/components/brand/Brand";
import { ErrorNote } from "@/components/ui/bits";
import { getCampaign, listAllCategories, listCampaigns, listProductsForPricing, reports, saveCampaign, uploadSiteImage } from "@/lib/api/admin";
import { formatNaira, fromLagosInput, koboToNaira, nairaToKobo, toLagosInput } from "@/lib/format";
import { standardiseImage } from "@/lib/images";
import type { Campaign, CampaignScope, DiscountType } from "@/lib/types";
import { campaignAppliesTo, discountPerUnit, resolveCampaign, type CampaignRule } from "@domain/campaigns.ts";
import { slugify } from "@domain/locations.ts";
import { Card, errMsg, Field, Money, PageHeader, Stat, Table, useToast } from "../ui";
import { ImagePick } from "./Categories";

const toRule = (c: Campaign): CampaignRule => ({
  id: c.id,
  priority: c.priority,
  discountType: c.discount_type,
  discountValue: c.discount_value,
  isActive: c.is_active,
  startsAt: c.starts_at,
  endsAt: c.ends_at,
  scope: c.scope,
  categoryIds: c.campaign_categories?.map((x) => x.category_id) ?? [],
  productIds: c.campaign_products?.map((x) => x.product_id) ?? [],
  excludedProductIds: c.campaign_excluded_products?.map((x) => x.product_id) ?? [],
});

export default function CampaignEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const copyFrom = params.get("from");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const sourceId = id ?? copyFrom ?? undefined;
  const source = useQuery({ queryKey: ["campaign", sourceId], queryFn: () => getCampaign(sourceId!), enabled: !!sourceId });
  const categories = useQuery({ queryKey: ["categories", "all"], queryFn: listAllCategories });
  const products = useQuery({ queryKey: ["products-pricing"], queryFn: listProductsForPricing });
  const all = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });
  const perf = useQuery({ queryKey: ["campaign-report", "all"], queryFn: () => reports.campaigns(), enabled: !!id });

  const now = new Date();
  const [f, setF] = useState({
    name: "",
    slug: "",
    description: "",
    starts: toLagosInput(now.toISOString()),
    ends: toLagosInput(new Date(now.getTime() + 7 * 86_400_000).toISOString()),
    discount_type: "percent" as DiscountType,
    value: "10",
    scope: "all" as CampaignScope,
    priority: "0",
    is_active: true,
    headline: "",
    cta_label: "",
    cta_link: "",
    banner: "",
    bannerMobile: "",
    categoryIds: [] as string[],
    productIds: [] as string[],
    excludedIds: [] as string[],
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    const c = source.data;
    if (!c) return;
    const r = toRule(c);
    setF({
      name: copyFrom ? `Copy of ${c.name}` : c.name,
      slug: copyFrom ? `${c.slug}-copy` : c.slug,
      description: c.description ?? "",
      starts: toLagosInput(c.starts_at),
      ends: toLagosInput(c.ends_at),
      discount_type: c.discount_type,
      value: c.discount_type === "percent" ? String(c.discount_value) : String(koboToNaira(c.discount_value)),
      scope: c.scope,
      priority: String(c.priority),
      is_active: copyFrom ? false : c.is_active,
      headline: c.headline ?? "",
      cta_label: c.cta_label ?? "",
      cta_link: copyFrom ? "" : c.cta_link ?? "",
      banner: c.banner_image_url ?? "",
      bannerMobile: c.banner_mobile_image_url ?? "",
      categoryIds: r.categoryIds ?? [],
      productIds: r.productIds ?? [],
      excludedIds: r.excludedProductIds ?? [],
    });
  }, [source.data, copyFrom]);

  const discountValue = f.discount_type === "percent" ? Number(f.value) : nairaToKobo(Number(f.value));
  const draft: CampaignRule = useMemo(() => ({
    id: id ?? "00000000-draft",
    priority: Number(f.priority) || 0,
    discountType: f.discount_type,
    discountValue,
    isActive: true,
    startsAt: f.starts ? fromLagosInput(f.starts) : new Date().toISOString(),
    endsAt: f.ends ? fromLagosInput(f.ends) : new Date().toISOString(),
    scope: f.scope,
    categoryIds: f.categoryIds,
    productIds: f.productIds,
    excludedProductIds: f.excludedIds,
  }), [id, f.priority, f.discount_type, discountValue, f.starts, f.ends, f.scope, f.categoryIds, f.productIds, f.excludedIds]);


  // Live preview: products this campaign covers, before/after, and whether another
  // higher-priority campaign would win at the campaign's start time.
  const preview = useMemo(() => {
    const others = (all.data ?? []).filter((c) => c.id !== id).map(toRule);
    const at = new Date(new Date(draft.startsAt).getTime() + 1000);
    return (products.data ?? [])
      .map((p) => ({ id: p.id, categoryId: p.category_id, unitPrice: p.unit_price, name: p.name }))
      .filter((p) => campaignAppliesTo(draft, p))
      .map((p) => {
        const d = discountPerUnit(p.unitPrice, draft.discountType, draft.discountValue);
        const winner = resolveCampaign(p, [...others, draft], at).campaign;
        return { ...p, after: p.unitPrice - d, wins: winner?.id === draft.id, winnerName: winner && winner.id !== draft.id ? all.data?.find((c) => c.id === winner.id)?.name : null };
      });
  }, [products.data, all.data, draft, id]);

  const upload = async (file: File, kind: "desktop" | "mobile") => {
    setBusy(true);
    try {
      const [v] = await standardiseImage(file, null, kind === "desktop" ? [1920] : [1080], kind === "desktop" ? 16 / 9 : 4 / 5);
      const url = await uploadSiteImage("campaigns", v.blob, `${f.slug || "campaign"}-${kind}`);
      set(kind === "desktop" ? "banner" : "bannerMobile", url);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setError(null);
    if (!f.name.trim()) return setError("Enter a name.");
    if (!f.starts || !f.ends || fromLagosInput(f.ends) <= fromLagosInput(f.starts)) return setError("The end must be after the start.");
    if (!(discountValue > 0)) return setError("Enter a discount.");
    if (f.discount_type === "percent" && discountValue > 100) return setError("Percent can't exceed 100.");
    if (f.scope === "categories" && f.categoryIds.length === 0) return setError("Choose at least one category.");
    if (f.scope === "products" && f.productIds.length === 0) return setError("Choose at least one product.");
    setBusy(true);
    try {
      const slug = f.slug || slugify(f.name);
      const saved = await saveCampaign({
        id,
        name: f.name.trim(),
        slug,
        description: f.description || null,
        starts_at: fromLagosInput(f.starts),
        ends_at: fromLagosInput(f.ends),
        discount_type: f.discount_type,
        discount_value: Math.round(discountValue),
        scope: f.scope,
        priority: Number(f.priority) || 0,
        is_active: f.is_active,
        headline: f.headline || null,
        cta_label: f.cta_label || null,
        cta_link: f.cta_link || `/sale/${slug}`,
        banner_image_url: f.banner || null,
        banner_mobile_image_url: f.bannerMobile || null,
        productIds: f.productIds,
        categoryIds: f.categoryIds,
        excludedProductIds: f.excludedIds,
      });
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast.show("Campaign saved");
      if (!id) navigate(`/admin/campaigns/${saved.id}`, { replace: true });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (sourceId && source.isLoading) return <PageSpinner />;
  const p = perf.data?.find((x) => x.campaign_id === id);
  const toggle = (k: "categoryIds" | "productIds" | "excludedIds", v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);

  return (
    <div className="max-w-5xl space-y-5">
      <Link to="/admin/campaigns" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Campaigns</Link>
      <PageHeader title={id ? f.name || "Campaign" : copyFrom ? "Duplicate campaign" : "New campaign"} subtitle="Times are Africa/Lagos." />

      {id && (
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Orders" value={p?.orders ?? 0} />
          <Stat label="Revenue" value={formatNaira(Number(p?.revenue ?? 0))} />
          <Stat label="Discount given" value={formatNaira(Number(p?.discount_given ?? 0))} />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Campaign">
          <div className="grid gap-4">
            <Field label="Name" htmlFor="cp-name"><input id="cp-name" className="input" value={f.name} onChange={(e) => { set("name", e.target.value); if (!id) set("slug", slugify(e.target.value)); }} /></Field>
            <Field label="Slug" htmlFor="cp-slug" hint={`Landing page: /sale/${f.slug}`}><input id="cp-slug" className="input" value={f.slug} onChange={(e) => set("slug", e.target.value)} /></Field>
            <Field label="Description (optional)" htmlFor="cp-desc"><textarea id="cp-desc" rows={2} className="input" value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Starts (Lagos time)" htmlFor="cp-start"><input id="cp-start" type="datetime-local" className="input" value={f.starts} onChange={(e) => set("starts", e.target.value)} /></Field>
              <Field label="Ends (Lagos time)" htmlFor="cp-end"><input id="cp-end" type="datetime-local" className="input" value={f.ends} onChange={(e) => set("ends", e.target.value)} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Discount type" htmlFor="cp-type">
                <select id="cp-type" className="input" value={f.discount_type} onChange={(e) => set("discount_type", e.target.value as DiscountType)}>
                  <option value="percent">Percent off</option>
                  <option value="fixed">₦ off per unit</option>
                </select>
              </Field>
              <Field label={f.discount_type === "percent" ? "Percent" : "₦ per yard / piece"} htmlFor="cp-val"><input id="cp-val" className="input" inputMode="decimal" value={f.value} onChange={(e) => set("value", e.target.value)} /></Field>
              <Field label="Priority" htmlFor="cp-pri" hint="Higher wins"><input id="cp-pri" className="input" inputMode="numeric" value={f.priority} onChange={(e) => set("priority", e.target.value)} /></Field>
            </div>
            {f.discount_type === "fixed" && <p className="text-xs text-muted">Fixed discounts apply per pricing unit: per yard, or per 6-yard piece for Ankara. Prices never go below ₦0.</p>}
            <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={f.is_active} onChange={(e) => set("is_active", e.target.checked)} /> Active (turn off to disable without deleting)</label>
          </div>
        </Card>

        <Card title="Applies to">
          <div className="grid gap-4">
            <div className="flex gap-2" role="radiogroup" aria-label="Scope">
              {(["all", "categories", "products"] as CampaignScope[]).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={f.scope === s} onClick={() => set("scope", s)} className={`chip ${f.scope === s ? "chip-active" : ""}`}>{s === "all" ? "Whole store" : s === "categories" ? "Categories" : "Products"}</button>
              ))}
            </div>
            {f.scope === "categories" && (
              <div className="flex flex-wrap gap-2">
                {categories.data?.map((c) => <button key={c.id} type="button" aria-pressed={f.categoryIds.includes(c.id)} onClick={() => toggle("categoryIds", c.id)} className={`chip ${f.categoryIds.includes(c.id) ? "chip-active" : ""}`}>{c.name}</button>)}
              </div>
            )}
            {f.scope === "products" && (
              <ProductPicker products={products.data ?? []} selected={f.productIds} onToggle={(pid) => toggle("productIds", pid)} />
            )}
            {f.scope !== "products" && (
              <details>
                <summary className="cursor-pointer text-sm text-muted">Exclude products ({f.excludedIds.length})</summary>
                <div className="mt-2"><ProductPicker products={products.data ?? []} selected={f.excludedIds} onToggle={(pid) => toggle("excludedIds", pid)} /></div>
              </details>
            )}
          </div>
        </Card>
      </div>

      <Card title="Banner (optional)">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid gap-4">
            <Field label="Headline" htmlFor="cp-h"><input id="cp-h" className="input" value={f.headline} onChange={(e) => set("headline", e.target.value)} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Button label" htmlFor="cp-cta"><input id="cp-cta" className="input" value={f.cta_label} onChange={(e) => set("cta_label", e.target.value)} placeholder="Shop the sale" /></Field>
              <Field label="Button link" htmlFor="cp-link"><input id="cp-link" className="input" value={f.cta_link} onChange={(e) => set("cta_link", e.target.value)} placeholder={`/sale/${f.slug}`} /></Field>
            </div>
          </div>
          <div className="grid grid-cols-[2fr_1fr] gap-3">
            <ImagePick label="Desktop (16:9)" url={f.banner} onFile={(file) => upload(file, "desktop")} ratio="aspect-video" />
            <ImagePick label="Mobile (4:5)" url={f.bannerMobile} onFile={(file) => upload(file, "mobile")} ratio="aspect-[4/5]" />
          </div>
        </div>
      </Card>

      <Card title={`Live preview: ${preview.length} product(s) affected`}>
        <Table>
          <thead><tr><th>Product</th><th className="text-right">Before</th><th className="text-right">After</th><th>Note</th></tr></thead>
          <tbody>
            {preview.slice(0, 200).map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td className="text-right"><s className="text-muted"><Money k={r.unitPrice} /></s></td>
                <td className="text-right font-semibold"><Money k={r.after} /></td>
                <td className="text-xs text-muted">{r.wins ? "" : `“${r.winnerName}” has higher priority`}</td>
              </tr>
            ))}
            {preview.length === 0 && <tr><td colSpan={4} className="text-muted">No products in scope yet.</td></tr>}
          </tbody>
        </Table>
        <p className="mt-2 text-xs text-muted">Prices are per pricing unit (per yard, or per 6-yard piece). No stacking: if campaigns overlap, the highest priority wins, then the biggest discount.</p>
      </Card>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="sticky bottom-16 z-10 flex justify-end gap-2 lg:bottom-4">
        <Link to="/admin/campaigns" className="btn-ghost bg-white">Cancel</Link>
        <button className="btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save campaign"}</button>
      </div>
      {toast.node}
    </div>
  );
}

function ProductPicker({ products, selected, onToggle }: { products: { id: string; name: string }[]; selected: string[]; onToggle: (id: string) => void }) {
  const [q, setQ] = useState("");
  const list = products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <input className="input mb-2" type="search" placeholder="Filter products…" aria-label="Filter products" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="max-h-60 overflow-y-auto rounded-xl border border-line">
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2 px-3 text-sm hover:bg-cream">
              <input type="checkbox" className="h-4 w-4 accent-ink" checked={selected.includes(p.id)} onChange={() => onToggle(p.id)} /> {p.name}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
