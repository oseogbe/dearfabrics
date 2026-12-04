import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Area } from "react-easy-crop";
import { Overlay } from "@/components/ui/Overlay";
import { ErrorNote } from "@/components/ui/bits";
import {
  deleteHomeSlide,
  listAllHomeSlides,
  listSiteImagesAdmin,
  removeVariants,
  reorderHomeSlides,
  saveHomeSlide,
  setHomeSlideActive,
  updateSiteImage,
  uploadVariants,
  type HomeSlideInput,
} from "@/lib/api/admin";
import { standardiseImage } from "@/lib/images";
import { qk } from "@/lib/queries";
import type { HomeSlide, SiteImage, SiteImageKey } from "@/lib/types";
import { CropDialog } from "../components/CropDialog";
import { errMsg, Field, PageHeader, Pill, useToast } from "../ui";

// Sizes match what the storefront requests (see HeroCarousel and the story collage).
const DESKTOP = { aspect: 21 / 9, widths: [1280, 1920, 2560] } as const;
const MOBILE = { aspect: 9 / 16, widths: [720, 1080] } as const;
const SLOTS: { key: SiteImageKey; label: string; where: string; aspect: number; ratioClass: string; widths: number[] }[] = [
  { key: "home_story_main", label: "Our story: main photo", where: "Home page, \"Our story\" section", aspect: 4 / 5, ratioClass: "aspect-[4/5]", widths: [800, 1200] },
  { key: "home_story_detail", label: "Our story: close-up", where: "Home page, small square over the main photo", aspect: 1, ratioClass: "aspect-square", widths: [600, 1000] },
  { key: "about_hero", label: "About page photo", where: "About us page, top", aspect: 4 / 5, ratioClass: "aspect-[4/5]", widths: [800, 1200] },
];

const smallest = (v: Record<string, string>) => Object.entries(v).sort((a, b) => Number(a[0]) - Number(b[0]))[0]?.[1] ?? "";
const isLink = (s: string) => /^(\/|https:\/\/)/.test(s.trim());

