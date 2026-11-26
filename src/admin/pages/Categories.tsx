import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { ErrorNote } from "@/components/ui/bits";
import { listAllCategories, reorderCategories, upsertCategory, uploadSiteImage } from "@/lib/api/admin";
import { standardiseImage } from "@/lib/images";
import type { Category } from "@/lib/types";
import { slugify } from "@domain/locations.ts";
import { validateRule, yardageOptionLabel } from "@domain/yardage.ts";
import { errMsg, Field, PageHeader, Pill, useToast } from "../ui";

export default function Categories() {
  const qc = useQueryClient();
  const toast = useToast();
  const cats = useQuery({ queryKey: ["categories", "all"], queryFn: listAllCategories });
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const list = cats.data ?? [];

  const move = async (i: number, dir: -1 | 1) => {
    const ids = list.map((c) => c.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await reorderCategories(ids);
    qc.invalidateQueries({ queryKey: ["categories"] });
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Categories"
        subtitle="Yardage rules are data: change them here, no code change needed."
        actions={<button className="btn-primary" onClick={() => setEditing({ allowed_yardages: [3, 4, 5, 6], pricing_unit_yards: 1, is_active: true })}><Plus className="h-4 w-4" /> New category</button>}
      />
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
        {list.map((c, i) => (
          <li key={c.id} className="flex items-center gap-3 p-3">
            <div className="flex flex-col">
              <button className="btn-ghost h-8 w-9 min-h-0 px-0" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}><ArrowUp className="h-4 w-4" /></button>
              <button className="btn-ghost h-8 w-9 min-h-0 px-0" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Move ${c.name} down`}><ArrowDown className="h-4 w-4" /></button>
            </div>
            {c.tile_image_url ? <img src={c.tile_image_url} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="h-14 w-14 rounded-xl bg-cream-200" />}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{c.name} {!c.is_active && <Pill>Hidden</Pill>}</p>
              <p className="text-xs text-muted">
                {[...c.allowed_yardages].sort((a, b) => a - b).map((y) => yardageOptionLabel({ pricingUnitYards: c.pricing_unit_yards }, y)).join(" · ")} · priced per {c.pricing_unit_yards === 1 ? "yard" : `${c.pricing_unit_yards}-yard piece`}
              </p>
            </div>
            <button className="btn-ghost h-11 w-11 px-0" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}><Pencil className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {editing && (
        <CategoryDialog
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.show("Category saved");
            qc.invalidateQueries({ queryKey: ["categories"] });
          }}
        />
      )}
      {toast.node}
    </div>
  );
}

function CategoryDialog({ initial, onClose, onSaved }: { initial: Partial<Category>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(initial.name ?? "");
  const [slug, setSlug] = useState(initial.slug ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [yards, setYards] = useState((initial.allowed_yardages ?? []).join(", "));
  const [unit, setUnit] = useState(String(initial.pricing_unit_yards ?? 1));
  const [active, setActive] = useState(initial.is_active ?? true);
  const [tile, setTile] = useState(initial.tile_image_url ?? "");
  const [banner, setBanner] = useState(initial.banner_image_url ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const allowed = yards.split(/[,\s]+/).filter(Boolean).map(Number);
  const ruleError = validateRule({ allowedYardages: allowed, pricingUnitYards: Number(unit) });

  const upload = async (file: File, kind: "tile" | "banner") => {
    setBusy(true);
    try {
      const [v] = await standardiseImage(file, null, kind === "tile" ? [800] : [1920], kind === "tile" ? 1 : 16 / 9);
      const url = await uploadSiteImage("categories", v.blob, `${slug || "category"}-${kind}`);
      if (kind === "tile") setTile(url);
      else setBanner(url);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setError(null);
    if (!name.trim()) return setError("Enter a name.");
    if (ruleError) return setError(ruleError);
    setBusy(true);
    try {
      await upsertCategory({
        id: initial.id,
        name: name.trim(),
        slug: slug || slugify(name),
        description: description || null,
        allowed_yardages: allowed,
        pricing_unit_yards: Number(unit),
        is_active: active,
        tile_image_url: tile || null,
        banner_image_url: banner || null,
        ...(initial.id ? {} : { sort_order: 99 }),
      });
      onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Overlay open onClose={onClose} title={initial.id ? `Edit ${initial.name}` : "New category"} footer={<div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>Save</button></div>}>
      <div className="grid gap-4 p-5">
        <Field label="Name" htmlFor="c-name"><input id="c-name" className="input" value={name} onChange={(e) => { setName(e.target.value); if (!initial.id) setSlug(slugify(e.target.value)); }} /></Field>
        <Field label="Slug" htmlFor="c-slug" hint={`/shop/${slug}`}><input id="c-slug" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} /></Field>
        <Field label="Description" htmlFor="c-desc"><textarea id="c-desc" rows={2} className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Allowed yardages" htmlFor="c-yards" hint="e.g. 3, 4, 5, 6 or 6, 12" error={ruleError ?? undefined}>
            <input id="c-yards" className="input" value={yards} onChange={(e) => setYards(e.target.value)} />
          </Field>
          <Field label="Pricing unit (yards)" htmlFor="c-unit" hint="1 = priced per yard; 6 = per 6-yard piece">
            <input id="c-unit" className="input" inputMode="numeric" value={unit} onChange={(e) => setUnit(e.target.value.replace(/\D/g, ""))} />
          </Field>
        </div>
        {!ruleError && allowed.length > 0 && (
          <p className="text-xs text-muted">Customers will see: {allowed.sort((a, b) => a - b).map((y) => yardageOptionLabel({ pricingUnitYards: Number(unit) }, y)).join(" · ")}</p>
        )}
        <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible in store</label>
        <div className="grid gap-4 sm:grid-cols-2">
          <ImagePick label="Tile image (1:1)" url={tile} onFile={(f) => upload(f, "tile")} ratio="aspect-square" />
          <ImagePick label="Banner image (16:9)" url={banner} onFile={(f) => upload(f, "banner")} ratio="aspect-video" />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Overlay>
  );
}

export function ImagePick({ label, url, onFile, ratio }: { label: string; url: string; onFile: (f: File) => void; ratio: string }) {
  return (
    <div>
      <p className="label">{label}</p>
      <label className={`relative flex ${ratio} cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line-strong text-xs text-muted hover:border-ink`}>
        {url ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : "Choose image"}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
    </div>
  );
}
