// Small admin UI kit: dense, mobile-friendly.
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { formatNaira } from "@/lib/format";
import type { PaymentStatus, ShipmentStatus } from "@/lib/types";
import { PAYMENT_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@domain/orders.ts";
import { campaignStatus, type CampaignStatus } from "@domain/campaigns.ts";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-medium">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-card border border-line bg-white", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          {title && <h2 className="font-sans text-sm font-semibold">{title}</h2>}
          {actions}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const tone = {
  green: "bg-emerald-100 text-emerald-900",
  amber: "bg-amber-100 text-ink",
  ink: "bg-ink text-white",
  muted: "bg-cream-200 text-muted",
  red: "bg-red-100 text-red-900",
  blue: "bg-sky-100 text-sky-900",
};
export function Pill({ children, t = "muted" }: { children: ReactNode; t?: keyof typeof tone }) {
  return <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", tone[t])}>{children}</span>;
}

export function PaymentPill({ s }: { s: PaymentStatus }) {
  const t = s === "paid" ? "green" : s === "pending_payment" ? "amber" : s === "refunded" ? "blue" : "red";
  return <Pill t={t}>{PAYMENT_STATUS_LABEL[s]}</Pill>;
}
export function ShipmentPill({ s, prefix }: { s: ShipmentStatus; prefix?: string }) {
  const t = s === "delivered" ? "green" : s === "shipped" ? "ink" : s === "cancelled" ? "red" : "amber";
  return <Pill t={t}>{prefix ? `${prefix} · ` : ""}{SHIPMENT_STATUS_LABEL[s]}</Pill>;
}
export function CampaignPill({ c }: { c: { is_active: boolean; starts_at: string; ends_at: string } }) {
  const s: CampaignStatus = campaignStatus({ isActive: c.is_active, startsAt: c.starts_at, endsAt: c.ends_at });
  const t = s === "live" ? "green" : s === "scheduled" ? "blue" : s === "ended" ? "muted" : "red";
  return <Pill t={t}>{s[0].toUpperCase() + s.slice(1)}</Pill>;
}

export function Money({ k }: { k: number }) {
  return <span className="tabular-nums">{formatNaira(k)}</span>;
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function Confirm({
  open,
  title,
  children,
  confirmLabel = "Confirm",
  danger,
  busy,
  disabled,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className={clsx("btn", danger ? "bg-red-700 text-white hover:bg-red-800" : "btn-primary")} onClick={onConfirm} disabled={busy || disabled}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="space-y-3 p-5 text-sm">{children}</div>
    </Overlay>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const show = (text: string, error = false) => {
    setMsg({ text, error });
    window.setTimeout(() => setMsg(null), 3500);
  };
  const node = msg && (
    <div role="status" aria-live="polite" className={clsx("fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full px-5 py-3 text-sm shadow-lift lg:bottom-6", msg.error ? "bg-red-700 text-white" : "bg-ink text-white")}>
      {msg.text}
    </div>
  );
  return { show, node };
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong";
}

/** Download rows as CSV (Excel-friendly UTF-8 BOM). */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] text-left text-sm [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted">
        {children}
      </table>
    </div>
  );
}
