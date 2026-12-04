import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { enhance, type EnhanceStatus } from "@/lib/api/admin";
import {
  applyCorrection,
  checkMask,
  chooseKeyColour,
  composite,
  estimateCorrection,
  featherMask,
  fitToAspect,
  keyMask,
  KEY_COLOURS,
  NO_CORRECTION,
  padForModel,
  type KeyName,
  type MaskProblem,
  type Pixels,
} from "@/lib/enhance";
import { errMsg } from "../ui";

const MAX_SIDE = 2048;
const POLL_MS = 3000;
const TIMEOUT_MS = 4 * 60_000;

const PROBLEMS: Record<MaskProblem, string> = {
  no_item: "The AI didn't find the fabric in this photo, so its result wasn't used. Try a photo where the fabric fills more of the frame.",
  no_background: "The AI couldn't separate the fabric from the background, so its result wasn't used. Try a photo with more space around the fabric.",
  moved: "The AI moved or reshaped the fabric, so its result was refused (we never use AI-drawn fabric). Try again, or use a photo with a plainer background.",
};

/**
 * Before/after enhancement of ONE product photo. Only the background is touched by AI (as a mask);
 * the fabric's pixels always come from the original photo. Calls onApprove with a 4:5 JPEG.
 */
export function EnhanceDialog({ source, onClose, onApprove }: { source: Blob; onClose: () => void; onApprove: (image: Blob) => Promise<void> }) {
  const [orig, setOrig] = useState<Pixels | null>(null);
  const [status, setStatus] = useState<EnhanceStatus | null>(null);
  const [useAi, setUseAi] = useState(true);
  const [keepSupport, setKeepSupport] = useState(true);
  const [fixColour, setFixColour] = useState(true);
  const [fit, setFit] = useState(true);
  const [warmth, setWarmth] = useState(0);
  const [brightness, setBrightness] = useState(0);
  const [alpha, setAlpha] = useState<Float32Array | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // After topping up, the owner can retry: a successful job clears the "credits exhausted" notice.
  const [retryCredits, setRetryCredits] = useState(false);
  const cancelled = useRef(false);
  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    cancelled.current = false;
    loadPixels(source, MAX_SIDE).then(setOrig, (e) => setProblem(errMsg(e)));
    enhance.status().then(setStatus, (e) => setStatus({ available: false, reason: "unreachable", message: `Enhancement unavailable: ${errMsg(e)}` }));
    return () => {
      cancelled.current = true;
    };
  }, [source]);

  const aiAvailable = !!status?.available || (retryCredits && status?.reason === "credits_exhausted");
  const aiOn = useAi && aiAvailable;

  // The result is recomputed from the ORIGINAL pixels whenever an option changes.
  const result = useMemo<Pixels | null>(() => {
    if (!orig) return null;
    const mask = aiOn ? alpha : null;
    const correction = fixColour ? estimateCorrection(orig, mask) : NO_CORRECTION;
    const corrected = applyCorrection(orig, correction, warmth, brightness);
    if (!mask) return corrected;
    const place = fit ? fitToAspect(orig.width, orig.height) : { width: orig.width, height: orig.height, x: 0, y: 0 };
    return composite(corrected, mask, place);
  }, [orig, alpha, aiOn, fixColour, fit, warmth, brightness]);

  useEffect(() => draw(beforeRef.current, orig), [orig]);
  useEffect(() => draw(afterRef.current, result), [result]);

  const runAi = async () => {
    if (!orig) return;
    setPhase("running");
    setProblem(null);
    try {
      const key = chooseKeyColour(orig);
      const pad = padForModel(orig.width, orig.height);
      const input = await toJpegBase64(padWith(orig, pad, KEY_COLOURS[key]));
      const jobId = await enhance.submit({ image: input, aspectRatio: pad.aspect, keyColour: key, keepSupport });
      const started = Date.now();
      for (;;) {
        if (cancelled.current) return;
        await new Promise((r) => setTimeout(r, POLL_MS));
        const r = await enhance.result(jobId);
        if (r.state === "pending") {
          if (Date.now() - started > TIMEOUT_MS) throw new Error("The enhancement is taking too long. Try again later.");
          continue;
        }
        if (r.state === "failed") throw new Error(r.error);
        const ai = await aiToPixels(r.image, r.contentType, pad, orig);
        const mask = featherMask(keyMask(ai, KEY_COLOURS[key as KeyName]), ai.width, ai.height, 1);
        const why = checkMask(orig, ai, mask);
        if (why) {
          setProblem(PROBLEMS[why]);
          setPhase("idle");
          return;
        }
        setAlpha(mask);
        setPhase("done");
        return;
      }
    } catch (e) {
      setProblem(errMsg(e));
      setPhase("idle");
      enhance.status().then(setStatus, () => undefined);
    }
  };

  const approve = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const canvas = document.createElement("canvas");
      draw(canvas, result);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.95));
      if (!blob) throw new Error("Couldn't create the image.");
      await onApprove(blob);
    } catch (e) {
      setProblem(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const needsAi = aiOn && !alpha;

  return (
    <Overlay
      open
      onClose={onClose}
      title="Enhance photo"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Discard</button>
          {needsAi ? (
            <button className="btn-primary" onClick={runAi} disabled={!orig || phase === "running"}>
              {phase === "running" ? <><Loader2 className="h-4 w-4 animate-spin" /> Cleaning background…</> : <><Sparkles className="h-4 w-4" /> Clean up background</>}
            </button>
          ) : (
            <button className="btn-primary" onClick={approve} disabled={!result || saving}>{saving ? "Saving…" : "Approve & add photo"}</button>
          )}
        </div>
      }
    >
      <div className="grid gap-4 p-5">
        <StatusBanner status={status} onRetry={status?.reason === "credits_exhausted" && !retryCredits ? () => setRetryCredits(true) : undefined} />

        <div className="grid gap-3 sm:grid-cols-2">
          <figure>
            <canvas ref={beforeRef} className="w-full rounded-lg border border-line bg-cream-200" />
            <figcaption className="mt-1 text-xs text-muted">Before</figcaption>
          </figure>
          <figure>
            <canvas ref={afterRef} className="w-full rounded-lg border border-line bg-cream-200" />
            <figcaption className="mt-1 text-xs text-muted">After{needsAi ? " (background not cleaned yet)" : ""}</figcaption>
          </figure>
        </div>

        <fieldset className="grid gap-2 text-sm">
          <legend className="label">What to change</legend>
          <label className={`flex min-h-[40px] items-start gap-2 ${aiAvailable ? "" : "opacity-50"}`}>
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-ink" checked={aiOn} disabled={!aiAvailable || phase === "running"} onChange={(e) => setUseAi(e.target.checked)} />
            <span>
              <strong>Clean up the background</strong> (AI, uses Higgsfield credit). Replaces the room behind the fabric with a plain off-white backdrop.
              The fabric itself is never redrawn: its pixels always come from your photo.
            </span>
          </label>
          {aiOn && (
            <label className="ml-7 flex min-h-[40px] items-center gap-2">
              <input type="checkbox" className="h-5 w-5 accent-ink" checked={keepSupport} disabled={phase === "running" || !!alpha} onChange={(e) => setKeepSupport(e.target.checked)} />
              Keep the table, stand or plinth the fabric rests on
            </label>
          )}
          <label className="flex min-h-[40px] items-start gap-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-ink" checked={fixColour} onChange={(e) => setFixColour(e.target.checked)} />
            <span><strong>Correct white balance & exposure</strong> (free). A gentle, capped correction worked out from the background, never from the fabric.</span>
          </label>
          <label className={`flex min-h-[40px] items-start gap-2 ${aiOn && alpha ? "" : "opacity-50"}`}>
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-ink" checked={fit} disabled={!(aiOn && alpha)} onChange={(e) => setFit(e.target.checked)} />
            <span><strong>Fit the whole photo in the 4:5 frame</strong> (free). Extends the plain backdrop instead of cropping. Needs a cleaned background.</span>
          </label>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Warmth <input type="range" min={-1} max={1} step={0.05} value={warmth} onChange={(e) => setWarmth(Number(e.target.value))} className="w-full accent-ink" aria-label="Warmth" />
          </label>
          <label className="text-sm">
            Brightness <input type="range" min={-1} max={1} step={0.05} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-ink" aria-label="Brightness" />
          </label>
        </div>

        <p className="rounded-lg bg-cream-200 p-3 text-xs text-muted">
          Before approving, hold the real fabric next to your screen and check the colour, pattern and sheen match. Approving adds this as a new photo
          marked “Enhanced”; your original stays until you delete it. Without a cleaned background, the photo is centre-cropped to 4:5.
        </p>
        {problem && (
          <p className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {problem}
          </p>
        )}
      </div>
    </Overlay>
  );
}

