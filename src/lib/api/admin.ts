// Admin data layer. All writes respect RLS; order/payment changes go through RPCs that
// check the caller's role inside Postgres.
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "../supabase";
import { ApiError, toApiError, unwrap } from "./errors";
import type { EncodedVariant } from "../images";
import type {
  Campaign,
  Category,
  HomeSlide,
  Location,
  Order,
  OrderEvent,
  OrderItem,
  Product,
  ProductImage,
  ProductStatus,
  Profile,
  Settings,
  SiteImage,
  SiteImageKey,
  Shipment,
  ShipmentStatus,
  StorefrontProduct,
} from "../types";
import type { LocationUsage } from "@domain/locations.ts";

// ── auth ────────────────────────────────────────────────────────────────────
export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new ApiError(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
}
export async function signOut() {
  await supabase.auth.signOut();
}
export async function getMyProfile(): Promise<Profile | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  return unwrap(await supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle()) as Profile | null;
}
export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin/login` });
  if (error) throw toApiError(error);
}
export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toApiError(error);
}

// ── locations ───────────────────────────────────────────────────────────────
export async function listLocations(): Promise<Location[]> {
  return unwrap(await supabase.from("locations").select("*").order("sort_order").order("name"));
}
export async function upsertLocation(l: Partial<Location> & { name: string; slug: string; state: string }): Promise<Location> {
  const { id, created_at: _c, updated_at: _u, ...rest } = l;
  const q = id ? supabase.from("locations").update(rest).eq("id", id).select().single() : supabase.from("locations").insert(rest).select().single();
  return unwrap(await q) as Location;
}
export async function setLocationActive(id: string, is_active: boolean) {
  unwrap(await supabase.from("locations").update({ is_active }).eq("id", id).select());
}
export async function deleteLocation(id: string) {
  unwrap(await supabase.from("locations").delete().eq("id", id).select());
}
export async function reorderLocations(ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from("locations").update({ sort_order: i + 1 }).eq("id", id)));
}
export async function getLocationUsage(id: string): Promise<LocationUsage & { activeLocationCount: number }> {
  return unwrap(await supabase.rpc("admin_location_usage", { p_location_id: id }));
}
export async function moveLocationProducts(from: string, to: string): Promise<number> {
  return unwrap(await supabase.rpc("admin_move_location_products", { p_from: from, p_to: to, p_include_archived: false })) as number;
}
export async function archiveLocationProducts(id: string): Promise<number> {
  return unwrap(await supabase.rpc("admin_archive_location_products", { p_location_id: id })) as number;
}

// ── categories ──────────────────────────────────────────────────────────────
export async function listAllCategories(): Promise<Category[]> {
  return unwrap(await supabase.from("categories").select("*").order("sort_order").order("name"));
}
export async function upsertCategory(c: Partial<Category> & { name: string; slug: string }): Promise<Category> {
  const { id, ...rest } = c;
  const q = id ? supabase.from("categories").update(rest).eq("id", id).select().single() : supabase.from("categories").insert(rest).select().single();
  return unwrap(await q) as Category;
}
export async function reorderCategories(ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from("categories").update({ sort_order: i + 1 }).eq("id", id)));
}

// ── products ────────────────────────────────────────────────────────────────
export interface AdminProductFilters {
  q?: string;
  status?: ProductStatus | "";
  categoryId?: string;
  locationId?: string;
  lowStock?: boolean;
}
export async function listAdminProducts(f: AdminProductFilters = {}): Promise<StorefrontProduct[]> {
  let q = supabase.from("storefront_products").select("*").order("created_at", { ascending: false });
  if (f.q) q = q.ilike("name", `%${f.q.replace(/[%_]/g, "")}%`);
  if (f.status) q = q.eq("status", f.status);
  if (f.categoryId) q = q.eq("category_id", f.categoryId);
  if (f.locationId) q = q.eq("location_id", f.locationId);
  const rows = unwrap(await q) as StorefrontProduct[];
  return f.lowStock ? rows.filter((p) => p.stock_yards <= p.low_stock_threshold) : rows;
}
export async function getAdminProduct(id: string): Promise<Product & { images: ProductImage[] }> {
  const p = unwrap(await supabase.from("products").select("*").eq("id", id).single()) as Product;
  const images = unwrap(await supabase.from("product_images").select("*").eq("product_id", id).order("sort_order")) as ProductImage[];
  return { ...p, images };
}
export type ProductInput = Omit<Product, "id" | "created_at" | "updated_at" | "sold_yards" | "sell_by"> & { id?: string };
export async function saveProduct(p: ProductInput): Promise<Product> {
  const { id, ...rest } = p;
  const q = id ? supabase.from("products").update(rest).eq("id", id).select().single() : supabase.from("products").insert(rest).select().single();
  return unwrap(await q) as Product;
}
export async function bulkUpdateProducts(ids: string[], patch: Partial<Pick<Product, "status" | "category_id" | "location_id">>) {
  unwrap(await supabase.from("products").update(patch).in("id", ids).select("id"));
}

// ── images ──────────────────────────────────────────────────────────────────
export async function uploadProductImage(productId: string, variants: EncodedVariant[], alt: string, sortOrder: number, opts: { enhanced?: boolean } = {}): Promise<ProductImage> {
  const base = `products/${productId}/${crypto.randomUUID()}`;
  const urls: Record<string, string> = {};
  for (const v of variants) {
    const path = `${base}-${v.width}.webp`;
    const { error } = await supabase.storage.from("media").upload(path, v.blob, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    if (error) throw new ApiError(`Upload failed: ${error.message}`);
    urls[String(v.width)] = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
  }
  const largest = variants[variants.length - 1];
  return unwrap(
    await supabase
      .from("product_images")
      .insert({
        product_id: productId,
        url: urls[String(largest.width)],
        variants: urls,
        storage_path: base,
        alt,
        width: largest.width,
        height: largest.height,
        sort_order: sortOrder,
        is_cover: sortOrder === 0,
        is_enhanced: opts.enhanced ?? false,
      })
      .select()
      .single(),
  ) as ProductImage;
}
export async function uploadSiteImage(folder: "categories" | "campaigns", blob: Blob, name: string): Promise<string> {
  const path = `${folder}/${crypto.randomUUID()}-${name}.webp`;
  const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw new ApiError(`Upload failed: ${error.message}`);
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}
/** Upload resized variants under `<folder>/<uuid>-<width>.webp`. Returns width → public URL and the shared prefix. */
export async function uploadVariants(folder: "home", variants: EncodedVariant[]): Promise<{ urls: Record<string, string>; storagePath: string }> {
  const base = `${folder}/${crypto.randomUUID()}`;
  const urls: Record<string, string> = {};
  for (const v of variants) {
    const path = `${base}-${v.width}.webp`;
    const { error } = await supabase.storage.from("media").upload(path, v.blob, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    if (error) throw new ApiError(`Upload failed: ${error.message}`);
    urls[String(v.width)] = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
  }
  return { urls, storagePath: base };
}

/** Delete uploaded variants (no-op for the built-in files in public/, which have no storage path). */
export async function removeVariants(storagePath: string | null | undefined, variants: Record<string, string>) {
  if (!storagePath) return;
  const paths = Object.keys(variants).map((w) => `${storagePath}-${w}.webp`);
  if (paths.length) await supabase.storage.from("media").remove(paths);
}

// ── homepage ────────────────────────────────────────────────────────────────
export async function listAllHomeSlides(): Promise<HomeSlide[]> {
  return unwrap(await supabase.from("home_slides").select("*").order("sort_order")) as HomeSlide[];
}
export type HomeSlideInput = Omit<HomeSlide, "id"> & { id?: string };
export async function saveHomeSlide(input: HomeSlideInput): Promise<HomeSlide> {
  const { id, ...rest } = input;
  const q = id ? supabase.from("home_slides").update(rest).eq("id", id).select().single() : supabase.from("home_slides").insert(rest).select().single();
  return unwrap(await q) as HomeSlide;
}
export async function setHomeSlideActive(id: string, isActive: boolean) {
  unwrap(await supabase.from("home_slides").update({ is_active: isActive }).eq("id", id).select("id"));
}
export async function reorderHomeSlides(ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from("home_slides").update({ sort_order: i + 1 }).eq("id", id)));
}
export async function deleteHomeSlide(slide: HomeSlide) {
  unwrap(await supabase.from("home_slides").delete().eq("id", slide.id).select("id"));
  await removeVariants(slide.desktop_storage_path, slide.desktop_variants);
  await removeVariants(slide.mobile_storage_path, slide.mobile_variants);
}
export async function listSiteImagesAdmin(): Promise<SiteImage[]> {
  return unwrap(await supabase.from("site_images").select("*")) as SiteImage[];
}
export async function updateSiteImage(key: SiteImageKey, patch: Partial<Pick<SiteImage, "url" | "variants" | "alt" | "storage_path">>) {
  unwrap(await supabase.from("site_images").update(patch).eq("key", key).select("key"));
}

export async function saveImageOrder(images: Pick<ProductImage, "id">[], coverId: string) {
  // clear cover first (unique partial index), then write order + cover
  const productImages = images.map((i) => i.id);
  await supabase.from("product_images").update({ is_cover: false }).in("id", productImages);
  await Promise.all(images.map((img, i) => supabase.from("product_images").update({ sort_order: i, is_cover: img.id === coverId }).eq("id", img.id)));
}
export async function updateImageAlt(id: string, alt: string) {
  unwrap(await supabase.from("product_images").update({ alt }).eq("id", id).select("id"));
}
export async function deleteProductImage(img: ProductImage) {
  if (img.storage_path) {
    const paths = Object.keys(img.variants ?? {}).map((w) => `${img.storage_path}-${w}.webp`);
    await supabase.storage.from("media").remove(paths);
  }
  unwrap(await supabase.from("product_images").delete().eq("id", img.id).select("id"));
}

// ── orders ──────────────────────────────────────────────────────────────────
export interface OrderFilters {
  status?: string;
  q?: string;
  from?: string;
  to?: string;
  locationId?: string;
  limit?: number;
}
export type OrderRow = Order & { shipments: Pick<Shipment, "id" | "location_id" | "location_name" | "status" | "sequence">[] };
export async function listOrders(f: OrderFilters = {}): Promise<OrderRow[]> {
  const shipmentSel = f.locationId ? "shipments!inner(id, location_id, location_name, status, sequence)" : "shipments(id, location_id, location_name, status, sequence)";
  let q = supabase.from("orders").select(`*, ${shipmentSel}`).order("created_at", { ascending: false }).limit(f.limit ?? 200);
  if (f.status) q = q.eq("payment_status", f.status);
  if (f.from) q = q.gte("created_at", f.from);
  if (f.to) q = q.lt("created_at", f.to);
  if (f.locationId) q = q.eq("shipments.location_id", f.locationId);
  if (f.q) {
    const t = f.q.replace(/[%_,()]/g, " ").trim();
    if (t) q = q.or(`order_number.ilike.%${t}%,customer_name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%`);
  }
  return unwrap(await q) as OrderRow[];
}
export interface OrderDetail {
  order: Order;
  shipments: Shipment[];
  items: OrderItem[];
  events: OrderEvent[];
}
export async function getOrderDetail(id: string): Promise<OrderDetail> {
  const [order, shipments, items, events] = await Promise.all([
    supabase.from("orders").select("*").eq("id", id).single(),
    supabase.from("shipments").select("*").eq("order_id", id).order("sequence"),
    supabase.from("order_items").select("*").eq("order_id", id).order("created_at"),
    supabase.from("order_events").select("*").eq("order_id", id).order("created_at"),
  ]);
  return { order: unwrap(order), shipments: unwrap(shipments), items: unwrap(items), events: unwrap(events) } as OrderDetail;
}
export type ShipmentQueueRow = Shipment & { order: Pick<Order, "id" | "order_number" | "customer_name" | "phone" | "address_city" | "address_state" | "paid_at" | "payment_status">; order_items: Pick<OrderItem, "product_name" | "yards" | "quantity">[] };
/** Paid shipments in the given statuses; all locations when `locationId` is null. */
export async function listShipmentQueue(locationId: string | null, statuses: ShipmentStatus[]): Promise<ShipmentQueueRow[]> {
  let q = supabase
    .from("shipments")
    .select("*, order:orders!inner(id, order_number, customer_name, phone, address_city, address_state, paid_at, payment_status), order_items(product_name, yards, quantity)")
    .in("status", statuses)
    .eq("order.payment_status", "paid")
    .order("created_at", { ascending: true });
  if (locationId) q = q.eq("location_id", locationId);
  return unwrap(await q) as ShipmentQueueRow[];
}
export async function updateShipment(id: string, status: ShipmentStatus, trackingNote?: string) {
  unwrap(await supabase.rpc("admin_update_shipment", { p_shipment_id: id, p_status: status, p_tracking_note: trackingNote ?? null }));
}
export async function cancelShipment(id: string, reason: string, refundKobo: number) {
  return unwrap(await supabase.rpc("admin_cancel_shipment", { p_shipment_id: id, p_reason: reason, p_refund_amount: refundKobo })) as { restocked_yards: number };
}
export async function cancelOrder(id: string, reason: string, refundKobo: number) {
  return unwrap(await supabase.rpc("admin_cancel_order", { p_order_id: id, p_reason: reason, p_refund_amount: refundKobo })) as { restocked_yards: number };
}
export async function recordRefund(id: string, amountKobo: number, note: string) {
  unwrap(await supabase.rpc("admin_record_refund", { p_order_id: id, p_amount: amountKobo, p_note: note }));
}
export async function addOrderNote(orderId: string, message: string, shipmentId: string | null, internal: boolean) {
  unwrap(await supabase.rpc("admin_add_order_note", { p_order_id: orderId, p_message: message, p_shipment_id: shipmentId, p_internal: internal }));
}

// ── campaigns ───────────────────────────────────────────────────────────────
export async function listCampaigns(): Promise<Campaign[]> {
  return unwrap(
    await supabase
      .from("campaigns")
      .select("*, campaign_products(product_id), campaign_categories(category_id), campaign_excluded_products(product_id)")
      .order("starts_at", { ascending: false }),
  ) as Campaign[];
}
export async function getCampaign(id: string): Promise<Campaign> {
  return unwrap(
    await supabase
      .from("campaigns")
      .select("*, campaign_products(product_id), campaign_categories(category_id), campaign_excluded_products(product_id)")
      .eq("id", id)
      .single(),
  ) as Campaign;
}
export type CampaignInput = Omit<Campaign, "id" | "created_at" | "campaign_products" | "campaign_categories" | "campaign_excluded_products"> & {
  id?: string;
  productIds: string[];
  categoryIds: string[];
  excludedProductIds: string[];
};
export async function saveCampaign(input: CampaignInput): Promise<Campaign> {
  const { id, productIds, categoryIds, excludedProductIds, ...rest } = input;
  const saved = unwrap(
    await (id ? supabase.from("campaigns").update(rest).eq("id", id).select().single() : supabase.from("campaigns").insert(rest).select().single()),
  ) as Campaign;
  const cid = saved.id;
  await Promise.all([
    supabase.from("campaign_products").delete().eq("campaign_id", cid),
    supabase.from("campaign_categories").delete().eq("campaign_id", cid),
    supabase.from("campaign_excluded_products").delete().eq("campaign_id", cid),
  ]);
  if (rest.scope === "products" && productIds.length) unwrap(await supabase.from("campaign_products").insert(productIds.map((product_id) => ({ campaign_id: cid, product_id }))).select());
  if (rest.scope === "categories" && categoryIds.length) unwrap(await supabase.from("campaign_categories").insert(categoryIds.map((category_id) => ({ campaign_id: cid, category_id }))).select());
  if (excludedProductIds.length) unwrap(await supabase.from("campaign_excluded_products").insert(excludedProductIds.map((product_id) => ({ campaign_id: cid, product_id }))).select());
  return saved;
}
export async function endCampaignNow(id: string) {
  unwrap(await supabase.from("campaigns").update({ ends_at: new Date().toISOString() }).eq("id", id).select("id"));
}
export async function setCampaignActive(id: string, is_active: boolean) {
  unwrap(await supabase.from("campaigns").update({ is_active }).eq("id", id).select("id"));
}
/** Raw products for the campaign live preview (admin sees all statuses). */
export async function listProductsForPricing(): Promise<Pick<Product, "id" | "name" | "category_id" | "unit_price" | "status">[]> {
  return unwrap(await supabase.from("products").select("id, name, category_id, unit_price, status").neq("status", "archived").order("name"));
}

// ── reports ─────────────────────────────────────────────────────────────────
export interface Summary {
  revenue: number;
  orders: number;
  aov: number;
  items_revenue: number;
  delivery_revenue: number;
  discount_total: number;
  tax_total: number;
  refunds: number;
  shipments: number;
  split_orders: number;
  split_share: number;
}
export const reports = {
  summary: async (from: Date, to: Date): Promise<Summary> => unwrap(await supabase.rpc("admin_summary", { p_from: from.toISOString(), p_to: to.toISOString() })),
  series: async (from: Date, to: Date, bucket: "day" | "week" | "month") =>
    unwrap(await supabase.rpc("admin_sales_series", { p_from: from.toISOString(), p_to: to.toISOString(), p_bucket: bucket })) as { bucket: string; revenue: number; orders: number }[],
  byLocation: async (from: Date, to: Date) =>
    unwrap(await supabase.rpc("admin_sales_by_location", { p_from: from.toISOString(), p_to: to.toISOString() })) as {
      location_id: string; name: string; is_active: boolean; sort_order: number; orders: number; shipments: number; items_revenue: number; delivery_revenue: number;
    }[],
  inventory: async () =>
    unwrap(await supabase.rpc("admin_inventory_by_location")) as {
      location_id: string; name: string; is_active: boolean; sort_order: number; products: number; active_products: number; stock_yards: number; stock_value: number; low_stock: number;
    }[],
  byCategory: async (from: Date, to: Date) =>
    unwrap(await supabase.rpc("admin_sales_by_category", { p_from: from.toISOString(), p_to: to.toISOString() })) as { category_name: string; revenue: number; yards: number; lines: number }[],
  byProduct: async (from: Date, to: Date, limit = 10) =>
    unwrap(await supabase.rpc("admin_sales_by_product", { p_from: from.toISOString(), p_to: to.toISOString(), p_limit: limit })) as { product_id: string; product_name: string; revenue: number; yards: number; orders: number }[],
  campaigns: async (from?: Date, to?: Date) =>
    unwrap(await supabase.rpc("admin_campaign_report", { p_from: from?.toISOString() ?? "-infinity", p_to: to?.toISOString() ?? "infinity" })) as {
      campaign_id: string; name: string; slug: string; orders: number; revenue: number; discount_given: number;
    }[],
  customers: async () =>
    unwrap(await supabase.rpc("admin_customers")) as { email: string; name: string; phone: string; orders: number; total_spent: number; last_order_at: string }[],
};

// ── settings & staff ────────────────────────────────────────────────────────
export async function getAdminSettings(): Promise<Settings> {
  return unwrap(await supabase.from("settings").select("*").eq("id", 1).single());
}
export async function saveSettings(patch: Partial<Settings>) {
  const { id: _id, ...rest } = patch;
  unwrap(await supabase.from("settings").update(rest).eq("id", 1).select("id"));
}
async function staffCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-staff", { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => ({}));
      throw new ApiError(payload.error ?? "Request failed");
    }
    throw new ApiError("Couldn't reach the server.");
  }
  return data as T;
}
export const staff = {
  list: () => staffCall<{ staff: Profile[] }>({ action: "list" }).then((r) => r.staff),
  create: (v: { email: string; fullName: string; role: "owner" | "staff"; password: string }) => staffCall({ action: "create", ...v }),
  update: (v: { id: string; role?: "owner" | "staff"; fullName?: string }) => staffCall({ action: "update", ...v }),
  remove: (id: string) => staffCall({ action: "remove", id }),
};
export async function listNewsletter(): Promise<{ email: string; created_at: string }[]> {
  return unwrap(await supabase.from("newsletter_subscribers").select("email, created_at").order("created_at", { ascending: false }));
}

// ── AI photo enhancement (Edge Function enhance-image) ───────────────────────
export interface EnhanceStatus {
  available: boolean;
  reason: "ok" | "not_configured" | "invalid_credentials" | "credits_exhausted" | "unreachable";
  message: string;
}
export type EnhanceResult = { state: "pending" } | { state: "failed"; error: string } | { state: "done"; image: string; contentType: string };

async function enhanceCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("enhance-image", { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => ({}));
      throw new ApiError(payload.error ?? "Enhancement failed", { status: error.context.status, code: payload.reason });
    }
    throw new ApiError("Couldn't reach the server.");
  }
  return data as T;
}
export const enhance = {
  status: () => enhanceCall<EnhanceStatus>({ action: "status" }),
  submit: (v: { image: string; aspectRatio: string; keyColour: string; keepSupport: boolean }) =>
    enhanceCall<{ jobId: string }>({ action: "submit", ...v }).then((r) => r.jobId),
  result: (jobId: string) => enhanceCall<EnhanceResult>({ action: "result", jobId }),
};
