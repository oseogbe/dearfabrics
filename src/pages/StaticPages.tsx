import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { RayLines } from "@/components/brand/Brand";
import { Img } from "@/components/ui/Img";
import { formatNaira, whatsappLink } from "@/lib/format";
import { useActiveLocations, useSettings } from "@/lib/queries";
import { Seo } from "@/lib/seo";

// ─────────────────────────────────────────────────────────────────────────────
// PLACEHOLDER COPY: marked "OWNER TO EDIT". Replace with the store's own wording.
// ─────────────────────────────────────────────────────────────────────────────

function Page({ title, eyebrow, path, description, children }: { title: string; eyebrow?: string; path: string; description: string; children: ReactNode }) {
  return (
    <div className="container-site max-w-3xl py-12 sm:py-20">
      <Seo title={title} description={description} path={path} />
      <div className="relative">
        <RayLines className="absolute -top-14 left-0 h-20 w-40 text-amber" />
        {eyebrow && <p className="eyebrow relative">{eyebrow}</p>}
        <h1 className="relative mt-2 text-4xl font-medium sm:text-5xl">{title}</h1>
      </div>
      <div className="prose-df mt-8 space-y-5 text-[16px] leading-relaxed text-muted [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-ink [&_strong]:text-ink [&_a]:underline">
        {children}
      </div>
    </div>
  );
}

