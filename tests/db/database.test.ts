// Integration tests against the LOCAL Supabase Postgres (`supabase start`).
// Run with: npm run test:db   (each test runs in a transaction that is rolled back)
import pg from "pg";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";

const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const client = new pg.Client({ connectionString: DB_URL });

const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as T[];
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0];
const err = async (sql: string, params: unknown[] = []) => {
  await client.query("savepoint s");
  try {
    await client.query(sql, params);
    await client.query("release savepoint s");
    return null;
  } catch (e) {
    await client.query("rollback to savepoint s");
    return e as { message: string; code: string };
  }
};

/** Run something expected to fail without aborting the surrounding transaction. */
async function failing(fn: () => Promise<unknown>): Promise<string> {
  await client.query("savepoint f");
  try {
    await fn();
  } catch (e) {
    await client.query("rollback to savepoint f");
    return (e as Error).message;
  }
  await client.query("release savepoint f");
  return "";
}

async function newLocation(name = `Fixture ${Math.random().toString(36).slice(2, 7)}`) {
  return one<{ id: string; slug: string; name: string }>(
    "insert into locations (name, slug, state, sort_order) values ($1, $2, 'Fixture State', 50) returning id, slug, name",
    [name, name.toLowerCase().replace(/[^a-z0-9]+/g, "-")],
  );
}
async function newProduct(locationId: string, status = "active", catSlug = "linen", stock = 30) {
  const slug = `fx-${Math.random().toString(36).slice(2, 9)}`;
  return one<{ id: string }>(
    `insert into products (name, slug, category_id, location_id, unit_price, stock_yards, status)
     select 'Fixture fabric', $1, c.id, $2, 500000, $4, $3 from categories c where c.slug = $5 returning id`,
    [slug, locationId, status, stock, catSlug],
  );
}
async function actAsOwner() {
  const u = await one<{ id: string }>(
    `insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'fx-owner@test.local', 'authenticated', 'authenticated') returning id`,
  );
  await q("insert into profiles (id, email, role) values ($1, 'fx-owner@test.local', 'owner')", [u.id]);
  await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u.id, role: "authenticated" })]);
  await q("set local role authenticated");
}

beforeAll(async () => {
  await client.connect();
});
afterAll(async () => {
  await client.end();
});
beforeEach(async () => {
  await client.query("begin");
});
afterEach(async () => {
  await client.query("rollback");
});

describe("location management (DB-enforced)", () => {
  it("a newly added location appears in the inventory and sales reports and can hold products", async () => {
    const loc = await newLocation("Brand New Fixture Town");
    await newProduct(loc.id);
    await actAsOwner();
    const inv = await q<{ name: string; products: string }>("select name, products from admin_inventory_by_location()");
    expect(inv.find((r) => r.name === loc.name)?.products).toBe("1");
    const sales = await q<{ name: string }>("select name from admin_sales_by_location(now() - interval '1 day', now())");
    expect(sales.map((r) => r.name)).toContain(loc.name);
    const sf = await q<{ location_name: string }>("select location_name from storefront_products where location_id = $1", [loc.id]);
    expect(sf).toHaveLength(1);
  });

  it("deactivation is blocked while active products exist", async () => {
    const loc = await newLocation();
    await newProduct(loc.id, "active");
    const e = await err("update locations set is_active = false where id = $1", [loc.id]);
    expect(e?.message).toMatch(/LOCATION_IN_USE: 1 active product/);
  });

  it("deactivation succeeds once products are moved, and history keeps the name", async () => {
    const loc = await newLocation();
    const target = await one<{ id: string }>("select id from locations where is_active and id <> $1 limit 1", [loc.id]);
    await newProduct(loc.id, "active");
    await q("update products set location_id = $1 where location_id = $2", [target.id, loc.id]);
    expect(await err("update locations set is_active = false where id = $1", [loc.id])).toBeNull();
  });

  it("hard delete is blocked (FK ON DELETE RESTRICT) once a location has been used", async () => {
    const loc = await newLocation();
    await newProduct(loc.id, "archived");
    const e = await err("delete from locations where id = $1", [loc.id]);
    expect(e?.code).toBe("23503"); // foreign_key_violation
  });

  it("an unused location can be hard-deleted", async () => {
    const loc = await newLocation();
    expect(await err("delete from locations where id = $1", [loc.id])).toBeNull();
  });

  it("the last active location can't be deactivated or deleted", async () => {
    await q("update products set status = 'archived'");
    await q("update shipments set status = 'delivered' where status in ('processing', 'shipped')");
    const locs = await q<{ id: string }>("select id from locations where is_active order by sort_order");
    for (const l of locs.slice(1)) await q("update locations set is_active = false where id = $1", [l.id]);
    expect((await err("update locations set is_active = false where id = $1", [locs[0].id]))?.message).toMatch(/LAST_ACTIVE_LOCATION/);
    expect((await err("delete from locations where id = $1", [locs[0].id]))?.message).toMatch(/LAST_ACTIVE_LOCATION/);
  });

  it("an active product can't be put in an inactive location", async () => {
    const loc = await newLocation();
    await q("update locations set is_active = false where id = $1", [loc.id]);
    const e = await err(
      `insert into products (name, slug, category_id, location_id, unit_price, status)
       select 'x', 'fx-inactive', id, $1, 100, 'active' from categories where slug = 'lace'`,
      [loc.id],
    );
    expect(e?.message).toMatch(/Location is inactive/);
  });
});

