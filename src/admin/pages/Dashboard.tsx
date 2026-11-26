import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { listAdminProducts, listCampaigns, listLocations, listOrders, reports } from "@/lib/api/admin";
import { formatDateTime, formatNaira } from "@/lib/format";
import { campaignStatus } from "@domain/campaigns.ts";
import { LocationBars, SalesChart } from "../components/charts";
import { useDateRange } from "../components/DateRange";
import { CampaignPill, Card, Money, PageHeader, PaymentPill, Stat } from "../ui";

export default function Dashboard() {
  const { range, control } = useDateRange("30d");
  const k = [range.from.toISOString(), range.to.toISOString()];
  const summary = useQuery({ queryKey: ["summary", ...k], queryFn: () => reports.summary(range.from, range.to) });
  const series = useQuery({ queryKey: ["series", ...k, range.bucket], queryFn: () => reports.series(range.from, range.to, range.bucket) });
  const byLoc = useQuery({ queryKey: ["by-location", ...k], queryFn: () => reports.byLocation(range.from, range.to) });
  const inventory = useQuery({ queryKey: ["inventory"], queryFn: reports.inventory });
  const topProducts = useQuery({ queryKey: ["top-products", ...k], queryFn: () => reports.byProduct(range.from, range.to, 5) });
  const topCats = useQuery({ queryKey: ["top-cats", ...k], queryFn: () => reports.byCategory(range.from, range.to) });
  const lowStock = useQuery({ queryKey: ["admin-products", "low"], queryFn: () => listAdminProducts({ status: "active", lowStock: true }) });
  const recent = useQuery({ queryKey: ["orders", "recent"], queryFn: () => listOrders({ limit: 6 }) });
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });

  // colour index = position in the full location list → stable per location across charts
  const colorIndex = (id: string) => Math.max(0, locations.data?.findIndex((l) => l.id === id) ?? 0);
  const s = summary.data;
  const activeCampaigns = (campaigns.data ?? []).filter((c) => {
    const st = campaignStatus({ isActive: c.is_active, startsAt: c.starts_at, endsAt: c.ends_at });
    return st === "live" || st === "scheduled";
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" subtitle="All times in Africa/Lagos." />
      {control}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue" value={s ? formatNaira(s.revenue) : "…"} hint={s && s.refunds > 0 ? `after ${formatNaira(s.refunds)} refunds` : undefined} />
        <Stat label="Paid orders" value={s?.orders ?? "…"} />
        <Stat label="Avg order value" value={s ? formatNaira(s.aov) : "…"} />
        <Stat label="Split orders" value={s ? `${s.split_share}%` : "…"} hint={s ? `${s.shipments} shipments · ${formatNaira(s.delivery_revenue)} delivery` : undefined} />
      </div>

      <Card title="Sales over time">{series.data ? <SalesChart data={series.data} bucket={range.bucket} /> : <div className="skeleton h-64" />}</Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Sales by origin location">
          {byLoc.data && (
            <LocationBars
              label="Items + delivery revenue"
              data={byLoc.data.map((d) => ({ location_id: d.location_id, name: d.name, is_active: d.is_active, value: Number(d.items_revenue) + Number(d.delivery_revenue), colorIndex: colorIndex(d.location_id) }))}
            />
          )}
        </Card>
        <Card title="Stock by location">
          {inventory.data && (
            <>
              <LocationBars
                label="Stock value"
                data={inventory.data.map((d) => ({ location_id: d.location_id, name: d.name, is_active: d.is_active, value: Number(d.stock_value), colorIndex: colorIndex(d.location_id) }))}
              />
              <ul className="mt-3 grid gap-1 text-xs text-muted sm:grid-cols-2">
                {inventory.data.map((d) => (
                  <li key={d.location_id}>
                    <span className="font-medium text-ink">{d.name}</span>: {Number(d.stock_yards).toLocaleString()} yds · {d.active_products} active
                    {Number(d.low_stock) > 0 && <span className="text-amber-deep"> · {d.low_stock} low</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Top products">
          <ol className="space-y-2 text-sm">
            {topProducts.data?.length === 0 && <li className="text-muted">No sales in this range.</li>}
            {topProducts.data?.map((p, i) => (
              <li key={p.product_id} className="flex justify-between gap-2">
                <span className="truncate">{i + 1}. {p.product_name}</span>
                <Money k={Number(p.revenue)} />
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Top categories">
          <ol className="space-y-2 text-sm">
            {topCats.data?.length === 0 && <li className="text-muted">No sales in this range.</li>}
            {topCats.data?.slice(0, 5).map((c) => (
              <li key={c.category_name} className="flex justify-between gap-2">
                <span>{c.category_name}</span>
                <Money k={Number(c.revenue)} />
              </li>
            ))}
          </ol>
        </Card>
        <Card title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-deep" /> Low stock</span>} actions={<Link to="/admin/products?low=1" className="text-xs underline">All</Link>}>
          <ul className="space-y-2 text-sm">
            {lowStock.data?.length === 0 && <li className="text-muted">Nothing low. 🎉</li>}
            {lowStock.data?.slice(0, 6).map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <Link to={`/admin/products/${p.id}`} className="truncate hover:underline">{p.name}</Link>
                <span className="whitespace-nowrap text-xs text-muted">{p.stock_yards} yds · {p.location_name}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Recent orders" actions={<Link to="/admin/orders" className="text-xs underline">All orders</Link>}>
          <ul className="divide-y divide-line text-sm">
            {recent.data?.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-cream/60">
                  <span className="min-w-0">
                    <span className="block font-medium">{o.order_number} · {o.customer_name}</span>
                    <span className="block text-xs text-muted">{formatDateTime(o.created_at)} · {o.shipments.map((sh) => sh.location_name).join(" + ")}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <Money k={o.grand_total} />
                    <PaymentPill s={o.payment_status} />
                  </span>
                </Link>
              </li>
            ))}
            {recent.data?.length === 0 && <li className="py-2 text-muted">No orders yet.</li>}
          </ul>
        </Card>
        <Card title="Live & upcoming campaigns" actions={<Link to="/admin/campaigns/new" className="text-xs underline">New</Link>}>
          <ul className="divide-y divide-line text-sm">
            {activeCampaigns.length === 0 && <li className="py-2 text-muted">No live or scheduled campaigns.</li>}
            {activeCampaigns.map((c) => (
              <li key={c.id}>
                <Link to={`/admin/campaigns/${c.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-xs text-muted">{formatDateTime(c.starts_at)} → {formatDateTime(c.ends_at)}</span>
                  </span>
                  <CampaignPill c={c} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
