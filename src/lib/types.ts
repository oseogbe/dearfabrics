// Row shapes used by the app. Money = integer kobo, lengths = integer yards.
import type { PaymentStatus, ShipmentStatus, DiscountType, CampaignScope } from "@domain/index.ts";

export type { PaymentStatus, ShipmentStatus, DiscountType, CampaignScope };
export type ProductStatus = "draft" | "active" | "archived";
export type Role = "owner" | "staff";

export interface ImageRef {
  url: string;
  variants?: Record<string, string> | null;
  alt?: string | null;
  is_placeholder?: boolean;
}

export interface Location {
  id: string;
  name: string;
  slug: string;
  state: string;
  lat: number | null;
  lng: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  banner_image_url: string | null;
  tile_image_url: string | null;
  allowed_yardages: number[];
  pricing_unit_yards: number;
  sort_order: number;
  is_active: boolean;
}

/** Row of the storefront_products view. */
export interface StorefrontProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  colours: string[];
  status: ProductStatus;
  featured: boolean;
  created_at: string;
  sold_yards: number;
  stock_yards: number;
  low_stock_threshold: number;
  unit_price: number;
  sell_by: "yard" | "piece";
  category_id: string;
  category_slug: string;
  category_name: string;
  allowed_yardages: number[];
  pricing_unit_yards: number;
  location_id: string;
  location_name: string;
  location_slug: string;
  location_sort_order: number;
  location_state: string;
  discount_per_unit: number;
  effective_unit_price: number;
  effective_price_per_yard: number;
  campaign_id: string | null;
  campaign_name: string | null;
  campaign_slug: string | null;
  campaign_ends_at: string | null;
  on_sale: boolean;
  cover_image: ImageRef | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  variants: Record<string, string>;
  storage_path: string | null;
  alt: string | null;
  width: number | null;
  height: number | null;
  sort_order: number;
  is_cover: boolean;
  is_placeholder: boolean;
  /** Made with the admin "Enhance" tool (background clean-up; the item's own pixels are untouched). */
  is_enhanced: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  category_id: string;
  location_id: string;
  description: string | null;
  material: string | null;
  width: string | null;
  care: string | null;
  origin: string | null;
  colours: string[];
  unit_price: number;
  stock_yards: number;
  low_stock_threshold: number;
  featured: boolean;
  status: ProductStatus;
  sell_by: "yard" | "piece";
  sold_yards: number;
  created_at: string;
  updated_at: string;
}

export interface ProductDetail extends StorefrontProduct {
  material: string | null;
  width: string | null;
  care: string | null;
  origin: string | null;
  images: ProductImage[];
}

export interface Campaign {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  discount_type: DiscountType;
  discount_value: number;
  scope: CampaignScope;
  priority: number;
  is_active: boolean;
  banner_image_url: string | null;
  banner_mobile_image_url: string | null;
  headline: string | null;
  cta_label: string | null;
  cta_link: string | null;
  created_at: string;
  campaign_products?: { product_id: string }[];
  campaign_categories?: { category_id: string }[];
  campaign_excluded_products?: { product_id: string }[];
}

export interface Settings {
  id: 1;
  store_name: string;
  tagline: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  whatsapp_number: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  base_delivery_fee: number;
  /** basis points: 750 = 7.5% VAT */
  tax_rate_bps: number;
  delivery_estimate_same_city: string;
  delivery_estimate_other_city: string;
  pending_order_ttl_minutes: number;
  notification_emails: string[];
}

export interface PublicOrderItem {
  product_name: string;
  product_slug: string;
  image_url: string | null;
  yards: number;
  quantity: number;
  unit_price: number;
  pricing_unit_yards: number;
  discount_per_unit: number;
  campaign_name: string | null;
  line_total: number;
}

export interface PublicEvent {
  type: string;
  message: string;
  created_at: string;
}

export interface PublicShipment {
  id: string;
  sequence: number;
  location_name: string;
  delivery_estimate_text: string | null;
  delivery_fee: number;
  items_subtotal: number;
  status: ShipmentStatus;
  tracking_note: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  items: PublicOrderItem[];
  events: PublicEvent[];
}

export interface PublicOrder {
  id: string;
  order_number: string;
  customer_name: string;
  email?: string;
  payment_status: PaymentStatus;
  paid_at: string | null;
  created_at: string;
  expires_at: string;
  address: { state: string; city: string; street: string; landmark: string | null };
  items_subtotal: number;
  discount_total: number;
  delivery_total: number;
  tax_rate_bps: number;
  tax_total: number;
  grand_total: number;
  shipments: PublicShipment[];
  events: PublicEvent[];
}

// ── admin ──────────────────────────────────────────────────────────────────
export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  phone: string;
  address_state: string;
  address_city: string;
  address_street: string;
  address_landmark: string | null;
  customer_note: string | null;
  items_subtotal: number;
  discount_total: number;
  delivery_total: number;
  tax_rate_bps: number;
  tax_total: number;
  grand_total: number;
  payment_status: PaymentStatus;
  paystack_reference: string | null;
  paid_at: string | null;
  paid_amount: number | null;
  expires_at: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  refunded_amount: number;
  stock_shortfall: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  shipment_id: string;
  product_id: string;
  location_id: string;
  product_name: string;
  product_slug: string;
  category_name: string;
  image_url: string | null;
  location_name: string;
  yards: number;
  quantity: number;
  unit_price: number;
  pricing_unit_yards: number;
  discount_per_unit: number;
  campaign_id: string | null;
  campaign_name: string | null;
  line_total: number;
  restocked: boolean;
}

export interface Shipment {
  id: string;
  order_id: string;
  sequence: number;
  location_id: string;
  location_name: string;
  delivery_estimate_text: string | null;
  delivery_fee: number;
  items_subtotal: number;
  status: ShipmentStatus;
  tracking_note: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface OrderEvent {
  id: string;
  order_id: string;
  shipment_id: string | null;
  type: string;
  message: string;
  is_internal: boolean;
  created_by: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  created_at: string;
}

/** Home hero carousel slide (Admin → Homepage). Variants map width → URL. */
export interface HomeSlide {
  id: string;
  sort_order: number;
  is_active: boolean;
  kicker: string;
  headline_1: string;
  headline_2: string;
  sentence: string;
  button_label: string;
  button_link: string;
  secondary_label: string | null;
  secondary_link: string | null;
  alt: string;
  desktop_variants: Record<string, string>;
  mobile_variants: Record<string, string>;
  desktop_storage_path: string | null;
  mobile_storage_path: string | null;
}

export type SiteImageKey = "home_story_main" | "home_story_detail" | "about_hero";

export interface SiteImage {
  key: SiteImageKey;
  url: string;
  variants: Record<string, string>;
  alt: string;
  storage_path: string | null;
}