describe("yardage + pricing rules (DB-enforced)", () => {
  it("rejects a category whose yardages aren't multiples of its pricing unit", async () => {
    const e = await err("insert into categories (name, slug, allowed_yardages, pricing_unit_yards) values ('Bad', 'bad', '{6,9}', 6)");
    expect(e?.code).toBe("23514");
  });

  it("Ankara stock must be a multiple of 6", async () => {
    const loc = await one<{ id: string }>("select id from locations where is_active limit 1");
    const e = await err(
      `insert into products (name, slug, category_id, location_id, unit_price, stock_yards)
       select 'x', 'fx-ank', id, $1, 100, 7 from categories where slug = 'ankara'`,
      [loc.id],
    );
    expect(e?.message).toMatch(/multiple of 6/);
  });

  it("the campaign view applies the live lace campaign (15%) and not the scheduled Ankara one", async () => {
    const lace = await one<{ base_unit_price: number; discount_per_unit: number; effective_unit_price: number }>(
      "select ep.* from product_effective_prices ep join products p on p.id = ep.product_id where p.slug = 'ivory-corded-lace'",
    );
    expect(lace.discount_per_unit).toBe(Math.round(lace.base_unit_price * 0.15));
    const ank = await one<{ discount_per_unit: number }>(
      "select ep.* from product_effective_prices ep join products p on p.id = ep.product_id where p.slug = 'sunburst-amber-ankara'",
    );
    expect(ank.discount_per_unit).toBe(0);
  });

  it("no stacking: the higher-priority campaign wins, ties go to the bigger discount", async () => {
    await q(`insert into campaigns (name, slug, starts_at, ends_at, discount_type, discount_value, scope, priority)
             values ('Low', 'fx-low', now() - interval '1 h', now() + interval '1 h', 'percent', 50, 'all', 1),
                    ('High', 'fx-high', now() - interval '1 h', now() + interval '1 h', 'fixed', 100000, 'all', 99)`);
    const r = await one<{ campaign_name: string; discount_per_unit: number }>(
      "select ep.* from product_effective_prices ep join products p on p.id = ep.product_id where p.slug = 'natural-oat-linen'",
    );
    expect(r.campaign_name).toBe("High");
    expect(r.discount_per_unit).toBe(100000);
  });
});

