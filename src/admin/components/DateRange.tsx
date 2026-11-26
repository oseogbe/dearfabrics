import clsx from "clsx";
import { useMemo, useState } from "react";
import { lagosStartOfDay } from "@/lib/format";

export type RangeKey = "today" | "7d" | "30d" | "90d" | "custom";
export interface Range {
  key: RangeKey;
  from: Date;
  to: Date;
  bucket: "day" | "week" | "month";
}

const DAY = 86_400_000;

export function computeRange(key: RangeKey, customFrom?: string, customTo?: string): Range {
  const startToday = lagosStartOfDay();
  const tomorrow = new Date(startToday.getTime() + DAY);
  switch (key) {
    case "today":
      return { key, from: startToday, to: tomorrow, bucket: "day" };
    case "7d":
      return { key, from: new Date(startToday.getTime() - 6 * DAY), to: tomorrow, bucket: "day" };
    case "30d":
      return { key, from: new Date(startToday.getTime() - 29 * DAY), to: tomorrow, bucket: "day" };
    case "90d":
      return { key, from: new Date(startToday.getTime() - 89 * DAY), to: tomorrow, bucket: "week" };
    case "custom": {
      const from = customFrom ? lagosStartOfDay(new Date(`${customFrom}T12:00:00Z`)) : new Date(startToday.getTime() - 29 * DAY);
      const to = customTo ? new Date(lagosStartOfDay(new Date(`${customTo}T12:00:00Z`)).getTime() + DAY) : tomorrow;
      const days = (to.getTime() - from.getTime()) / DAY;
      return { key, from, to, bucket: days > 120 ? "month" : days > 45 ? "week" : "day" };
    }
  }
}

export function useDateRange(initial: RangeKey = "30d") {
  const [key, setKey] = useState<RangeKey>(initial);
  const [customFrom, setFrom] = useState("");
  const [customTo, setTo] = useState("");
  const range = useMemo(() => computeRange(key, customFrom, customTo), [key, customFrom, customTo]);
  const control = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
      {(["today", "7d", "30d", "90d", "custom"] as RangeKey[]).map((k) => (
        <button key={k} type="button" aria-pressed={key === k} onClick={() => setKey(k)} className={clsx("chip min-h-[40px]", key === k && "chip-active")}>
          {k === "today" ? "Today" : k === "custom" ? "Custom" : k.replace("d", " days")}
        </button>
      ))}
      {key === "custom" && (
        <span className="flex items-center gap-2">
          <label className="sr-only" htmlFor="range-from">From</label>
          <input id="range-from" type="date" className="input min-h-[40px] w-auto py-1.5" value={customFrom} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-muted">to</span>
          <label className="sr-only" htmlFor="range-to">To</label>
          <input id="range-to" type="date" className="input min-h-[40px] w-auto py-1.5" value={customTo} onChange={(e) => setTo(e.target.value)} />
        </span>
      )}
    </div>
  );
  return { range, control };
}
