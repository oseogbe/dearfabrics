import { Check, Info, MapPin, MessageCircle, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageSpinner } from "@/components/brand/Brand";
import { Gallery } from "@/components/product/Gallery";
import { UnitPrice } from "@/components/product/Price";
import { ProductGrid, saleLabel } from "@/components/product/ProductCard";
import { YardageSelector } from "@/components/product/YardageSelector";
import { Badge, Countdown, EmptyState, QuantityStepper } from "@/components/ui/bits";
import { formatNaira, whatsappLink } from "@/lib/format";
import { swatchFor } from "@/lib/images";
import { useAvailableStock, useProduct, useProducts, useSettings } from "@/lib/queries";
import { absoluteUrl, Seo } from "@/lib/seo";
import { siteUrl } from "@/lib/config";
import { useCart } from "@/store/cart";
import { lineTotal, lineTotalBeforeDiscount } from "@domain/pricing.ts";
import { availableAfterCart, isLowStock, maxQuantityFor } from "@domain/stock.ts";
import { isPerPiece, sortedYardages, unitPriceSuffix } from "@domain/yardage.ts";
import { estimateSummary } from "@domain/delivery.ts";

export default function ProductPage() {
  const { slug = "" } = useParams();
  const { data: p, isLoading } = useProduct(slug);
  const stock = useAvailableStock(p ? [p.id] : []);
  const settings = useSettings().data;
  const cart = useCart();
  const related = useProducts({ category: p?.category_slug, excludeId: p?.id, limit: 4, sort: "popular" });

  const rule = useMemo(() => (p ? { allowedYardages: p.allowed_yardages, pricingUnitYards: p.pricing_unit_yards } : null), [p]);
  const [yards, setYards] = useState(0);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const stockYards = stock.data?.[p?.id ?? ""] ?? p?.stock_yards ?? 0;
  const freeYards = p ? availableAfterCart(stockYards, cart.lines, p.id) : 0;

  // Pre-select the smallest length that stock can cover.
  useEffect(() => {
    if (!rule) return;
    const options = sortedYardages(rule);
    if (!options.includes(yards) || yards > freeYards) {
      setYards(options.find((y) => y <= freeYards) ?? options[0]);
    }
  }, [rule, freeYards, yards]);

  const maxQty = Math.max(1, Math.min(50, maxQuantityFor(freeYards, yards)));
  useEffect(() => setQty((q) => Math.min(q, maxQty)), [maxQty]);

  if (isLoading) return <PageSpinner />;
  if (!p || !rule) {
    return (
      <div className="container-site py-20">
        <EmptyState title="Fabric not found" action={<Link to="/shop" className="btn-primary">Browse fabrics</Link>}>
          It may have sold out or moved. Have a look at what's new.
        </EmptyState>
      </div>
    );
  }

  const smallest = sortedYardages(rule)[0];
  const soldOut = freeYards < smallest;
  const canAdd = !soldOut && yards > 0 && yards * qty <= freeYards;
  const price = yards ? lineTotal({ unitPrice: p.unit_price, discountPerUnit: p.discount_per_unit, yards, pricingUnitYards: p.pricing_unit_yards, quantity: qty }) : 0;
  const priceBefore = yards ? lineTotalBeforeDiscount({ unitPrice: p.unit_price, yards, pricingUnitYards: p.pricing_unit_yards, quantity: qty }) : 0;
  const cover = p.images[0] ?? null;
  const url = `${siteUrl}/product/${p.slug}`;
  const wa = whatsappLink(settings?.whatsapp_number, `Hello Dear Fabrics, I'm interested in ${p.name} (${url}).`);

  const cartLocations = new Set(cart.lines.map((l) => l.locationId));
  const addsShipment = cart.lines.length > 0 && !cartLocations.has(p.location_id);
  const baseFee = settings?.base_delivery_fee ?? 500000;

  const add = () => {
    if (!canAdd) return;
    cart.add({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      categoryName: p.category_name,
      imageUrl: cover?.variants?.["400"] ?? cover?.url ?? null,
      yards,
      quantity: qty,
      unitPrice: p.unit_price,
      pricingUnitYards: p.pricing_unit_yards,
      discountPerUnit: p.discount_per_unit,
      campaignName: p.campaign_name,
      locationId: p.location_id,
      locationName: p.location_name,
      locationSortOrder: p.location_sort_order,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2500);
    cart.open();
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description ?? undefined,
    image: p.images.map((i) => absoluteUrl(i.url)),
    sku: p.id,
    category: p.category_name,
    color: p.colours.join(", ") || undefined,
    material: p.material ?? undefined,
    brand: { "@type": "Brand", name: "Dear Fabrics" },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "NGN",
      price: (p.effective_unit_price / 100).toFixed(2),
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: (p.effective_unit_price / 100).toFixed(2),
        priceCurrency: "NGN",
        referenceQuantity: { "@type": "QuantitativeValue", value: p.pricing_unit_yards, unitCode: "YRD" },
      },
      availability: soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      ...(p.campaign_ends_at ? { priceValidUntil: p.campaign_ends_at.slice(0, 10) } : {}),
      seller: { "@type": "Organization", name: "Dear Fabrics" },
    },
  };

  const sale = saleLabel(p);

  return (
    <>
      <Seo title={p.name} description={(p.description ?? `${p.name}: ${p.category_name} fabric from Dear Fabrics.`).slice(0, 160)} image={cover?.url} path={`/product/${p.slug}`} type="product" jsonLd={jsonLd} />
      <div className="container-site pb-28 pt-4 sm:pt-8 lg:pb-12">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted">
          <Link to="/shop" className="hover:text-ink">Shop</Link> / <Link to={`/shop/${p.category_slug}`} className="hover:text-ink">{p.category_name}</Link> / <span aria-current="page">{p.name}</span>
        </nav>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
          <Gallery images={p.images} name={p.name} placeholderColor={swatchFor(p.colours)} />

          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/shop/${p.category_slug}`} className="eyebrow hover:underline">{p.category_name}</Link>
              {sale && <Badge>{sale} · {p.campaign_name}</Badge>}
            </div>
            <h1 className="item-name mt-2 text-4xl leading-tight sm:text-5xl">{p.name}</h1>
            <UnitPrice unitPrice={p.unit_price} effectiveUnitPrice={p.effective_unit_price} pricingUnitYards={p.pricing_unit_yards} size="lg" className="mt-4" />
            {p.campaign_ends_at && p.discount_per_unit > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Sale ends in</span> <Countdown endsAt={p.campaign_ends_at} compact className="text-xs" />
              </div>
            )}

            <p className="mt-4 flex items-center gap-2 text-sm">
              <MapPin className="h-4 w-4 text-amber-deep" aria-hidden />
              <span>
                Ships from <strong>{p.location_name}</strong>
                <span className="text-muted">
                  {" "}· {estimateSummary({ name: p.location_name, state: p.location_state }, {
                    sameCity: settings?.delivery_estimate_same_city ?? "1–2 days",
                    otherCity: settings?.delivery_estimate_other_city ?? "3–8 days",
                  })}
                </span>
              </span>
            </p>

            <div className="mt-6 space-y-5 border-t border-line pt-6">
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <p className="text-sm font-semibold" id="length-label">
                    Length {isPerPiece(rule) && <span className="font-normal text-muted">(sold in {p.pricing_unit_yards}-yard pieces)</span>}
                  </p>
                  {!soldOut && isLowStock(freeYards, p.low_stock_threshold) && <p className="text-sm font-medium text-amber-deep">Only {freeYards} yards left</p>}
                </div>
                <YardageSelector rule={rule} value={yards} onChange={setYards} availableYards={freeYards} />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <QuantityStepper value={qty} onChange={(v) => setQty(Math.max(1, Math.min(maxQty, v)))} max={maxQty} />
                <div aria-live="polite">
                  <p className="text-2xl font-semibold tabular-nums">{formatNaira(price)}</p>
                  {priceBefore > price && <s className="text-sm text-muted tabular-nums">{formatNaira(priceBefore)}</s>}
                  <p className="text-xs text-muted">
                    {qty} × {yards} yds {unitPriceSuffix(rule) === "/ yard" ? "" : `(${(yards / p.pricing_unit_yards) * qty} piece${(yards / p.pricing_unit_yards) * qty === 1 ? "" : "s"})`}
                  </p>
                </div>
              </div>

              {addsShipment && !soldOut && (
                <p className="flex gap-2 rounded-xl bg-cream px-3.5 py-3 text-sm text-muted">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  Ships from {p.location_name}. Adds a separate shipment (+{formatNaira(baseFee)} delivery).
                </p>
              )}

              <div className="hidden gap-3 sm:flex">
                <AddButton soldOut={soldOut} canAdd={canAdd} added={added} onAdd={add} />
                {wa && (
                  <a href={wa} target="_blank" rel="noreferrer" className="btn-outline h-12 flex-1">
                    <MessageCircle className="h-4 w-4" /> Ask on WhatsApp
                  </a>
                )}
              </div>
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" className="btn-outline w-full sm:hidden">
                  <MessageCircle className="h-4 w-4" /> Ask on WhatsApp
                </a>
              )}
            </div>

            {p.description && <p className="desc mt-8 text-lg">{p.description}</p>}

            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6 text-sm">
              {[
                ["Material", p.material],
                ["Width", p.width],
                ["Colour", p.colours.map((c) => c[0].toUpperCase() + c.slice(1)).join(", ")],
                ["Origin", p.origin],
                ["Care", p.care],
                ["Sold by", isPerPiece(rule) ? `${p.pricing_unit_yards}-yard piece` : "The yard (3–6 yds)"],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs uppercase tracking-wider text-muted">{k}</dt>
                    <dd className="mt-1">{v}</dd>
                  </div>
                ))}
            </dl>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted">
              <Truck className="h-4 w-4" aria-hidden /> {formatNaira(baseFee)} delivery per shipment. <Link to="/delivery-returns" className="underline">Delivery & returns</Link>
            </p>
          </div>
        </div>

        {related.data && related.data.items.length > 0 && (
          <section className="mt-20">
            <h2 className="mb-6 text-3xl font-medium">You may also like</h2>
            <ProductGrid products={related.data.items} />
          </section>
        )}
      </div>

      {/* Sticky add-to-cart bar (mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 pb-safe shadow-lift backdrop-blur sm:hidden">
        <div className="flex items-center gap-3 pb-3">
          <div className="min-w-0">
            <p className="text-lg font-semibold tabular-nums">{formatNaira(price)}</p>
            <p className="truncate text-xs text-muted">{qty} × {yards} yds · {p.location_name}</p>
          </div>
          <AddButton soldOut={soldOut} canAdd={canAdd} added={added} onAdd={add} />
        </div>
      </div>
    </>
  );
}

function AddButton({ soldOut, canAdd, added, onAdd }: { soldOut: boolean; canAdd: boolean; added: boolean; onAdd: () => void }) {
  return (
    <button type="button" className="btn-primary h-12 flex-1" disabled={!canAdd} onClick={onAdd}>
      {soldOut ? "Sold out" : added ? (<><Check className="h-4 w-4" /> Added</>) : "Add to cart"}
    </button>
  );
}
