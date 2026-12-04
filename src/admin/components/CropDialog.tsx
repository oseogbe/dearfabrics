import { useCallback, useEffect, useState, type ReactNode } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Overlay } from "@/components/ui/Overlay";

/** Crop a chosen photo to a locked aspect ratio. Returns the crop area in the EXIF-oriented image's pixels. */
export function CropDialog({
  file,
  onCancel,
  onDone,
  busy,
  aspect = 4 / 5,
  title = "Crop photo (4:5)",
  doneLabel = "Use photo",
  cancelLabel = "Skip",
  extraAction,
}: {
  file: File;
  onCancel: () => void;
  onDone: (area: Area) => void;
  busy: boolean;
  aspect?: number;
  title?: string;
  doneLabel?: string;
  cancelLabel?: string;
  /** Optional extra footer button (e.g. "Enhance…"). */
  extraAction?: ReactNode;
}) {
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
      title={title}
      footer={
        <div className="flex items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-sm">
            Zoom <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-ink" />
          </label>
          <button className="btn-ghost" onClick={onCancel}>{cancelLabel}</button>
          {extraAction}
          <button className="btn-primary" disabled={!area || busy} onClick={() => area && onDone(area)}>{busy ? "Uploading…" : doneLabel}</button>
        </div>
      }
    >
      <div className="relative h-[60vh] bg-ink">{url && <Cropper image={url} crop={crop} zoom={zoom} aspect={aspect} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onComplete} />}</div>
    </Overlay>
  );
}