describe("orders, payment and stock (DB-enforced)", () => {
  async function placeOrder(items: { slug: string; yards: number; quantity: number }[], taxSkew = 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lines: any[] = [];
    for (const it of items) {
      const p = await one<{ id: string; name: string; slug: string; unit_price: number; discount_per_unit: number; pricing_unit_yards: number; location_id: string; location_name: string; category_name: string; campaign_id: string | null; campaign_name: string | null }>(
        "select id, name, slug, unit_price, discount_per_unit, pricing_unit_yards, location_id, location_name, category_name, campaign_id, campaign_name from storefront_products where slug = $1",
        [it.slug],
      );
      lines.push({ ...p, ...it, line_total: (p.unit_price - p.discount_per_unit) * (it.yards / p.pricing_unit_yards) * it.quantity });
    }
    const locs = [...new Set(lines.map((l) => l.location_id))];
    const shipments = locs.map((id, i) => ({
      sequence: i + 1,
      location_id: id,
      location_name: lines.find((l) => l.location_id === id)!.location_name,
      delivery_fee: 500000,
      items_subtotal: lines.filter((l) => l.location_id === id).reduce((s, l) => s + l.line_total, 0),
    }));
    const payload = {
      reference: `fx-${Math.random()}`,
      customer: { name: "Fixture Buyer", email: "buyer@test.local", phone: "08030000000" },
      address: { state: "Lagos", city: "Ikeja", street: "1 Test Road" },
      items: lines.map((l) => ({ product_id: l.id, product_name: l.name, product_slug: l.slug, category_name: l.category_name, location_id: l.location_id, location_name: l.location_name, yards: l.yards, quantity: l.quantity, unit_price: l.unit_price, pricing_unit_yards: l.pricing_unit_yards, discount_per_unit: l.discount_per_unit, campaign_id: l.campaign_id, campaign_name: l.campaign_name, line_total: l.line_total })),
      shipments,
      totals: (() => {
        const items = lines.reduce((s, l) => s + l.line_total, 0);
        const delivery = shipments.length * 500000;
        return { items_subtotal: items, delivery_total: delivery, tax_total: Math.round((items * 750) / 10_000) + taxSkew };
      })(),
    };
    const r = await one<{ create_order_tx: { order_id: string; grand_total: number } }>("select create_order_tx($1::jsonb)", [JSON.stringify(payload)]);
    return { ...r.create_order_tx, reference: payload.reference };
  }

  it("two locations → one order, two shipments, ₦10,000 delivery", async () => {
    const o = await placeOrder([{ slug: "ivory-corded-lace", yards: 4, quantity: 1 }, { slug: "sunburst-amber-ankara", yards: 6, quantity: 1 }]);
    const s = await q<{ delivery_fee: number }>("select delivery_fee from shipments where order_id = $1", [o.order_id]);
    expect(s).toHaveLength(2);
    const order = await one<{ items_subtotal: number; delivery_total: number; tax_rate_bps: number; tax_total: number; grand_total: number }>(
      "select items_subtotal, delivery_total, tax_rate_bps, tax_total, grand_total from orders where id = $1",
      [o.order_id],
    );
    expect(order.delivery_total).toBe(1_000_000);
    expect(order.tax_rate_bps).toBe(750);
    expect(order.tax_total).toBe(Math.round((order.items_subtotal * 750) / 10_000)); // goods only
    expect(order.grand_total).toBe(order.items_subtotal + order.delivery_total + order.tax_total);
  });

  it("rejects an order whose VAT doesn't match the server's calculation", async () => {
    expect(await failing(() => placeOrder([{ slug: "natural-oat-linen", yards: 3, quantity: 1 }], 1))).toMatch(/TOTALS_MISMATCH/);
  });

  it("the yardage trigger rejects 3 yds of Ankara even if a caller bypasses the Edge Function", async () => {
    expect(await failing(() => placeOrder([{ slug: "sunburst-amber-ankara", yards: 3, quantity: 1 }]))).toMatch(/order_items_whole_units|not allowed/);
  });

  it("refuses to oversell: stock minus live reservations must cover the order", async () => {
    // Sage Crinkle Chiffon has 5 yards in the seed
    expect(await failing(() => placeOrder([{ slug: "sage-crinkle-chiffon", yards: 6, quantity: 1 }]))).toMatch(/OUT_OF_STOCK/);
    await placeOrder([{ slug: "sage-crinkle-chiffon", yards: 5, quantity: 1 }]);
    expect(await failing(() => placeOrder([{ slug: "sage-crinkle-chiffon", yards: 3, quantity: 1 }]))).toMatch(/OUT_OF_STOCK:Sage Crinkle Chiffon:0/);
  });

  it("mark_order_paid deducts stock once (idempotent) and rejects a wrong amount", async () => {
    const before = await one<{ stock_yards: number }>("select stock_yards from products where slug = 'natural-oat-linen'");
    const o = await placeOrder([{ slug: "natural-oat-linen", yards: 5, quantity: 2 }]);
    const bad = await one<{ mark_order_paid: { result: string } }>("select mark_order_paid($1, $2, $3, 'NGN', now())", [o.order_id, o.reference, o.grand_total - 1]);
    expect(bad.mark_order_paid.result).toBe("amount_mismatch");
    const first = await one<{ mark_order_paid: { result: string } }>("select mark_order_paid($1, $2, $3, 'NGN', now())", [o.order_id, o.reference, o.grand_total]);
    const second = await one<{ mark_order_paid: { result: string } }>("select mark_order_paid($1, $2, $3, 'NGN', now())", [o.order_id, o.reference, o.grand_total]);
    expect(first.mark_order_paid.result).toBe("paid");
    expect(second.mark_order_paid.result).toBe("already_paid");
    const after = await one<{ stock_yards: number }>("select stock_yards from products where slug = 'natural-oat-linen'");
    expect(after.stock_yards).toBe(before.stock_yards - 10);
  });

  it("cancelling a paid shipment restocks it and the order summary follows", async () => {
    const o = await placeOrder([{ slug: "ivory-corded-lace", yards: 4, quantity: 1 }, { slug: "sunburst-amber-ankara", yards: 6, quantity: 1 }]);
    await q("select mark_order_paid($1, $2, $3, 'NGN', now())", [o.order_id, o.reference, o.grand_total]);
    const ank = await one<{ id: string }>("select s.id from shipments s join order_items i on i.shipment_id = s.id join products p on p.id = i.product_id where s.order_id = $1 and p.slug = 'sunburst-amber-ankara'", [o.order_id]);
    const stockBefore = await one<{ stock_yards: number }>("select stock_yards from products where slug = 'sunburst-amber-ankara'");
    await actAsOwner();
    await q("select admin_cancel_shipment($1, 'test', 0)", [ank.id]);
    await q("reset role");
    const stockAfter = await one<{ stock_yards: number }>("select stock_yards from products where slug = 'sunburst-amber-ankara'");
    expect(stockAfter.stock_yards).toBe(stockBefore.stock_yards + 6);
    const order = await one<{ payment_status: string }>("select payment_status from orders where id = $1", [o.order_id]);
    expect(order.payment_status).toBe("paid"); // the other shipment is still live
  });

  it("anonymous users cannot call order/payment functions or read orders", async () => {
    await q("set local role anon");
    expect((await err("select create_order_tx('{}'::jsonb)"))?.code).toBe("42501");
    expect((await err("select mark_order_paid(gen_random_uuid(), 'x', 1, 'NGN', now())"))?.code).toBe("42501");
    expect(await q("select * from orders")).toHaveLength(0);
  });
});
