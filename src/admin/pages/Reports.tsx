import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useState } from "react";
import { listLocations, reports } from "@/lib/api/admin";
import { formatNaira } from "@/lib/format";
import { LocationBars, SalesChart } from "../components/charts";
import { useDateRange } from "../components/DateRange";
import { Card, downloadCsv, Money, PageHeader, Stat, Table } from "../ui";

export default function Reports() {
  const { range, control } = useDateRange("30d");
  const [bucket, setBucket] = useState<"day" | "week" | "month">("day");
  const k = [range.from.toISOString(), range.to.toISOString()];
  const summary = useQuery({ queryKey: ["summary", ...k], queryFn: () => reports.summary(range.from, range.to) });
  const series = useQuery({ queryKey: ["series", ...k, bucket], queryFn: () => reports.series(range.from, range.to, bucket) });
  const byLoc = useQuery({ queryKey: ["by-location", ...k], queryFn: () => reports.byLocation(range.from, range.to) });
  const inventory = useQuery({ queryKey: ["inventory"], queryFn: reports.inventory });
  const byCat = useQuery({ queryKey: ["by-cat", ...k], queryFn: () => reports.byCategory(range.from, range.to) });
  const byProduct = useQuery({ queryKey: ["by-product-all", ...k], queryFn: () => reports.byProduct(range.from, range.to, 500) });
  const campaigns = useQuery({ queryKey: ["campaign-report", ...k], queryFn: () => reports.campaigns(range.from, range.to) });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const colorIndex = (id: string) => Math.max(0, locations.data?.findIndex((l) => l.id === id) ?? 0);
  const s = summary.data;
  const stamp = `${k[0].slice(0, 10)}_${k[1].slice(0, 10)}`;
  const n = (v: number) => Number(v) / 100;

  return (
    <div className="space-y-5">
      <PageHeader title="Sales & reports" subtitle="Paid orders only. Africa/Lagos time." />
      {control}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Revenue" value={s ? formatNaira(s.revenue) : "…"} hint="incl. delivery and VAT" />
        <Stat label="Orders" value={s?.orders ?? "…"} />
        <Stat label="Delivery fees" value={s ? formatNaira(s.delivery_revenue) : "…"} hint={s ? `${s.shipments} shipments` : undefined} />
        <Stat label="VAT collected" value={s ? formatNaira(s.tax_total) : "…"} />
        <Stat label="Discounts given" value={s ? formatNaira(s.discount_total) : "…"} />
        <Stat label="Split across locations" value={s ? `${s.split_share}%` : "…"} hint={s ? `${s.split_orders} orders` : undefined} />
      </div>

      <Card
        title="Revenue"
        actions={
          <div className="flex items-center gap-1">
            {(["day", "week", "month"] as const).map((b) => (
              <button key={b} aria-pressed={bucket === b} onClick={() => setBucket(b)} className={clsx("chip min-h-[36px] text-xs", bucket === b && "chip-active")}>{b}</button>
            ))}
            <button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => series.data && downloadCsv(`revenue-by-${bucket}_${stamp}.csv`, [["Period", "Revenue (₦)", "Orders"], ...series.data.map((r) => [r.bucket, n(r.revenue), r.orders])])}>CSV</button>
          </div>
        }
      >
        {series.data ? <SalesChart data={series.data} bucket={bucket} /> : <div className="skeleton h-64" />}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="Sales by origin location"
          actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => byLoc.data && downloadCsv(`sales-by-location_${stamp}.csv`, [["Location", "Active", "Orders", "Shipments", "Items (₦)", "Delivery (₦)"], ...byLoc.data.map((r) => [r.name, r.is_active ? "yes" : "no", r.orders, r.shipments, n(r.items_revenue), n(r.delivery_revenue)])])}>CSV</button>}
        >
          {byLoc.data && (
            <>
              <LocationBars label="Items revenue" data={byLoc.data.map((d) => ({ location_id: d.location_id, name: d.name, is_active: d.is_active, value: Number(d.items_revenue), colorIndex: colorIndex(d.location_id) }))} />
              <Table>
                <thead><tr><th>Location</th><th className="text-right">Orders</th><th className="text-right">Shipments</th><th className="text-right">Items</th><th className="text-right">Delivery</th></tr></thead>
                <tbody>
                  {byLoc.data.map((r) => (
                    <tr key={r.location_id}><td>{r.name}{!r.is_active && " (inactive)"}</td><td className="text-right">{r.orders}</td><td className="text-right">{r.shipments}</td><td className="text-right"><Money k={Number(r.items_revenue)} /></td><td className="text-right"><Money k={Number(r.delivery_revenue)} /></td></tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
        </Card>
        <Card
          title="Inventory by location (now)"
          actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => inventory.data && downloadCsv("inventory-by-location.csv", [["Location", "Products", "Active", "Stock yards", "Stock value (₦)", "Low stock"], ...inventory.data.map((r) => [r.name, r.products, r.active_products, r.stock_yards, n(r.stock_value), r.low_stock])])}>CSV</button>}
        >
          {inventory.data && (
            <>
              <LocationBars label="Stock value" data={inventory.data.map((d) => ({ location_id: d.location_id, name: d.name, is_active: d.is_active, value: Number(d.stock_value), colorIndex: colorIndex(d.location_id) }))} />
              <Table>
                <thead><tr><th>Location</th><th className="text-right">Products</th><th className="text-right">Yards</th><th className="text-right">Value</th><th className="text-right">Low</th></tr></thead>
                <tbody>
                  {inventory.data.map((r) => (
                    <tr key={r.location_id}><td>{r.name}</td><td className="text-right">{r.active_products}/{r.products}</td><td className="text-right">{Number(r.stock_yards).toLocaleString()}</td><td className="text-right"><Money k={Number(r.stock_value)} /></td><td className="text-right">{r.low_stock}</td></tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Sales by category" actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => byCat.data && downloadCsv(`sales-by-category_${stamp}.csv`, [["Category", "Revenue (₦)", "Yards", "Lines"], ...byCat.data.map((r) => [r.category_name, n(r.revenue), r.yards, r.lines])])}>CSV</button>}>
          <Table>
            <thead><tr><th>Category</th><th className="text-right">Yards</th><th className="text-right">Revenue</th></tr></thead>
            <tbody>
              {byCat.data?.map((r) => <tr key={r.category_name}><td>{r.category_name}</td><td className="text-right">{r.yards}</td><td className="text-right"><Money k={Number(r.revenue)} /></td></tr>)}
              {byCat.data?.length === 0 && <tr><td colSpan={3} className="text-muted">No sales in this range.</td></tr>}
            </tbody>
          </Table>
        </Card>
        <Card title="Discount cost per campaign" actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => campaigns.data && downloadCsv(`campaigns_${stamp}.csv`, [["Campaign", "Orders", "Revenue (₦)", "Discount given (₦)"], ...campaigns.data.map((r) => [r.name, r.orders, n(r.revenue), n(r.discount_given)])])}>CSV</button>}>
          <Table>
            <thead><tr><th>Campaign</th><th className="text-right">Orders</th><th className="text-right">Revenue</th><th className="text-right">Discount</th></tr></thead>
            <tbody>
              {campaigns.data?.map((r) => <tr key={r.campaign_id}><td>{r.name}</td><td className="text-right">{r.orders}</td><td className="text-right"><Money k={Number(r.revenue)} /></td><td className="text-right"><Money k={Number(r.discount_given)} /></td></tr>)}
            </tbody>
          </Table>
        </Card>
      </div>

      <Card title="Sales by product" actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => byProduct.data && downloadCsv(`sales-by-product_${stamp}.csv`, [["Product", "Orders", "Yards", "Revenue (₦)"], ...byProduct.data.map((r) => [r.product_name, r.orders, r.yards, n(r.revenue)])])}>CSV</button>}>
        <Table>
          <thead><tr><th>Product</th><th className="text-right">Orders</th><th className="text-right">Yards</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>
            {byProduct.data?.map((r) => <tr key={r.product_id}><td>{r.product_name}</td><td className="text-right">{r.orders}</td><td className="text-right">{r.yards}</td><td className="text-right"><Money k={Number(r.revenue)} /></td></tr>)}
            {byProduct.data?.length === 0 && <tr><td colSpan={4} className="text-muted">No sales in this range.</td></tr>}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