export default function Homepage() {
  const qc = useQueryClient();
  const toast = useToast();
  const slides = useQuery({ queryKey: ["home-slides", "all"], queryFn: listAllHomeSlides });
  const images = useQuery({ queryKey: ["site-images", "all"], queryFn: listSiteImagesAdmin });
  const [editing, setEditing] = useState<Partial<HomeSlide> | null>(null);
  const list = slides.data ?? [];

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["home-slides"] });
    qc.invalidateQueries({ queryKey: qk.homeSlides });
    qc.invalidateQueries({ queryKey: ["site-images"] });
    qc.invalidateQueries({ queryKey: qk.siteImages });
  };

  const move = async (i: number, dir: -1 | 1) => {
    const ids = list.map((s) => s.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await reorderHomeSlides(ids).catch((e) => toast.show(errMsg(e), true));
    refresh();
  };

  const activeCount = list.filter((s) => s.is_active).length;

  return (
    <div className="max-w-4xl space-y-10">
      <PageHeader
        title="Content"
        subtitle="The hero slideshow at the top of the home page, and the photos in the “Our story” and About sections."
        actions={<button className="btn-primary" onClick={() => setEditing({ is_active: true })}><Plus className="h-4 w-4" /> New slide</button>}
      />

      <section>
        <h2 className="mb-1 text-lg font-semibold">Hero slides</h2>
        <p className="mb-3 text-sm text-muted">
          Shown in this order. The first visible slide loads first, so put your strongest image there. While a campaign is live, its name is added as a second button on the first slide.
          {activeCount === 0 && list.length > 0 && <strong className="text-ink"> No slide is visible, so the home page starts straight at the campaign banner.</strong>}
        </p>
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
          {list.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 p-3">
              <div className="flex flex-col">
                <button className="btn-ghost h-8 w-9 min-h-0 px-0" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move “${s.headline_1}” up`}><ArrowUp className="h-4 w-4" /></button>
                <button className="btn-ghost h-8 w-9 min-h-0 px-0" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Move “${s.headline_1}” down`}><ArrowDown className="h-4 w-4" /></button>
              </div>
              <img src={smallest(s.desktop_variants)} alt="" className={`h-14 w-32 rounded-lg object-cover ${s.is_active ? "" : "opacity-40"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.headline_1} {s.headline_2} {!s.is_active && <Pill>Hidden</Pill>}</p>
                <p className="truncate text-xs text-muted">{s.kicker} · button “{s.button_label}” → {s.button_link}</p>
              </div>
              <button
                className="btn-ghost h-11 w-11 px-0"
                onClick={async () => {
                  await setHomeSlideActive(s.id, !s.is_active).catch((e) => toast.show(errMsg(e), true));
                  refresh();
                }}
                aria-label={s.is_active ? `Hide “${s.headline_1}”` : `Show “${s.headline_1}”`}
                title={s.is_active ? "Hide" : "Show"}
              >
                {s.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
              <button className="btn-ghost h-11 w-11 px-0" onClick={() => setEditing(s)} aria-label={`Edit “${s.headline_1}”`}><Pencil className="h-4 w-4" /></button>
              <button
                className="btn-ghost h-11 w-11 px-0"
                onClick={async () => {
                  if (!window.confirm(`Delete the slide “${s.headline_1} ${s.headline_2}”? Hide it instead if you may want it back.`)) return;
                  await deleteHomeSlide(s).catch((e) => toast.show(errMsg(e), true));
                  refresh();
                }}
                aria-label={`Delete “${s.headline_1}”`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
          {slides.isSuccess && list.length === 0 && <li className="p-6 text-center text-sm text-muted">No slides yet. Add one to show a hero at the top of the home page.</li>}
        </ul>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Story & About photos</h2>
        <p className="mb-3 text-sm text-muted">Choose a photo and crop it to the frame shown. It is resized and saved as WebP, like product photos.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {SLOTS.map((slot) => (
            <SiteImageCard key={slot.key} slot={slot} image={images.data?.find((i) => i.key === slot.key)} onSaved={(m) => { toast.show(m); refresh(); }} onError={(m) => toast.show(m, true)} />
          ))}
        </div>
      </section>

      {editing && (
        <SlideDialog
          initial={editing}
          nextOrder={(list.at(-1)?.sort_order ?? 0) + 1}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.show("Slide saved");
            refresh();
          }}
        />
      )}
      {toast.node}
    </div>
  );
}

// ── slide editor ────────────────────────────────────────────────────────────

interface Uploaded {
  urls: Record<string, string>;
  storagePath: string;
}

function SlideDialog({ initial, nextOrder, onClose, onSaved }: { initial: Partial<HomeSlide>; nextOrder: number; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    kicker: initial.kicker ?? "",
    headline_1: initial.headline_1 ?? "",
    headline_2: initial.headline_2 ?? "",
    sentence: initial.sentence ?? "",
    button_label: initial.button_label ?? "Shop fabrics",
    button_link: initial.button_link ?? "/shop",
    secondary_label: initial.secondary_label ?? "",
    secondary_link: initial.secondary_link ?? "",
    alt: initial.alt ?? "",
    is_active: initial.is_active ?? true,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  // Images chosen in this dialog (uploaded straight away; removed again if the dialog is cancelled).
  const [desktop, setDesktop] = useState<Uploaded | null>(null);
  const [mobile, setMobile] = useState<Uploaded | null>(null);
  const [pending, setPending] = useState<{ file: File; step: "desktop" | "mobile"; both: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  // A new image usually needs a new description.
  const [altNudge, setAltNudge] = useState(false);
  const fileBoth = useRef<HTMLInputElement>(null);
  const fileMobile = useRef<HTMLInputElement>(null);

  const desktopUrls = desktop?.urls ?? initial.desktop_variants ?? null;
  const mobileUrls = mobile?.urls ?? initial.mobile_variants ?? null;

  const onCropped = async (area: Area) => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const spec = pending.step === "desktop" ? DESKTOP : MOBILE;
      if (area.width < spec.widths[0]) setWarning(`The ${pending.step} crop is only ${Math.round(area.width)} px wide, so it may look soft on large screens. A larger photo is better.`);
      const variants = await standardiseImage(pending.file, area, spec.widths, spec.aspect);
      const up = await uploadVariants("home", variants);
      if (pending.step === "desktop") {
        if (desktop) await removeVariants(desktop.storagePath, desktop.urls);
        setDesktop(up);
        if (initial.id) setAltNudge(true);
        setPending(pending.both ? { ...pending, step: "mobile" } : null);
      } else {
        if (mobile) await removeVariants(mobile.storagePath, mobile.urls);
        setMobile(up);
        setPending(null);
      }
    } catch (e) {
      setError(errMsg(e));
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    // Nothing was saved: delete the files uploaded in this dialog.
    if (desktop) await removeVariants(desktop.storagePath, desktop.urls);
    if (mobile) await removeVariants(mobile.storagePath, mobile.urls);
    onClose();
  };

  const save = async () => {
    setError(null);
    const sec = f.secondary_label.trim() || f.secondary_link.trim();
    if (!f.headline_1.trim()) return setError("Enter the first headline line.");
    if (!f.button_label.trim()) return setError("Enter the button text.");
    if (!isLink(f.button_link)) return setError("The button link must start with / (a page on this site) or https://.");
    if (sec && (!f.secondary_label.trim() || !isLink(f.secondary_link))) return setError("For a second button, enter both its text and a link starting with / or https://, or leave both empty.");
    if (!desktopUrls || !mobileUrls) return setError("Choose an image for the slide.");
    if (!f.alt.trim()) return setError("Describe the image (alt text) for customers using screen readers.");
    setBusy(true);
    try {
      const input: HomeSlideInput = {
        id: initial.id,
        sort_order: initial.sort_order ?? nextOrder,
        is_active: f.is_active,
        kicker: f.kicker.trim(),
        headline_1: f.headline_1.trim(),
        headline_2: f.headline_2.trim(),
        sentence: f.sentence.trim(),
        button_label: f.button_label.trim(),
        button_link: f.button_link.trim(),
        secondary_label: sec ? f.secondary_label.trim() : null,
        secondary_link: sec ? f.secondary_link.trim() : null,
        alt: f.alt.trim(),
        desktop_variants: desktopUrls,
        mobile_variants: mobileUrls,
        desktop_storage_path: desktop ? desktop.storagePath : initial.desktop_storage_path ?? null,
        mobile_storage_path: mobile ? mobile.storagePath : initial.mobile_storage_path ?? null,
      };
      await saveHomeSlide(input);
      // The old uploaded files are no longer used.
      if (desktop && initial.desktop_variants) await removeVariants(initial.desktop_storage_path, initial.desktop_variants);
      if (mobile && initial.mobile_variants) await removeVariants(initial.mobile_storage_path, initial.mobile_variants);
      onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Overlay
        open={!pending}
        onClose={cancel}
        title={initial.id ? "Edit slide" : "New slide"}
        footer={<div className="flex justify-end gap-2"><button className="btn-ghost" onClick={cancel}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save slide"}</button></div>}
      >
        <div className="grid gap-4 p-5">
          <div>
            <p className="label">Image</p>
            <div className="grid grid-cols-[1fr_auto] items-start gap-3">
              <figure>
                <div className="relative aspect-[21/9] overflow-hidden rounded-xl border border-line bg-cream-200">
                  {desktopUrls && <img src={smallest(desktopUrls)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  <div className="absolute inset-y-0 left-0 w-[45%] bg-gradient-to-r from-ink/60 to-transparent" aria-hidden />
                </div>
                <figcaption className="mt-1 text-xs text-muted">Computers & tablets (21:9). The text sits on the left, so keep the subject on the right.</figcaption>
              </figure>
              <figure className="w-24 sm:w-28">
                <div className="relative aspect-[9/16] overflow-hidden rounded-xl border border-line bg-cream-200">
                  {mobileUrls && <img src={smallest(mobileUrls)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/70 to-transparent" aria-hidden />
                </div>
                <figcaption className="mt-1 text-xs text-muted">Phones (9:16). The text covers the lower half, so keep faces in the top half.</figcaption>
              </figure>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn-outline" onClick={() => fileBoth.current?.click()} disabled={busy}><ImagePlus className="h-4 w-4" /> {desktopUrls ? "Replace image" : "Choose image"}</button>
              {desktopUrls && <button type="button" className="btn-ghost" onClick={() => fileMobile.current?.click()} disabled={busy}>Use a different phone image</button>}
            </div>
            <input ref={fileBoth} type="file" accept="image/*" className="sr-only" aria-label="Choose slide image" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) setPending({ file, step: "desktop", both: true }); }} />
            <input ref={fileMobile} type="file" accept="image/*" className="sr-only" aria-label="Choose phone image" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) setPending({ file, step: "mobile", both: false }); }} />
            {warning && <p className="mt-2 text-xs text-amber-deep">{warning}</p>}
          </div>
          <Field
            label="Image description (alt text)"
            htmlFor="s-alt"
            hint={altNudge && f.alt === (initial.alt ?? "") ? "You replaced the image: update this description to match the new photo." : "What the photo shows, for screen readers, e.g. “A woman in a sage-green lace gown”."}
          >
            <input id="s-alt" className={`input ${altNudge && f.alt === (initial.alt ?? "") ? "border-amber-deep" : ""}`} value={f.alt} onChange={set("alt")} maxLength={200} />
          </Field>
          <Field label="Small line above the headline" htmlFor="s-kicker" hint="Optional, e.g. “Aso-ebi, made easy”.">
            <input id="s-kicker" className="input" value={f.kicker} onChange={set("kicker")} maxLength={80} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Headline, line 1" htmlFor="s-h1"><input id="s-h1" className="input" value={f.headline_1} onChange={set("headline_1")} maxLength={60} /></Field>
            <Field label="Headline, line 2" htmlFor="s-h2" hint="Optional. Each line stays on one line on larger screens."><input id="s-h2" className="input" value={f.headline_2} onChange={set("headline_2")} maxLength={60} /></Field>
          </div>
          <Field label="Sentence" htmlFor="s-sentence" hint="One or two short sentences under the headline.">
            <textarea id="s-sentence" rows={2} className="input" value={f.sentence} onChange={set("sentence")} maxLength={240} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Button text" htmlFor="s-btn"><input id="s-btn" className="input" value={f.button_label} onChange={set("button_label")} maxLength={40} /></Field>
            <Field label="Button link" htmlFor="s-link" hint="A page on this site, e.g. /shop/lace, or a full https:// link."><input id="s-link" className="input" value={f.button_link} onChange={set("button_link")} /></Field>
            <Field label="Second button text" htmlFor="s-btn2" hint="Optional; shown on tablets and computers."><input id="s-btn2" className="input" value={f.secondary_label} onChange={set("secondary_label")} maxLength={40} /></Field>
            <Field label="Second button link" htmlFor="s-link2"><input id="s-link2" className="input" value={f.secondary_link} onChange={set("secondary_link")} /></Field>
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={f.is_active} onChange={(e) => setF((p) => ({ ...p, is_active: e.target.checked }))} /> Show this slide on the home page</label>
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
      </Overlay>
      {pending && (
        <CropDialog
          key={`${pending.file.name}-${pending.step}`}
          file={pending.file}
          aspect={pending.step === "desktop" ? DESKTOP.aspect : MOBILE.aspect}
          title={pending.step === "desktop" ? "Crop for computers & tablets (21:9): keep the subject on the right" : "Crop for phones (9:16): centre the subject, faces in the top half"}
          doneLabel={pending.step === "desktop" && pending.both ? "Next: phone crop" : "Use crop"}
          cancelLabel="Cancel"
          busy={busy}
          onCancel={() => setPending(null)}
          onDone={onCropped}
        />
      )}
    </>
  );
}

// ── single editorial images ─────────────────────────────────────────────────

function SiteImageCard({ slot, image, onSaved, onError }: { slot: (typeof SLOTS)[number]; image: SiteImage | undefined; onSaved: (m: string) => void; onError: (m: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onCropped = async (area: Area) => {
    if (!file || !image) return;
    setBusy(true);
    try {
      const variants = await standardiseImage(file, area, slot.widths, slot.aspect);
      const up = await uploadVariants("home", variants);
      await updateSiteImage(slot.key, { url: up.urls[String(slot.widths[0])], variants: up.urls, storage_path: up.storagePath });
      await removeVariants(image.storage_path, image.variants);
      onSaved(`${slot.label} updated`);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
      setFile(null);
    }
  };

  return (
    <div className="rounded-card border border-line bg-white p-3">
      <div className={`relative ${slot.ratioClass} overflow-hidden rounded-lg bg-cream-200`}>
        {image && <img src={image.url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      </div>
      <p className="mt-2 text-sm font-medium">{slot.label}</p>
      <p className="text-xs text-muted">{slot.where}</p>
      <label className="sr-only" htmlFor={`alt-${slot.key}`}>Alt text</label>
      <input
        id={`alt-${slot.key}`}
        className="mt-2 w-full rounded-md border border-line px-2 py-1 text-xs"
        defaultValue={image?.alt ?? ""}
        key={image?.alt}
        placeholder="Alt text (describe the photo)"
        onBlur={async (e) => {
          if (!image || e.target.value === image.alt) return;
          await updateSiteImage(slot.key, { alt: e.target.value.trim() }).then(() => onSaved("Alt text saved"), (err) => onError(errMsg(err)));
        }}
      />
      <button type="button" className="btn-outline mt-2 w-full" onClick={() => fileRef.current?.click()} disabled={busy || !image}>
        <ImagePlus className="h-4 w-4" /> {busy ? "Uploading…" : "Replace photo"}
      </button>
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label={`Choose ${slot.label}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFile(f); }} />
      {file && (
        <CropDialog
          file={file}
          aspect={slot.aspect}
          title={`Crop: ${slot.label}`}
          doneLabel="Use crop"
          cancelLabel="Cancel"
          busy={busy}
          onCancel={() => setFile(null)}
          onDone={onCropped}
        />
      )}
    </div>
  );
}