function StatusBanner({ status, onRetry }: { status: EnhanceStatus | null; onRetry?: () => void }) {
  if (!status) return <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Checking AI enhancement…</p>;
  return status.available ? (
    <p className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-900"><CheckCircle2 className="h-4 w-4 shrink-0" /> {status.message}</p>
  ) : (
    <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">
        {status.message} White balance and exposure correction still work.
        {onRetry && (
          <button type="button" className="ml-1 font-semibold underline" onClick={onRetry}>Topped up? Try again</button>
        )}
      </p>
    </div>
  );
}

// ── canvas helpers ──────────────────────────────────────────────────────────

function draw(canvas: HTMLCanvasElement | null, px: Pixels | null) {
  if (!canvas || !px) return;
  canvas.width = px.width;
  canvas.height = px.height;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), 0, 0);
}

async function loadPixels(blob: Blob, maxSide: number): Promise<Pixels> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const d = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: d.data };
}

/** The photo centred on a canvas of the model's shape, padded with the key colour. */
function padWith(orig: Pixels, pad: { width: number; height: number; x: number; y: number }, key: readonly number[]): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = pad.width;
  c.height = pad.height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = `rgb(${key[0]},${key[1]},${key[2]})`;
  ctx.fillRect(0, 0, pad.width, pad.height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height), pad.x, pad.y);
  return c;
}

async function toJpegBase64(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't prepare the photo.");
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Scale the AI image to the padded size, then cut out the photo's area so it lines up pixel for pixel. */
async function aiToPixels(b64: string, contentType: string, pad: { width: number; height: number; x: number; y: number }, orig: Pixels): Promise<Pixels> {
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: contentType }));
  const c = document.createElement("canvas");
  c.width = pad.width;
  c.height = pad.height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, pad.width, pad.height);
  bmp.close();
  const d = ctx.getImageData(pad.x, pad.y, orig.width, orig.height);
  return { width: orig.width, height: orig.height, data: d.data };
}
