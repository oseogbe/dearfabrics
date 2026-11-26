import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImagePlus, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Overlay } from "@/components/ui/Overlay";
import { deleteProductImage, saveImageOrder, updateImageAlt, uploadProductImage } from "@/lib/api/admin";
import { bestSrc, standardiseImage } from "@/lib/images";
import type { ProductImage } from "@/lib/types";
import { errMsg } from "../ui";

/** Upload pipeline: crop (locked 4:5) → auto-orient → resize to 400/800/1600 WebP → Supabase Storage. */
export function ImageManager({ productId, productName, images, onChange, onToast }: { productId: string; productName: string; images: ProductImage[]; onChange: () => void; onToast: (m: string, err?: boolean) => void }) {
  const [items, setItems] = useState(images);
  useEffect(() => setItems(images), [images]);
  const [queue, setQueue] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const cover = items.find((i) => i.is_cover) ?? items[0];

  const persistOrder = async (next: ProductImage[], coverId: string) => {
    setItems(next.map((i) => ({ ...i, is_cover: i.id === coverId })));
    try {
      await saveImageOrder(next, coverId);
      onChange();
    } catch (e) {
      onToast(errMsg(e), true);
    }
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i) => i.id === e.active.id);
    const to = items.findIndex((i) => i.id === e.over!.id);
    persistOrder(arrayMove(items, from, to), cover?.id ?? items[0].id);
  };

  const onCropped = async (file: File, area: Area) => {
    setBusy(true);
    try {
      const variants = await standardiseImage(file, area);
      await uploadProductImage(productId, variants, productName, items.length);
      onToast("Photo uploaded");
      onChange();
    } catch (e) {
      onToast(errMsg(e), true);
    } finally {
      setBusy(false);
      setQueue((q) => q.slice(1));
    }
  };

  return (
    <div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((img) => (
              <SortableImage
                key={img.id}
                img={img}
                isCover={img.id === cover?.id}
                onCover={() => persistOrder(items, img.id)}
                onAlt={async (alt) => {
                  await updateImageAlt(img.id, alt).catch((e) => onToast(errMsg(e), true));
                }}
                onDelete={async () => {
                  if (!window.confirm("Delete this photo?")) return;
                  try {
                    await deleteProductImage(img);
                    const rest = items.filter((i) => i.id !== img.id);
                    if (rest.length) await saveImageOrder(rest, img.is_cover ? rest[0].id : cover!.id);
                    onChange();
                  } catch (e) {
                    onToast(errMsg(e), true);
                  }
                }}
              />
            ))}
            <li>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong text-sm text-muted hover:border-ink hover:text-ink">
                <ImagePlus className="h-6 w-6" /> {busy ? "Uploading…" : "Add photos"}
              </button>
            </li>
          </ul>
        </SortableContext>
      </DndContext>
      <p className="mt-2 text-xs text-muted">Drag to reorder · ★ sets the cover · photos are cropped to 4:5 and saved as WebP (400/800/1600 px).</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="Choose photos"
        onChange={(e) => {
          setQueue(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {queue[0] && <CropDialog key={queue[0].name + queue.length} file={queue[0]} onCancel={() => setQueue((q) => q.slice(1))} onDone={(area) => onCropped(queue[0], area)} busy={busy} />}
    </div>
  );
}

function SortableImage({ img, isCover, onCover, onAlt, onDelete }: { img: ProductImage; isCover: boolean; onCover: () => void; onAlt: (alt: string) => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: img.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }} className="rounded-xl border border-line bg-white p-1.5">
      <div className="relative">
        <img src={bestSrc(img, 400)} alt={img.alt ?? ""} className="aspect-[4/5] w-full rounded-lg object-cover" />
        <button type="button" {...attributes} {...listeners} className="absolute left-1 top-1 grid h-9 w-9 cursor-grab place-items-center rounded-full bg-white/90 shadow" aria-label="Drag to reorder">
          <GripVertical className="h-4 w-4" />
        </button>
        <button type="button" onClick={onCover} aria-pressed={isCover} className={`absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full shadow ${isCover ? "bg-amber" : "bg-white/90"}`} aria-label={isCover ? "Cover image" : "Make cover image"}>
          <Star className="h-4 w-4" fill={isCover ? "currentColor" : "none"} />
        </button>
        <button type="button" onClick={onDelete} className="absolute bottom-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow" aria-label="Delete photo">
          <Trash2 className="h-4 w-4" />
        </button>
        {img.is_placeholder && <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] text-white">Placeholder</span>}
      </div>
      <label className="sr-only" htmlFor={`alt-${img.id}`}>Alt text</label>
      <input id={`alt-${img.id}`} className="mt-1.5 w-full rounded-md border border-line px-2 py-1 text-xs" defaultValue={img.alt ?? ""} placeholder="Alt text (describe the photo)" onBlur={(e) => e.target.value !== (img.alt ?? "") && onAlt(e.target.value)} />
    </li>
  );
}

function CropDialog({ file, onCancel, onDone, busy }: { file: File; onCancel: () => void; onDone: (area: Area) => void; busy: boolean }) {
  const [url, setUrl] = useState<string>("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  useEffect(() => {
    // Draw an EXIF-oriented copy so the crop coordinates match what standardiseImage reads.
    let revoked = "";
    createImageBitmap(file, { imageOrientation: "from-image" }).then(async (bmp) => {
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
      revoked = URL.createObjectURL(blob ?? file);
      setUrl(revoked);
    });
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [file]);
  const onComplete = useCallback((_: Area, px: Area) => setArea(px), []);
  return (
    <Overlay
      open
      onClose={onCancel}
      title="Crop photo (4:5)"
      footer={
        <div className="flex items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-sm">
            Zoom <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-ink" />
          </label>
          <button className="btn-ghost" onClick={onCancel}>Skip</button>
          <button className="btn-primary" disabled={!area || busy} onClick={() => area && onDone(area)}>{busy ? "Uploading…" : "Use photo"}</button>
        </div>
      }
    >
      <div className="relative h-[60vh] bg-ink">{url && <Cropper image={url} crop={crop} zoom={zoom} aspect={4 / 5} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onComplete} />}</div>
    </Overlay>
  );
}
