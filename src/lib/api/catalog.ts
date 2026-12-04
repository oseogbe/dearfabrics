// Storefront catalogue reads. The ONLY module the shop pages use to talk to the backend.
import { db } from "../publicClient";
import { unwrap } from "./errors";
import type { Category, HomeSlide, Location, ProductDetail, ProductImage, Settings, SiteImage, SiteImageKey, StorefrontProduct } from "../types";

export const PAGE_SIZE = 12;

export type SortKey = "newest" | "price_asc" | "price_desc" | "popular";

export interface ProductFilters {
  category?: string; // slug
  colours?: string[];
  minPrice?: number; // kobo per yard
  maxPrice?: number;
  onSale?: boolean;
  locations?: string[]; // location slugs ("Ships from")
  q?: string;
  sort?: SortKey;
  page?: number; // 1-based
  campaignSlug?: string;
  featured?: boolean;
  limit?: number;
  excludeId?: string;
}

export async function listCategories(): Promise<Category[]> {
  return unwrap(await db.from("categories").select("*").eq("is_active", true).order("sort_order").order("name"));
}

export async function listActiveLocations(): Promise<Location[]> {
  return unwrap(await db.from("locations").select("*").eq("is_active", true).order("sort_order").order("name"));
}

export async function getSettings(): Promise<Settings> {
  return unwrap(await db.from("settings").select("*").eq("id", 1).single());
}

function escapeLike(s: string) {
  return s.replace(/[%_,()]/g, " ").trim();
}

export async function listProducts(f: ProductFilters = {}): Promise<{ items: StorefrontProduct[]; total: number }> {
  const limit = f.limit ?? PAGE_SIZE;
  const page = Math.max(1, f.page ?? 1);
  let q = db.from("storefront_products").select("*", { count: "exact" }).eq("status", "active");
  if (f.category) q = q.eq("category_slug", f.category);
  if (f.colours?.length) q = q.overlaps("colours", f.colours);
  if (f.minPrice != null) q = q.gte("effective_price_per_yard", f.minPrice);
  if (f.maxPrice != null) q = q.lte("effective_price_per_yard", f.maxPrice);
  if (f.onSale) q = q.eq("on_sale", true);
  if (f.locations?.length) q = q.in("location_slug", f.locations);
  if (f.campaignSlug) q = q.eq("campaign_slug", f.campaignSlug);
  if (f.featured) q = q.eq("featured", true);
  if (f.excludeId) q = q.neq("id", f.excludeId);
  if (f.q) {
    const term = escapeLike(f.q);
    if (term) q = q.or(`name.ilike.%${term}%,description.ilike.%${term}%,category_name.ilike.%${term}%`);
  }
  switch (f.sort ?? "newest") {
    case "price_asc":
      q = q.order("effective_price_per_yard", { ascending: true });
      break;
    case "price_desc":
      q = q.order("effective_price_per_yard", { ascending: false });
      break;
    case "popular":
      q = q.order("sold_yards", { ascending: false });
      break;
    default:
      q = q.order("created_at", { ascending: false });
  }
  q = q.order("id").range((page - 1) * limit, page * limit - 1);
  const res = await q;
  const items = unwrap(res) as StorefrontProduct[];
  return { items, total: res.count ?? items.length };
}

/** Distinct colours across active products (for the filter). */
export async function listColours(): Promise<string[]> {
  const rows = unwrap(await db.from("storefront_products").select("colours").eq("status", "active")) as { colours: string[] }[];
  return [...new Set(rows.flatMap((r) => r.colours))].sort();
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  const row = unwrap(await db.from("storefront_products").select("*").eq("slug", slug).maybeSingle()) as StorefrontProduct | null;
  if (!row) return null;
  const [details, images] = await Promise.all([
    db.from("products").select("material, width, care, origin").eq("id", row.id).single(),
    db.from("product_images").select("*").eq("product_id", row.id).order("is_cover", { ascending: false }).order("sort_order"),
  ]);
  return { ...row, ...unwrap(details), images: unwrap(images) as ProductImage[] };
}

/** Live stock (minus reservations held by unpaid orders). */
export async function getAvailableStock(ids: string[]): Promise<Record<string, number>> {
  if (ids.length === 0) return {};
  const rows = unwrap(await db.rpc("get_available_stock", { p_ids: ids })) as { product_id: string; available_yards: number }[];
  return Object.fromEntries(rows.map((r) => [r.product_id, r.available_yards]));
}

/** Current prices for cart lines (re-priced every visit; the server re-prices again at checkout). */
export async function getCartProducts(ids: string[]): Promise<StorefrontProduct[]> {
  if (ids.length === 0) return [];
  return unwrap(await db.from("storefront_products").select("*").in("id", ids)) as StorefrontProduct[];
}

export async function subscribeNewsletter(email: string): Promise<void> {
  const { error } = await db.from("newsletter_subscribers").insert({ email: email.trim().toLowerCase() });
  if (error && error.code !== "23505") throw new Error("We couldn't subscribe you. Please try again.");
}

/** Active hero slides, in order (Admin → Homepage). */
export async function listHomeSlides(): Promise<HomeSlide[]> {
  return unwrap(await db.from("home_slides").select("*").eq("is_active", true).order("sort_order")) as HomeSlide[];
}

/** Editorial images keyed by slot (home story collage, About hero). */
export async function getSiteImages(): Promise<Partial<Record<SiteImageKey, SiteImage>>> {
  const rows = unwrap(await db.from("site_images").select("*")) as SiteImage[];
  return Object.fromEntries(rows.map((r) => [r.key, r]));
}
