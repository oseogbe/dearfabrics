// Order confirmation email (React Email), adapted from React Email's "05-Studio" demo template
// (order-confirmation, MIT: https://github.com/resend/react-email/tree/canary/apps/demo/emails/05-Studio):
// grey hero band, large headline, bordered "Track your order" button, rounded item cards with
// 80px thumbnails, label/amount summary rows and a quiet centred footer. Styles are inline (no
// Tailwind build step) so the same file renders in Supabase Edge Functions (Deno) and in the
// React Email preview server (`npm run email:dev`).
import { Body, Button, Column, Container, Font, Head, Html, Img, Link, Preview, Row, Section, Text } from "@react-email/components";
import type { CSSProperties } from "react";
import { formatNaira } from "../domain/money.ts";
import { formatTaxRate } from "../domain/tax.ts";
import { yardageOptionLabel } from "../domain/yardage.ts";

export interface EmailOrderItem {
  product_name: string;
  image_url: string | null;
  yards: number;
  quantity: number;
  pricing_unit_yards: number;
  line_total: number;
}

export interface EmailShipment {
  sequence: number;
  location_name: string;
  delivery_estimate_text: string | null;
  delivery_fee: number;
  items: EmailOrderItem[];
}

export interface EmailOrder {
  order_number: string;
  customer_name: string;
  email?: string;
  phone?: string;
  address: { state: string; city: string; street: string; landmark: string | null };
  items_subtotal: number;
  discount_total: number;
  delivery_total: number;
  tax_rate_bps: number;
  tax_total: number;
  grand_total: number;
  shipments: EmailShipment[];
}

export interface EmailStore {
  name: string;
  siteUrl: string;
  whatsappNumber: string | null;
  instagramUrl: string | null;
  contactEmail: string | null;
}

export interface OrderConfirmationEmailProps {
  order: EmailOrder;
  store: EmailStore;
  /** "customer" (default) or "staff" (new-order alert with contact details). */
  audience?: "customer" | "staff";
}

// Studio palette
const c = {
  white: "#FFFFFF",
  band: "#F6F6F6",
  card: "#F0F0F0",
  fg: "#332C2C",
  fg2: "#726A6A",
  fg3: "#A2A9AA",
  border: "#E8E9E9",
  amber: "#FFAE0D",
};
const sans = "Inter, Arial, sans-serif";
const serif = "'Bodoni Moda', Didot, Georgia, serif";
const t = (size: number, lh: number, extra: CSSProperties = {}): CSSProperties => ({ margin: 0, fontFamily: sans, fontSize: size, lineHeight: lh, ...extra });

const abs = (siteUrl: string, url: string | null) => (!url ? null : /^https?:\/\//.test(url) ? url : `${siteUrl}${url.startsWith("/") ? "" : "/"}${url}`);

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const pad = strong ? "12px 0" : "6px 0";
  return (
    <Row>
      <Column>
        <Text style={t(14, 1.6, { padding: pad, color: strong ? c.fg : c.fg2, fontWeight: strong ? 600 : 450 })}>{label}</Text>
      </Column>
      <Column align="right">
        <Text style={t(15, 1.6, { padding: pad, color: strong ? c.fg : c.fg2, fontWeight: strong ? 700 : 500 })}>{value}</Text>
      </Column>
    </Row>
  );
}

