import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { timeRemaining } from "@domain/campaigns.ts";
import { RayLines } from "../brand/Brand";

export function SectionTitle({
  eyebrow,
  title,
  action,
  className,
  rays,
  center,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
  className?: string;
  rays?: boolean;
  /** Centre the eyebrow and title (no `action`). */
  center?: boolean;
}) {
  return (
    <div className={clsx("relative mb-6 flex items-end gap-4 sm:mb-8", center ? "justify-center text-center" : "justify-between", className)}>
      <div className="relative">
        {rays && <RayLines className="absolute -left-6 -top-10 h-20 w-40 text-amber" />}
        {eyebrow && <p className="eyebrow relative">{eyebrow}</p>}
        <h2 className="relative mt-1 text-3xl font-medium sm:text-4xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone = "amber", className }: { children: ReactNode; tone?: "amber" | "ink" | "muted" | "green" | "red"; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
        tone === "amber" && "bg-amber text-ink",
        tone === "ink" && "bg-ink text-white",
        tone === "muted" && "bg-cream-200 text-muted",
        tone === "green" && "bg-emerald-100 text-emerald-900",
        tone === "red" && "bg-red-100 text-red-900",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function QuantityStepper({
  value,
  onChange,
  max = 50,
  label = "Quantity",
  size = "md",
}: {
  value: number;
  onChange: (v: number) => void;
  max?: number;
  label?: string;
  size?: "sm" | "md";
}) {
  const h = size === "sm" ? "h-10" : "h-11";
  return (
    <div className={clsx("inline-flex items-center rounded-full border border-line-strong", h)} role="group" aria-label={label}>
      <button
        type="button"
        className={clsx("grid w-11 place-items-center rounded-l-full hover:bg-cream-200 disabled:opacity-40", h)}
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label={`Decrease ${label.toLowerCase()}`}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-[2ch] text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={clsx("grid w-11 place-items-center rounded-r-full hover:bg-cream-200 disabled:opacity-40", h)}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`Increase ${label.toLowerCase()}`}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Countdown({ endsAt, className, compact }: { endsAt: string; className?: string; compact?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const t = timeRemaining(endsAt, now);
  const parts: [number, string][] = [
    [t.days, "d"],
    [t.hours, "h"],
    [t.minutes, "m"],
    [t.seconds, "s"],
  ];
  const label = `Ends in ${t.days} days, ${t.hours} hours, ${t.minutes} minutes`;
  return (
    <span className={clsx("inline-flex gap-1.5 tabular-nums", className)} aria-label={label} role="timer">
      {parts
        .filter(([, u], i) => !compact || i < 3 || u === "s")
        .map(([v, u]) => (
          <span key={u} aria-hidden className="inline-flex min-w-[2.6rem] items-baseline justify-center rounded-lg bg-ink px-2 py-1 font-semibold text-white">
            {String(v).padStart(2, "0")}
            <span className="ml-0.5 text-[10px] font-medium text-amber">{u}</span>
          </span>
        ))}
    </span>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card bg-cream px-6 py-14 text-center">
      <h2 className="text-2xl font-medium">{title}</h2>
      {children && <div className="mt-2 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      {children}
    </div>
  );
}
