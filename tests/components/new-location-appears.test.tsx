// "A newly added location appears in the product form, filters and dashboard."
// Every list is driven by the locations table; here the API is mocked with fixture locations,
// including one "just added" by the owner, and we assert it shows up everywhere.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { makeCategory, makeLocation } from "../fixtures";
import ProductEdit from "@/admin/pages/ProductEdit";
import Dashboard from "@/admin/pages/Dashboard";
import Shop from "@/pages/Shop";

const existing = [makeLocation(), makeLocation()];
const added = makeLocation({ name: "Brand New Fixture Town", slug: "brand-new-fixture-town" });
const all = [...existing, added];
const category = makeCategory();

vi.mock("@/lib/api/admin", () => ({
  listLocations: vi.fn(async () => all),
  listAllCategories: vi.fn(async () => [category]),
  getAdminProduct: vi.fn(),
  saveProduct: vi.fn(),
  listAdminProducts: vi.fn(async () => []),
  listOrders: vi.fn(async () => []),
  listCampaigns: vi.fn(async () => []),
  reports: {
    summary: vi.fn(async () => ({ revenue: 0, orders: 0, aov: 0, items_revenue: 0, delivery_revenue: 0, discount_total: 0, refunds: 0, shipments: 0, split_orders: 0, split_share: 0 })),
    series: vi.fn(async () => []),
    byLocation: vi.fn(async () => all.map((l) => ({ location_id: l.id, name: l.name, is_active: true, sort_order: l.sort_order, orders: 0, shipments: 0, items_revenue: 0, delivery_revenue: 0 }))),
    inventory: vi.fn(async () => all.map((l) => ({ location_id: l.id, name: l.name, is_active: true, sort_order: l.sort_order, products: 0, active_products: 0, stock_yards: 0, stock_value: 0, low_stock: 0 }))),
    byProduct: vi.fn(async () => []),
    byCategory: vi.fn(async () => []),
  },
}));

vi.mock("@/lib/api/catalog", () => ({
  PAGE_SIZE: 12,
  listActiveLocations: vi.fn(async () => all),
  listCategories: vi.fn(async () => [category]),
  listColours: vi.fn(async () => []),
  listProducts: vi.fn(async () => ({ items: [], total: 0 })),
  getSettings: vi.fn(async () => ({ base_delivery_fee: 500000 })),
}));

beforeAll(() => {
  // Recharts' ResponsiveContainer needs ResizeObserver in jsdom.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function wrap(ui: ReactNode, path: string, pattern: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={pattern} element={ui} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("a newly added location appears everywhere", { timeout: 30_000 }, () => {
  it("in the admin product form's location dropdown", async () => {
    wrap(<ProductEdit />, "/admin/products/new", "/admin/products/new");
    const select = await screen.findByLabelText(/Location \(ships from\)/i);
    expect(await within(select).findByRole("option", { name: added.name })).toBeInTheDocument();
    for (const l of existing) expect(within(select).getByRole("option", { name: l.name })).toBeInTheDocument();
  });

  it("in the storefront 'Ships from' filter", async () => {
    wrap(<Shop />, "/shop", "/shop");
    const boxes = await screen.findAllByRole("checkbox", { name: added.name });
    expect(boxes.length).toBeGreaterThan(0);
  });

  it("in the dashboard location breakdown", async () => {
    wrap(<Dashboard />, "/admin", "/admin");
    // stock list under the chart
    expect(await screen.findByText(added.name, { selector: "span" })).toBeInTheDocument();
    // and the accessible table view of the sales-by-location chart
    const toggles = await screen.findAllByRole("button", { name: "Show table" });
    await userEvent.click(toggles[0]);
    expect(await screen.findByRole("cell", { name: added.name })).toBeInTheDocument();
  });
});
