import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { listNewsletter, reports } from "@/lib/api/admin";
import { formatDate } from "@/lib/format";
import { Card, downloadCsv, Money, PageHeader, Table } from "../ui";

/** Derived from paid orders: customers don't need accounts. */
export default function Customers() {
  const customers = useQuery({ queryKey: ["customers"], queryFn: reports.customers });
  const newsletter = useQuery({ queryKey: ["newsletter"], queryFn: listNewsletter });
  const [q, setQ] = useState("");
  const rows = (customers.data ?? []).filter((c) => !q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        subtitle="Everyone who has paid for an order, grouped by email."
        actions={<button className="btn-ghost" onClick={() => downloadCsv("customers.csv", [["Name", "Email", "Phone", "Orders", "Total spent (₦)", "Last order"], ...rows.map((c) => [c.name, c.email, c.phone, c.orders, Number(c.total_spent) / 100, c.last_order_at])])}>Export CSV</button>}
      />
      <input className="input max-w-sm" type="search" placeholder="Search customers…" aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
      <Card>
        <Table>
          <thead><tr><th>Name</th><th>Contact</th><th className="text-right">Orders</th><th className="text-right">Total spent</th><th className="text-right">Last order</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.email}>
                <td><Link className="hover:underline" to={`/admin/orders?q=${encodeURIComponent(c.email)}`}>{c.name}</Link></td>
                <td className="text-xs">{c.email}<br />{c.phone}</td>
                <td className="text-right">{c.orders}</td>
                <td className="text-right"><Money k={Number(c.total_spent)} /></td>
                <td className="text-right text-xs">{c.last_order_at && formatDate(c.last_order_at)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="text-muted">No customers yet.</td></tr>}
          </tbody>
        </Table>
      </Card>
      <Card title={`Newsletter subscribers (${newsletter.data?.length ?? 0})`} actions={<button className="btn-ghost h-9 min-h-0 text-xs" onClick={() => newsletter.data && downloadCsv("newsletter.csv", [["Email", "Joined"], ...newsletter.data.map((r) => [r.email, r.created_at])])}>CSV</button>}>
        <ul className="max-h-64 overflow-y-auto text-sm">
          {newsletter.data?.map((r) => <li key={r.email} className="flex justify-between border-b border-line py-1.5"><span>{r.email}</span><span className="text-xs text-muted">{formatDate(r.created_at)}</span></li>)}
        </ul>
      </Card>
    </div>
  );
}