export function OrderConfirmationEmail({ order, store, audience = "customer" }: OrderConfirmationEmailProps) {
  const n = order.shipments.length;
  const first = order.customer_name.split(" ")[0];
  const trackUrl = `${store.siteUrl}/track?order=${encodeURIComponent(order.order_number)}`;
  const wa = store.whatsappNumber ? `https://wa.me/${store.whatsappNumber.replace(/\D/g, "")}` : null;
  const staff = audience === "staff";
  const preview = staff
    ? `New paid order ${order.order_number} · ${formatNaira(order.grand_total)} · ${n} shipment${n === 1 ? "" : "s"}`
    : `Your ${store.name} order ${order.order_number} is confirmed`;

  return (
    <Html lang="en">
      <Head>
        {/* <Font> also sets a global `*` font-family, so the LAST one (Inter) is the default; the headline opts into Bodoni inline. */}
        <Font fontFamily="Bodoni Moda" fallbackFontFamily="Georgia" webFont={{ url: "https://fonts.gstatic.com/s/bodonimoda/v28/aFTQ7PxzY382XsXX63LUYJSKSKjWXFBP.woff2", format: "woff2" }} fontWeight={500} fontStyle="normal" />
        <Font fontFamily="Inter" fallbackFontFamily="Arial" webFont={{ url: "https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2", format: "woff2" }} fontWeight={400} fontStyle="normal" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ margin: 0, padding: 0, backgroundColor: c.white }}>
        <Container style={{ margin: "0 auto", width: "100%", maxWidth: 640 }}>
          {/* ── hero band ─────────────────────────────────────────── */}
          <Section style={{ backgroundColor: c.band, padding: "56px 24px", textAlign: "center" }}>
            <Img src={`${store.siteUrl}/brand/logo.png`} alt={store.name} width={140} height={58} style={{ display: "block", margin: "0 auto 32px" }} />
            <Section style={{ maxWidth: 440, margin: "0 auto" }}>
              <Text style={{ margin: 0, fontFamily: serif, fontSize: 38, lineHeight: 1.15, fontWeight: 500, letterSpacing: "-0.5px", color: c.fg }}>
                {staff ? "New order received" : "Your order has been placed"}
              </Text>
              <Text style={t(14, 1.6, { marginTop: 24, color: c.fg2 })}>
                {staff ? (
                  <>
                    Order {order.order_number} from {order.customer_name} has been paid: {formatNaira(order.grand_total)}.
                  </>
                ) : (
                  <>
                    Thank you, {first}. Order {order.order_number} is confirmed and paid. We&apos;re cutting your fabric now and will
                    update you the moment it leaves our store.
                  </>
                )}
              </Text>
              {n > 1 && (
                <Text style={t(14, 1.6, { marginTop: 16, color: c.fg2 })}>
                  {staff ? `${n} shipments to pack, one per location.` : `Your items ship from ${n} locations and will arrive as ${n} separate packages.`}
                </Text>
              )}
              <Section style={{ marginTop: 40 }}>
                <Button
                  href={staff ? `${store.siteUrl}/admin` : trackUrl}
                  style={{ display: "inline-block", border: `1px solid ${c.border}`, backgroundColor: c.white, padding: "12px 20px", borderRadius: 8, fontFamily: sans, fontSize: 15, fontWeight: 500, color: "#1F2222", textDecoration: "none" }}
                >
                  {staff ? "Open in admin →" : "Track your order →"}
                </Button>
              </Section>
            </Section>
          </Section>

          {/* ── shipments + items ─────────────────────────────────── */}
          <Section style={{ padding: "48px 24px 0" }}>
            {order.shipments.map((s) => (
              <Section key={s.sequence} style={{ marginBottom: 24 }}>
                <Text style={t(13, 1.5, { color: c.fg2, marginBottom: 8 })}>
                  <span style={{ color: c.fg, fontWeight: 600 }}>{`Shipment ${s.sequence} of ${n} · Ships from ${s.location_name}`}</span>
                  {s.delivery_estimate_text && ` · Estimated delivery ${s.delivery_estimate_text}`}
                </Text>
                {s.items.map((i, k) => {
                  const img = abs(store.siteUrl, i.image_url);
                  return (
                    <Section key={k} style={{ backgroundColor: c.card, borderRadius: 16, padding: 8, marginBottom: 8 }}>
                      <Row>
                        <Column style={{ width: 80, verticalAlign: "middle" }}>
                          {img ? (
                            <Img src={img} alt={i.product_name} width={80} height={100} style={{ display: "block", borderRadius: 12, objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: 80, height: 100, borderRadius: 12, backgroundColor: "#E5E0D8" }} />
                          )}
                        </Column>
                        <Column style={{ paddingLeft: 16, verticalAlign: "middle" }}>
                          <Text style={t(15, 1.5, { color: c.fg, fontWeight: 500 })}>{i.product_name}</Text>
                          <Text style={t(14, 1.5, { marginTop: 4, color: c.fg3 })}>
                            {yardageOptionLabel({ pricingUnitYards: i.pricing_unit_yards }, i.yards)} × {i.quantity}
                          </Text>
                        </Column>
                        <Column align="right" style={{ verticalAlign: "middle", paddingRight: 12 }}>
                          <Text style={t(15, 1.5, { color: c.fg, fontWeight: 500 })}>{formatNaira(i.line_total)}</Text>
                        </Column>
                      </Row>
                    </Section>
                  );
                })}
              </Section>
            ))}

            {/* ── summary ──────────────────────────────────────────── */}
            <Section style={{ paddingTop: 8 }}>
              <SummaryRow label="Subtotal" value={formatNaira(order.items_subtotal)} />
              {order.discount_total > 0 && <SummaryRow label="Campaign savings (already applied)" value={formatNaira(order.discount_total)} />}
              <SummaryRow label={`Delivery (${n} shipment${n === 1 ? "" : "s"})`} value={formatNaira(order.delivery_total)} />
              {order.tax_total > 0 && <SummaryRow label={`VAT (${formatTaxRate(order.tax_rate_bps)})`} value={formatNaira(order.tax_total)} />}
              <SummaryRow label="Total paid" value={formatNaira(order.grand_total)} strong />
            </Section>

            {/* ── delivery address ─────────────────────────────────── */}
            <Section style={{ marginTop: 24, borderTop: `1px solid ${c.card}`, paddingTop: 24 }}>
              <Text style={t(13, 1.5, { color: c.fg, fontWeight: 600 })}>Delivering to</Text>
              <Text style={t(14, 1.6, { marginTop: 4, color: c.fg2 })}>
                {order.customer_name}
                <br />
                {order.address.street}
                <br />
                {order.address.city}, {order.address.state}
                {order.address.landmark && (
                  <>
                    <br />
                    Landmark: {order.address.landmark}
                  </>
                )}
                {staff && (
                  <>
                    <br />
                    {order.phone} · {order.email}
                  </>
                )}
              </Text>
            </Section>
          </Section>

          {/* ── footer ───────────────────────────────────────────── */}
          <Section style={{ padding: "64px 24px 80px", textAlign: "center" }}>
            <Section style={{ maxWidth: 340, margin: "0 auto" }}>
              <Text style={t(13, 1.5, { color: c.fg2 })}>
                {store.name}: premium lace, Ankara, chiffon, linen and men&apos;s fabrics, cut to your length and delivered across Nigeria.
              </Text>
              <Text style={t(13, 1.5, { marginTop: 24, color: c.fg2 })}>
                {store.instagramUrl && (
                  <Link href={store.instagramUrl} style={{ color: c.fg, textDecoration: "underline" }}>
                    Instagram
                  </Link>
                )}
                {store.instagramUrl && wa && "  ·  "}
                {wa && (
                  <Link href={wa} style={{ color: c.fg, textDecoration: "underline" }}>
                    WhatsApp
                  </Link>
                )}
                {(store.instagramUrl || wa) && store.contactEmail && "  ·  "}
                {store.contactEmail && (
                  <Link href={`mailto:${store.contactEmail}`} style={{ color: c.fg, textDecoration: "underline" }}>
                    {store.contactEmail}
                  </Link>
                )}
              </Text>
              <Text style={t(11, 1.5, { marginTop: 20, color: c.fg2 })}>
                {staff
                  ? "You're receiving this because your address is listed for new-order alerts in Admin → Settings."
                  : `You're receiving this email because you placed an order at ${store.name}. Questions? Just reply to this email.`}
              </Text>
            </Section>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

