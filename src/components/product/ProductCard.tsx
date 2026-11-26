import { MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Img } from "../ui/Img";
import { Badge } from "../ui/bits";
import { UnitPrice } from "./Price";
import { swatchFor } from "@/lib/images";
import { stockState } from "@domain/stock.ts";
import type { StorefrontProduct } from "@/lib/types";

export function saleLabel(p: Pick<StorefrontProduct, "unit_price" | "discount_per_unit">) {
  if (p.discount_per_unit <= 0 || p.unit_price <= 0) return null;
  return `−${Math.round((p.discount_per_unit / p.unit_price) * 100)}%`;
}

export function ProductCard({ product: p, priority }: { product: StorefrontProduct; priority?: boolean }) {
  const smallest = Math.min(...p.allowed_yardages);
  const state = stockState(p.stock_yards, p.low_stock_threshold, smallest);
  const sale = saleLabel(p);
  return (
    <article className="group relative">
      <Link to={`/product/${p.slug}`} className="block rounded-card focus-visible:outline-offset-4">
        <div className="relative overflow-hidden rounded-card">
          <Img
            image={p.cover_image}
            alt={p.cover_image?.alt ?? p.name}
            ratio="4/5"
            sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, 50vw"
            placeholderColor={swatchFor(p.colours)}
            priority={priority}
            preferredWidth={400}
            className="transition-transform duration-700 group-hover:scale-[1.03]"
          />
          <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
            {sale && <Badge tone="amber">{sale}</Badge>}
            {state === "out" && <Badge tone="ink">Sold out</Badge>}
          </div>
        </div>
        <div className="mt-3 space-y-1 px-0.5">
          <h3 className="item-name line-clamp-2 text-[19px] leading-snug">{p.name}</h3>
          <UnitPrice unitPrice={p.unit_price} effectiveUnitPrice={p.effective_unit_price} pricingUnitYards={p.pricing_unit_yards} from size="sm" />
          <p className="flex items-center gap-1 text-xs text-muted">
            <MapPin className="h-3.5 w-3.5" aria-hidden /> Ships from {p.location_name}
            {state === "low" && <span className="ml-1 font-medium text-amber-deep">· Low stock</span>}
          </p>
        </div>
      </Link>
    </article>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[4/5]" />
          <div className="skeleton mt-3 h-4 w-3/4" />
          <div className="skeleton mt-2 h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ProductGrid({ products, priorityCount = 0 }: { products: StorefrontProduct[]; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < priorityCount} />
      ))}
    </div>
  );
}
