import { defineConfig } from "vitest/config";

// Integration tests that run against the LOCAL Supabase Postgres (supabase start).
export default defineConfig({
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    testTimeout: 30000,
    fileParallelism: false,
  },
});
