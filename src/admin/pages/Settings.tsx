import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { ErrorNote } from "@/components/ui/bits";
import {
  archiveLocationProducts,
  deleteLocation,
  getAdminSettings,
  getLocationUsage,
  listLocations,
  moveLocationProducts,
  reorderLocations,
  saveSettings,
  setLocationActive,
  staff,
  upsertLocation,
} from "@/lib/api/admin";
import { formatNaira, koboToNaira, nairaToKobo } from "@/lib/format";
import { paystackMode } from "@/lib/config";
import type { Location, Profile, Settings as SettingsT } from "@/lib/types";
import { deactivationBlockers, hardDeleteBlockers, slugify } from "@domain/locations.ts";
import { useAuth } from "../auth";
import { Card, Confirm, errMsg, Field, PageHeader, Pill, useToast } from "../ui";

export default function Settings() {
  const toast = useToast();
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title="Settings" subtitle="Owner only." />
      <StoreSettings onToast={toast.show} />
      <LocationsManager onToast={toast.show} />
      <StaffManager onToast={toast.show} />
      <Card title="Payments">
        <p className="text-sm">
          Paystack mode:{" "}
          <Pill t={paystackMode === "live" ? "green" : "amber"}>{paystackMode === "live" ? "LIVE" : paystackMode === "test" ? "TEST" : "Not configured"}</Pill>
        </p>
        <p className="mt-2 text-xs text-muted">Detected from the public key in this build. Switch to live keys by updating the site's VITE_PAYSTACK_PUBLIC_KEY and the server's PAYSTACK_SECRET_KEY (see README).</p>
      </Card>
      {toast.node}
    </div>
  );
}

type Toast = (m: string, err?: boolean) => void;

function StoreSettings({ onToast }: { onToast: Toast }) {
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ["admin-settings"], queryFn: getAdminSettings });
  const [v, setV] = useState<Partial<SettingsT> & { fee?: string; emails?: string }>({});
  useEffect(() => {
    if (s.data) setV({ ...s.data, fee: String(koboToNaira(s.data.base_delivery_fee)), emails: s.data.notification_emails.join(", ") });
  }, [s.data]);
  const save = useMutation({
    mutationFn: () =>
      saveSettings({
        store_name: v.store_name,
        tagline: v.tagline,
        contact_email: v.contact_email || null,
        contact_phone: v.contact_phone || null,
        whatsapp_number: (v.whatsapp_number ?? "").replace(/\D/g, "") || null,
        instagram_url: v.instagram_url || null,
        facebook_url: v.facebook_url || null,
        tiktok_url: v.tiktok_url || null,
        base_delivery_fee: nairaToKobo(Number(v.fee) || 0),
        pending_order_ttl_minutes: Number(v.pending_order_ttl_minutes) || 30,
        notification_emails: (v.emails ?? "").split(/[,\s]+/).filter(Boolean),
      }),
    onSuccess: () => {
      onToast("Settings saved");
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e) => onToast(errMsg(e), true),
  });
  const inp = (k: keyof typeof v, label: string, hint?: string, type = "text") => (
    <Field label={label} htmlFor={`s-${String(k)}`} hint={hint}>
      <input id={`s-${String(k)}`} type={type} className="input" value={(v[k] as string | number | undefined) ?? ""} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />
    </Field>
  );
  return (
    <Card title="Store">
      <div className="grid gap-4 sm:grid-cols-2">
        {inp("store_name", "Store name")}
        {inp("tagline", "Tagline")}
        {inp("contact_email", "Contact email", undefined, "email")}
        {inp("contact_phone", "Contact phone")}
        {inp("whatsapp_number", "WhatsApp number", "International format, e.g. 2348031234567")}
        {inp("instagram_url", "Instagram URL")}
        {inp("facebook_url", "Facebook URL")}
        {inp("tiktok_url", "TikTok URL")}
        {inp("fee", "Delivery fee per shipment (₦)", `Currently ${formatNaira(s.data?.base_delivery_fee ?? 0)} per shipment. Applies to new orders.`)}
        {inp("pending_order_ttl_minutes", "Unpaid orders expire after (minutes)", "Stock is held for unpaid orders until then.")}
        <div className="sm:col-span-2">{inp("emails", "New-order notification emails", "Comma separated. Requires email (Resend) to be configured.")}</div>
      </div>
      <button className="btn-primary mt-4" onClick={() => save.mutate()} disabled={save.isPending}>Save</button>
    </Card>
  );
}