export function About() {
  return (
    <div>
      <Seo title="About us" description="The story behind Dear Fabrics." path="/about" />
      <div className="container-site grid items-center gap-10 py-12 sm:py-20 md:grid-cols-2 lg:gap-20">
        <Img src="/images/about/about-hero-4x5-800.webp" alt="Bolts of lace and Ankara arranged on shelves in warm light" ratio="4/5" wrapperClassName="rounded-xl2" priority sizes="(min-width: 768px) 45vw, 100vw" />
        <div>
          <p className="eyebrow">About us</p>
          <h1 className="mt-2 text-4xl font-medium sm:text-5xl">Fabrics we'd choose for ourselves.</h1>
          <div className="mt-6 space-y-4 text-muted">
            {/* OWNER TO EDIT */}
            <p>Dear Fabrics began with a simple idea: buying fabric online should feel as trustworthy as touching it in the market.</p>
            <p>We photograph every fabric honestly, price it clearly by the yard, and cut exactly the length you need, from 3 to 6 yards, or Ankara by the 6-yard piece.</p>
            <p>Our stock is held in stores across Nigeria, so you'll always see where your fabric ships from before you buy.</p>
          </div>
          <Link to="/shop" className="btn-primary mt-8">Shop fabrics</Link>
        </div>
      </div>
      <div className="bg-cream py-16">
        <div className="container-site grid gap-8 text-center sm:grid-cols-3">
          {[
            ["Honest photos", "What you see is the fabric you get: true colour and real texture."],
            ["Cut to length", "Buy 3–6 yards, or Ankara by the 6-yard piece."],
            ["Delivered nationwide", "Fast, tracked delivery from our stores to your door."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="text-2xl font-medium">{t}</h2>
              <p className="mt-2 text-muted">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Contact() {
  const s = useSettings().data;
  const wa = whatsappLink(s?.whatsapp_number, "Hello Dear Fabrics!");
  return (
    <Page title="Contact us" eyebrow="We're here to help" path="/contact" description="Get in touch with Dear Fabrics.">
      <p>Questions about a fabric, your order or delivery? We usually reply within a few hours.</p>
      <ul className="space-y-2">
        {wa && <li><strong>WhatsApp:</strong> <a href={wa} target="_blank" rel="noreferrer">Chat with us</a></li>}
        {s?.contact_phone && <li><strong>Phone:</strong> <a href={`tel:${s.contact_phone.replace(/\s/g, "")}`}>{s.contact_phone}</a></li>}
        {s?.contact_email && <li><strong>Email:</strong> <a href={`mailto:${s.contact_email}`}>{s.contact_email}</a></li>}
        {s?.instagram_url && <li><strong>Instagram:</strong> <a href={s.instagram_url} target="_blank" rel="noreferrer">Follow us</a></li>}
      </ul>
      <p>To check an order, use <Link to="/track">order tracking</Link>.</p>
    </Page>
  );
}

export function DeliveryReturns() {
  const s = useSettings().data;
  const locations = useActiveLocations().data ?? [];
  const fee = formatNaira(s?.base_delivery_fee ?? 500000);
  return (
    <Page title="Delivery & returns" eyebrow="Good to know" path="/delivery-returns" description="Delivery fees, timelines and our returns policy.">
      <h2>Delivery</h2>
      <p>Every fabric ships from one of our stores. Items from the same store travel together as one <strong>shipment</strong>. Delivery is <strong>{fee} per shipment</strong>, so an order from two stores pays two delivery fees and arrives as two packages, each with its own tracking.</p>
      {locations.length > 0 && (
        <ul className="list-disc pl-5">
          {locations.map((l) => (
            <li key={l.id}><strong>{l.name}</strong>{l.delivery_estimate_text && `: ${l.delivery_estimate_text}`}</li>
          ))}
        </ul>
      )}
      <p>{/* OWNER TO EDIT */}Estimates are working days after payment and may vary for remote areas.</p>
      <h2>Returns</h2>
      {/* OWNER TO EDIT */}
      <p>Because fabric is cut to your chosen length, we can't accept returns of cut fabric unless it is faulty or not as described. Tell us within 48 hours of delivery with photos and we'll make it right.</p>
    </Page>
  );
}

export function Faq() {
  const faqs: [string, string][] = [
    ["How much fabric should I buy?", "Most outfits need 3–6 yards depending on the style. Ankara is sold by the 6-yard piece. Ask us on WhatsApp if you're unsure."],
    ["Can I buy any length?", "Fabrics are sold in whole yards from 3 to 6 yards. Ankara is sold as 6 yards (1 piece) or 12 yards (2 pieces)."],
    ["Why do I have two delivery fees?", "Your items ship from different stores, so they travel as separate packages, each with its own delivery fee."],
    ["How do I pay?", "Securely with Paystack: card, bank transfer or USSD."],
    ["Do colours look the same in person?", "We photograph in natural light to keep colours true, but screens vary slightly."],
  ];
  return (
    <Page title="FAQ" eyebrow="Questions" path="/faq" description="Answers to common questions about buying fabric at Dear Fabrics.">
      {/* OWNER TO EDIT */}
      <div className="divide-y divide-line">
        {faqs.map(([q, a]) => (
          <details key={q} className="group py-4">
            <summary className="flex min-h-[44px] cursor-pointer items-center justify-between font-medium text-ink">{q}<span className="text-xl transition group-open:rotate-45" aria-hidden>+</span></summary>
            <p className="mt-2">{a}</p>
          </details>
        ))}
      </div>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy policy" path="/privacy" description="How Dear Fabrics handles your data.">
      {/* OWNER TO EDIT: have this reviewed for NDPA (Nigeria Data Protection Act) compliance. */}
      <p>We collect the details you give us at checkout (name, email, phone and delivery address) to process and deliver your order. Payments are handled by Paystack; we never see or store your card details.</p>
      <p>If you join our newsletter, we store your email to send you updates. You can unsubscribe at any time.</p>
      <p>We don't sell your data. Contact us to access or delete your information.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of sale" path="/terms" description="Terms of sale at Dear Fabrics.">
      {/* OWNER TO EDIT */}
      <p>Prices are in Nigerian Naira and confirmed at checkout. Sale prices apply while a campaign is live at the moment your order is placed.</p>
      <p>Orders are confirmed once payment is received. Unpaid orders are released after a short time.</p>
      <p>Cut fabric is non-returnable unless faulty or not as described. See <Link to="/delivery-returns">Delivery & returns</Link>.</p>
    </Page>
  );
}

export function NotFound() {
  return (
    <div className="container-site py-24 text-center">
      <Seo title="Page not found" noindex />
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-5xl font-medium">This page has unravelled.</h1>
      <p className="mt-4 text-muted">The page you're looking for isn't here.</p>
      <Link to="/shop" className="btn-primary mt-8">Shop fabrics</Link>
    </div>
  );
}
