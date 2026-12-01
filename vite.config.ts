/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@domain": fileURLToPath(new URL("./supabase/functions/_shared/domain", import.meta.url)),
    },
  },
  build: {
    // Admin + charts are split automatically via React.lazy route imports.
    chunkSizeWarningLimit: 700,
  },
  test: {
    globals: true,
    environment: "jsdom",
    // threads start faster than forks and are more reliable on busy Windows machines
    pool: "threads",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: ["tests/db/**", "node_modules/**"],
  },
  server: {
    // Cloudflare quick tunnels issue a new *.trycloudflare.com host on each run.
    allowedHosts: [".trycloudflare.com"],
  },
});
