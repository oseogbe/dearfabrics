// The order confirmation email renders with real order data (React Email → HTML + plain text).
import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";
import OrderConfirmationEmail from "../../supabase/functions/_shared/emails/OrderConfirmation.tsx";

const props = OrderConfirmationEmail.PreviewProps;

describe("order confirmation email", () => {
  it("shows every shipment, the VAT line and the total", async () => {
    const html = await render(<OrderConfirmationEmail {...props} />);
    expect(html).toContain("Your order has been placed");
    expect(html).toContain("DF261130-1024");
    expect(html).toContain("Shipment 1 of 2 · Ships from Lagos");
    expect(html).toContain("Shipment 2 of 2 · Ships from Kano");
    expect(html).toContain("VAT (7.5%)");
    expect(html).toContain("₦4,537.50");
    expect(html).toContain("₦75,037.50");
    expect(html).toContain("2 locations and will arrive as 2 separate packages");
    // relative image paths become absolute for email clients
    expect(html).toContain("http://localhost:5173/images/products/ivory-corded-lace-1-400.webp");
    expect(html).toContain("http://localhost:5173/track?order=DF261130-1024");
    expect(html).toContain("https://wa.me/2347025789859");
    expect(html).toContain("https://www.instagram.com/dearfabricsng");
    expect(html).toContain("hi@dearfabrics.com");
  });

  it("has a plain-text version", async () => {
    const text = await render(<OrderConfirmationEmail {...props} />, { plainText: true });
    expect(text).toContain("Total paid");
    expect(text).toContain("₦75,037.50");
  });

  it("staff alert variant links to admin and shows contact details", async () => {
    const html = await render(<OrderConfirmationEmail {...props} audience="staff" />);
    expect(html).toContain("New order received");
    expect(html).toContain("http://localhost:5173/admin");
    expect(html).toContain("0803 123 4567");
  });
});
