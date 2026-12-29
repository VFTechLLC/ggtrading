// Unit tests for the catalog and the portal kit's pure logic (no browser, no Supabase).
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  test: {
    environment: "node",
    include: ["shared/**/*.test.ts", "client/src/portal/**/*.test.ts"],
  },
});
