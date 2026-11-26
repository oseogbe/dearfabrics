// Brand motifs drawn as SVG from the icon's geometry (egg/portal + sunburst rays).
// The logo FILE is only ever shown at its native aspect ratio, never stretched.
import clsx from "clsx";
import { Link } from "react-router-dom";

export function Logo({ className, variant = "ink" }: { className?: string; variant?: "ink" | "gold" }) {
  const src = variant === "gold" ? "/brand/logo-gold.webp" : "/brand/logo.webp";
  const [w, h] = variant === "gold" ? [701, 284] : [600, 247];
  return (
    <Link to="/" className={clsx("inline-block shrink-0", className)} aria-label="Dear Fabrics, home">
      <img src={src} width={w} height={h} alt="Dear Fabrics" className="h-full w-auto" decoding="async" />
    </Link>
  );
}

// Ray geometry: 11 rays fanning over the top of the portal, like the icon.
const RAYS = Array.from({ length: 11 }, (_, i) => {
  const a = (Math.PI * (i + 0.5)) / 11; // 0..π
  const cx = 50,
    cy = 64;
  const r1 = 37,
    r2 = 52;
  return {
    x1: cx - Math.cos(a) * r1,
    y1: cy - Math.sin(a) * r1 * 1.12,
    x2: cx - Math.cos(a) * r2,
    y2: cy - Math.sin(a) * r2 * 1.12,
  };
});

/** The full mark: amber egg, ink portal ring, rays and the rising dome. */
export function SunburstMark({ className, spinning = false, title }: { className?: string; spinning?: boolean; title?: string }) {
  return (
    <svg viewBox="0 0 100 120" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <clipPath id="df-egg">
          <path d="M50 2C79 2 98 46 98 76c0 26-21 42-48 42S2 102 2 76C2 46 21 2 50 2Z" />
        </clipPath>
      </defs>
      <path d="M50 2C79 2 98 46 98 76c0 26-21 42-48 42S2 102 2 76C2 46 21 2 50 2Z" fill="#FFAE0D" />
      <g clipPath="url(#df-egg)" className={clsx(spinning && "origin-[50px_64px] animate-spin-slow")}>
        {RAYS.map((r, i) => (
          <line key={i} {...r} stroke="#0A0A0A" strokeWidth="1.6" strokeLinecap="round" />
        ))}
      </g>
      <ellipse cx="50" cy="70" rx="29" ry="38" fill="none" stroke="#0A0A0A" strokeWidth="6" />
      <path d="M33 108a17 13 0 0 1 34 0Z" fill="#0A0A0A" />
    </svg>
  );
}

/** Thin decorative rays behind a title or banner. */
export function RayLines({ className, color = "currentColor", count = 15 }: { className?: string; color?: string; count?: number }) {
  return (
    <svg viewBox="0 0 200 100" className={clsx("pointer-events-none", className)} aria-hidden preserveAspectRatio="xMidYMax meet">
      {Array.from({ length: count }, (_, i) => {
        const a = (Math.PI * (i + 0.5)) / count;
        return (
          <line
            key={i}
            x1={100 - Math.cos(a) * 38}
            y1={100 - Math.sin(a) * 38}
            x2={100 - Math.cos(a) * 98}
            y2={100 - Math.sin(a) * 98}
            stroke={color}
            strokeWidth="0.8"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

/** Loading spinner: the brand mark with turning rays. */
export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" className={clsx("inline-flex flex-col items-center gap-2", className)}>
      <SunburstMark spinning className="h-10 w-auto" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageSpinner() {
  return (
    <div className="flex min-h-[100svh] items-center justify-center">
      <Spinner />
    </div>
  );
}