// Sample data for the React Email preview server (`npm run email:dev`).
OrderConfirmationEmail.PreviewProps = {
  store: {
    name: "Dear Fabrics",
    // Preview images load from the Vite dev server (`npm run dev`); real emails use SITE_URL.
    siteUrl: "http://localhost:5173",
    whatsappNumber: "2347025789859",
    instagramUrl: "https://www.instagram.com/dearfabricsng",
    contactEmail: "hi@dearfabrics.com",
  },
  order: {
    order_number: "DF261130-1024",
    customer_name: "Adaeze Okafor",
    email: "adaeze@example.com",
    phone: "0803 123 4567",
    address: { state: "Lagos", city: "Ikeja", street: "12 Allen Avenue", landmark: "Opposite the bank" },
    items_subtotal: 6_050_000,
    discount_total: 750_000,
    delivery_total: 1_000_000,
    tax_rate_bps: 750,
    tax_total: 453_750,
    grand_total: 7_503_750,
    shipments: [
      {
        sequence: 1,
        location_name: "Lagos",
        delivery_estimate_text: "1–2 days",
        delivery_fee: 500_000,
        items: [{ product_name: "Ivory Corded Lace", image_url: "/images/products/ivory-corded-lace-1-400.webp", yards: 4, quantity: 1, pricing_unit_yards: 1, line_total: 4_250_000 }],
      },
      {
        sequence: 2,
        location_name: "Kano",
        delivery_estimate_text: "3–8 days",
        delivery_fee: 500_000,
        items: [{ product_name: "Sunburst Amber Ankara", image_url: "/images/products/sunburst-amber-ankara-1-400.webp", yards: 6, quantity: 1, pricing_unit_yards: 6, line_total: 1_800_000 }],
      },
    ],
  },
} satisfies OrderConfirmationEmailProps;

export default OrderConfirmationEmail;
