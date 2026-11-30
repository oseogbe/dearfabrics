// POST /functions/v1/create-order
// The client sends ONLY product ids, yardages, quantities and customer details.
// Every price, discount, delivery fee and total is recomputed here from the database.
import { z } from "npm:zod@3";
import { clientIp, json, preflight, sha256Hex, requireEnv } from "../_shared/http.ts";
import { allow, serviceClient } from "../_shared/supabase.ts";
import { initializeTransaction } from "../_shared/paystack.ts";
import {
  YardageError,
  assertYardage,
  computeOrderTotals,
  deliveryEstimate,
  lineTotal,
  type ShippableLine,
} from "../_shared/domain/index.ts";

const phoneRe = /^\+?[0-9][0-9\s-]{8,17}$/;

const Body = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: z.string().trim().regex(phoneRe, "Enter a valid phone number"),
  }),
  address: z.object({
    state: z.string().trim().min(2).max(60),
    city: z.string().trim().min(2).max(80),
    street: z.string().trim().min(5).max(200),
    landmark: z.string().trim().max(120).optional().default(""),
  }),
  note: z.string().trim().max(500).optional().default(""),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        yards: z.number().int().min(1).max(120),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(50),
});

interface Line extends ShippableLine {
  product_id: string;
  product_name: string;
  product_slug: string;
  category_name: string;
  image_url: string | null;
  location_id: string;
  location_name: string;
  yards: number;
  quantity: number;
  unit_price: number;
  pricing_unit_yards: number;
  discount_per_unit: number;
  campaign_id: string | null;
  campaign_name: string | null;
  line_total: number;
}