// ── Locations ───────────────────────────────────────────────────────────────
function LocationsManager({ onToast }: { onToast: Toast }) {
  const qc = useQueryClient();
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const [editing, setEditing] = useState<Partial<Location> | null>(null);
  const [deactivating, setDeactivating] = useState<Location | null>(null);
  const [deleting, setDeleting] = useState<Location | null>(null);
  const list = locations.data ?? [];
  const activeCount = list.filter((l) => l.is_active).length;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["locations"] });
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };

  const move = async (i: number, dir: -1 | 1) => {
    const ids = list.map((l) => l.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await reorderLocations(ids);
    refresh();
  };

  return (
    <Card title="Locations (cities where stock is held)" actions={<button className="btn-outline h-9 min-h-0 px-3 text-xs" onClick={() => setEditing({ is_active: true })}><Plus className="h-4 w-4" /> Add city</button>}>
      <p className="mb-3 text-xs text-muted">New cities appear immediately in the product form, shop filter, shipment queues, dashboard and reports. Deactivating keeps all history.</p>
      <ul className="divide-y divide-line">
        {list.map((l, i) => (
          <li key={l.id} className="flex flex-wrap items-center gap-2 py-2.5">
            <div className="flex">
              <button className="btn-ghost h-9 w-9 min-h-0 px-0" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${l.name} up`}><ArrowUp className="h-4 w-4" /></button>
              <button className="btn-ghost h-9 w-9 min-h-0 px-0" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Move ${l.name} down`}><ArrowDown className="h-4 w-4" /></button>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{l.name} <span className="text-xs font-normal text-muted">· {l.state}</span> {!l.is_active && <Pill t="red">Inactive</Pill>}</p>
              <p className="text-xs text-muted">{l.delivery_estimate_text ?? "No delivery estimate"}</p>
            </div>
            <button className="btn-ghost h-10 w-10 min-h-0 px-0" onClick={() => setEditing(l)} aria-label={`Edit ${l.name}`}><Pencil className="h-4 w-4" /></button>
            {l.is_active ? (
              <button className="btn-outline h-9 min-h-0 px-3 text-xs" onClick={() => setDeactivating(l)}>Deactivate</button>
            ) : (
              <button
                className="btn-outline h-9 min-h-0 px-3 text-xs"
                onClick={async () => {
                  try {
                    await setLocationActive(l.id, true);
                    onToast(`${l.name} reactivated`);
                    refresh();
                  } catch (e) {
                    onToast(errMsg(e), true);
                  }
                }}
              >
                Reactivate
              </button>
            )}
            <button className="btn-ghost h-10 w-10 min-h-0 px-0 text-red-800" onClick={() => setDeleting(l)} aria-label={`Delete ${l.name}`}><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {editing && <LocationDialog initial={editing} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); onToast(m); refresh(); }} />}
      {deactivating && <DeactivateDialog location={deactivating} others={list.filter((x) => x.is_active && x.id !== deactivating.id)} activeCount={activeCount} onClose={() => setDeactivating(null)} onDone={(m) => { setDeactivating(null); onToast(m); refresh(); }} />}
      {deleting && <DeleteDialog location={deleting} activeCount={activeCount} onClose={() => setDeleting(null)} onDone={(m, err) => { setDeleting(null); onToast(m, err); refresh(); }} />}
    </Card>
  );
}

