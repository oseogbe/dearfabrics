import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import { useState } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { MultiShipmentNotice, OrderSummaryRows, ShipmentGroups } from "@/components/cart/ShipmentGroups";
import { EmptyState, ErrorNote } from "@/components/ui/bits";
import { createOrder } from "@/lib/api/orders";
import { formatNaira } from "@/lib/format";
import { NIGERIAN_STATES } from "@/lib/nigeria";
import { useCartPricing } from "@/lib/queries";
import { Seo } from "@/lib/seo";
import { safeStorage, useCart } from "@/store/cart";

export const checkoutSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{8,17}$/, "Enter a valid phone number, e.g. 0803 123 4567"),
  state: z.enum(NIGERIAN_STATES, { errorMap: () => ({ message: "Choose a state" }) }),
  city: z.string().trim().min(2, "Enter your city or LGA").max(80),
  street: z.string().trim().min(5, "Enter your street address").max(200),
  landmark: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});
export type CheckoutValues = z.infer<typeof checkoutSchema>;

const SAVED_KEY = "df-checkout-details";

function loadSaved(): Partial<CheckoutValues> {
  try {
    return JSON.parse(safeStorage.getItem(SAVED_KEY) as string) ?? {};
  } catch {
    return {};
  }
}

export default function Checkout() {
  const lines = useCart((s) => s.lines);
  const pricing = useCartPricing(lines);
  const { totals } = pricing;
  const issues = pricing.lines.filter((l) => l.issue);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<CheckoutValues>({ resolver: zodResolver(checkoutSchema), defaultValues: { ...loadSaved(), note: "" }, mode: "onBlur" });
  const [state, city] = watch(["state", "city"]);

  const onSubmit = async (v: CheckoutValues) => {
    setServerError(null);
    setSubmitting(true);
    const { note: _note, ...toSave } = v;
    safeStorage.setItem(SAVED_KEY, JSON.stringify(toSave));
    try {
      const res = await createOrder({
        customer: { name: v.name, email: v.email, phone: v.phone },
        address: { state: v.state, city: v.city, street: v.street, landmark: v.landmark ?? "" },
        note: v.note ?? "",
        items: pricing.lines.filter((l) => !l.issue).map((l) => ({ productId: l.productId, yards: l.yards, quantity: l.quantity })),
      });
      safeStorage.setItem("df-pending-order", res.orderId);
      // Hand over to Paystack's hosted checkout; it redirects back to /order/:id.
      window.location.assign(res.authorizationUrl);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  if (lines.length === 0) {
    return (
      <div className="container-site py-16">
        <Seo title="Checkout" noindex />
        <EmptyState title="Your cart is empty" action={<Link to="/shop" className="btn-primary">Shop fabrics</Link>} />
      </div>
    );
  }

  const disabled = submitting || pricing.isLoading || pricing.hasIssues;

  return (
    <div className="page-tinted bg-cream">
      <Seo title="Checkout" noindex />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="container-site grid gap-8 pb-32 pt-8 sm:pt-12 lg:grid-cols-[1fr_420px] lg:pb-16">
        <div className="space-y-6">
          <h1 className="text-4xl font-medium sm:text-5xl">Checkout</h1>

          <fieldset className="card space-y-4 p-5 sm:p-6">
            <legend className="sr-only">Contact details</legend>
            <h2 className="text-2xl font-medium">Contact</h2>
            <Field label="Full name" error={errors.name?.message} reg={register("name")} autoComplete="name" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email" type="email" error={errors.email?.message} reg={register("email")} autoComplete="email" hint="We'll send your receipt here." />
              <Field label="Phone" type="tel" error={errors.phone?.message} reg={register("phone")} autoComplete="tel" hint="For delivery updates." />
            </div>
          </fieldset>

          <fieldset className="card space-y-4 p-5 sm:p-6">
            <legend className="sr-only">Delivery address</legend>
            <h2 className="text-2xl font-medium">Delivery address</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="state" className="label">State</label>
                <select id="state" className="input" {...register("state")} aria-invalid={!!errors.state} aria-describedby={errors.state ? "state-err" : undefined} autoComplete="address-level1" defaultValue="">
                  <option value="" disabled>Choose a state</option>
                  {NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {errors.state && <p id="state-err" className="field-error">{errors.state.message}</p>}
              </div>
              <Field label="City / LGA" error={errors.city?.message} reg={register("city")} autoComplete="address-level2" />
            </div>
            <Field label="Street address" error={errors.street?.message} reg={register("street")} autoComplete="street-address" />
            <Field label="Nearest landmark (optional)" error={errors.landmark?.message} reg={register("landmark")} />
            <div>
              <label htmlFor="note" className="label">Order note (optional)</label>
              <textarea id="note" rows={3} className="input" {...register("note")} />
            </div>
          </fieldset>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <div className="card space-y-4 p-5">
            <h2 className="text-2xl font-medium">Your order</h2>
            <MultiShipmentNotice count={totals.shipments.length} />
            <ShipmentGroups shipments={totals.shipments} issues={issues} editable={false} compact address={state || city ? { state: state ?? "", city: city ?? "" } : null} />
            <OrderSummaryRows
              itemsSubtotal={totals.itemsSubtotal}
              discountTotal={pricing.discountTotal}
              deliveryTotal={totals.deliveryTotal}
              shipmentCount={totals.shipments.length}
              baseFee={pricing.baseDeliveryFee}
              taxTotal={totals.taxTotal}
              taxRateBps={totals.taxRateBps}
              grandTotal={totals.grandTotal}
            />
            {pricing.hasIssues && <ErrorNote>Please <Link to="/cart" className="underline">update your cart</Link>: some items are unavailable.</ErrorNote>}
            {serverError && <ErrorNote>{serverError}</ErrorNote>}
            <button className="btn-primary hidden h-12 w-full lg:inline-flex" disabled={disabled}>
              <Lock className="h-4 w-4" /> {submitting ? "Redirecting to Paystack…" : `Pay ${formatNaira(totals.grandTotal)}`}
            </button>
            <p className="text-center text-xs text-muted">One secure payment with Paystack for the whole order. Final prices are confirmed on our server.</p>
          </div>
        </aside>

        {/* sticky total + Pay (mobile) */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 pb-safe backdrop-blur lg:hidden">
          <div className="flex items-center gap-3 pb-3">
            <div>
              <p className="text-xs text-muted">Total · {totals.shipments.length} shipment{totals.shipments.length === 1 ? "" : "s"}</p>
              <p className="text-lg font-semibold tabular-nums">{formatNaira(totals.grandTotal)}</p>
            </div>
            <button className="btn-primary h-12 flex-1" disabled={disabled}>
              <Lock className="h-4 w-4" /> {submitting ? "Redirecting…" : "Pay now"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  error,
  reg,
  type = "text",
  autoComplete,
  hint,
}: {
  label: string;
  error?: string;
  reg: UseFormRegisterReturn;
  type?: string;
  autoComplete?: string;
  hint?: string;
}) {
  const id = `f-${reg.name}`;
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} type={type} className="input" autoComplete={autoComplete} aria-invalid={!!error} aria-describedby={describedBy} {...reg} />
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="field-error">{error}</p>}
    </div>
  );
}
