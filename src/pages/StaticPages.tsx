import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { RayLines } from "@/components/brand/Brand";
import { Img } from "@/components/ui/Img";
import { formatNaira, whatsappLink } from "@/lib/format";
import { useActiveLocations, useSettings, useSiteImages } from "@/lib/queries";
import { formatTaxRate } from "@domain/tax.ts";
import { Seo } from "@/lib/seo";

// ─────────────────────────────────────────────────────────────────────────────
// Static content. Delivery & returns, Privacy and Terms are DRAFTS awaiting the owner's
// review (Nov 2026); they read fees, delivery times, VAT and contacts from settings.
// About / FAQ copy marked "OWNER TO EDIT" is still placeholder wording.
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
  const aboutHero = useSiteImages().data?.about_hero;
  return (
    <div>
      <Seo title="About us" description="The story behind Dear Fabrics." path="/about" />
      <div className="container-site grid items-center gap-10 py-12 sm:py-20 md:grid-cols-2 lg:gap-20">
        <Img src={aboutHero?.url ?? "/images/about/about-hero-4x5-800.webp"} alt={aboutHero?.alt ?? "Bolts of lace and Ankara arranged on shelves in warm light"} ratio="4/5" wrapperClassName="rounded-xl2" priority sizes="(min-width: 768px) 45vw, 100vw" />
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
  const same = s?.delivery_estimate_same_city ?? "1–2 days";
  const other = s?.delivery_estimate_other_city ?? "3–8 days";
  const email = s?.contact_email ?? "hi@dearfabrics.com";
  const wa = whatsappLink(s?.whatsapp_number, "Hello Dear Fabrics, I need help with a delivery or return.");
  return (
    <Page title="Delivery & returns" eyebrow="Good to know" path="/delivery-returns" description="Delivery fees, timelines and our returns policy.">
      <h2>Where your order ships from</h2>
      <p>
        Every fabric is held in one of our stores{locations.length > 0 && <> ({locations.map((l) => l.name).join(", ")})</>}, and its product page shows where it
        ships from. Items from the same store travel together as one <strong>shipment</strong>. If your order includes fabrics from more than one store, it arrives as
        separate packages, each with its own tracking.
      </p>
      <h2>Delivery fees</h2>
      <p>
        Delivery is <strong>{fee} per shipment</strong>. An order from one store pays {fee}; an order from two stores pays two delivery fees. Your cart and checkout
        show the exact total before you pay, and VAT is added at checkout.
      </p>
      <h2>Delivery times</h2>
      <ul className="list-disc pl-5">
        <li>
          <strong>{same}</strong> when the fabric ships from your city.
        </li>
        <li>
          <strong>{other}</strong> everywhere else in Nigeria.
        </li>
      </ul>
      <p>
        Times are counted from when your payment is confirmed and are estimates, not guarantees: public holidays, weather and courier delays can add time, especially
        for remote areas. We&apos;ll keep you updated on WhatsApp or by email, and you can follow each shipment on the <Link to="/track">order tracking</Link> page.
      </p>
      <p>
        Please make sure someone can receive the package at the address you give us. If a delivery fails because the address is wrong or no one is available after the
        courier&apos;s attempts, we may charge for re-delivery.
      </p>

      <h2>Returns and refunds</h2>
      <p>
        Because fabric is cut to the length you choose, <strong>we can&apos;t accept returns of cut fabric because you changed your mind</strong>. Please ask us on
        WhatsApp before ordering if you&apos;d like more photos, a video or help with yardage.
      </p>
      <p>We will always put things right if:</p>
      <ul className="list-disc pl-5">
        <li>the fabric is faulty or damaged (for example, flaws, stains or tears),</li>
        <li>we sent the wrong fabric, colour or length, or</li>
        <li>the fabric is clearly different from its description.</li>
      </ul>
      <p>
        Tell us within <strong>48 hours of delivery</strong>, with your order number and photos, at <a href={`mailto:${email}`}>{email}</a>
        {wa && (
          <>
            {" "}or on{" "}
            <a href={wa} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </>
        )}
        . Please don&apos;t cut, wash or sew the fabric first. Once we&apos;ve confirmed the problem, we&apos;ll offer a replacement, store credit or a refund, and
        we&apos;ll cover the cost of collecting the item. Refunds go back to your original payment method through Paystack, usually within 7–10 working days of
        approval.
      </p>
      <h2>Cancelling an order</h2>
      <p>
        You can cancel for a full refund, including delivery and VAT, any time before your shipment is dispatched. Once a shipment has left our store it can&apos;t be
        cancelled, but the returns policy above still applies.
      </p>
    </Page>
  );
}

