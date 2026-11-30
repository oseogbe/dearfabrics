// Happy path (spec §10):
//  1. Add a Lagos fabric and a Kano Ankara (6 yds) to the cart.
//  2. Checkout shows 2 shipments and ₦10,000 delivery.
//  3. Pay in Paystack test mode (local mock by default, real test checkout if configured).
//  4. Admin shows the order as paid with two shipments.
//  5. Mark one shipment delivered.
//  6. Tracking shows "Partially delivered".
import { expect, test, type Page } from "@playwright/test";

// Seeded demo products (supabase/seed.sql). Their locations come from the seed, not code.
const LAGOS_FABRIC = process.env.E2E_LAGOS_PRODUCT ?? "ivory-corded-lace";
const KANO_ANKARA = process.env.E2E_KANO_PRODUCT ?? "sunburst-amber-ankara";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "owner@dearfabrics.test";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "OwnerPass123!";
const CUSTOMER_EMAIL = `e2e+${Date.now()}@example.com`;

async function addToCart(page: Page, slug: string, yardsLabel: string) {
  await page.goto(`/product/${slug}`);
  await page.getByRole("radio", { name: yardsLabel }).click();
  await expect(page.getByRole("radio", { name: yardsLabel })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Add to cart" }).last().click();
  const drawer = page.getByRole("dialog", { name: "Your cart" });
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
}

test("two-location order: checkout → pay → admin → partial delivery → tracking", async ({ page }) => {
  // 1. cart
  await addToCart(page, LAGOS_FABRIC, "3 yds");
  await page.goto(`/product/${KANO_ANKARA}`);
  await expect(page.getByText(/Adds a separate shipment \(\+₦5,000 delivery\)/)).toBeVisible();
  await addToCart(page, KANO_ANKARA, "6 yds (1 piece)");

  // 2. checkout shows two shipments and ₦10,000 delivery
  await page.goto("/checkout");
  await expect(page.getByText(/ship from 2 locations and will arrive as 2 separate packages/)).toBeVisible();
  await expect(page.getByText(/Shipment 1 of 2 · Ships from/)).toBeVisible();
  await expect(page.getByText(/Shipment 2 of 2 · Ships from/)).toBeVisible();
  const delivery = page.locator("dl div").filter({ hasText: "Delivery (2 shipments × ₦5,000)" });
  await expect(delivery).toContainText("₦10,000");

  await page.getByLabel("Full name").fill("E2E Customer");
  await page.getByLabel("Email", { exact: true }).fill(CUSTOMER_EMAIL);
  await page.getByLabel("Phone", { exact: true }).fill("0803 123 4567");
  await page.getByLabel("State").selectOption("Lagos");
  await page.getByLabel("City / LGA").fill("Ikeja");
  // VAT line, and per-shipment delivery times once the address is known (customer is in Lagos)
  await expect(page.locator("dl div").filter({ hasText: "VAT (7.5%)" })).toBeVisible();
  await expect(page.getByText(/Ships from Lagos/).locator("..").locator("..")).toContainText("Est. delivery 1–2 days");
  await expect(page.getByText(/Ships from Kano/).locator("..").locator("..")).toContainText("Est. delivery 3–8 days");
  await page.getByLabel("Street address").fill("12 Allen Avenue");

  // 3. pay (Paystack test mode)
  await page.getByRole("button", { name: /Pay now|Pay ₦/ }).first().click();
  await page.waitForURL((u) => u.pathname !== "/checkout", { timeout: 60_000 });
  if (await page.locator("#pay-success").count()) {
    await page.locator("#pay-success").click(); // local Paystack mock
  } else {
    test.skip(!process.env.E2E_REAL_PAYSTACK, "Real Paystack checkout must be completed manually or with a test card script");
  }
  await page.waitForURL(/\/order\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: /Thank you/ })).toBeVisible({ timeout: 60_000 });
  const orderNumber = (await page.locator("strong", { hasText: /^DF\d{6}-\d+$/ }).first().textContent())!.trim();
  const orderId = page.url().match(/\/order\/([0-9a-f-]{36})/)![1];

  // 4. admin: paid, two shipments
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: true }).fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin$/);
  await page.goto(`/admin/orders/${orderId}`);
  await expect(page.getByRole("heading", { name: `Order ${orderNumber}` })).toBeVisible();
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Shipment 1 of 2 ·/)).toBeVisible();
  await expect(page.getByText(/Shipment 2 of 2 ·/)).toBeVisible();

  // 5. mark one shipment delivered
  await page.getByRole("button", { name: "Mark delivered" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: /marked delivered/ })).toBeVisible();
  await expect(page.getByText("Partially delivered").first()).toBeVisible();

  // 6. public tracking shows "Partially delivered"
  await page.goto(`/track?order=${encodeURIComponent(orderNumber)}`);
  await page.getByLabel("Email or phone").fill(CUSTOMER_EMAIL);
  await page.getByRole("button", { name: "Track" }).click();
  await expect(page.getByText("Partially delivered")).toBeVisible();
  await expect(page.getByText(/· Delivered$/i).first()).toBeVisible();
});
