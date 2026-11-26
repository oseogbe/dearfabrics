import type { Config } from "tailwindcss";

// Brand colours sampled from assets/icon.png: amber #FFAE0D, ink #0A0A0A.
// Contrast rule: text on amber is always INK (≈11:1). Never white on amber (≈1.9:1).
// For amber-toned TEXT on white use `amber-deep` (≈5.9:1, WCAG AA).
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        amber: {
          DEFAULT: "#FFAE0D",
          50: "#FFF8E8",
          100: "#FFEDC2",
          200: "#FFDC85",
          300: "#FFC847",
          400: "#FFAE0D",
          500: "#E89A00",
          deep: "#8A5800",
        },
        ink: { DEFAULT: "#0A0A0A", soft: "#2A2A2A" },
        cream: { DEFAULT: "#FAF7F2", 200: "#F3EDE3", 300: "#E9E0D2" },
        muted: { DEFAULT: "#5F5A53", light: "#736D66" },
        line: { DEFAULT: "#E7E2DA", strong: "#D3CCC1" },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', "Garamond", "Georgia", "serif"],
        desc: ['"Cormorant Garamond"', "Garamond", "Georgia", "serif"],
        sans: ["Jost", "Futura", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      borderRadius: { card: "16px", xl2: "20px" },
      boxShadow: {
        soft: "0 1px 2px rgba(10,10,10,0.04), 0 8px 24px -12px rgba(10,10,10,0.12)",
        lift: "0 2px 4px rgba(10,10,10,0.04), 0 16px 40px -16px rgba(10,10,10,0.22)",
      },
      maxWidth: { site: "1320px" },
      keyframes: {
        "spin-slow": { to: { transform: "rotate(360deg)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        // Home hero: slow zoom-out on the active slide, and the active dot's progress fill.
        "ken-burns": { from: { transform: "scale(1.08)" }, to: { transform: "scale(1)" } },
        "hero-progress": { from: { width: "0%" }, to: { width: "100%" } },
      },
      animation: {
        "spin-slow": "spin-slow 1.6s linear infinite",
        "fade-in": "fade-in .3s ease-out",
        "ken-burns": "ken-burns 7.5s ease-out forwards",
        // 6.5s = SLIDE_MS in src/components/home/HeroCarousel.tsx
        "hero-progress": "hero-progress 6.5s linear forwards",
      },
    },
  },
  plugins: [],
} satisfies Config;