export function Faq() {
  const faqs: [string, string][] = [
    ["How much fabric should I buy?", "Most outfits need 3–6 yards depending on the style. Ankara is sold by the 6-yard piece. Ask us on WhatsApp if you're unsure."],
    ["Can I buy any length?", "Fabrics are sold in whole yards from 3 to 6 yards. Ankara is sold as 6 yards (1 piece) or 12 yards (2 pieces)."],
    ["Why do I have two delivery fees?", "Your items ship from different stores, so they travel as separate packages, each with its own delivery fee."],
    ["How long does delivery take?", "1–2 days when the fabric ships from your city, 3–8 days everywhere else in Nigeria. Each product page shows where it ships from."],
    ["Is VAT included?", "VAT at 7.5% is added to the price of your fabrics at checkout (delivery isn't taxed). You'll see the full total, including VAT, before you pay."],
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
  const s = useSettings().data;
  const email = s?.contact_email ?? "hi@dearfabrics.com";
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  return (
    <Page title="Privacy policy" path="/privacy" description="How Dear Fabrics collects, uses and protects your personal data.">
      <p className="text-sm">Last updated: 30 November 2026</p>
      <p>
        Dear Fabrics (&quot;we&quot;, &quot;us&quot;) respects your privacy. This policy explains what personal data we collect when you shop with us, why we collect it,
        and your rights under the Nigeria Data Protection Act 2023 (NDPA). For any privacy question or request, contact us at {mail}.
      </p>

      <h2>What we collect</h2>
      <ul className="list-disc pl-5">
        <li>
          <strong>Order details:</strong> your name, email, phone number, delivery address (state, city/LGA, street, landmark), the fabrics you buy and any note you add.
        </li>
        <li>
          <strong>Payment information:</strong> payments are processed by Paystack. We receive confirmation of payment and a transaction reference; we never see or store
          your card or bank details.
        </li>
        <li>
          <strong>Messages:</strong> anything you send us by WhatsApp, email or social media.
        </li>
        <li>
          <strong>Newsletter:</strong> your email address, if you sign up.
        </li>
        <li>
          <strong>Technical data:</strong> basic logs such as IP address and browser type, used for security and to prevent abuse of checkout.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul className="list-disc pl-5">
        <li>
          <strong>To fulfil your order</strong> (payment, packing, delivery, tracking, receipts and returns). This is necessary to perform our contract with you.
        </li>
        <li>
          <strong>To keep records we&apos;re required to keep</strong>, such as sales and tax (VAT) records. This is a legal obligation.
        </li>
        <li>
          <strong>To protect our customers and store</strong>, for example by preventing fraud and checkout abuse. This is in our legitimate interests.
        </li>
        <li>
          <strong>To send our newsletter</strong>, only if you opted in. You can unsubscribe at any time.
        </li>
      </ul>

      <h2>Who we share it with</h2>
      <p>We don&apos;t sell your personal data. We share only what&apos;s needed with:</p>
      <ul className="list-disc pl-5">
        <li>
          <strong>Paystack</strong>, to process your payment;
        </li>
        <li>
          <strong>delivery partners</strong>, who receive your name, phone number and address to deliver your order;
        </li>
        <li>
          <strong>service providers</strong> who host our website and data (Supabase) and send our emails (Resend), acting on our instructions;
        </li>
        <li>authorities, where the law requires it.</li>
      </ul>
      <p>
        Some of these providers store data outside Nigeria. Where that happens, we rely on the safeguards the NDPA allows, such as contractual protections, so your data
        stays protected to the standard Nigerian law requires.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep order and payment records for six years to meet accounting and tax requirements, then delete or anonymise them. Newsletter emails are kept until you
        unsubscribe. Messages are kept only as long as needed to help you.
      </p>

      <h2>Your rights</h2>
      <p>Under the NDPA you can ask us to:</p>
      <ul className="list-disc pl-5">
        <li>give you a copy of your personal data,</li>
        <li>correct data that is wrong or incomplete,</li>
        <li>delete your data, where we don&apos;t need to keep it by law,</li>
        <li>restrict or object to how we use it,</li>
        <li>transfer your data to another provider, and</li>
        <li>withdraw your consent (for example, to the newsletter) at any time.</li>
      </ul>
      <p>
        Email {mail} and we&apos;ll respond within 30 days. If you&apos;re unhappy with our response, you can complain to the Nigeria Data Protection Commission (NDPC).
      </p>

      <h2>Cookies and storage</h2>
      <p>
        We don&apos;t use advertising or tracking cookies. Your browser stores your cart and checkout details locally so they&apos;re there when you come back; you can
        clear them in your browser settings at any time.
      </p>

      <h2>Security</h2>
      <p>
        We protect your data with access controls, encrypted connections (HTTPS) and limited staff access. No system is perfectly secure, but we work to protect your
        information and will tell you and the NDPC promptly if a breach affects you.
      </p>

      <h2>Children</h2>
      <p>Our store is for adults. We don&apos;t knowingly collect data from anyone under 18.</p>

      <h2>Changes</h2>
      <p>We may update this policy. We&apos;ll post the new version here with its date, and tell you about significant changes.</p>
    </Page>
  );
}

export function Terms() {
  const s = useSettings().data;
  const email = s?.contact_email ?? "hi@dearfabrics.com";
  const vat = formatTaxRate(s?.tax_rate_bps ?? 750);
  const ttl = s?.pending_order_ttl_minutes ?? 30;
  return (
    <Page title="Terms of sale" path="/terms" description="The terms that apply when you buy from Dear Fabrics.">
      <p className="text-sm">Last updated: 30 November 2026</p>
      <p>
        These terms apply to every order placed on this website. By placing an order you agree to them. Please also read our{" "}
        <Link to="/delivery-returns">Delivery & returns</Link> and <Link to="/privacy">Privacy policy</Link>.
      </p>

      <h2>Our fabrics</h2>
      <p>
        We describe and photograph every fabric as accurately as we can, in natural light. Colours can look slightly different on different screens, and wax-print or
        handmade fabrics can vary a little from piece to piece. Ask us on WhatsApp if you&apos;d like more photos before buying.
      </p>
      <p>
        Fabrics are sold in whole yards from 3 to 6 yards. Ankara is sold by the 6-yard piece (6 or 12 yards). The lengths available for each fabric are shown on its
        product page.
      </p>

      <h2>Prices and VAT</h2>
      <p>
        Prices are in Nigerian Naira (₦) and are shown per yard, or per 6-yard piece for Ankara. VAT at {vat} is added to the price of goods at checkout (delivery is not taxed), and the
        total you pay is shown before payment. Sale prices apply while a campaign is live at the moment your order is placed; that price is then fixed for your order.
      </p>

      <h2>Orders and payment</h2>
      <p>
        You pay securely through Paystack. Your order is confirmed once Paystack confirms your payment, and we&apos;ll email you a confirmation. Unpaid orders are
        released after {ttl} minutes so the fabric can be offered to other customers.
      </p>
      <p>If, rarely, a fabric sells out before your payment is confirmed, we&apos;ll contact you to offer an alternative or a full refund for that item.</p>

      <h2>Delivery</h2>
      <p>
        Fabrics ship from the store shown on their product page, and each store&apos;s items travel as a separate shipment with its own delivery fee. Delivery times
        are estimates. Responsibility for the fabric passes to you once it&apos;s delivered to the address you gave us.
      </p>

      <h2>Returns and cancellations</h2>
      <p>
        Cut fabric can&apos;t be returned because of a change of mind. Faulty, damaged, wrong or not-as-described items will be replaced, credited or refunded if
        reported within 48 hours of delivery; full details are in <Link to="/delivery-returns">Delivery & returns</Link>. Nothing in these terms affects your rights
        under the Federal Competition and Consumer Protection Act 2018.
      </p>

      <h2>Our responsibility</h2>
      <p>
        If something goes wrong with an order, our total responsibility is limited to the amount you paid for it, except where the law doesn&apos;t allow us to limit
        it. We aren&apos;t responsible for delays or failures caused by events outside our reasonable control.
      </p>

      <h2>Website content</h2>
      <p>The photos, text and design on this website belong to Dear Fabrics and may not be copied without our permission.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the Federal Republic of Nigeria.</p>

      <h2>Contact</h2>
      <p>
        Questions about these terms? Email <a href={`mailto:${email}`}>{email}</a>.
      </p>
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
