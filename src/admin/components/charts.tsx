// Charts follow the dataviz rules: one axis, thin marks, recessive grid, hover tooltips,
// text in ink tokens, location colours fixed per entity (palette by index) + always labelled.
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNaira } from "@/lib/format";
import { paletteColor } from "@domain/locations.ts";

const compactNaira = (kobo: number) => {
  const n = kobo / 100;
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}m`;
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}k`;
  return `₦${n}`;
};

const axisProps = { stroke: "#8C867E", fontSize: 11, tickLine: false, axisLine: false } as const;

function TooltipBox({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lift">
      <p className="font-semibold text-ink">{title}</p>
      {rows.map(([k, v]) => (
        <p key={k} className="mt-0.5 flex justify-between gap-4 text-muted">
          <span>{k}</span>
          <span className="font-medium tabular-nums text-ink">{v}</span>
        </p>
      ))}
    </div>
  );
}

export function SalesChart({ data, bucket }: { data: { bucket: string; revenue: number; orders: number }[]; bucket: "day" | "week" | "month" }) {
  const fmt = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString("en-NG", bucket === "month" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  return (
    <figure>
      <figcaption className="sr-only">Revenue by {bucket}</figcaption>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFAE0D" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#FFAE0D" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#EFEAE2" />
            <XAxis dataKey="bucket" tickFormatter={fmt} {...axisProps} minTickGap={24} />
            <YAxis tickFormatter={compactNaira} {...axisProps} width={56} />
            <Tooltip
              cursor={{ stroke: "#0A0A0A", strokeWidth: 1, strokeDasharray: "3 3" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={fmt(String(payload[0].payload.bucket))}
                    rows={[
                      ["Revenue", formatNaira(Number(payload[0].payload.revenue))],
                      ["Orders", String(payload[0].payload.orders)],
                    ]}
                  />
                ) : null
              }
            />
            <Area isAnimationActive={false} type="monotone" dataKey="revenue" stroke="#B87800" strokeWidth={2} fill="url(#rev)" activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export interface LocationBarDatum {
  location_id: string;
  name: string;
  value: number;
  colorIndex: number;
  is_active?: boolean;
}

/** Horizontal bars, one per location (any number). Bars are labelled by name on the axis. */
export function LocationBars({ data, format = formatNaira, label }: { data: LocationBarDatum[]; format?: (n: number) => string; label: string }) {
  const [showTable, setShowTable] = useState(false);
  const height = Math.max(120, data.length * 40 + 24);
  return (
    <figure>
      <figcaption className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        <button className="underline" onClick={() => setShowTable((v) => !v)}>{showTable ? "Show chart" : "Show table"}</button>
      </figcaption>
      {showTable ? (
        <table className="w-full text-sm">
          <tbody>
            {data.map((d) => (
              <tr key={d.location_id} className="border-b border-line">
                <td className="py-1.5">{d.name}{d.is_active === false && " (inactive)"}</td>
                <td className="py-1.5 text-right tabular-nums">{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} barCategoryGap={8}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" {...axisProps} width={92} tick={{ fill: "#0A0A0A", fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "#F3EDE3" }}
                content={({ active, payload }) =>
                  active && payload?.length ? <TooltipBox title={String(payload[0].payload.name)} rows={[[label, format(Number(payload[0].payload.value))]]} /> : null
                }
              />
              <Bar isAnimationActive={false}
                dataKey="value"
                radius={[0, 4, 4, 0]}
                maxBarSize={22}
                label={{ position: "right", fontSize: 11, fill: "#5F5A53", formatter: (v: unknown) => format(Number(v)) }}
              >
                {data.map((d) => (
                  <Cell key={d.location_id} fill={paletteColor(d.colorIndex)} fillOpacity={d.is_active === false ? 0.45 : 1} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