const FRIENDLY: Record<string, (args: string[]) => string> = {
  PRODUCT_UNAVAILABLE: ([name]) => `${name} is no longer available. Please remove it from your cart.`,
  OUT_OF_STOCK: ([name, left]) => `Only ${left} yards of ${name} are left. Please adjust your cart.`,
  PRICE_CHANGED: ([name]) => `The price of ${name} just changed. Please review your cart and try again.`,
  TOTALS_MISMATCH: () => "Your order total changed. Please review your cart and try again.",
};

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const sb = serviceClient();
  const ipKey = await sha256Hex(clientIp(req));
  if (!(await allow(sb, `create-order:${ipKey}`, 600, 15))) {
    return json(req, { error: "Too many checkout attempts. Please wait a few minutes and try again." }, 429);
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e) {
    const issues = e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`) : [];
    return json(req, { error: "Please check your details and try again.", issues }, 400);
  }

  // Merge duplicate (product, yards) lines.
  const merged = new Map<string, { productId: string; yards: number; quantity: number }>();
  for (const it of body.items) {
    const k = `${it.productId}:${it.yards}`;
    const prev = merged.get(k);
    merged.set(k, { ...it, quantity: (prev?.quantity ?? 0) + it.quantity });
  }
  const items = [...merged.values()];
  const ids = [...new Set(items.map((i) => i.productId))];

  const [{ data: products, error: pErr }, { data: prices, error: prErr }, { data: settings, error: sErr }] = await Promise.all([
    sb
      .from("products")
      .select(
        "id, name, slug, status, unit_price, category:categories(name, allowed_yardages, pricing_unit_yards), location:locations(id, name, state, is_active, sort_order, lat, lng), images:product_images(url, variants, is_cover, sort_order)",
      )
      .in("id", ids),
    sb.from("product_effective_prices").select("*").in("product_id", ids),
    sb
      .from("settings")
      .select("base_delivery_fee, tax_rate_bps, delivery_estimate_same_city, delivery_estimate_other_city")
      .eq("id", 1)
      .single(),
  ]);
  if (pErr || prErr || sErr) {
    console.error(pErr ?? prErr ?? sErr);
    return json(req, { error: "We couldn't load your cart. Please try again." }, 500);
  }

  const lines: Line[] = [];
  const origins: Record<string, { lat: number | null; lng: number | null }> = {};
  const places: Record<string, { name: string; state: string }> = {};
  try {
    for (const it of items) {
      // deno-lint-ignore no-explicit-any
      const p = products!.find((x: any) => x.id === it.productId) as any;
      if (!p || p.status !== "active" || !p.location?.is_active) {
        return json(req, { error: "An item in your cart is no longer available. Please remove it and try again." }, 409);
      }
      const rule = { allowedYardages: p.category.allowed_yardages as number[], pricingUnitYards: p.category.pricing_unit_yards as number };
      assertYardage(rule, it.yards);
      const price = prices!.find((x: { product_id: string }) => x.product_id === p.id)!;
      const cover =
        // deno-lint-ignore no-explicit-any
        (p.images as any[]).sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order)[0] ?? null;
      const total = lineTotal({
        unitPrice: price.base_unit_price,
        discountPerUnit: price.discount_per_unit,
        yards: it.yards,
        pricingUnitYards: rule.pricingUnitYards,
        quantity: it.quantity,
      });
      origins[p.location.id] = { lat: p.location.lat, lng: p.location.lng };
      places[p.location.id] = { name: p.location.name, state: p.location.state };
      lines.push({
        product_id: p.id,
        product_name: p.name,
        product_slug: p.slug,
        category_name: p.category.name,
        image_url: cover?.variants?.["400"] ?? cover?.url ?? null,
        location_id: p.location.id,
        location_name: p.location.name,
        locationId: p.location.id,
        locationName: p.location.name,
        locationSortOrder: p.location.sort_order,
        yards: it.yards,
        quantity: it.quantity,
        unit_price: price.base_unit_price,
        pricing_unit_yards: rule.pricingUnitYards,
        discount_per_unit: price.discount_per_unit,
        campaign_id: price.campaign_id,
        campaign_name: price.campaign_name,
        line_total: total,
        lineTotal: total,
      });
    }
  } catch (e) {
    if (e instanceof YardageError) return json(req, { error: e.message }, 400);
    throw e;
  }

  const totals = computeOrderTotals(
    lines,
    body.address,
    { baseDeliveryFee: settings!.base_delivery_fee, taxRateBps: settings!.tax_rate_bps },
    origins,
  );
  const estimateTexts = { sameCity: settings!.delivery_estimate_same_city, otherCity: settings!.delivery_estimate_other_city };
  const reference = `DF-${crypto.randomUUID()}`;

  const { data: created, error: cErr } = await sb.rpc("create_order_tx", {
    p: {
      reference,
      customer: body.customer,
      address: body.address,
      note: body.note,
      items: lines.map(({ locationId: _a, locationName: _b, locationSortOrder: _c, lineTotal: _d, ...rest }) => rest),
      shipments: totals.shipments.map((s, i) => ({
        sequence: i + 1,
        location_id: s.locationId,
        location_name: s.locationName,
        delivery_estimate_text: deliveryEstimate(places[s.locationId], body.address, estimateTexts),
        delivery_fee: s.deliveryFee,
        items_subtotal: s.itemsSubtotal,
      })),
      totals: {
        items_subtotal: totals.itemsSubtotal,
        delivery_total: totals.deliveryTotal,
        tax_total: totals.taxTotal,
        grand_total: totals.grandTotal,
      },
    },
  });
  if (cErr) {
    const [code, ...args] = (cErr.message ?? "").split(":");
    const friendly = FRIENDLY[code];
    if (friendly) return json(req, { error: friendly(args), code }, 409);
    console.error("create_order_tx failed", cErr);
    return json(req, { error: "We couldn't place your order. Please try again." }, 500);
  }

  const order = created as { order_id: string; order_number: string; grand_total: number; expires_at: string };
  const siteUrl = requireEnv("SITE_URL").replace(/\/$/, "");
  try {
    const init = await initializeTransaction({
      email: body.customer.email,
      amount: order.grand_total,
      reference,
      callback_url: `${siteUrl}/order/${order.order_id}`,
      metadata: {
        order_id: order.order_id,
        order_number: order.order_number,
        shipments: totals.shipments.length,
        custom_fields: [{ display_name: "Order", variable_name: "order_number", value: order.order_number }],
      },
    });
    await sb.rpc("set_order_paystack_access", { p_order_id: order.order_id, p_access_code: init.data.access_code });
    return json(req, {
      orderId: order.order_id,
      orderNumber: order.order_number,
      reference,
      accessCode: init.data.access_code,
      authorizationUrl: init.data.authorization_url,
      grandTotal: order.grand_total,
      expiresAt: order.expires_at,
    });
  } catch (e) {
    console.error("Paystack initialize failed", e);
    // Release the reservation immediately.
    await sb
      .from("orders")
      .update({ payment_status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: "payment init failed", expires_at: new Date().toISOString() })
      .eq("id", order.order_id);
    return json(req, { error: "We couldn't reach the payment provider. Please try again in a moment." }, 502);
  }
});