function LocationDialog({ initial, onClose, onSaved }: { initial: Partial<Location>; onClose: () => void; onSaved: (m: string) => void }) {
  const [name, setName] = useState(initial.name ?? "");
  const [state, setState] = useState(initial.state ?? "");
  const [estimate, setEstimate] = useState(initial.delivery_estimate_text ?? "");
  const [lat, setLat] = useState(initial.lat?.toString() ?? "");
  const [lng, setLng] = useState(initial.lng?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim() || !state.trim()) return setError("Enter a name and a state.");
    setBusy(true);
    try {
      await upsertLocation({
        id: initial.id,
        name: name.trim(),
        // slug is fixed once created, so links and filters keep working after a rename
        slug: initial.slug ?? slugify(name),
        state: state.trim(),
        delivery_estimate_text: estimate.trim() || null,
        lat: lat ? Number(lat) : null,
        lng: lng ? Number(lng) : null,
        ...(initial.id ? {} : { sort_order: 100, is_active: true }),
      });
      onSaved(initial.id ? `${name} updated` : `${name} added`);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  };
  return (
    <Overlay open onClose={onClose} title={initial.id ? `Edit ${initial.name}` : "Add a city"} footer={<div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>Save</button></div>}>
      <div className="grid gap-4 p-5">
        <Field label="City name" htmlFor="l-name" hint={initial.id ? "Renaming updates the name everywhere; past receipts keep the name at purchase time." : undefined}><input id="l-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="State" htmlFor="l-state"><input id="l-state" className="input" value={state} onChange={(e) => setState(e.target.value)} /></Field>
        <Field label="Delivery estimate (optional)" htmlFor="l-est" hint="Shown to customers, e.g. 2–4 working days"><input id="l-est" className="input" value={estimate} onChange={(e) => setEstimate(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude (optional)" htmlFor="l-lat"><input id="l-lat" className="input" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
          <Field label="Longitude (optional)" htmlFor="l-lng"><input id="l-lng" className="input" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Overlay>
  );
}

function DeactivateDialog({ location: l, others, activeCount, onClose, onDone }: { location: Location; others: Location[]; activeCount: number; onClose: () => void; onDone: (m: string) => void }) {
  const usage = useQuery({ queryKey: ["location-usage", l.id], queryFn: () => getLocationUsage(l.id) });
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blockers = usage.data ? deactivationBlockers({ isActive: l.is_active, activeLocationCount: activeCount, usage: usage.data }) : [];
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await usage.refetch();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Confirm
      open
      title={`Deactivate ${l.name}?`}
      confirmLabel="Deactivate"
      danger
      busy={busy}
      disabled={!usage.data || blockers.length > 0}
      onClose={onClose}
      onConfirm={() =>
        run(async () => {
          await setLocationActive(l.id, false);
          onDone(`${l.name} deactivated`);
        })
      }
    >
      <p>{l.name} will disappear from the product form and the shop filter. Past orders, shipments and reports keep its name.</p>
      {usage.data && (
        <ul className="rounded-lg bg-cream p-3 text-xs">
          <li>Active products: <strong>{usage.data.activeProducts}</strong></li>
          <li>Unfulfilled paid shipments: <strong>{usage.data.unfulfilledShipments}</strong></li>
        </ul>
      )}
      {blockers.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          {blockers.map((b) => <p key={b}>• {b}</p>)}
          {usage.data && usage.data.activeProducts > 0 && (
            <div className="space-y-2 pt-1">
              <label className="block">
                <span className="label">Move products to…</span>
                <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">Choose a location</option>
                  {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary h-9 min-h-0 px-3 text-xs" disabled={!target || busy} onClick={() => run(() => moveLocationProducts(l.id, target))}>Move products</button>
                <button className="btn-outline h-9 min-h-0 px-3 text-xs" disabled={busy} onClick={() => run(() => archiveLocationProducts(l.id))}>Archive them instead</button>
              </div>
            </div>
          )}
          {usage.data && usage.data.unfulfilledShipments > 0 && <p className="text-xs">Paid shipments stay with {l.name} until they're fulfilled or cancelled.</p>}
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
    </Confirm>
  );
}

function DeleteDialog({ location: l, activeCount, onClose, onDone }: { location: Location; activeCount: number; onClose: () => void; onDone: (m: string, err?: boolean) => void }) {
  const usage = useQuery({ queryKey: ["location-usage", l.id], queryFn: () => getLocationUsage(l.id) });
  const [busy, setBusy] = useState(false);
  const blockers = usage.data ? hardDeleteBlockers({ isActive: l.is_active, activeLocationCount: activeCount, usage: usage.data }) : [];
  return (
    <Confirm
      open
      danger
      title={`Delete ${l.name}?`}
      confirmLabel="Delete permanently"
      busy={busy}
      disabled={!usage.data || blockers.length > 0}
      onClose={onClose}
      onConfirm={async () => {
        setBusy(true);
        try {
          await deleteLocation(l.id);
          onDone(`${l.name} deleted`);
        } catch (e) {
          onDone(errMsg(e), true);
        }
      }}
    >
      {blockers.length ? blockers.map((b) => <p key={b}>• {b}</p>) : <p>{l.name} has never been used, so it can be deleted permanently.</p>}
    </Confirm>
  );
}

// ── Staff ───────────────────────────────────────────────────────────────────
function StaffManager({ onToast }: { onToast: Toast }) {
  const qc = useQueryClient();
  const { profile: me } = useAuth();
  const list = useQuery({ queryKey: ["staff"], queryFn: staff.list });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const [adding, setAdding] = useState(false);
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      onToast(msg);
      qc.invalidateQueries({ queryKey: ["staff"] });
    } catch (e) {
      onToast(errMsg(e), true);
    }
  };
  return (
    <Card title="Staff & roles" actions={<button className="btn-outline h-9 min-h-0 px-3 text-xs" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add staff</button>}>
      <p className="mb-3 text-xs text-muted">Owner: everything. Staff: products, orders and campaigns (no settings or staff).</p>
      <ul className="divide-y divide-line">
        {list.data?.map((p: Profile) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{p.full_name ?? p.email}{p.id === me?.id && " (you)"}</span>
              <span className="block text-xs text-muted">{p.email}</span>
            </span>
            <select className="input h-9 min-h-0 w-auto py-1 text-xs" aria-label={`Home location for ${p.email}`} value={p.default_location_id ?? ""} onChange={(e) => act(() => staff.update({ id: p.id, defaultLocationId: e.target.value || null }), "Saved")}>
              <option value="">No home location</option>
              {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select className="input h-9 min-h-0 w-auto py-1 text-xs" aria-label={`Role for ${p.email}`} value={p.role} onChange={(e) => act(() => staff.update({ id: p.id, role: e.target.value as "owner" | "staff" }), "Role updated")}>
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
            {p.id !== me?.id && (
              <button className="btn-ghost h-9 w-9 min-h-0 px-0 text-red-800" aria-label={`Remove ${p.email}`} onClick={() => window.confirm(`Remove ${p.email}?`) && act(() => staff.remove(p.id), "Removed")}><Trash2 className="h-4 w-4" /></button>
            )}
          </li>
        ))}
      </ul>
      {adding && <AddStaffDialog onClose={() => setAdding(false)} onDone={() => { setAdding(false); onToast("Staff added"); qc.invalidateQueries({ queryKey: ["staff"] }); }} />}
    </Card>
  );
}

function AddStaffDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ email: "", fullName: "", password: "", role: "staff" as "owner" | "staff" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Overlay
      open
      onClose={onClose}
      title="Add staff"
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await staff.create(v);
                onDone();
              } catch (e) {
                setError(errMsg(e));
                setBusy(false);
              }
            }}
          >
            Create account
          </button>
        </div>
      }
    >
      <div className="grid gap-4 p-5">
        <Field label="Full name" htmlFor="st-name"><input id="st-name" className="input" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></Field>
        <Field label="Email" htmlFor="st-email"><input id="st-email" type="email" className="input" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Temporary password" htmlFor="st-pw" hint="At least 8 characters. Share it privately; they can reset it from the login page."><input id="st-pw" type="text" className="input" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></Field>
        <Field label="Role" htmlFor="st-role">
          <select id="st-role" className="input" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as "owner" | "staff" })}>
            <option value="staff">Staff</option>
            <option value="owner">Owner</option>
          </select>
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Overlay>
  );
}
